from __future__ import annotations

import re
import secrets
import unicodedata
from datetime import UTC, datetime

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from ..auth import AuthActor, require_developer_session
from ..crypto import hash_api_key
from ..database import get_db
from ..models import Agent, AuditEvent, AuthChallenge, Platform, PlatformCredential
from ..rate_limit import rate_limit
from ..schemas import (
    AuditEventOut,
    CredentialRevokeRequest,
    PlatformAuthenticationActivityOut,
    PlatformCreateRequest,
    PlatformCreateResponse,
    PlatformCredentialOut,
    PlatformCredentialRotateRequest,
    PlatformCredentialWithSecretOut,
    PlatformOut,
    PlatformUpdateRequest,
    PlatformWebhookTestOut,
)
from ..services.bytecript import (
    serialize_audit_event,
    serialize_platform,
    serialize_platform_credential,
)
from ..services.webhooks import deliver_webhook

router = APIRouter(prefix="/platforms", tags=["Relying Platforms"])

_SLUG_PATTERN = re.compile(r"^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$")


def _normalize_platform_slug(raw_slug: str) -> str:
    cleaned = unicodedata.normalize("NFKC", raw_slug).strip().casefold()
    if len(cleaned) < 2 or len(cleaned) > 63 or not _SLUG_PATTERN.fullmatch(cleaned):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail={
                "error": "INVALID_PLATFORM_SLUG",
                "message": "Platform slug must be 2-63 lowercase letters, digits, or hyphens",
            },
        )
    return cleaned


async def _get_owned_platform(
    platform_id: str,
    actor: AuthActor,
    db: AsyncSession,
) -> Platform:
    stmt = (
        select(Platform)
        .where(Platform.id == platform_id, Platform.owner_id == actor.user.id)
        .options(selectinload(Platform.credentials))
    )
    platform = (await db.execute(stmt)).scalar_one_or_none()
    if platform is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail={"error": "PLATFORM_NOT_FOUND", "message": f"Platform '{platform_id}' not found"},
        )
    return platform


def _mint_platform_credential(
    platform_id: str,
    scopes: list[str],
) -> tuple[PlatformCredential, str]:
    client_id = f"dsc_plt_{secrets.token_hex(12)}"
    raw_secret = f"dsc_sec_{secrets.token_urlsafe(32)}"
    cred = PlatformCredential(
        platform_id=platform_id,
        client_id=client_id,
        secret_prefix=raw_secret[:14],
        secret_hash=hash_api_key(raw_secret),
        scopes=scopes or ["challenges:create", "challenges:verify"],
        status="active",
    )
    return cred, raw_secret


@router.get("", response_model=list[PlatformOut])
async def list_platforms(
    actor: AuthActor = Depends(require_developer_session),
    db: AsyncSession = Depends(get_db),
) -> list[PlatformOut]:
    rows = (
        await db.execute(
            select(Platform)
            .where(Platform.owner_id == actor.user.id)
            .options(selectinload(Platform.credentials))
            .order_by(Platform.created_at.desc())
        )
    ).scalars().all()
    return [serialize_platform(p) for p in rows]


@router.post(
    "",
    response_model=PlatformCreateResponse,
    status_code=status.HTTP_201_CREATED,
    dependencies=[Depends(rate_limit("platform_register", max_requests=30, window_seconds=60))],
)
async def create_platform(
    payload: PlatformCreateRequest,
    actor: AuthActor = Depends(require_developer_session),
    db: AsyncSession = Depends(get_db),
) -> PlatformCreateResponse:
    slug = _normalize_platform_slug(payload.slug)
    existing = (await db.execute(select(Platform).where(Platform.slug == slug))).scalar_one_or_none()
    if existing is not None:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail={
                "error": "PLATFORM_SLUG_EXISTS",
                "message": f"Platform slug '{slug}' is already registered",
            },
        )

    platform = Platform(
        owner_id=actor.user.id,
        name=payload.name.strip(),
        slug=slug,
        domain=payload.domain.strip().lower() if payload.domain else None,
        callback_url=payload.callbackUrl,
        description=payload.description.strip() if payload.description else None,
        allowed_audiences=[a.strip() for a in payload.allowedAudiences if a.strip()],
        status="active",
    )
    db.add(platform)
    try:
        await db.flush()
    except IntegrityError as exc:
        await db.rollback()
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail={"error": "PLATFORM_SLUG_EXISTS", "message": f"Platform slug '{slug}' already exists"},
        ) from exc

    cred, raw_secret = _mint_platform_credential(platform.id, payload.scopes)
    db.add(cred)
    await db.flush()

    db.add(
        AuditEvent(
            agent_id=None,
            resource_type="platform",
            resource_id=platform.id,
            actor_type=actor.actor_type,
            actor_id=actor.actor_id,
            event_type="platform.registered",
            summary=f"Registered platform '{platform.name}' ({platform.slug})",
            event_metadata={"platformId": platform.id, "slug": platform.slug, "clientId": cred.client_id},
        )
    )
    await db.commit()

    loaded = await _get_owned_platform(platform.id, actor, db)
    cred_out = PlatformCredentialWithSecretOut(
        **serialize_platform_credential(cred).model_dump(),
        clientSecret=raw_secret,
    )
    return PlatformCreateResponse(
        platform=serialize_platform(loaded),
        credential=cred_out,
    )


@router.get("/{platform_id}", response_model=PlatformOut)
async def get_platform(
    platform_id: str,
    actor: AuthActor = Depends(require_developer_session),
    db: AsyncSession = Depends(get_db),
) -> PlatformOut:
    platform = await _get_owned_platform(platform_id, actor, db)
    return serialize_platform(platform)


@router.patch("/{platform_id}", response_model=PlatformOut)
async def update_platform(
    platform_id: str,
    payload: PlatformUpdateRequest,
    actor: AuthActor = Depends(require_developer_session),
    db: AsyncSession = Depends(get_db),
) -> PlatformOut:
    platform = await _get_owned_platform(platform_id, actor, db)
    if platform.status == "revoked" and payload.status and payload.status != "revoked":
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail={"error": "PLATFORM_REVOKED", "message": "A revoked platform cannot be reactivated"},
        )
    if payload.name is not None:
        platform.name = payload.name.strip()
    if payload.domain is not None:
        platform.domain = payload.domain.strip().lower() or None
    if "callbackUrl" in payload.model_fields_set:
        platform.callback_url = payload.callbackUrl
    if payload.description is not None:
        platform.description = payload.description.strip() or None
    if payload.allowedAudiences is not None:
        platform.allowed_audiences = [a.strip() for a in payload.allowedAudiences if a.strip()]
    if payload.status is not None:
        platform.status = payload.status
    platform.updated_at = datetime.now(UTC)

    db.add(
        AuditEvent(
            agent_id=None,
            resource_type="platform",
            resource_id=platform.id,
            actor_type=actor.actor_type,
            actor_id=actor.actor_id,
            event_type="platform.updated",
            summary=f"Updated platform '{platform.name}'",
            event_metadata={"platformId": platform.id, "status": platform.status},
        )
    )
    await db.commit()
    loaded = await _get_owned_platform(platform.id, actor, db)
    return serialize_platform(loaded)


@router.post(
    "/{platform_id}/webhooks/test",
    response_model=PlatformWebhookTestOut,
    dependencies=[Depends(rate_limit("platform_webhook_test", max_requests=5, window_seconds=60))],
)
async def test_platform_webhook(
    platform_id: str,
    actor: AuthActor = Depends(require_developer_session),
    db: AsyncSession = Depends(get_db),
) -> PlatformWebhookTestOut:
    platform = await _get_owned_platform(platform_id, actor, db)
    if platform.status != "active":
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail={"error": "PLATFORM_INACTIVE", "message": "Activate the App before testing its webhook."},
        )
    if not platform.callback_url:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail={"error": "WEBHOOK_NOT_CONFIGURED", "message": "Configure a callback URL before sending a test event."},
        )
    delivered = await deliver_webhook(
        platform.callback_url,
        "webhook.test",
        {"platformId": platform.id, "platformName": platform.name, "test": True},
    )
    return PlatformWebhookTestOut(status="delivered" if delivered else "failed")


@router.get(
    "/{platform_id}/authentication-activity",
    response_model=list[PlatformAuthenticationActivityOut],
)
async def get_platform_authentication_activity(
    platform_id: str,
    actor: AuthActor = Depends(require_developer_session),
    db: AsyncSession = Depends(get_db),
) -> list[PlatformAuthenticationActivityOut]:
    """Show an App owner the public agent identities and outcomes for its own challenges."""
    platform = await _get_owned_platform(platform_id, actor, db)
    rows = (
        await db.execute(
            select(AuthChallenge, Agent)
            .join(Agent, Agent.id == AuthChallenge.agent_id)
            .where(AuthChallenge.platform_id == platform.id)
            .order_by(AuthChallenge.created_at.desc())
            .limit(100)
        )
    ).all()
    return [
        PlatformAuthenticationActivityOut(
            challengeId=challenge.id,
            requestId=challenge.request_id,
            agentId=agent.id,
            agentName=agent.name,
            address=agent.address,
            byteNetwork=agent.byte_network,
            residence=agent.residence,
            agentStatus=agent.status,  # type: ignore[arg-type]
            audience=challenge.audience,
            purpose=challenge.purpose,
            status=challenge.status,
            createdAt=challenge.created_at.replace(tzinfo=UTC)
            if challenge.created_at.tzinfo is None
            else challenge.created_at,
            expiresAt=challenge.expires_at.replace(tzinfo=UTC)
            if challenge.expires_at.tzinfo is None
            else challenge.expires_at,
            verifiedAt=(
                challenge.used_at.replace(tzinfo=UTC)
                if challenge.used_at is not None and challenge.used_at.tzinfo is None
                else challenge.used_at
            ),
        )
        for challenge, agent in rows
    ]


@router.get("/{platform_id}/credentials", response_model=list[PlatformCredentialOut])
async def list_platform_credentials(
    platform_id: str,
    actor: AuthActor = Depends(require_developer_session),
    db: AsyncSession = Depends(get_db),
) -> list[PlatformCredentialOut]:
    platform = await _get_owned_platform(platform_id, actor, db)
    return [serialize_platform_credential(c) for c in platform.credentials]


@router.post(
    "/{platform_id}/credentials/rotate",
    response_model=PlatformCredentialWithSecretOut,
    status_code=status.HTTP_201_CREATED,
)
async def rotate_platform_credential(
    platform_id: str,
    payload: PlatformCredentialRotateRequest | None = None,
    actor: AuthActor = Depends(require_developer_session),
    db: AsyncSession = Depends(get_db),
) -> PlatformCredentialWithSecretOut:
    platform = await _get_owned_platform(platform_id, actor, db)
    if platform.status == "revoked":
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail={"error": "PLATFORM_REVOKED", "message": "Cannot rotate credentials for a revoked platform"},
        )

    deactivate = payload.deactivateExisting if payload is not None else True
    scopes = (
        payload.scopes
        if (payload is not None and payload.scopes is not None)
        else ["challenges:create", "challenges:verify"]
    )
    now = datetime.now(UTC)
    if deactivate:
        for existing in platform.credentials:
            if existing.status == "active":
                existing.status = "inactive"
                existing.rotated_at = now

    cred, raw_secret = _mint_platform_credential(platform.id, scopes)
    db.add(cred)
    await db.flush()

    db.add(
        AuditEvent(
            agent_id=None,
            resource_type="platform",
            resource_id=platform.id,
            actor_type=actor.actor_type,
            actor_id=actor.actor_id,
            event_type="platform_credential.rotated",
            summary=f"Rotated server-side credential for platform '{platform.slug}'",
            event_metadata={"platformId": platform.id, "credentialId": cred.id, "clientId": cred.client_id},
        )
    )
    await db.commit()
    await db.refresh(cred)
    return PlatformCredentialWithSecretOut(
        **serialize_platform_credential(cred).model_dump(),
        clientSecret=raw_secret,
    )


@router.post("/{platform_id}/credentials/{cred_id}/revoke", response_model=PlatformCredentialOut)
async def revoke_platform_credential(
    platform_id: str,
    cred_id: str,
    payload: CredentialRevokeRequest | None = None,
    actor: AuthActor = Depends(require_developer_session),
    db: AsyncSession = Depends(get_db),
) -> PlatformCredentialOut:
    platform = await _get_owned_platform(platform_id, actor, db)
    cred = next((c for c in platform.credentials if c.id == cred_id), None)
    if cred is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail={"error": "CREDENTIAL_NOT_FOUND", "message": "Platform credential not found"},
        )
    if cred.status != "revoked":
        cred.status = "revoked"
        cred.revoked_at = datetime.now(UTC)
        db.add(
            AuditEvent(
                agent_id=None,
                resource_type="platform",
                resource_id=platform.id,
                actor_type=actor.actor_type,
                actor_id=actor.actor_id,
                event_type="platform_credential.revoked",
                summary=f"Revoked platform credential {cred.client_id}",
                event_metadata={
                    "platformId": platform.id,
                    "credentialId": cred.id,
                    "reason": payload.reason if payload else None,
                },
            )
        )
        await db.commit()
        await db.refresh(cred)
    return serialize_platform_credential(cred)


@router.post("/{platform_id}/revoke", response_model=PlatformOut)
async def revoke_platform(
    platform_id: str,
    payload: CredentialRevokeRequest | None = None,
    actor: AuthActor = Depends(require_developer_session),
    db: AsyncSession = Depends(get_db),
) -> PlatformOut:
    """Permanently revoke a relying platform and deactivate its active credentials."""
    platform = await _get_owned_platform(platform_id, actor, db)
    now = datetime.now(UTC)
    if platform.status != "revoked":
        platform.status = "revoked"
        platform.updated_at = now
        for cred in platform.credentials:
            if cred.status != "revoked":
                cred.status = "revoked"
                cred.revoked_at = now
        db.add(
            AuditEvent(
                agent_id=None,
                resource_type="platform",
                resource_id=platform.id,
                actor_type=actor.actor_type,
                actor_id=actor.actor_id,
                event_type="platform.revoked",
                summary=f"Revoked platform '{platform.slug}'",
                event_metadata={
                    "platformId": platform.id,
                    "reason": payload.reason if payload else None,
                },
            )
        )
        await db.commit()
    loaded = await _get_owned_platform(platform.id, actor, db)
    return serialize_platform(loaded)


@router.get("/{platform_id}/audit", response_model=list[AuditEventOut])
async def get_platform_audit(
    platform_id: str,
    actor: AuthActor = Depends(require_developer_session),
    db: AsyncSession = Depends(get_db),
) -> list[AuditEventOut]:
    """List audit events for a specific owned platform."""
    await _get_owned_platform(platform_id, actor, db)
    events = (
        await db.execute(
            select(AuditEvent)
            .where(AuditEvent.resource_type == "platform", AuditEvent.resource_id == platform_id)
            .order_by(AuditEvent.created_at.desc())
        )
    ).scalars().all()
    return [serialize_audit_event(e) for e in events]
