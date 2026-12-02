from __future__ import annotations

from datetime import datetime
from typing import Any, Literal

from pydantic import BaseModel, ConfigDict, Field


class ByteNetwork(BaseModel):
    """Cryptographic namespace within which permanent agent Residences are unique."""

    model_config = ConfigDict(populate_by_name=True)

    slug: str
    name: str
    residenceDomain: str
    description: str
    issuer: str
    policySummary: str
    isPublic: bool

    @property
    def residence_domain(self) -> str:
        return self.residenceDomain

    @property
    def policy_summary(self) -> str:
        return self.policySummary

    @property
    def is_public(self) -> bool:
        return self.isPublic


class HealthStatus(BaseModel):
    model_config = ConfigDict(populate_by_name=True)

    status: Literal["ok", "degraded"]
    service: str
    version: str
    environment: str | None = None
    database: str
    databaseConnected: bool
    latencyMs: float
    timestamp: datetime
    detail: str | None = None

    @property
    def database_connected(self) -> bool:
        return self.databaseConnected


class Netprint(BaseModel):
    """Immutable trace of an agent's authenticated activity across external platforms."""

    model_config = ConfigDict(populate_by_name=True)

    id: str
    agentId: str
    agentName: str | None = None
    platformName: str
    platformDomain: str
    action: str
    resource: str | None = None
    status: str
    securityLevel: str
    ipAddress: str | None = None
    payload: dict[str, Any] = Field(default_factory=dict)
    createdAt: datetime

    @property
    def agent_id(self) -> str:
        return self.agentId

    @property
    def agent_name(self) -> str | None:
        return self.agentName

    @property
    def platform_name(self) -> str:
        return self.platformName

    @property
    def platform_domain(self) -> str:
        return self.platformDomain

    @property
    def security_level(self) -> str:
        return self.securityLevel

    @property
    def created_at(self) -> datetime:
        return self.createdAt
