from __future__ import annotations

from datetime import UTC, datetime
from typing import Any, Literal

from pydantic import BaseModel, ConfigDict, Field

from ..exceptions import (
    AuthenticationError,
    CredentialRevokedError,
    ExpiredChallengeError,
    InvalidSignatureError,
)


def _as_utc(dt: datetime) -> datetime:
    return dt if dt.tzinfo is not None else dt.replace(tzinfo=UTC)


class Challenge(BaseModel):
    """Short-lived, single-use authentication challenge bound to an agent and audience."""

    model_config = ConfigDict(populate_by_name=True)

    challengeId: str
    agentId: str
    nonce: str
    audience: str | None = None
    expiresAt: datetime
    # Optional v2/extended metadata fields (when provided by inbox or v2 challenges)
    requestId: str | None = None
    platformId: str | None = None
    platformName: str | None = None
    purpose: str | None = None
    issuedAt: datetime | None = None
    protocolVersion: str | None = None
    contextHash: str | None = None
    status: str | None = None

    @property
    def challenge_id(self) -> str:
        return self.challengeId

    @property
    def agent_id(self) -> str:
        return self.agentId

    @property
    def expires_at(self) -> datetime:
        return self.expiresAt

    @property
    def request_id(self) -> str | None:
        return self.requestId

    @property
    def platform_id(self) -> str | None:
        return self.platformId

    @property
    def issued_at(self) -> datetime | None:
        return self.issuedAt

    @property
    def is_expired(self) -> bool:
        return _as_utc(self.expiresAt) <= datetime.now(UTC)


AuthenticationRequest = Challenge


class AuthenticationProof(BaseModel):
    """Serializable signed challenge proof returned by an agent to a verifying platform."""

    model_config = ConfigDict(populate_by_name=True)

    protocolVersion: Literal["v1-nonce", "descript-auth-v2", "descript-auth-v2.1"] = "v1-nonce"
    challengeId: str
    agentId: str
    nonce: str
    audience: str | None = None
    requestId: str | None = None
    platformId: str | None = None
    purpose: str | None = None
    issuedAt: datetime | None = None
    contextHash: str | None = None
    expiresAt: datetime
    signedAt: datetime
    canonicalPayload: str
    signature: str = Field(repr=False)
    signerFingerprint: str | None = None

    @property
    def challenge_id(self) -> str:
        return self.challengeId

    @property
    def agent_id(self) -> str:
        return self.agentId

    @property
    def expires_at(self) -> datetime:
        return self.expiresAt

    @property
    def is_expired(self) -> bool:
        return _as_utc(self.expiresAt) <= datetime.now(UTC)

    def to_dict(self) -> dict[str, Any]:
        return self.model_dump(mode="json")

    def to_json(self) -> str:
        return self.model_dump_json()


class VerificationResult(BaseModel):
    """Outcome of submitting a signed challenge proof or message to Descript for verification."""

    model_config = ConfigDict(populate_by_name=True)

    verified: bool
    agentId: str
    agentName: str | None = None
    status: str | None = None
    credentialId: str | None = None
    fingerprint: str | None = None
    byteNetwork: str | None = None
    address: str | None = None
    platformId: str | None = None
    audience: str | None = None
    errorCode: str | None = None
    reason: str | None = None
    verifiedAt: datetime

    @property
    def authenticated(self) -> bool:
        return self.verified

    @property
    def agent_id(self) -> str:
        return self.agentId

    @property
    def agent_name(self) -> str | None:
        return self.agentName

    @property
    def credential_id(self) -> str | None:
        return self.credentialId

    @property
    def byte_network(self) -> str | None:
        return self.byteNetwork

    @property
    def verified_at(self) -> datetime:
        return self.verifiedAt

    def raise_if_failed(self) -> VerificationResult:
        """Raise an appropriate typed exception if verification failed."""
        if self.verified:
            return self
        msg = self.reason or "Agent authentication verification failed"
        lowered = msg.lower()
        if "expired" in lowered:
            raise ExpiredChallengeError(msg, code="CHALLENGE_EXPIRED")
        if "revoked" in lowered or "suspended" in lowered or "cannot authenticate" in lowered:
            raise CredentialRevokedError(msg, code="CREDENTIAL_OR_AGENT_INACTIVE")
        if "signature" in lowered:
            raise InvalidSignatureError(msg, code="INVALID_SIGNATURE")
        raise AuthenticationError(msg, code="VERIFICATION_FAILED")


class IssuerInfo(BaseModel):
    model_config = ConfigDict(populate_by_name=True)

    issuer: str
    algorithm: str
    publicKey: str
    publicKeyPem: str
    fingerprint: str


class PlatformCodeSession(BaseModel):
    model_config = ConfigDict(populate_by_name=True)

    authSessionId: str
    userCode: str
    platformName: str
    platformDomain: str
    requestedScopes: list[str] = Field(default_factory=list)
    byteNetwork: str | None = None
    verificationUri: str
    expiresAt: datetime
    pollInterval: int = 2

    @property
    def user_code(self) -> str:
        return self.userCode

    @property
    def auth_session_id(self) -> str:
        return self.authSessionId


class PlatformPendingSession(BaseModel):
    model_config = ConfigDict(populate_by_name=True)

    authSessionId: str
    userCode: str
    platformName: str
    platformDomain: str
    requestedScopes: list[str] = Field(default_factory=list)
    byteNetwork: str | None = None
    agentId: str | None = None
    status: str
    expiresAt: datetime
    createdAt: datetime

    @property
    def user_code(self) -> str:
        return self.userCode

    @property
    def auth_session_id(self) -> str:
        return self.authSessionId


class AgentClaimResult(BaseModel):
    model_config = ConfigDict(populate_by_name=True)

    claimed: bool
    authSessionId: str
    agentId: str
    agentName: str
    status: str
    message: str


class AuthenticatedAgent(BaseModel):
    model_config = ConfigDict(populate_by_name=True)

    id: str
    name: str
    byteNetwork: str
    residence: str
    status: str
    fingerprint: str
    controllerOrg: str | None = None


class PlatformTokenExchange(BaseModel):
    model_config = ConfigDict(populate_by_name=True)

    status: str
    agent: AuthenticatedAgent | None = None
    grantedScopes: list[str] = Field(default_factory=list)
    accessToken: str | None = Field(default=None, repr=False)
    expiresAt: datetime | None = None

    @property
    def access_token(self) -> str | None:
        return self.accessToken
