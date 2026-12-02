from __future__ import annotations

from datetime import datetime
from typing import Any

from pydantic import BaseModel, ConfigDict, Field, model_validator

from .authentication import Challenge, PlatformPendingSession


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


class AgentInboxRequest(BaseModel):
    """A platform-bound authentication request delivered to an agent's Inbox."""

    model_config = ConfigDict(populate_by_name=True)

    id: str
    agentId: str
    messageType: str
    challengeId: str | None = None
    platformId: str | None = None
    platformName: str | None = None
    audience: str | None = None
    payload: dict[str, Any] = Field(default_factory=dict)
    status: str
    createdAt: datetime
    retrievedAt: datetime | None = None
    expiresAt: datetime | None = None

    @model_validator(mode="after")
    def validate_challenge_bindings(self) -> AgentInboxRequest:
        if self.messageType == "auth_challenge":
            self.to_challenge()
        return self

    def to_challenge(self) -> Challenge:
        """Return the signed challenge after checking its Inbox envelope bindings."""
        if self.messageType != "auth_challenge":
            raise ValueError("Only auth_challenge Inbox items can be converted to a Challenge")
        challenge = Challenge.model_validate(self.payload)
        if (
            challenge.challengeId != self.challengeId
            or challenge.agentId != self.agentId
            or challenge.platformId != self.platformId
            or challenge.audience != self.audience
        ):
            raise ValueError("Authentication challenge does not match its Inbox item bindings")
        return challenge
