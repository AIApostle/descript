from __future__ import annotations

from datetime import datetime
from typing import Literal

from pydantic import BaseModel, ConfigDict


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
