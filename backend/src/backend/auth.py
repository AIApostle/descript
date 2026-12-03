from __future__ import annotations

import base64
import binascii
import hmac
from dataclasses import dataclass
from datetime import UTC, datetime, timedelta
from typing import Any

import jwt
from fastapi import Depends, Header, HTTPException, Security, status
from fastapi.security import APIKeyHeader, HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from .config import get_settings
from .crypto import (
    CryptoValidationError,
    hash_api_key,
    parse_ed25519_public_key,
    verify_ed25519_signature,
)
from .database import get_db
from .models import Agent, ApiKey, Platform, PlatformCredential, User

bearer_scheme = HTTPBearer(auto_error=False)
api_key_header = APIKeyHeader(name="X-API-Key", auto_error=False)


@dataclass
class AuthActor:
    user: User
    actor_type: str  # "user" | "api_key"
    actor_id: str
    scopes: list[str] | None = None


@dataclass
class PlatformActor:
    platform: Platform
    credential: PlatformCredential


def create_access_token(user_id: str, email: str) -> tuple[str, int]:
    settings = get_settings()
    now = datetime.now(UTC)
    exp = now + timedelta(minutes=settings.access_token_expire_minutes)
    payload: dict[str, Any] = {
        "sub": user_id,
        "email": email,
        "type": "access",
        "iat": int(now.timestamp()),
        "exp": int(exp.timestamp()),
    }
    token = jwt.encode(payload, settings.jwt_secret, algorithm=settings.jwt_algorithm)
    return token, int(exp.timestamp())


def create_refresh_token(user_id: str, email: str) -> str:
    settings = get_settings()
    now = datetime.now(UTC)
    exp = now + timedelta(days=settings.refresh_token_expire_days)
    payload: dict[str, Any] = {
        "sub": user_id,
        "email": email,
        "type": "refresh",
        "iat": int(now.timestamp()),
        "exp": int(exp.timestamp()),
    }
    return jwt.encode(payload, settings.jwt_secret, algorithm=settings.jwt_algorithm)


def decode_token(token: str, expected_type: str = "access") -> dict[str, Any]:
    settings = get_settings()

    # 1. Try internal JWT secret first
    try:
        payload = jwt.decode(token, settings.jwt_secret, algorithms=[settings.jwt_algorithm])
        if payload.get("type") != expected_type:
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail={"error": "INVALID_TOKEN_TYPE", "message": f"Expected {expected_type} token"},
            )
        return payload
    except jwt.ExpiredSignatureError as exc:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail={"error": "TOKEN_EXPIRED", "message": "Authentication token has expired"},
        ) from exc
    except jwt.InvalidTokenError:
        pass

    # 2. If Neon Auth JWKS URL is configured, try verifying against Managed Neon Auth
    if settings.neon_auth_jwks_url:
        try:
            jwks_client = jwt.PyJWKClient(settings.neon_auth_jwks_url)
            signing_key = jwks_client.get_signing_key_from_jwt(token)
            payload = jwt.decode(
                token,
                signing_key.key,
                algorithms=["RS256", "EdDSA", "ES256"],
                options={"verify_aud": False},
            )
            payload["_neon_auth"] = True
            return payload
        except (jwt.PyJWKClientError, jwt.InvalidTokenError, OSError):
            pass

    raise HTTPException(
        status_code=status.HTTP_401_UNAUTHORIZED,
        detail={"error": "INVALID_TOKEN", "message": "Invalid authentication token"},
    )


async def _authenticate_api_key(token: str, db: AsyncSession) -> AuthActor:
    hashed = hash_api_key(token)
    result = await db.execute(select(ApiKey).where(ApiKey.key_hash == hashed))
    api_key = result.scalar_one_or_none()
    if api_key is None or api_key.revoked_at is not None:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail={"error": "INVALID_API_KEY", "message": "API key is invalid or revoked"},
        )
    now = datetime.now(UTC)
    if api_key.expires_at is not None and api_key.expires_at < now:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail={"error": "API_KEY_EXPIRED", "message": "API key has expired"},
        )
    user_result = await db.execute(select(User).where(User.id == api_key.user_id))
    user = user_result.scalar_one_or_none()
    if user is None:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail={"error": "USER_NOT_FOUND", "message": "API key owner no longer exists"},
        )
    api_key.last_used_at = now
    await db.commit()
    return AuthActor(user=user, actor_type="api_key", actor_id=api_key.id, scopes=api_key.scopes or [])


async def get_current_actor(
    credentials: HTTPAuthorizationCredentials | None = Security(bearer_scheme),
    x_api_key: str | None = Security(api_key_header),
    db: AsyncSession = Depends(get_db),
) -> AuthActor:
    if x_api_key:
        return await _authenticate_api_key(x_api_key.strip(), db)

    if credentials is not None and credentials.credentials:
        token = credentials.credentials.strip()
        if token.startswith("dsc_"):
            return await _authenticate_api_key(token, db)
        payload = decode_token(token, expected_type="access")
        user_id = payload.get("sub")
        result = await db.execute(select(User).where(User.id == user_id))
        user = result.scalar_one_or_none()
        if user is None and payload.get("_neon_auth"):
            email = payload.get("email")
            if email:
                user = (await db.execute(select(User).where(User.email == email))).scalar_one_or_none()
                if user is None:
                    import uuid
                    user = User(
                        id=str(uuid.uuid4()),
                        email=email,
                        name=payload.get("name") or email.split("@")[0],
                        password_hash="neon_managed_auth",
                        role="user",
                        email_verified=True,
                    )
                    db.add(user)
                    await db.commit()
                    await db.refresh(user)
        if user is None:
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail={"error": "USER_NOT_FOUND", "message": "User not found"},
            )
        return AuthActor(user=user, actor_type="user", actor_id=user.id)

    raise HTTPException(
        status_code=status.HTTP_401_UNAUTHORIZED,
        detail={"error": "UNAUTHORIZED", "message": "Missing authentication credentials"},
    )


async def get_current_user(actor: AuthActor = Depends(get_current_actor)) -> User:
    return actor.user


def require_api_key_scope(required_scope: str):
    """Require a scope only for API-key actors; developer sessions keep their existing access."""
    async def dependency(actor: AuthActor = Depends(get_current_actor)) -> AuthActor:
        if actor.actor_type == "api_key" and required_scope not in (actor.scopes or []):
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail={
                    "error": "API_KEY_SCOPE_REQUIRED",
                    "message": f"API key requires the '{required_scope}' scope",
                    "requiredScope": required_scope,
                },
            )
        return actor
    return dependency


def require_api_key_scope_if_present(required_scope: str):
    """Enforce a scope on API keys while preserving public verification and session access."""
    async def dependency(
        credentials: HTTPAuthorizationCredentials | None = Security(bearer_scheme),
        x_api_key: str | None = Security(api_key_header),
        db: AsyncSession = Depends(get_db),
    ) -> None:
        token = x_api_key.strip() if x_api_key else None
        if credentials and credentials.credentials.startswith("dsc_"):
            token = credentials.credentials.strip()
        if not token:
            return
        actor = await _authenticate_api_key(token, db)
        if required_scope not in (actor.scopes or []):
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail={
                    "error": "API_KEY_SCOPE_REQUIRED",
                    "message": f"API key requires the '{required_scope}' scope",
                    "requiredScope": required_scope,
                },
            )
    return dependency


async def require_developer_session(actor: AuthActor = Depends(get_current_actor)) -> AuthActor:
    """Keep credential administration and platform management out of scoped API keys."""
    if actor.actor_type == "api_key":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail={"error": "DEVELOPER_SESSION_REQUIRED", "message": "Use a signed-in developer session"},
        )
    return actor


def _parse_basic_platform_auth(auth_header: str | None) -> tuple[str | None, str | None]:
    if not auth_header or not auth_header.lower().startswith("basic "):
        return None, None
    encoded = auth_header.split(" ", 1)[1].strip()
    try:
        decoded = base64.b64decode(encoded, validate=True).decode("utf-8")
        if ":" not in decoded:
            return None, None
        cid, secret = decoded.split(":", 1)
        return cid.strip(), secret.strip()
    except (binascii.Error, UnicodeDecodeError, ValueError):
        return None, None


async def get_current_platform(
    x_descript_platform_id: str | None = Header(default=None, alias="X-Descript-Platform-Id"),
    x_descript_platform_client_id: str | None = Header(
        default=None, alias="X-Descript-Platform-Client-Id"
    ),
    x_descript_platform_secret: str | None = Header(default=None, alias="X-Descript-Platform-Secret"),
    x_platform_client_id: str | None = Header(default=None, alias="X-Platform-Client-Id"),
    x_platform_client_secret: str | None = Header(default=None, alias="X-Platform-Client-Secret"),
    authorization: str | None = Header(default=None, alias="Authorization"),
    db: AsyncSession = Depends(get_db),
) -> PlatformActor:
    """Authenticate a relying platform backend via Basic auth or Descript platform headers."""
    client_id = (
        x_descript_platform_client_id or x_descript_platform_id or x_platform_client_id or ""
    ).strip() or None
    client_secret = (x_descript_platform_secret or x_platform_client_secret or "").strip() or None

    if (client_id is None or client_secret is None) and authorization:
        basic_id, basic_secret = _parse_basic_platform_auth(authorization)
        client_id = client_id or basic_id
        client_secret = client_secret or basic_secret

    if not client_id or not client_secret:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail={
                "error": "PLATFORM_AUTH_REQUIRED",
                "message": "Missing platform credentials (X-Descript-Platform-Id / X-Descript-Platform-Secret or HTTP Basic)",
            },
        )

    stmt = (
        select(PlatformCredential)
        .where(PlatformCredential.client_id == client_id)
        .options(selectinload(PlatformCredential.platform))
    )
    cred = (await db.execute(stmt)).scalar_one_or_none()
    if cred is None or cred.status != "active" or cred.revoked_at is not None:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail={"error": "INVALID_PLATFORM_CREDENTIALS", "message": "Platform credential is invalid or revoked"},
        )

    candidate_hash = hash_api_key(client_secret)
    if not hmac.compare_digest(candidate_hash, cred.secret_hash):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail={"error": "INVALID_PLATFORM_CREDENTIALS", "message": "Platform credential verification failed"},
        )

    platform = cred.platform
    if platform is None or platform.status != "active":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail={"error": "PLATFORM_INACTIVE", "message": "Platform is suspended or revoked"},
        )

    cred.last_used_at = datetime.now(UTC)
    await db.commit()
    return PlatformActor(platform=platform, credential=cred)


def require_platform_scope(required_scope: str):
    async def dependency(
        actor: PlatformActor = Depends(get_current_platform),
    ) -> PlatformActor:
        if required_scope not in (actor.credential.scopes or []):
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail={
                    "error": "PLATFORM_SCOPE_REQUIRED",
                    "message": f"Platform credential requires the '{required_scope}' scope",
                },
            )
        return actor

    return dependency


async def verify_agent_inbox_access(
    agent_id: str,
    *,
    credentials: HTTPAuthorizationCredentials | None = Security(bearer_scheme),
    x_api_key: str | None = Security(api_key_header),
    x_descript_agent_id: str | None = Header(default=None, alias="X-Descript-Agent-Id"),
    x_descript_timestamp: str | None = Header(default=None, alias="X-Descript-Timestamp"),
    x_descript_signature: str | None = Header(default=None, alias="X-Descript-Signature"),
    db: AsyncSession = Depends(get_db),
) -> Agent:
    """Authorize access to a specific agent's programmatic Inbox.

    Permits EITHER:
    1. Agent-signed request headers (X-Descript-Agent-Id, X-Descript-Timestamp, X-Descript-Signature
       signing ``descript-inbox-v1:{agent_id}:{timestamp}``).
    2. Authenticated controller/developer owning ``agent_id``.
    Platform credentials cannot read any agent's Inbox.
    """
    agent = (
        await db.execute(
            select(Agent).where(Agent.id == agent_id).options(selectinload(Agent.credentials))
        )
    ).scalar_one_or_none()

    # Path 1: Agent-bound cryptographic signature headers
    if x_descript_agent_id or x_descript_signature or x_descript_timestamp:
        if not (x_descript_agent_id and x_descript_signature and x_descript_timestamp):
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail={"error": "INBOX_AUTH_INCOMPLETE", "message": "Missing agent inbox signature headers"},
            )
        if x_descript_agent_id != agent_id:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail={"error": "AGENT_MISMATCH", "message": "Agent cannot access another agent's Inbox"},
            )
        try:
            ts = int(x_descript_timestamp)
        except ValueError as exc:
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail={"error": "INVALID_TIMESTAMP", "message": "Invalid X-Descript-Timestamp"},
            ) from exc

        now = datetime.now(UTC)
        if abs(int(now.timestamp()) - ts) > 120:
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail={"error": "TIMESTAMP_EXPIRED", "message": "Inbox request signature expired"},
            )
        if agent is None or agent.status != "active":
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail={"error": "AGENT_INACTIVE", "message": "Agent not found or inactive"},
            )

        canonical = f"descript-inbox-v1:{agent.id}:{ts}".encode()
        matched = False
        for cred in agent.credentials:
            if cred.status != "active":
                continue
            if cred.expires_at is not None:
                exp = cred.expires_at if cred.expires_at.tzinfo else cred.expires_at.replace(tzinfo=UTC)
                if exp < now:
                    continue
            try:
                raw_pub = parse_ed25519_public_key(cred.public_key)
                if verify_ed25519_signature(raw_pub, canonical, x_descript_signature):
                    matched = True
                    break
            except (CryptoValidationError, ValueError):
                continue

        if not matched:
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail={"error": "INVALID_SIGNATURE", "message": "Invalid agent inbox signature"},
            )
        return agent

    # Path 2: Controller/developer ownership authentication (JWT or dsc_ API key)
    actor = await get_current_actor(credentials=credentials, x_api_key=x_api_key, db=db)
    if actor.actor_type == "api_key" and "agents:read" not in (actor.scopes or []):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail={
                "error": "API_KEY_SCOPE_REQUIRED",
                "message": "API key requires the 'agents:read' scope to access an Inbox",
                "requiredScope": "agents:read",
            },
        )
    if agent is None or agent.owner_id != actor.user.id:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail={"error": "INBOX_FORBIDDEN", "message": "Not authorized to read this agent's Inbox"},
        )
    return agent
