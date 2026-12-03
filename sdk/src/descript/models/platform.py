from __future__ import annotations

from datetime import datetime
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field

PlatformStatus = Literal["active", "suspended", "revoked"]
WebhookTestStatus = Literal["delivered", "failed"]


class Platform(BaseModel):
    """Relying platform registered with Descript (proposed /api/v1/platforms schema)."""

    model_config = ConfigDict(populate_by_name=True)

    id: str
    developerId: str | None = None
    name: str
    slug: str
    domain: str | None = None
    callbackUrl: str | None = None
    description: str | None = None
    allowedAudiences: list[str] = Field(default_factory=list)
    status: PlatformStatus = "active"
    createdAt: datetime
    updatedAt: datetime | None = None

    @property
    def platform_id(self) -> str:
        return self.id


class PlatformWebhookTestResult(BaseModel):
    """Result returned after sending a signed test event to an App callback."""

    model_config = ConfigDict(populate_by_name=True)

    status: WebhookTestStatus
    eventType: Literal["webhook.test"]
