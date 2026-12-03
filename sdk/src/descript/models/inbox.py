from __future__ import annotations

from datetime import datetime
from typing import Any

from pydantic import BaseModel, ConfigDict, Field, model_validator

from .authentication import Challenge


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
