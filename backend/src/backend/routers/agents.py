from __future__ import annotations

from datetime import UTC, datetime
from typing import Any

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from ..auth import AuthActor, require_api_key_scope, require_api_key_scope_if_present
from ..crypto import (
    CryptoValidationError,
    generate_ed25519_keypair_dict,
    parse_ed25519_public_key,
    public_key_fingerprint,
    public_key_to_base64,
    public_key_to_pem,
    verify_bytecript_signature,
)
from ..database import get_db
from ..models import Agent, AuditEvent, ByteNetwork, Credential, ResidenceReservation
from ..schemas import (
    AgentBulkCreateRequest,
    AgentCreateRequest,
    AgentServerProvisionRequest,
    AgentOut,
    AgentStatusUpdateRequest,
    AgentUpdateRequest,
    AuditEventOut,
    BytecriptOut,
    BytecriptVerifyRequest,
    BytecriptVerifyResultOut,
    CredentialCreateRequest,
    CredentialOut,
    CredentialRevokeRequest,
    CredentialStandaloneCreateRequest,
    CredentialUpdateRequest,
    IssuerInfoOut,
    ProvisionedAgentOut,
    PublicAgentOut,
)
from ..services.bytecript import (
    build_bytecript,
    get_issuer_info,
    serialize_agent,
    serialize_audit_event,
    serialize_credential,
    serialize_public_agent,
)
from ..services.residences import (
    format_agent_address,
    normalize_residence_or_400,
    parse_agent_address,
)

router = APIRouter(tags=["Agents & Credentials"])


async def _get_owned_agent(
    agent_id: str,
    actor: AuthActor,
    db: AsyncSession,
    *,
    with_relations: bool = True,
) -> Agent:
    stmt = select(Agent).where(Agent.id == agent_id, Agent.owner_id == actor.user.id)
    if with_relations:
        stmt = stmt.options(selectinload(Agent.credentials)).execution_options(populate_existing=True)
    agent = (await db.execute(stmt)).scalar_one_or_none()
    if agent is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail={"error": "AGENT_NOT_FOUND", "message": f"Agent '{agent_id}' not found"},
        )
    return agent


def _parse_key_or_400(public_key_input: str) -> tuple[str, str, str]:
    try:
        raw_bytes = parse_ed25519_public_key(public_key_input)
    except CryptoValidationError as exc:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail={
                "error": "INVALID_PUBLIC_KEY",
                "message": str(exc),
                "details": {
                    "field": "publicKey",
                    "expected": "base64, PEM, or OpenSSH Ed25519 public key",
                },
            },
        ) from exc
    return (
        public_key_to_base64(raw_bytes),
        public_key_to_pem(raw_bytes),
        public_key_fingerprint(raw_bytes),
    )


def _record_audit(
    db: AsyncSession,
    *,
    agent_id: str,
    actor: AuthActor,
    event_type: str,
    summary: str,
    metadata: dict[str, Any] | None = None,
) -> None:
    db.add(
        AuditEvent(
            agent_id=agent_id,
            actor_type=actor.actor_type,
            actor_id=actor.actor_id,
            event_type=event_type,
            summary=summary,
            event_metadata=metadata or {},
        )
    )


async def _apply_status_change(
    agent: Agent,
    new_status: str,
    reason: str | None,
    actor: AuthActor,
    db: AsyncSession,
) -> None:
    if agent.status == "revoked" and new_status != "revoked":
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail={
                "error": "AGENT_REVOKED",
                "message": "A permanently revoked agent identity cannot be reactivated",
            },
        )
    if agent.status == new_status:
        return
    old_status = agent.status
    agent.status = new_status
    agent.bytecript_version += 1
    agent.updated_at = datetime.now(UTC)
    _record_audit(
        db,
        agent_id=agent.id,
        actor=actor,
        event_type=f"agent.{new_status}",
        summary=f"Identity status changed from {old_status} to {new_status}"
        + (f" ({reason})" if reason else ""),
        metadata={"previousStatus": old_status, "newStatus": new_status, "reason": reason},
    )


@router.get("/agents", response_model=list[AgentOut])
async def list_agents(
    status_filter: str | None = Query(default=None, alias="status"),
    network: str | None = Query(default=None, alias="byteNetwork"),
    search: str | None = Query(default=None),
    actor: AuthActor = Depends(require_api_key_scope("agents:read")),
    db: AsyncSession = Depends(get_db),
) -> list[AgentOut]:
    stmt = (
        select(Agent)
        .where(Agent.owner_id == actor.user.id)
        .options(selectinload(Agent.credentials))
        .order_by(Agent.created_at.desc())
    )
    if status_filter:
        stmt = stmt.where(Agent.status == status_filter)
    if network:
        stmt = stmt.where(Agent.byte_network == network)
    if search:
        pattern = f"%{search.strip()}%"
        stmt = stmt.where(Agent.name.ilike(pattern) | Agent.id.ilike(pattern))

    agents = (await db.execute(stmt)).scalars().all()
    return [serialize_agent(a, owner=actor.user) for a in agents]


@router.get("/agents/resolve", response_model=PublicAgentOut)
async def resolve_agent_by_address(
    address: str = Query(..., min_length=5, max_length=192),
    db: AsyncSession = Depends(get_db),
) -> PublicAgentOut:
    """Minimal public lookup resolving a canonical agent address (no controller secrets)."""
    norm_res, domain = parse_agent_address(address)
    canonical = f"{norm_res}@{domain}"
    stmt = (
        select(Agent)
        .where(Agent.address == canonical)
        .options(selectinload(Agent.credentials), selectinload(Agent.owner))
    )
    agent = (await db.execute(stmt)).scalar_one_or_none()
    if agent is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail={"error": "AGENT_NOT_FOUND", "message": f"No agent registered at '{canonical}'"},
        )
    return serialize_public_agent(agent, owner=agent.owner)


async def _create_agent_with_residence(
    *,
    payload: AgentCreateRequest | AgentServerProvisionRequest,
    network: ByteNetwork,
    actor: AuthActor,
    db: AsyncSession,
    is_bulk: bool = False,
) -> Agent:
    dup = (
        await db.execute(
            select(Agent).where(Agent.owner_id == actor.user.id, Agent.name == payload.name)
        )
    ).scalar_one_or_none()
    if dup is not None:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail={
                "error": "DUPLICATE_AGENT_NAME",
                "message": f"An agent named '{payload.name}' already exists in your workspace",
            },
        )

    parsed_key = _parse_key_or_400(payload.publicKey) if payload.publicKey else None

    norm_res = normalize_residence_or_400(payload.residence)
    existing_res = (
        await db.execute(
            select(ResidenceReservation).where(
                ResidenceReservation.network_slug == network.slug,
                ResidenceReservation.normalized_residence == norm_res,
            )
        )
    ).scalar_one_or_none()
    if existing_res is not None:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail={
                "error": "RESIDENCE_UNAVAILABLE",
                "message": f"Residence '{norm_res}' is permanently reserved in Network '{network.slug}'",
            },
        )
    derived_address = format_agent_address(norm_res, network.residence_domain)

    agent = Agent(
        owner_id=actor.user.id,
        name=payload.name,
        description=payload.description.strip() if payload.description else None,
        byte_network=network.slug,
        residence=norm_res,
        address=derived_address,
        status="active" if parsed_key is not None else "pending",
        agent_type=payload.agentType,
        framework=payload.framework,
        capabilities=payload.capabilities,
        public_metadata=payload.publicMetadata,
        bytecript_version=1,
    )
    db.add(agent)
    await db.flush()

    reservation = ResidenceReservation(
        network_slug=network.slug,
        normalized_residence=norm_res,
        display_residence=payload.residence.strip(),
        agent_id=agent.id,
        status="reserved",
    )
    db.add(reservation)
    try:
        await db.flush()
    except IntegrityError as exc:
        await db.rollback()
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail={
                "error": "RESIDENCE_UNAVAILABLE",
                "message": f"Residence '{norm_res}' is already reserved in Network '{network.slug}'",
            },
        ) from exc

    db.add(
        AuditEvent(
            agent_id=agent.id,
            resource_type="residence",
            resource_id=reservation.id,
            actor_type=actor.actor_type,
            actor_id=actor.actor_id,
            event_type="residence.reserved",
            summary=f"Permanently reserved '{derived_address}' in '{network.slug}'",
            event_metadata={"network": network.slug, "residence": norm_res, "address": derived_address},
        )
    )

    if parsed_key is not None:
        pub_b64, pub_pem, fingerprint = parsed_key
        cred = Credential(
            agent_id=agent.id,
            algorithm=payload.algorithm,
            public_key=pub_b64,
            public_key_pem=pub_pem,
            fingerprint=fingerprint,
            label=payload.credentialLabel or "Primary Key",
            status="active",
        )
        db.add(cred)
        await db.flush()

    _record_audit(
        db,
        agent_id=agent.id,
        actor=actor,
        event_type="agent.registered",
        summary=f"Registered agent '{agent.name}' in {network.slug} ({derived_address or network.residence_domain})",
        metadata={
            "byteNetwork": network.slug,
            "residence": norm_res,
            "address": derived_address,
            "bulk": is_bulk,
        },
    )
    if parsed_key is not None:
        _record_audit(
            db,
            agent_id=agent.id,
            actor=actor,
            event_type="credential.added",
            summary=f"Bound initial {cred.algorithm} credential ({fingerprint[:16]}...)",
            metadata={"credentialId": cred.id, "fingerprint": fingerprint, "algorithm": cred.algorithm},
        )
    return agent


@router.post("/agents", response_model=AgentOut, status_code=status.HTTP_201_CREATED)
async def create_agent(
    payload: AgentCreateRequest,
    actor: AuthActor = Depends(require_api_key_scope("agents:write")),
    db: AsyncSession = Depends(get_db),
) -> AgentOut:
    network = (
        await db.execute(select(ByteNetwork).where(ByteNetwork.slug == payload.byteNetwork))
    ).scalar_one_or_none()
    if network is None:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail={
                "error": "INVALID_NETWORK",
                "message": f"Byte Network '{payload.byteNetwork}' was not found",
            },
        )

    agent = await _create_agent_with_residence(payload=payload, network=network, actor=actor, db=db)
    await db.commit()
    loaded = await _get_owned_agent(agent.id, actor, db)
    return serialize_agent(loaded, owner=actor.user)


@router.post("/agents/register", response_model=ProvisionedAgentOut, status_code=status.HTTP_201_CREATED)
async def register_agent_with_generated_key(
    payload: AgentServerProvisionRequest,
    actor: AuthActor = Depends(require_api_key_scope("agents:write")),
    db: AsyncSession = Depends(get_db),
) -> ProvisionedAgentOut:
    """Create the permanent identity first, then generate and bind its key atomically."""
    if payload.publicKey is not None:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="Omit publicKey; this endpoint provisions a new key after creating the identity.",
        )
    network = (
        await db.execute(select(ByteNetwork).where(ByteNetwork.slug == payload.byteNetwork))
    ).scalar_one_or_none()
    if network is None:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail={"error": "INVALID_NETWORK", "message": f"Byte Network '{payload.byteNetwork}' was not found"},
        )

    created_agent = await _create_agent_with_residence(payload=payload, network=network, actor=actor, db=db)
    agent = await _get_owned_agent(created_agent.id, actor, db)
    keypair = generate_ed25519_keypair_dict()
    await _add_credential_for_agent(
        agent,
        CredentialCreateRequest(publicKey=keypair["publicKey"], label=payload.credentialLabel or "Primary Key"),
        actor,
        db,
    )
    loaded = await _get_owned_agent(agent.id, actor, db)
    return ProvisionedAgentOut(
        agent=serialize_agent(loaded, owner=actor.user),
        privateKeyBase64=keypair["privateKeyBase64"],
        privateKeyPem=keypair["privateKeyPem"],
    )


@router.post("/agents/bulk", response_model=list[AgentOut], status_code=status.HTTP_201_CREATED)
async def bulk_create_agents(
    payload: AgentBulkCreateRequest,
    actor: AuthActor = Depends(require_api_key_scope("agents:write")),
    db: AsyncSession = Depends(get_db),
) -> list[AgentOut]:
    networks = {
        n.slug: n for n in (await db.execute(select(ByteNetwork))).scalars().all()
    }
    created_ids: list[str] = []

    for item in payload.agents:
        single = AgentCreateRequest(
            name=item.name,
            description=item.description,
            byteNetwork=item.byteNetwork,
            residence=item.residence,
            publicKey=item.publicKey,
            agentType=item.agentType,
            framework=item.framework,
            capabilities=item.capabilities,
        )
        network = networks.get(single.byteNetwork)
        if network is None:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail={"error": "INVALID_NETWORK", "message": f"Byte Network '{single.byteNetwork}' not found"},
            )
        agent = await _create_agent_with_residence(
            payload=single, network=network, actor=actor, db=db, is_bulk=True
        )
        created_ids.append(agent.id)

    await db.commit()
    results = []
    for aid in created_ids:
        loaded = await _get_owned_agent(aid, actor, db)
        results.append(serialize_agent(loaded, owner=actor.user))
    return results


@router.get("/agents/{agent_id}", response_model=AgentOut)
async def get_agent(
    agent_id: str,
    actor: AuthActor = Depends(require_api_key_scope("agents:read")),
    db: AsyncSession = Depends(get_db),
) -> AgentOut:
    agent = await _get_owned_agent(agent_id, actor, db)
    return serialize_agent(agent, owner=actor.user)


@router.patch("/agents/{agent_id}", response_model=AgentOut)
async def update_agent(
    agent_id: str,
    payload: AgentUpdateRequest,
    actor: AuthActor = Depends(require_api_key_scope("agents:write")),
    db: AsyncSession = Depends(get_db),
) -> AgentOut:
    if payload.residence is not None or payload.byteNetwork is not None or payload.address is not None:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail={
                "error": "IMMUTABLE_IDENTITY_FIELD",
                "message": "Agent residence, byteNetwork, and address are permanent and cannot be modified",
            },
        )
    agent = await _get_owned_agent(agent_id, actor, db)
    metadata_changed = False

    if payload.name is not None and payload.name != agent.name:
        dup = (
            await db.execute(
                select(Agent).where(
                    Agent.owner_id == actor.user.id,
                    Agent.name == payload.name,
                    Agent.id != agent.id,
                )
            )
        ).scalar_one_or_none()
        if dup is not None:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail={"error": "DUPLICATE_AGENT_NAME", "message": f"Agent '{payload.name}' already exists"},
            )
        agent.name = payload.name
        metadata_changed = True

    if payload.description is not None:
        agent.description = payload.description.strip() or None
        metadata_changed = True
    if payload.agentType is not None:
        agent.agent_type = payload.agentType
        metadata_changed = True
    if payload.framework is not None:
        agent.framework = payload.framework
        metadata_changed = True
    if payload.capabilities is not None:
        agent.capabilities = payload.capabilities
        metadata_changed = True
    if payload.publicMetadata is not None:
        agent.public_metadata = payload.publicMetadata
        metadata_changed = True

    if metadata_changed:
        agent.bytecript_version += 1
        agent.updated_at = datetime.now(UTC)
        _record_audit(
            db,
            agent_id=agent.id,
            actor=actor,
            event_type="agent.updated",
            summary=f"Updated metadata for agent '{agent.name}'",
        )

    if payload.status is not None:
        await _apply_status_change(agent, payload.status, payload.reason, actor, db)

    await db.commit()
    loaded = await _get_owned_agent(agent.id, actor, db)
    return serialize_agent(loaded, owner=actor.user)


@router.patch("/agents/{agent_id}/status", response_model=AgentOut)
async def update_agent_status(
    agent_id: str,
    payload: AgentStatusUpdateRequest,
    actor: AuthActor = Depends(require_api_key_scope("agents:write")),
    db: AsyncSession = Depends(get_db),
) -> AgentOut:
    agent = await _get_owned_agent(agent_id, actor, db)
    await _apply_status_change(agent, payload.status, payload.reason, actor, db)
    await db.commit()
    loaded = await _get_owned_agent(agent.id, actor, db)
    return serialize_agent(loaded, owner=actor.user)


@router.post("/agents/{agent_id}/suspend", response_model=AgentOut)
async def suspend_agent(
    agent_id: str,
    payload: AgentStatusUpdateRequest | None = None,
    actor: AuthActor = Depends(require_api_key_scope("agents:write")),
    db: AsyncSession = Depends(get_db),
) -> AgentOut:
    agent = await _get_owned_agent(agent_id, actor, db)
    await _apply_status_change(agent, "suspended", payload.reason if payload else None, actor, db)
    await db.commit()
    loaded = await _get_owned_agent(agent.id, actor, db)
    return serialize_agent(loaded, owner=actor.user)


@router.post("/agents/{agent_id}/revoke", response_model=AgentOut)
async def revoke_agent(
    agent_id: str,
    payload: AgentStatusUpdateRequest | None = None,
    actor: AuthActor = Depends(require_api_key_scope("agents:write")),
    db: AsyncSession = Depends(get_db),
) -> AgentOut:
    agent = await _get_owned_agent(agent_id, actor, db)
    await _apply_status_change(agent, "revoked", payload.reason if payload else None, actor, db)
    await db.commit()
    loaded = await _get_owned_agent(agent.id, actor, db)
    return serialize_agent(loaded, owner=actor.user)


@router.delete("/agents/{agent_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_agent(
    agent_id: str,
    actor: AuthActor = Depends(require_api_key_scope("agents:write")),
    db: AsyncSession = Depends(get_db),
) -> None:
    agent = await _get_owned_agent(agent_id, actor, db, with_relations=False)
    reservations = (
        await db.execute(select(ResidenceReservation).where(ResidenceReservation.agent_id == agent.id))
    ).scalars().all()
    for res in reservations:
        res.status = "tombstoned"
        db.add(
            AuditEvent(
                agent_id=None,
                resource_type="residence",
                resource_id=res.id,
                actor_type=actor.actor_type,
                actor_id=actor.actor_id,
                event_type="residence.tombstoned",
                summary=f"Tombstoned permanent residence '{res.normalized_residence}' in '{res.network_slug}'",
                event_metadata={"network": res.network_slug, "residence": res.normalized_residence},
            )
        )
    await db.delete(agent)
    await db.commit()


@router.get("/agents/{agent_id}/bytecript", response_model=BytecriptOut)
async def get_agent_bytecript(
    agent_id: str,
    actor: AuthActor = Depends(require_api_key_scope("agents:read")),
    db: AsyncSession = Depends(get_db),
) -> BytecriptOut:
    agent = await _get_owned_agent(agent_id, actor, db)
    return build_bytecript(agent, owner=actor.user)


@router.get("/issuer", response_model=IssuerInfoOut)
async def issuer_info() -> IssuerInfoOut:
    return get_issuer_info()


@router.get("/public/agents/{agent_id}", response_model=PublicAgentOut)
async def get_public_agent(agent_id: str, db: AsyncSession = Depends(get_db)) -> PublicAgentOut:
    stmt = (
        select(Agent)
        .where(Agent.id == agent_id)
        .options(selectinload(Agent.credentials), selectinload(Agent.owner))
    )
    agent = (await db.execute(stmt)).scalar_one_or_none()
    if agent is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail={"error": "AGENT_NOT_FOUND", "message": f"Agent '{agent_id}' not found"},
        )
    return serialize_public_agent(agent, owner=agent.owner)


@router.post("/verify/bytecript", response_model=BytecriptVerifyResultOut)
async def verify_bytecript(
    payload: BytecriptVerifyRequest,
    _scope_check: None = Depends(require_api_key_scope_if_present("verify")),
    db: AsyncSession = Depends(get_db),
) -> BytecriptVerifyResultOut:
    now = datetime.now(UTC)
    issuer = get_issuer_info()
    sig_valid = verify_bytecript_signature(payload.bytecript, issuer.publicKey)
    agent_id = payload.bytecript.get("agentId")

    live_status: str | None = None
    reason: str | None = None

    if not sig_valid:
        reason = "Bytecript issuer signature is invalid or tampered"

    if payload.checkLiveStatus and isinstance(agent_id, str) and agent_id:
        stmt = (
            select(Agent)
            .where(Agent.id == agent_id)
            .options(selectinload(Agent.credentials), selectinload(Agent.owner))
        )
        agent = (await db.execute(stmt)).scalar_one_or_none()
        if agent is None:
            live_status = "unknown"
            if sig_valid:
                reason = "Signature valid, but agent ID was not found in directory"
            return BytecriptVerifyResultOut(
                verified=False,
                signatureValid=sig_valid,
                liveStatus=live_status,
                agentId=agent_id,
                reason=reason,
                verifiedAt=now,
            )
        live_status = agent.status
        if agent.status != "active":
            return BytecriptVerifyResultOut(
                verified=False,
                signatureValid=sig_valid,
                liveStatus=live_status,
                agentId=agent_id,
                reason=f"Agent live status is '{agent.status}'",
                verifiedAt=now,
            )

    return BytecriptVerifyResultOut(
        verified=sig_valid,
        signatureValid=sig_valid,
        liveStatus=live_status,
        agentId=agent_id if isinstance(agent_id, str) else None,
        reason=reason,
        verifiedAt=now,
    )


@router.get("/agents/{agent_id}/audit", response_model=list[AuditEventOut])
async def get_agent_audit(
    agent_id: str,
    actor: AuthActor = Depends(require_api_key_scope("agents:read")),
    db: AsyncSession = Depends(get_db),
) -> list[AuditEventOut]:
    await _get_owned_agent(agent_id, actor, db, with_relations=False)
    events = (
        await db.execute(
            select(AuditEvent)
            .where(AuditEvent.agent_id == agent_id)
            .order_by(AuditEvent.created_at.desc())
        )
    ).scalars().all()
    return [serialize_audit_event(e) for e in events]


@router.get("/agents/{agent_id}/credentials", response_model=list[CredentialOut])
async def list_credentials(
    agent_id: str,
    actor: AuthActor = Depends(require_api_key_scope("agents:read")),
    db: AsyncSession = Depends(get_db),
) -> list[CredentialOut]:
    agent = await _get_owned_agent(agent_id, actor, db)
    return [serialize_credential(c) for c in agent.credentials]


async def _add_credential_for_agent(
    agent: Agent,
    payload: CredentialCreateRequest,
    actor: AuthActor,
    db: AsyncSession,
) -> CredentialOut:
    if agent.status == "revoked":
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail={"error": "AGENT_REVOKED", "message": "Cannot add credentials to a revoked agent"},
        )

    pub_b64, pub_pem, fingerprint = _parse_key_or_400(payload.publicKey)

    existing_same = [c for c in agent.credentials if c.fingerprint == fingerprint and c.status != "revoked"]
    if existing_same:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail={"error": "DUPLICATE_CREDENTIAL", "message": "This public key is already bound to the agent"},
        )

    rotated_ids: list[str] = []
    if payload.deactivateExisting:
        for existing in agent.credentials:
            if existing.status == "active":
                existing.status = "inactive"
                rotated_ids.append(existing.id)

    cred = Credential(
        agent_id=agent.id,
        algorithm=payload.algorithm,
        public_key=pub_b64,
        public_key_pem=pub_pem,
        fingerprint=fingerprint,
        label=payload.label or ("Rotated Key" if payload.deactivateExisting else "Additional Key"),
        status="active",
        expires_at=payload.expiresAt,
    )
    db.add(cred)
    await db.flush()

    if agent.status == "pending":
        agent.status = "active"

    agent.bytecript_version += 1
    agent.updated_at = datetime.now(UTC)

    event_type = "credential.rotated" if payload.deactivateExisting else "credential.added"
    summary = (
        f"Rotated credential to {fingerprint[:16]}... (deactivated {len(rotated_ids)} prior active key(s))"
        if payload.deactivateExisting
        else f"Added {cred.algorithm} credential ({fingerprint[:16]}...)"
    )
    _record_audit(
        db,
        agent_id=agent.id,
        actor=actor,
        event_type=event_type,
        summary=summary,
        metadata={"credentialId": cred.id, "fingerprint": fingerprint, "deactivatedIds": rotated_ids},
    )

    await db.commit()
    await db.refresh(cred)
    return serialize_credential(cred)


@router.post("/agents/{agent_id}/credentials", response_model=CredentialOut, status_code=status.HTTP_201_CREATED)
async def add_credential(
    agent_id: str,
    payload: CredentialCreateRequest,
    actor: AuthActor = Depends(require_api_key_scope("agents:write")),
    db: AsyncSession = Depends(get_db),
) -> CredentialOut:
    agent = await _get_owned_agent(agent_id, actor, db)
    return await _add_credential_for_agent(agent, payload, actor, db)


@router.post("/credentials", response_model=CredentialOut, status_code=status.HTTP_201_CREATED)
async def add_credential_standalone(
    payload: CredentialStandaloneCreateRequest,
    actor: AuthActor = Depends(require_api_key_scope("agents:write")),
    db: AsyncSession = Depends(get_db),
) -> CredentialOut:
    agent = await _get_owned_agent(payload.agentId, actor, db)
    return await _add_credential_for_agent(agent, payload, actor, db)


@router.patch("/agents/{agent_id}/credentials/{cred_id}", response_model=CredentialOut)
async def update_credential(
    agent_id: str,
    cred_id: str,
    payload: CredentialUpdateRequest,
    actor: AuthActor = Depends(require_api_key_scope("agents:write")),
    db: AsyncSession = Depends(get_db),
) -> CredentialOut:
    agent = await _get_owned_agent(agent_id, actor, db)
    cred = next((c for c in agent.credentials if c.id == cred_id), None)
    if cred is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail={"error": "CREDENTIAL_NOT_FOUND", "message": "Credential not found"},
        )
    if cred.status == "revoked":
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail={"error": "CREDENTIAL_REVOKED", "message": "Revoked credentials cannot be modified"},
        )

    old_status = cred.status
    cred.status = payload.status
    if payload.label is not None:
        cred.label = payload.label

    if old_status != payload.status:
        agent.bytecript_version += 1
        agent.updated_at = datetime.now(UTC)
        _record_audit(
            db,
            agent_id=agent.id,
            actor=actor,
            event_type="credential.deactivated" if payload.status == "inactive" else "credential.reactivated",
            summary=f"Credential {cred.fingerprint[:16]}... marked {payload.status}",
            metadata={"credentialId": cred.id, "previousStatus": old_status, "newStatus": payload.status},
        )

    await db.commit()
    await db.refresh(cred)
    return serialize_credential(cred)


async def _revoke_credential_record(
    agent: Agent,
    cred: Credential,
    reason: str | None,
    actor: AuthActor,
    db: AsyncSession,
) -> CredentialOut:
    if cred.status != "revoked":
        cred.status = "revoked"
        cred.revoked_at = datetime.now(UTC)
        cred.revocation_reason = reason
        agent.bytecript_version += 1
        agent.updated_at = datetime.now(UTC)
        _record_audit(
            db,
            agent_id=agent.id,
            actor=actor,
            event_type="credential.revoked",
            summary=f"Revoked credential {cred.fingerprint[:16]}..."
            + (f" ({reason})" if reason else ""),
            metadata={"credentialId": cred.id, "fingerprint": cred.fingerprint, "reason": reason},
        )
        await db.commit()
        await db.refresh(cred)
    return serialize_credential(cred)


@router.delete("/agents/{agent_id}/credentials/{cred_id}", response_model=CredentialOut)
async def revoke_credential_delete(
    agent_id: str,
    cred_id: str,
    actor: AuthActor = Depends(require_api_key_scope("agents:write")),
    db: AsyncSession = Depends(get_db),
) -> CredentialOut:
    agent = await _get_owned_agent(agent_id, actor, db)
    cred = next((c for c in agent.credentials if c.id == cred_id), None)
    if cred is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail={"error": "CREDENTIAL_NOT_FOUND", "message": "Credential not found"},
        )
    return await _revoke_credential_record(agent, cred, "Revoked by controller", actor, db)


@router.post("/agents/{agent_id}/credentials/{cred_id}/revoke", response_model=CredentialOut)
async def revoke_agent_credential(
    agent_id: str,
    cred_id: str,
    payload: CredentialRevokeRequest | None = None,
    actor: AuthActor = Depends(require_api_key_scope("agents:write")),
    db: AsyncSession = Depends(get_db),
) -> CredentialOut:
    agent = await _get_owned_agent(agent_id, actor, db)
    cred = next((c for c in agent.credentials if c.id == cred_id), None)
    if cred is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail={"error": "CREDENTIAL_NOT_FOUND", "message": "Credential not found"},
        )
    reason = payload.reason if payload else None
    return await _revoke_credential_record(agent, cred, reason, actor, db)


@router.post("/credentials/{cred_id}/revoke", response_model=CredentialOut)
async def revoke_credential_by_id(
    cred_id: str,
    payload: CredentialRevokeRequest | None = None,
    actor: AuthActor = Depends(require_api_key_scope("agents:write")),
    db: AsyncSession = Depends(get_db),
) -> CredentialOut:
    cred = (
        await db.execute(
            select(Credential)
            .join(Agent, Credential.agent_id == Agent.id)
            .where(Credential.id == cred_id, Agent.owner_id == actor.user.id)
        )
    ).scalar_one_or_none()
    if cred is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail={"error": "CREDENTIAL_NOT_FOUND", "message": "Credential not found"},
        )
    agent = await _get_owned_agent(cred.agent_id, actor, db)
    reason = payload.reason if payload else None
    return await _revoke_credential_record(agent, cred, reason, actor, db)
