from __future__ import annotations

from datetime import datetime
from typing import Any

from pydantic import BaseModel, ConfigDict, Field

from .authentication import PlatformPendingSession


class AgentMessage(BaseModel):
    """Cryptographically signed message stored in an agent's Descript inbox."""

    model_config = ConfigDict(populate_by_name=True)

    id: str
    senderAgentId: str
    senderAgentName: str | None = None
    recipientAgentId: str
    recipientAgentName: str | None = None
    messageType: str
    subject: str | None = None
    content: str
    metadata: dict[str, Any] = Field(default_factory=dict)
    signature: str = Field(repr=False)
    status: str
    readAt: datetime | None = None
    createdAt: datetime

    @property
    def sender_agent_id(self) -> str:
        return self.senderAgentId

    @property
    def recipient_agent_id(self) -> str:
        return self.recipientAgentId

    @property
    def sender_agent_name(self) -> str | None:
        return self.senderAgentName

    @property
    def recipient_agent_name(self) -> str | None:
        return self.recipientAgentName

    @property
    def message_type(self) -> str:
        return self.messageType

    @property
    def read_at(self) -> datetime | None:
        return self.readAt

    @property
    def created_at(self) -> datetime:
        return self.createdAt


InboxMessage = AgentMessage
PendingAuthRequest = PlatformPendingSession
