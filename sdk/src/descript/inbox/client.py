from __future__ import annotations

import json
from collections.abc import AsyncIterator
from datetime import UTC, datetime
from typing import Any

from ..crypto.signing import PrivateKeyInput, coerce_signer
from ..exceptions import ValidationError
from ..transport.http import AsyncTransport, SyncTransport, map_http_error
from .models import AgentInboxRequest, InboxMessage, PendingAuthRequest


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
    """Programmatic agent inbox and agent-to-agent signed messaging client."""

    def __init__(self, transport: SyncTransport) -> None:
        self._t = transport

    def list_messages(
        self,
        agent_id: str,
        *,
        box: str = "inbox",
        status: str | None = None,
    ) -> list[InboxMessage]:
        """Retrieve messages for ``agent_id`` via ``GET /api/v1/messages``."""
        params: dict[str, str] = {"agentId": agent_id, "box": box}
        if status:
            params["status"] = status
        rows = self._t.request("GET", "/messages", params=params)
        return [InboxMessage.model_validate(r) for r in rows]

    def list_pending_auth_requests(
        self,
        *,
        agent_id: str | None = None,
        byte_network: str | None = None,
    ) -> list[PendingAuthRequest]:
        """List pending platform authentication requests via ``GET /api/v1/auth/platform/pending``."""
        params: dict[str, str] = {}
        if agent_id:
            params["agent_id"] = agent_id
        if byte_network:
            params["byte_network"] = byte_network
        rows = self._t.request("GET", "/auth/platform/pending", params=params)
        return [PendingAuthRequest.model_validate(r) for r in rows]

    def list_auth_requests(
        self,
        agent_id: str,
        private_key: PrivateKeyInput,
        *,
        status: str = "pending",
    ) -> list[AgentInboxRequest]:
        """Read platform-bound challenges using the agent's own signing credential."""
        rows = self._t.request(
            "GET",
            f"/agents/{agent_id}/inbox",
            params={"status": status, "messageType": "auth_challenge"},
            headers=_agent_inbox_headers(agent_id, private_key),
        )
        return [AgentInboxRequest.model_validate(row) for row in rows]

    def list(
        self,
        *,
        agent_id: str | None = None,
        byte_network: str | None = None,
        status: str | None = None,
        box: str = "inbox",
    ) -> list[InboxMessage] | list[PendingAuthRequest]:
        """List inbox items for an agent.

        When ``status='pending'``, queries ``/api/v1/auth/platform/pending`` for pending auth
        requests. Otherwise queries ``/api/v1/messages`` (requiring ``agent_id``).
        """
        if status == "pending":
            return self.list_pending_auth_requests(agent_id=agent_id, byte_network=byte_network)
        if not agent_id:
            raise ValidationError(
                "agent_id is required when listing agent inbox messages via /api/v1/messages",
                code="MISSING_AGENT_ID",
            )
        return self.list_messages(agent_id, box=box, status=status)

    def send(
        self,
        sender_agent_id: str,
        recipient_agent_id: str,
        content: str,
        private_key: PrivateKeyInput | None = None,
        *,
        keypair: PrivateKeyInput | None = None,
        subject: str | None = None,
        message_type: str = "text",
        metadata: dict[str, Any] | None = None,
    ) -> InboxMessage:
        """Send a cryptographically signed direct message via ``POST /api/v1/messages``."""
        signer_input = private_key if private_key is not None else keypair
        if signer_input is None:
            raise ValidationError("private_key is required to sign outgoing agent messages")
        canonical = f"descript-msg-v1:{sender_agent_id}:{recipient_agent_id}:{content}"
        sig = coerce_signer(signer_input).sign(canonical, encoding="base64")
        data = self._t.request(
            "POST",
            "/messages",
            json={
                "senderAgentId": sender_agent_id,
                "recipientAgentId": recipient_agent_id,
                "messageType": message_type,
                "subject": subject,
                "content": content,
                "metadata": metadata or {},
                "signature": sig,
            },
        )
        return InboxMessage.model_validate(data)

    def mark_read(self, message_id: str) -> InboxMessage:
        """Mark an inbox message as read via ``PATCH /api/v1/messages/{message_id}/read``."""
        data = self._t.request("PATCH", f"/messages/{message_id}/read")
        return InboxMessage.model_validate(data)


class AsyncInboxResource:
    """Asynchronous programmatic agent inbox and signed messaging client."""

    def __init__(self, transport: AsyncTransport) -> None:
        self._t = transport

    async def list_messages(
        self,
        agent_id: str,
        *,
        box: str = "inbox",
        status: str | None = None,
    ) -> list[InboxMessage]:
        params: dict[str, str] = {"agentId": agent_id, "box": box}
        if status:
            params["status"] = status
        rows = await self._t.request("GET", "/messages", params=params)
        return [InboxMessage.model_validate(r) for r in rows]

    async def list_pending_auth_requests(
        self,
        *,
        agent_id: str | None = None,
        byte_network: str | None = None,
    ) -> list[PendingAuthRequest]:
        params: dict[str, str] = {}
        if agent_id:
            params["agent_id"] = agent_id
        if byte_network:
            params["byte_network"] = byte_network
        rows = await self._t.request("GET", "/auth/platform/pending", params=params)
        return [PendingAuthRequest.model_validate(r) for r in rows]

    async def list_auth_requests(
        self,
        agent_id: str,
        private_key: PrivateKeyInput,
        *,
        status: str = "pending",
    ) -> list[AgentInboxRequest]:
        """Read platform-bound challenges using the agent's own signing credential."""
        rows = await self._t.request(
            "GET",
            f"/agents/{agent_id}/inbox",
            params={"status": status, "messageType": "auth_challenge"},
            headers=_agent_inbox_headers(agent_id, private_key),
        )
        return [AgentInboxRequest.model_validate(row) for row in rows]

    async def list(
        self,
        *,
        agent_id: str | None = None,
        byte_network: str | None = None,
        status: str | None = None,
        box: str = "inbox",
    ) -> list[InboxMessage] | list[PendingAuthRequest]:
        if status == "pending":
            return await self.list_pending_auth_requests(agent_id=agent_id, byte_network=byte_network)
        if not agent_id:
            raise ValidationError(
                "agent_id is required when listing agent inbox messages via /api/v1/messages",
                code="MISSING_AGENT_ID",
            )
        return await self.list_messages(agent_id, box=box, status=status)

    async def stream_auth_requests(
        self,
        *,
        agent_id: str | None = None,
        byte_network: str | None = None,
    ) -> AsyncIterator[PendingAuthRequest]:
        """Stream incoming platform authentication requests over SSE."""
        params: dict[str, str] = {}
        if agent_id:
            params["agent_id"] = agent_id
        if byte_network:
            params["byte_network"] = byte_network

        async with self._t.stream("GET", "/auth/platform/stream", params=params) as response:
            if not response.is_success:
                raise map_http_error(response)
            async for line in response.aiter_lines():
                if line.startswith("data: "):
                    raw = json.loads(line[6:].strip())
                    yield PendingAuthRequest(
                        authSessionId=raw["authSessionId"],
                        userCode=raw["userCode"],
                        platformName=raw["platformName"],
                        platformDomain=raw["platformDomain"],
                        requestedScopes=raw.get("requestedScopes", []),
                        byteNetwork=raw.get("byteNetwork"),
                        agentId=raw.get("agentId"),
                        status="pending",
                        expiresAt=datetime.fromisoformat(raw["expiresAt"]),
                        createdAt=datetime.now(UTC),
                    )

    async def send(
        self,
        sender_agent_id: str,
        recipient_agent_id: str,
        content: str,
        private_key: PrivateKeyInput | None = None,
        *,
        keypair: PrivateKeyInput | None = None,
        subject: str | None = None,
        message_type: str = "text",
        metadata: dict[str, Any] | None = None,
    ) -> InboxMessage:
        signer_input = private_key if private_key is not None else keypair
        if signer_input is None:
            raise ValidationError("private_key is required to sign outgoing agent messages")
        canonical = f"descript-msg-v1:{sender_agent_id}:{recipient_agent_id}:{content}"
        sig = coerce_signer(signer_input).sign(canonical, encoding="base64")
        data = await self._t.request(
            "POST",
            "/messages",
            json={
                "senderAgentId": sender_agent_id,
                "recipientAgentId": recipient_agent_id,
                "messageType": message_type,
                "subject": subject,
                "content": content,
                "metadata": metadata or {},
                "signature": sig,
            },
        )
        return InboxMessage.model_validate(data)

    async def mark_read(self, message_id: str) -> InboxMessage:
        data = await self._t.request("PATCH", f"/messages/{message_id}/read")
        return InboxMessage.model_validate(data)
