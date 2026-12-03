from __future__ import annotations

import builtins
from datetime import UTC, datetime

from ..crypto.signing import PrivateKeyInput, coerce_signer
from ..exceptions import ValidationError
from ..transport.http import AsyncTransport, SyncTransport
from .models import AgentInboxRequest


def _agent_inbox_headers(agent_id: str, private_key: PrivateKeyInput) -> dict[str, str]:
    if not agent_id.strip():
        raise ValidationError("agent_id is required to read an agent Inbox", code="MISSING_AGENT_ID")
    timestamp = int(datetime.now(UTC).timestamp())
    canonical = f"descript-inbox-v1:{agent_id}:{timestamp}"
    signature = coerce_signer(private_key).sign(canonical, encoding="base64")
    return {
        "X-Descript-Agent-Id": agent_id,
        "X-Descript-Timestamp": str(timestamp),
        "X-Descript-Signature": signature,
    }


class SyncInboxResource:
    """Synchronous programmatic agent Inbox client (``/api/v1/agents/{agent_id}/inbox``)."""

    def __init__(self, transport: SyncTransport) -> None:
        self._t = transport

    def list(
        self,
        agent_id: str,
        private_key: PrivateKeyInput,
        *,
        status: str = "pending",
        message_type: str = "auth_challenge",
        app_id: str | None = None,
    ) -> builtins.list[AgentInboxRequest]:
        """List programmatic Inbox authentication requests bound to ``agent_id``."""
        rows = self._t.request(
            "GET",
            f"/agents/{agent_id}/inbox",
            params={"status": status, "messageType": message_type, **({"platformId": app_id} if app_id else {})},
            headers=_agent_inbox_headers(agent_id, private_key),
        )
        return [AgentInboxRequest.model_validate(row) for row in rows]

    def list_auth_requests(
        self,
        agent_id: str,
        private_key: PrivateKeyInput,
        *,
        status: str = "pending",
        app_id: str | None = None,
    ) -> builtins.list[AgentInboxRequest]:
        """Alias for ``list(...)`` filtering on ``auth_challenge`` Inbox deliveries."""
        return self.list(agent_id, private_key, status=status, message_type="auth_challenge", app_id=app_id)

    def get(
        self,
        agent_id: str,
        message_id: str,
        private_key: PrivateKeyInput,
    ) -> AgentInboxRequest:
        """Retrieve a single Inbox item belonging to ``agent_id``."""
        data = self._t.request(
            "GET",
            f"/agents/{agent_id}/inbox/{message_id}",
            headers=_agent_inbox_headers(agent_id, private_key),
        )
        return AgentInboxRequest.model_validate(data)


class AsyncInboxResource:
    """Asynchronous programmatic agent Inbox client (``/api/v1/agents/{agent_id}/inbox``)."""

    def __init__(self, transport: AsyncTransport) -> None:
        self._t = transport

    async def list(
        self,
        agent_id: str,
        private_key: PrivateKeyInput,
        *,
        status: str = "pending",
        message_type: str = "auth_challenge",
        app_id: str | None = None,
    ) -> builtins.list[AgentInboxRequest]:
        """List programmatic Inbox authentication requests bound to ``agent_id``."""
        rows = await self._t.request(
            "GET",
            f"/agents/{agent_id}/inbox",
            params={"status": status, "messageType": message_type, **({"platformId": app_id} if app_id else {})},
            headers=_agent_inbox_headers(agent_id, private_key),
        )
        return [AgentInboxRequest.model_validate(row) for row in rows]

    async def list_auth_requests(
        self,
        agent_id: str,
        private_key: PrivateKeyInput,
        *,
        status: str = "pending",
        app_id: str | None = None,
    ) -> builtins.list[AgentInboxRequest]:
        """Alias for ``list(...)`` filtering on ``auth_challenge`` Inbox deliveries."""
        return await self.list(agent_id, private_key, status=status, message_type="auth_challenge", app_id=app_id)

    async def get(
        self,
        agent_id: str,
        message_id: str,
        private_key: PrivateKeyInput,
    ) -> AgentInboxRequest:
        """Retrieve a single Inbox item belonging to ``agent_id``."""
        data = await self._t.request(
            "GET",
            f"/agents/{agent_id}/inbox/{message_id}",
            headers=_agent_inbox_headers(agent_id, private_key),
        )
        return AgentInboxRequest.model_validate(data)
