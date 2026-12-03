from __future__ import annotations

from datetime import UTC, datetime

from fastapi import APIRouter, Depends, Header, HTTPException, Query, Security, status
from fastapi.security import HTTPAuthorizationCredentials
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from ..auth import api_key_header, bearer_scheme, require_developer_session, verify_agent_inbox_access
from ..database import get_db
from ..models import Agent, InboxMessage, Platform
from ..rate_limit import rate_limit
from ..schemas import DashboardInboxItemOut, InboxItemOut

router = APIRouter(tags=["Programmatic Agent Inbox"])


def _as_utc(dt: datetime | None) -> datetime | None:
    if dt is None:
        return None
    return dt if dt.tzinfo is not None else dt.replace(tzinfo=UTC)


def _serialize_inbox_item(item: InboxMessage) -> InboxItemOut:
    return InboxItemOut(
        id=item.id,
        agentId=item.agent_id,
        messageType=item.message_type,
        challengeId=item.challenge_id,
        platformId=item.platform_id,
        platformName=item.platform_name,
        audience=item.audience,
        payload=item.payload or {},
        status=item.status,
        createdAt=_as_utc(item.created_at) or item.created_at,
        retrievedAt=_as_utc(item.retrieved_at),
        expiresAt=_as_utc(item.expires_at) or item.expires_at,
    )


@router.get(
    "/dashboard/inbox",
    response_model=list[DashboardInboxItemOut],
    dependencies=[Depends(rate_limit("agent_inbox", max_requests=180, window_seconds=60))],
)
async def list_dashboard_inbox(
    agent_ids: list[str] | None = Query(default=None, alias="agentId"),
    app_ids: list[str] | None = Query(default=None, alias="appId"),
    status_filter: str = Query(default="all", alias="status"),
    message_type: str | None = Query(default="auth_challenge", alias="messageType"),
    actor=Depends(require_developer_session),
    db: AsyncSession = Depends(get_db),
) -> list[DashboardInboxItemOut]:
    """Read the signed-in owner's aggregate Inbox without marking messages retrieved."""
    if (agent_ids and len(agent_ids) > 100) or (app_ids and len(app_ids) > 100):
        raise HTTPException(status_code=422, detail="At most 100 Inbox filters may be selected per type.")
    now = datetime.now(UTC)
    stmt = (
        select(InboxMessage, Agent)
        .join(Agent, Agent.id == InboxMessage.agent_id)
        .where(Agent.owner_id == actor.user.id)
        .order_by(InboxMessage.created_at.desc())
        .limit(200)
    )
    if agent_ids:
        stmt = stmt.where(Agent.id.in_(agent_ids))
    if app_ids:
        owned_app_ids = select(Platform.id).where(
            Platform.owner_id == actor.user.id,
            Platform.id.in_(app_ids),
        )
        stmt = stmt.where(InboxMessage.platform_id.in_(owned_app_ids))
    if status_filter == "pending":
        stmt = stmt.where(InboxMessage.status == "pending", InboxMessage.expires_at > now)
    elif status_filter == "expired":
        stmt = stmt.where(InboxMessage.expires_at <= now)
    elif status_filter not in {"all", ""}:
        stmt = stmt.where(InboxMessage.status == status_filter)
    if message_type:
        stmt = stmt.where(InboxMessage.message_type == message_type)

    rows = (await db.execute(stmt)).all()
    return [
        DashboardInboxItemOut(
            **_serialize_inbox_item(item).model_dump(),
            agentName=agent.name,
            address=agent.address,
        )
        for item, agent in rows
    ]


async def _list_inbox_for_agent(
    agent: Agent,
    *,
    status_filter: str | None,
    message_type: str | None,
    platform_id: str | None,
    db: AsyncSession,
) -> list[InboxItemOut]:
    now = datetime.now(UTC)
    stmt = (
        select(InboxMessage)
        .where(InboxMessage.agent_id == agent.id)
        .order_by(InboxMessage.created_at.desc())
    )
    if status_filter and status_filter != "all":
        stmt = stmt.where(InboxMessage.status == status_filter)
        if status_filter == "pending":
            stmt = stmt.where(InboxMessage.expires_at > now)
    if message_type:
        stmt = stmt.where(InboxMessage.message_type == message_type)
    if platform_id:
        stmt = stmt.where(InboxMessage.platform_id == platform_id)

    items = (await db.execute(stmt)).scalars().all()
    dirty = False
    for item in items:
        if item.retrieved_at is None:
            item.retrieved_at = now
            dirty = True
    if dirty:
        await db.commit()
    return [_serialize_inbox_item(item) for item in items]


@router.get(
    "/agents/{agent_id}/inbox",
    response_model=list[InboxItemOut],
    dependencies=[Depends(rate_limit("agent_inbox", max_requests=180, window_seconds=60))],
)
async def list_agent_inbox(
    status_filter: str | None = Query(default="pending", alias="status"),
    message_type: str | None = Query(default=None, alias="messageType"),
    platform_id: str | None = Query(default=None, alias="platformId"),
    agent: Agent = Depends(verify_agent_inbox_access),
    db: AsyncSession = Depends(get_db),
) -> list[InboxItemOut]:
    """Retrieve programmatic Inbox items strictly bound to the authenticated agent or its owner."""
    return await _list_inbox_for_agent(
        agent, status_filter=status_filter, message_type=message_type, platform_id=platform_id, db=db
    )


@router.get(
    "/agents/{agent_id}/inbox/{message_id}",
    response_model=InboxItemOut,
    dependencies=[Depends(rate_limit("agent_inbox", max_requests=180, window_seconds=60))],
)
async def get_agent_inbox_item(
    message_id: str,
    agent: Agent = Depends(verify_agent_inbox_access),
    db: AsyncSession = Depends(get_db),
) -> InboxItemOut:
    item = (
        await db.execute(
            select(InboxMessage).where(InboxMessage.id == message_id, InboxMessage.agent_id == agent.id)
        )
    ).scalar_one_or_none()
    if item is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail={"error": "INBOX_ITEM_NOT_FOUND", "message": "Inbox message not found"},
        )
    if item.retrieved_at is None:
        item.retrieved_at = datetime.now(UTC)
        await db.commit()
    return _serialize_inbox_item(item)


@router.get(
    "/inbox",
    response_model=list[InboxItemOut],
    dependencies=[Depends(rate_limit("agent_inbox", max_requests=180, window_seconds=60))],
)
async def list_inbox_by_query(
    agent_id: str | None = Query(default=None, alias="agentId"),
    status_filter: str | None = Query(default="pending", alias="status"),
    message_type: str | None = Query(default=None, alias="messageType"),
    platform_id: str | None = Query(default=None, alias="platformId"),
    credentials: HTTPAuthorizationCredentials | None = Security(bearer_scheme),
    x_api_key: str | None = Security(api_key_header),
    x_descript_agent_id: str | None = Header(default=None, alias="X-Descript-Agent-Id"),
    x_descript_timestamp: str | None = Header(default=None, alias="X-Descript-Timestamp"),
    x_descript_signature: str | None = Header(default=None, alias="X-Descript-Signature"),
    db: AsyncSession = Depends(get_db),
) -> list[InboxItemOut]:
    resolved_agent_id = agent_id or x_descript_agent_id
    if not resolved_agent_id:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail={"error": "MISSING_AGENT_ID", "message": "Provide agentId query parameter or X-Descript-Agent-Id header"},
        )
    agent = await verify_agent_inbox_access(
        resolved_agent_id,
        credentials=credentials,
        x_api_key=x_api_key,
        x_descript_agent_id=x_descript_agent_id,
        x_descript_timestamp=x_descript_timestamp,
        x_descript_signature=x_descript_signature,
        db=db,
    )
    return await _list_inbox_for_agent(
        agent, status_filter=status_filter, message_type=message_type, platform_id=platform_id, db=db
    )
