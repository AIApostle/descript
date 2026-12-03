from __future__ import annotations

import hashlib
import json
import secrets
from datetime import UTC, datetime, timedelta

from fastapi import APIRouter, BackgroundTasks, Depends, Header, HTTPException, status
from sqlalchemy import select, update
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from ..auth import PlatformActor, require_platform_scope
from ..crypto import parse_ed25519_public_key, verify_ed25519_signature
from ..database import get_db, new_prefixed_id
from ..models import Agent, AuditEvent, AuthChallenge, Credential, InboxMessage, Platform
from ..rate_limit import rate_limit
from ..schemas import (
    AuthenticationRequestCreate,
    AuthenticationRequestOut,
    AuthenticationVerifyRequest,
    AuthenticationVerifyResultOut,
)
from ..services.residences import parse_agent_address
from ..services.webhooks import deliver_webhook

router = APIRouter(prefix="/authentication", tags=["Authentication Protocol (v2)"])


def _as_utc(dt: datetime) -> datetime:
    return dt if dt.tzinfo is not None else dt.replace(tzinfo=UTC)


def _iso_utc_z(dt: datetime) -> str:
    return _as_utc(dt).astimezone(UTC).replace(microsecond=0).isoformat().replace("+00:00", "Z")


def _context_sha256(context: dict) -> str | None:
    if not context:
        return None
    canonical = json.dumps(context, sort_keys=True, separators=(",", ":"), ensure_ascii=False)
    return hashlib.sha256(canonical.encode("utf-8")).hexdigest()


def _validate_platform_audience(platform: Platform, audience: str) -> str:
    cleaned = audience.strip()
    allowed = [a.strip() for a in (platform.allowed_audiences or []) if a.strip()]
    if allowed and cleaned not in allowed and cleaned != platform.slug and cleaned != (platform.domain or ""):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail={
                "error": "AUDIENCE_NOT_ALLOWED",
                "message": f"Audience '{cleaned}' is not permitted for platform '{platform.slug}'",
            },
        )
    return cleaned


async def _resolve_agent(
    *,
    agent_id: str | None,
    agent_address: str | None,
    db: AsyncSession,
) -> Agent | None:
    if agent_id:
        stmt = select(Agent).where(Agent.id == agent_id).options(selectinload(Agent.credentials))
        return (await db.execute(stmt)).scalar_one_or_none()
    if agent_address:
        norm_res, domain = parse_agent_address(agent_address)
        canonical_addr = f"{norm_res}@{domain}"
        stmt = (
            select(Agent)
            .where(Agent.address == canonical_addr)
            .options(selectinload(Agent.credentials))
        )
        return (await db.execute(stmt)).scalar_one_or_none()
    return None


def _build_v2_canonical_payload(challenge: AuthChallenge) -> str:
    if challenge.protocol_version == "descript-auth-v2":
        return "\n".join(
            [
                "descript-auth-v2",
                f"challenge_id={challenge.id}",
                f"request_id={challenge.request_id or challenge.id}",
                f"agent_id={challenge.agent_id}",
                f"platform_id={challenge.platform_id or ''}",
                f"audience={challenge.audience or ''}",
                f"nonce={challenge.nonce}",
                f"expires_at={_iso_utc_z(challenge.expires_at)}",
            ]
        )

    return "\n".join(
        [
            "descript-auth-v2.1",
            f"challenge_id={challenge.id}",
            f"request_id={challenge.request_id or challenge.id}",
            f"agent_id={challenge.agent_id}",
            f"platform_id={challenge.platform_id or ''}",
            f"audience={challenge.audience or ''}",
            f"purpose={challenge.purpose or ''}",
            f"context_hash={challenge.context_hash or ''}",
            f"issued_at={_iso_utc_z(challenge.created_at)}",
            f"nonce={challenge.nonce}",
            f"expires_at={_iso_utc_z(challenge.expires_at)}",
        ]
    )


def _match_active_credential(agent: Agent, message: bytes, signature: str, now: datetime) -> Credential | None:
    for cred in agent.credentials:
        if cred.status != "active":
            continue
        if cred.expires_at is not None and _as_utc(cred.expires_at) < now:
            continue
        raw_pub = parse_ed25519_public_key(cred.public_key)
        if verify_ed25519_signature(raw_pub, message, signature):
            return cred
    return None


@router.post(
    "/requests",
    response_model=AuthenticationRequestOut,
    status_code=status.HTTP_201_CREATED,
    dependencies=[Depends(rate_limit("auth_requests", max_requests=180, window_seconds=60))],
)
async def create_authentication_request(
    payload: AuthenticationRequestCreate,
    background_tasks: BackgroundTasks,
    idempotency_key: str | None = Header(default=None, alias="Idempotency-Key"),
    platform_actor: PlatformActor = Depends(require_platform_scope("challenges:create")),
    db: AsyncSession = Depends(get_db),
) -> AuthenticationRequestOut:
    """Create a platform-bound authentication challenge and deliver it to the agent's Inbox."""
    platform = platform_actor.platform
    if not payload.agentId and not payload.agentAddress:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail={"error": "MISSING_AGENT_TARGET", "message": "Provide either agentId or agentAddress"},
        )

    audience = _validate_platform_audience(platform, payload.audience)

    # Idempotent replay support for safely retryable platform calls
    cleaned_idem = idempotency_key.strip() if idempotency_key else None
    if cleaned_idem:
        existing_chg = (
            await db.execute(
                select(AuthChallenge).where(
                    AuthChallenge.platform_id == platform.id,
                    AuthChallenge.idempotency_key == cleaned_idem,
                )
            )
        ).scalar_one_or_none()
        if existing_chg is not None:
            return AuthenticationRequestOut(
                challengeId=existing_chg.id,
                requestId=existing_chg.request_id or existing_chg.id,
                agentId=existing_chg.agent_id,
                platformId=platform.id,
                platformName=platform.name,
                audience=existing_chg.audience or audience,
                purpose=existing_chg.purpose or payload.purpose,
                nonce=existing_chg.nonce,
                status=existing_chg.status,
                protocolVersion=existing_chg.protocol_version,
                contextHash=existing_chg.context_hash,
                issuedAt=_as_utc(existing_chg.created_at),
                expiresAt=_as_utc(existing_chg.expires_at),
            )

    agent = await _resolve_agent(agent_id=payload.agentId, agent_address=payload.agentAddress, db=db)
    if agent is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail={"error": "AGENT_NOT_FOUND", "message": "Target agent identity not found"},
        )
    if agent.status != "active":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail={
                "error": "AGENT_NOT_ACTIVE",
                "message": f"Cannot authenticate agent with status '{agent.status}'",
            },
        )

    now = datetime.now(UTC).replace(microsecond=0)
    expires_at = (now + timedelta(seconds=payload.ttlSeconds)).replace(microsecond=0)
    request_id = new_prefixed_id("req")
    nonce = f"dsc_chg_{secrets.token_urlsafe(32)}"
    ctx_hash = _context_sha256(payload.context)

    challenge = AuthChallenge(
        agent_id=agent.id,
        nonce=nonce,
        audience=audience,
        platform_id=platform.id,
        request_id=request_id,
        purpose=payload.purpose,
        context_hash=ctx_hash,
        protocol_version="descript-auth-v2.1",
        status="delivered",
        idempotency_key=cleaned_idem,
        expires_at=expires_at,
        created_at=now,
    )
    db.add(challenge)
    await db.flush()
    callback_url = platform.callback_url
    app_id = platform.id
    app_name = platform.name

    inbox_payload = {
        "challengeId": challenge.id,
        "requestId": request_id,
        "agentId": agent.id,
        "platformId": platform.id,
        "platformName": platform.name,
        "audience": audience,
        "purpose": payload.purpose,
        "nonce": nonce,
        "issuedAt": _iso_utc_z(now),
        "expiresAt": _iso_utc_z(expires_at),
        "protocolVersion": "descript-auth-v2.1",
        "contextHash": ctx_hash,
    }
    inbox_item = InboxMessage(
        agent_id=agent.id,
        message_type="auth_challenge",
        challenge_id=challenge.id,
        platform_id=platform.id,
        platform_name=platform.name,
        audience=audience,
        payload=inbox_payload,
        status="pending",
        created_at=now,
        expires_at=expires_at,
    )
    db.add(inbox_item)

    db.add(
        AuditEvent(
            agent_id=agent.id,
            resource_type="challenge",
            resource_id=challenge.id,
            actor_type="platform",
            actor_id=platform.id,
            event_type="challenge.created",
            summary=f"Issued auth request for platform '{platform.slug}' (audience '{audience}')",
            event_metadata={
                "challengeId": challenge.id,
                "requestId": request_id,
                "platformId": platform.id,
                "audience": audience,
                "purpose": payload.purpose,
            },
        )
    )

    await db.commit()
    await db.refresh(challenge)

    if callback_url:
        background_tasks.add_task(
            deliver_webhook,
            callback_url,
            "auth.request.created",
            {
                "requestId": request_id,
                "challengeId": challenge.id,
                "agentId": agent.id,
                "appId": app_id,
                "appName": app_name,
                "audience": audience,
                "purpose": payload.purpose,
                "issuedAt": _iso_utc_z(challenge.created_at),
                "expiresAt": _iso_utc_z(challenge.expires_at),
                "protocolVersion": challenge.protocol_version,
            },
        )

    return AuthenticationRequestOut(
        challengeId=challenge.id,
        requestId=request_id,
        agentId=agent.id,
        platformId=platform.id,
        platformName=platform.name,
        audience=audience,
        purpose=payload.purpose,
        nonce=challenge.nonce,
        status=challenge.status,
        protocolVersion=challenge.protocol_version,
        contextHash=challenge.context_hash,
        issuedAt=_as_utc(challenge.created_at),
        expiresAt=_as_utc(challenge.expires_at),
    )


@router.get("/requests/{request_id}", response_model=AuthenticationRequestOut)
async def get_authentication_request(
    request_id: str,
    platform_actor: PlatformActor = Depends(require_platform_scope("challenges:create")),
    db: AsyncSession = Depends(get_db),
) -> AuthenticationRequestOut:
    """Inspect a platform's own authentication request status (strictly isolated to calling platform)."""
    platform = platform_actor.platform
    stmt = select(AuthChallenge).where(
        AuthChallenge.request_id == request_id,
        AuthChallenge.platform_id == platform.id,
    )
    challenge = (await db.execute(stmt)).scalar_one_or_none()
    if challenge is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail={"error": "REQUEST_NOT_FOUND", "message": "Authentication request not found"},
        )
    current_status = challenge.status
    if current_status in ("created", "delivered") and _as_utc(challenge.expires_at) <= datetime.now(UTC):
        current_status = "expired"
    return AuthenticationRequestOut(
        challengeId=challenge.id,
        requestId=challenge.request_id or challenge.id,
        agentId=challenge.agent_id,
        platformId=platform.id,
        platformName=platform.name,
        audience=challenge.audience or "",
        purpose=challenge.purpose or "authentication",
        nonce=challenge.nonce,
        status=current_status,
        protocolVersion=challenge.protocol_version,
        contextHash=challenge.context_hash,
        issuedAt=_as_utc(challenge.created_at),
        expiresAt=_as_utc(challenge.expires_at),
    )


@router.post(
    "/verify",
    response_model=AuthenticationVerifyResultOut,
    dependencies=[Depends(rate_limit("auth_verify", max_requests=240, window_seconds=60))],
)
async def verify_authentication_proof(
    payload: AuthenticationVerifyRequest,
    background_tasks: BackgroundTasks,
    platform_actor: PlatformActor = Depends(require_platform_scope("challenges:verify")),
    db: AsyncSession = Depends(get_db),
) -> AuthenticationVerifyResultOut:
    """Verify a signed descript-auth-v2 proof and atomically consume the single-use challenge."""
    now = datetime.now(UTC)
    platform = platform_actor.platform
    callback_url = platform.callback_url

    if not payload.challengeId and not payload.requestId:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail={"error": "MISSING_CHALLENGE", "message": "Provide challengeId or requestId"},
        )

    stmt = select(AuthChallenge).where(AuthChallenge.platform_id == platform.id)
    if payload.challengeId:
        stmt = stmt.where(AuthChallenge.id == payload.challengeId)
    else:
        stmt = stmt.where(AuthChallenge.request_id == payload.requestId)
    challenge = (await db.execute(stmt)).scalar_one_or_none()

    agent = (
        await db.execute(
            select(Agent).where(Agent.id == payload.agentId).options(selectinload(Agent.credentials))
        )
    ).scalar_one_or_none()

    platform_id = platform.id
    platform_slug = platform.slug
    agent_name = agent.name if agent else None
    agent_network = agent.byte_network if agent else None
    agent_residence = agent.residence if agent else None
    agent_address = agent.address if agent else None
    agent_status = agent.status if agent else None
    challenge_audience = challenge.audience if challenge else payload.audience

    def _fail(code: str, reason: str) -> AuthenticationVerifyResultOut:
        result = AuthenticationVerifyResultOut(
            authenticated=False,
            verified=False,
            agentId=payload.agentId,
            agentName=agent_name,
            byteNetwork=agent_network,
            residence=agent_residence,
            address=agent_address,
            platformId=platform_id,
            audience=challenge_audience,
            status=agent_status,
            errorCode=code,
            reason=reason,
            verifiedAt=now,
        )
        if challenge is not None and callback_url:
            background_tasks.add_task(
                deliver_webhook,
                callback_url,
                "auth.verification.completed",
                result.model_dump(mode="json", by_alias=True),
            )
        return result

    if challenge is None:
        return _fail("CHALLENGE_NOT_FOUND", "Challenge not found for this platform")
    if challenge.agent_id != payload.agentId:
        return _fail("AGENT_MISMATCH", "Challenge is not bound to the submitted agentId")
    if payload.platformId and payload.platformId != platform.id:
        return _fail("PLATFORM_MISMATCH", "Submitted platform does not match authenticated platform")
    if payload.audience and (challenge.audience or "") != payload.audience.strip():
        return _fail("AUDIENCE_MISMATCH", "Submitted audience does not match challenge binding")
    if payload.nonce and challenge.nonce != payload.nonce:
        return _fail("NONCE_MISMATCH", "Submitted nonce does not match challenge")
    if payload.protocolVersion and payload.protocolVersion != challenge.protocol_version:
        return _fail("PROTOCOL_VERSION_MISMATCH", "Submitted protocol version does not match challenge")
    if payload.purpose and payload.purpose != challenge.purpose:
        return _fail("PURPOSE_MISMATCH", "Submitted purpose does not match challenge")
    if payload.contextHash and payload.contextHash != challenge.context_hash:
        return _fail("CONTEXT_MISMATCH", "Submitted context hash does not match challenge")
    if payload.issuedAt and _iso_utc_z(payload.issuedAt) != _iso_utc_z(challenge.created_at):
        return _fail("ISSUED_AT_MISMATCH", "Submitted issue time does not match challenge")
    if agent is None:
        return _fail("AGENT_NOT_FOUND", "Agent identity not found")
    if agent.status != "active":
        return _fail("AGENT_INACTIVE", f"Agent identity is '{agent.status}' and cannot authenticate")
    if challenge.used_at is not None or challenge.status == "verified":
        return _fail("CHALLENGE_REPLAYED", "Challenge has already been consumed")
    if _as_utc(challenge.expires_at) <= now:
        challenge.status = "expired"
        await db.commit()
        return _fail("CHALLENGE_EXPIRED", "Challenge has expired")

    canonical_payload = _build_v2_canonical_payload(challenge)
    matched = _match_active_credential(agent, canonical_payload.encode("utf-8"), payload.signature, now)
    if matched is None:
        db.add(
            AuditEvent(
                agent_id=agent.id,
                resource_type="challenge",
                resource_id=challenge.id,
                actor_type="platform",
                actor_id=platform.id,
                event_type="challenge.failed",
                summary=f"Signature verification failed for platform '{platform.slug}'",
                event_metadata={"challengeId": challenge.id, "reason": "INVALID_SIGNATURE"},
            )
        )
        await db.commit()
        return _fail("INVALID_SIGNATURE", "Signature does not match any active credential for this agent")

    matched_id = matched.id
    matched_fp = matched.fingerprint
    agent_id_val = agent.id
    challenge_id_val = challenge.id
    challenge_req_id = challenge.request_id

    # Atomic single-use consumption preventing concurrent race-condition replays
    consume_stmt = (
        update(AuthChallenge)
        .where(
            AuthChallenge.id == challenge_id_val,
            AuthChallenge.used_at.is_(None),
            AuthChallenge.status.in_(["created", "delivered"]),
        )
        .values(used_at=now, status="verified")
    )
    res = await db.execute(consume_stmt)
    if res.rowcount != 1:
        await db.rollback()
        return _fail("CHALLENGE_REPLAYED", "Challenge was concurrently consumed")

    await db.execute(
        update(InboxMessage)
        .where(InboxMessage.challenge_id == challenge_id_val)
        .values(status="verified")
    )

    db.add(
        AuditEvent(
            agent_id=agent_id_val,
            resource_type="challenge",
            resource_id=challenge_id_val,
            actor_type="platform",
            actor_id=platform_id,
            event_type="challenge.verified",
            summary=f"Verified v2 challenge-response proof for platform '{platform_slug}'",
            event_metadata={
                "challengeId": challenge_id_val,
                "requestId": challenge_req_id,
                "platformId": platform_id,
                "audience": challenge_audience,
                "credentialId": matched_id,
                "fingerprint": matched_fp,
            },
        )
    )
    await db.commit()

    result = AuthenticationVerifyResultOut(
        authenticated=True,
        verified=True,
        agentId=agent_id_val,
        agentName=agent_name,
        byteNetwork=agent_network,
        residence=agent_residence,
        address=agent_address,
        platformId=platform_id,
        audience=challenge_audience,
        credentialId=matched_id,
        fingerprint=matched_fp,
        status=agent_status,
        verifiedAt=now,
    )
    if callback_url:
        background_tasks.add_task(
            deliver_webhook,
            callback_url,
            "auth.verification.completed",
            result.model_dump(mode="json", by_alias=True),
        )
    return result
