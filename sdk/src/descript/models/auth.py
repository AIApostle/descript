from __future__ import annotations

from datetime import datetime

from pydantic import BaseModel, ConfigDict, Field


class User(BaseModel):
    model_config = ConfigDict(populate_by_name=True)

    id: str
    email: str
    name: str | None = None
    organization: str | None = None
    role: str
    emailVerified: bool
    createdAt: datetime
    lastLoginAt: datetime | None = None

    @property
    def email_verified(self) -> bool:
        return self.emailVerified

    @property
    def created_at(self) -> datetime:
        return self.createdAt


class AuthSession(BaseModel):
    model_config = ConfigDict(populate_by_name=True)

    user: User
    token: str = Field(repr=False)
    refreshToken: str = Field(repr=False)
    expiresAt: int

    @property
    def refresh_token(self) -> str:
        return self.refreshToken

    @property
    def expires_at(self) -> int:
        return self.expiresAt
