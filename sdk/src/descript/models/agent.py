from __future__ import annotations

from datetime import datetime
from typing import Any, Literal

from pydantic import BaseModel, ConfigDict, Field

from .credentials import Credential

AgentStatus = Literal["pending", "active", "suspended", "revoked", "compromised"]


class BytecriptCredentialClaim(BaseModel):
    model_config = ConfigDict(populate_by_name=True)

    id: str
    algorithm: str
    publicKeyFingerprint: str
    publicKey: str


class Bytecript(BaseModel):
    """Issuer-signed cryptographic identity credential document for an AI agent."""

    model_config = ConfigDict(populate_by_name=True)

    type: str = "Bytecript"
    version: int
    agentId: str
    agentName: str
    description: str | None = None
    byteNetwork: str
    residence: str
    status: AgentStatus
    credentials: list[BytecriptCredentialClaim] = Field(default_factory=list)
    issuedAt: str
    controllerVerified: bool
    issuerPublicKey: str
    signature: str


class Agent(BaseModel):
    """Persistent Descript AI Agent identity record."""

    model_config = ConfigDict(populate_by_name=True)

    id: str
    name: str
    description: str | None = None
    byteNetwork: str
    residence: str
    canonicalAddress: str | None = Field(default=None, alias="address")
    status: AgentStatus
    agentType: str | None = None
    framework: str | None = None
    capabilities: list[str] = Field(default_factory=list)
    publicMetadata: dict[str, Any] = Field(default_factory=dict)
    createdAt: datetime
    updatedAt: datetime
    credentials: list[Credential] = Field(default_factory=list)
    bytecript: Bytecript | None = None

    @property
    def agent_id(self) -> str:
        return self.id

    @property
    def display_name(self) -> str:
        return self.name

    @property
    def network(self) -> str:
        return self.byteNetwork

    @property
    def byte_network(self) -> str:
        return self.byteNetwork

    @property
    def created_at(self) -> datetime:
        return self.createdAt

    @property
    def updated_at(self) -> datetime:
        return self.updatedAt

    @property
    def address(self) -> str:
        """Human-readable address when residence slug and domain are distinct, else residence."""
        if self.canonicalAddress:
            return self.canonicalAddress
        return self.residence


class AuditEvent(BaseModel):
    model_config = ConfigDict(populate_by_name=True)

    id: str
    agentId: str
    actorType: str
    actorId: str | None = None
    eventType: str
    summary: str
    metadata: dict[str, Any] = Field(default_factory=dict)
    createdAt: datetime


class BytecriptVerifyResult(BaseModel):
    model_config = ConfigDict(populate_by_name=True)

    verified: bool
    signatureValid: bool
    liveStatus: str | None = None
    agentId: str | None = None
    reason: str | None = None
    verifiedAt: datetime
