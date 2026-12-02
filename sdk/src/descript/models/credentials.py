from __future__ import annotations

from datetime import datetime
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field

CredentialStatus = Literal["active", "inactive", "revoked"]


class Credential(BaseModel):
    """Ed25519 public-key credential bound to an AI agent."""

    model_config = ConfigDict(populate_by_name=True)

    id: str
    agentId: str
    algorithm: str
    publicKey: str
    publicKeyPem: str
    fingerprint: str
    publicKeyFingerprint: str
    label: str | None = None
    status: CredentialStatus
    createdAt: datetime
    expiresAt: datetime | None = None
    revokedAt: datetime | None = None
    revocationReason: str | None = None

    @property
    def agent_id(self) -> str:
        return self.agentId

    @property
    def public_key(self) -> str:
        return self.publicKey

    @property
    def public_key_pem(self) -> str:
        return self.publicKeyPem

    @property
    def created_at(self) -> datetime:
        return self.createdAt

    @property
    def expires_at(self) -> datetime | None:
        return self.expiresAt

    @property
    def revoked_at(self) -> datetime | None:
        return self.revokedAt

    @property
    def formatted_fingerprint(self) -> str:
        return " ".join(self.fingerprint[i : i + 8] for i in range(0, len(self.fingerprint), 8))


class ApiKey(BaseModel):
    """Developer API key used for managing Descript account resources."""

    model_config = ConfigDict(populate_by_name=True)

    id: str
    name: str
    keyPrefix: str
    scopes: list[str]
    createdAt: datetime
    lastUsedAt: datetime | None = None
    expiresAt: datetime | None = None
    revokedAt: datetime | None = None
    secret: str | None = Field(default=None, repr=False)

    @property
    def key_prefix(self) -> str:
        return self.keyPrefix

    @property
    def created_at(self) -> datetime:
        return self.createdAt


class PlatformCredential(BaseModel):
    """Server-side platform credential metadata and one-time secret response."""

    model_config = ConfigDict(populate_by_name=True)

    id: str
    platformId: str
    clientId: str
    secretPrefix: str | None = None
    scopes: list[str] = Field(default_factory=list)
    status: CredentialStatus = "active"
    createdAt: datetime
    rotatedAt: datetime | None = None
    revokedAt: datetime | None = None
    lastUsedAt: datetime | None = None
    clientSecret: str | None = Field(default=None, repr=False)

    @property
    def platform_id(self) -> str:
        return self.platformId

    @property
    def client_id(self) -> str:
        return self.clientId

    @property
    def client_secret(self) -> str | None:
        return self.clientSecret
