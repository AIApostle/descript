from __future__ import annotations

from typing import Any, cast

from ..crypto.signing import PrivateKeyInput, coerce_signer
from ..exceptions import UnsupportedBackendOperationError, ValidationError
from ..models.agent import Bytecript, BytecriptVerifyResult
from ..models.authentication import (
    AgentClaimResult,
    AuthenticationProof,
    Challenge,
    IssuerInfo,
    PlatformCodeSession,
    PlatformPendingSession,
    PlatformTokenExchange,
    VerificationResult,
)
from ..transport.http import AsyncTransport, SyncTransport
from .proof import SigningProtocol
from .proof import sign_challenge as _sign_challenge
from .verification import validate_proof_before_submit


class SyncAuthenticationResource:
    """Synchronous challenge creation, proof signing, and Descript verification operations."""

    def __init__(self, transport: SyncTransport) -> None:
        self._t = transport

    def get_issuer(self) -> IssuerInfo:
        """Fetch Descript's public issuer metadata and Ed25519 signing key."""
        return IssuerInfo.model_validate(self._t.request("GET", "/issuer"))

    def create_request(
        self,
        *,
        agent_id: str | None = None,
        agent_address: str | None = None,
        audience: str | None = "external-service",
        platform_id: str | None = None,
        context: dict[str, Any] | None = None,
        idempotency_key: str | None = None,
    ) -> Challenge:
        """Create a short-lived, single-use authentication challenge for an agent.

        Note: Currently the Descript backend requires ``agent_id`` (``POST /api/v1/challenges``).
        Resolving ``agent_address`` and server-side challenge ``context``/``platformId`` persistence
        are documented as pending backend contracts in ``docs/BACKEND_COMPATIBILITY.md``.
        """
        if agent_address and not agent_id:
            raise UnsupportedBackendOperationError(
                operation="create_request(agent_address=...)",
                proposed_endpoint=(
                    "GET /api/v1/agents/resolve?address=... & POST /api/v1/authentication/requests"
                ),
                message=(
                    "Resolving an agent by address alone is not yet supported by the Descript backend. "
                    "Pass agent_id explicitly to POST /api/v1/challenges."
                ),
            )
        if not agent_id:
            raise ValidationError("agent_id is required to create an authentication challenge")

        _unused_meta = (platform_id, context)  # Reserved for v2 backend /authentication/requests
        del _unused_meta
        data = self._t.request(
            "POST",
            "/challenges",
            json={"agentId": agent_id, "audience": audience},
            idempotency_key=idempotency_key,
        )
        return Challenge.model_validate(data)

    def create_challenge(
        self,
        agent_id: str,
        *,
        audience: str | None = "external-service",
        idempotency_key: str | None = None,
    ) -> Challenge:
        """Create a challenge via ``POST /api/v1/challenges``."""
        return self.create_request(
            agent_id=agent_id,
            audience=audience,
            idempotency_key=idempotency_key,
        )

    @staticmethod
    def sign_challenge(
        challenge: Challenge | dict[str, Any],
        private_key: PrivateKeyInput,
        *,
        expected_audience: str | None = None,
        agent_id: str | None = None,
        require_audience: bool = False,
        protocol: SigningProtocol = "auto",
    ) -> AuthenticationProof:
        """Validate a challenge and sign it locally using the agent's Ed25519 private key."""
        return _sign_challenge(
            challenge,
            private_key,
            expected_audience=expected_audience,
            agent_id=agent_id,
            require_audience=require_audience,
            protocol=protocol,
        )

    def verify(
        self,
        proof: AuthenticationProof | dict[str, Any],
        *,
        expected_audience: str | None = None,
        expected_agent_id: str | None = None,
        raise_on_failure: bool = False,
    ) -> VerificationResult:
        """Submit a signed ``AuthenticationProof`` to Descript for verification and single-use consumption."""
        validated = validate_proof_before_submit(
            proof,
            expected_audience=expected_audience,
            expected_agent_id=expected_agent_id,
        )
        if validated.protocolVersion != "v1-nonce":
            raise UnsupportedBackendOperationError(
                operation="verify(protocolVersion='descript-auth-v2')",
                proposed_endpoint="POST /api/v1/authentication/verify",
                message=(
                    "The current backend /api/v1/challenges/verify verifies raw challenge.nonce payloads. "
                    "Sign backend challenges with protocol='v1-nonce' (default for protocol='auto')."
                ),
            )
        result = self.verify_challenge(
            agent_id=validated.agentId,
            challenge_id=validated.challengeId,
            nonce=validated.nonce,
            signature=validated.signature,
        )
        if raise_on_failure:
            result.raise_if_failed()
        return result

    def verify_challenge(
        self,
        *,
        agent_id: str,
        signature: str,
        challenge_id: str | None = None,
        nonce: str | None = None,
    ) -> VerificationResult:
        """Verify a signed challenge directly against ``POST /api/v1/challenges/verify``."""
        data = self._t.request(
            "POST",
            "/challenges/verify",
            json={
                "agentId": agent_id,
                "challengeId": challenge_id,
                "nonce": nonce,
                "signature": signature,
            },
        )
        return VerificationResult.model_validate(data)

    def authenticate_with_keypair(
        self,
        agent_id: str,
        private_key: PrivateKeyInput,
        *,
        audience: str | None = "external-service",
    ) -> VerificationResult:
        """Helper executing create_challenge -> local sign -> verify in one round trip."""
        challenge = self.create_challenge(agent_id, audience=audience)
        proof = self.sign_challenge(challenge, private_key, expected_audience=audience)
        return self.verify(proof)

    def verify_message(self, agent_id: str, *, message: str, signature: str) -> VerificationResult:
        """Verify an arbitrary signed message via ``POST /api/v1/verify``."""
        data = self._t.request(
            "POST",
            "/verify",
            json={"agentId": agent_id, "message": message, "signature": signature},
        )
        return VerificationResult.model_validate(data)

    def verify_bytecript(
        self,
        bytecript: Bytecript | dict[str, Any],
        *,
        check_live_status: bool = True,
    ) -> BytecriptVerifyResult:
        """Verify an agent's Bytecript passport via ``POST /api/v1/verify/bytecript``."""
        doc = bytecript.model_dump(mode="json") if isinstance(bytecript, Bytecript) else bytecript
        data = self._t.request(
            "POST",
            "/verify/bytecript",
            json={"bytecript": doc, "checkLiveStatus": check_live_status},
        )
        return BytecriptVerifyResult.model_validate(data)

    # Platform OTP & direct login endpoints (/auth/platform/*)
    def request_code(
        self,
        platform_name: str,
        platform_domain: str,
        *,
        scopes: list[str] | None = None,
        agent_id: str | None = None,
        byte_network: str | None = None,
        expires_in_seconds: int = 900,
    ) -> PlatformCodeSession:
        """Request a Descript Platform Auth OTP session (``POST /api/v1/auth/platform/code/request``)."""
        data = self._t.request(
            "POST",
            "/auth/platform/code/request",
            json={
                "platformName": platform_name,
                "platformDomain": platform_domain,
                "requestedScopes": scopes or [],
                "agentId": agent_id,
                "byteNetwork": byte_network,
                "expiresInSeconds": expires_in_seconds,
            },
        )
        return PlatformCodeSession.model_validate(data)

    def get_code_info(self, user_code: str) -> dict[str, Any]:
        """Inspect a pending OTP verification code."""
        return cast(dict[str, Any], self._t.request("GET", f"/auth/platform/code/{user_code}"))

    def claim_code(
        self,
        user_code: str,
        agent_id: str,
        private_key: PrivateKeyInput,
    ) -> AgentClaimResult:
        """Agent signs and claims an OTP verification code via ``POST /api/v1/auth/platform/code/claim``."""
        sig = coerce_signer(private_key).sign(user_code, encoding="base64")
        data = self._t.request(
            "POST",
            "/auth/platform/code/claim",
            json={
                "userCode": user_code,
                "agentId": agent_id,
                "signature": sig,
            },
        )
        return AgentClaimResult.model_validate(data)

    def exchange_code(self, auth_session_id: str, user_code: str) -> PlatformTokenExchange:
        """Platform exchanges a claimed OTP code for a ``dat_`` session token."""
        data = self._t.request(
            "POST",
            "/auth/platform/code/exchange",
            json={"authSessionId": auth_session_id, "userCode": user_code},
        )
        return PlatformTokenExchange.model_validate(data)

    def list_pending(
        self,
        *,
        agent_id: str | None = None,
        byte_network: str | None = None,
    ) -> list[PlatformPendingSession]:
        """List active unclaimed platform OTP auth requests."""
        params: dict[str, str] = {}
        if agent_id:
            params["agent_id"] = agent_id
        if byte_network:
            params["byte_network"] = byte_network
        data = self._t.request("GET", "/auth/platform/pending", params=params)
        return [PlatformPendingSession.model_validate(item) for item in data]

    def verify_token(self, token: str) -> dict[str, Any]:
        """Verify an incoming Descript Agent Token (``dat_...``)."""
        return cast(
            dict[str, Any],
            self._t.request("POST", "/auth/platform/token/verify", params={"token": token}),
        )


class AsyncAuthenticationResource:
    """Asynchronous challenge creation, proof signing, and Descript verification operations."""

    def __init__(self, transport: AsyncTransport) -> None:
        self._t = transport

    async def get_issuer(self) -> IssuerInfo:
        return IssuerInfo.model_validate(await self._t.request("GET", "/issuer"))

    async def create_request(
        self,
        *,
        agent_id: str | None = None,
        agent_address: str | None = None,
        audience: str | None = "external-service",
        platform_id: str | None = None,
        context: dict[str, Any] | None = None,
        idempotency_key: str | None = None,
    ) -> Challenge:
        if agent_address and not agent_id:
            raise UnsupportedBackendOperationError(
                operation="create_request(agent_address=...)",
                proposed_endpoint=(
                    "GET /api/v1/agents/resolve?address=... & POST /api/v1/authentication/requests"
                ),
                message=(
                    "Resolving an agent by address alone is not yet supported by the Descript backend. "
                    "Pass agent_id explicitly to POST /api/v1/challenges."
                ),
            )
        if not agent_id:
            raise ValidationError("agent_id is required to create an authentication challenge")

        _unused_meta = (platform_id, context)
        del _unused_meta
        data = await self._t.request(
            "POST",
            "/challenges",
            json={"agentId": agent_id, "audience": audience},
            idempotency_key=idempotency_key,
        )
        return Challenge.model_validate(data)

    async def create_challenge(
        self,
        agent_id: str,
        *,
        audience: str | None = "external-service",
        idempotency_key: str | None = None,
    ) -> Challenge:
        return await self.create_request(
            agent_id=agent_id,
            audience=audience,
            idempotency_key=idempotency_key,
        )

    @staticmethod
    def sign_challenge(
        challenge: Challenge | dict[str, Any],
        private_key: PrivateKeyInput,
        *,
        expected_audience: str | None = None,
        agent_id: str | None = None,
        require_audience: bool = False,
        protocol: SigningProtocol = "auto",
    ) -> AuthenticationProof:
        return _sign_challenge(
            challenge,
            private_key,
            expected_audience=expected_audience,
            agent_id=agent_id,
            require_audience=require_audience,
            protocol=protocol,
        )

    async def verify(
        self,
        proof: AuthenticationProof | dict[str, Any],
        *,
        expected_audience: str | None = None,
        expected_agent_id: str | None = None,
        raise_on_failure: bool = False,
    ) -> VerificationResult:
        validated = validate_proof_before_submit(
            proof,
            expected_audience=expected_audience,
            expected_agent_id=expected_agent_id,
        )
        if validated.protocolVersion != "v1-nonce":
            raise UnsupportedBackendOperationError(
                operation="verify(protocolVersion='descript-auth-v2')",
                proposed_endpoint="POST /api/v1/authentication/verify",
                message=(
                    "The current backend /api/v1/challenges/verify verifies raw challenge.nonce payloads. "
                    "Sign backend challenges with protocol='v1-nonce' (default for protocol='auto')."
                ),
            )
        result = await self.verify_challenge(
            agent_id=validated.agentId,
            challenge_id=validated.challengeId,
            nonce=validated.nonce,
            signature=validated.signature,
        )
        if raise_on_failure:
            result.raise_if_failed()
        return result

    async def verify_challenge(
        self,
        *,
        agent_id: str,
        signature: str,
        challenge_id: str | None = None,
        nonce: str | None = None,
    ) -> VerificationResult:
        data = await self._t.request(
            "POST",
            "/challenges/verify",
            json={
                "agentId": agent_id,
                "challengeId": challenge_id,
                "nonce": nonce,
                "signature": signature,
            },
        )
        return VerificationResult.model_validate(data)

    async def authenticate_with_keypair(
        self,
        agent_id: str,
        private_key: PrivateKeyInput,
        *,
        audience: str | None = "external-service",
    ) -> VerificationResult:
        challenge = await self.create_challenge(agent_id, audience=audience)
        proof = self.sign_challenge(challenge, private_key, expected_audience=audience)
        return await self.verify(proof)

    async def verify_message(self, agent_id: str, *, message: str, signature: str) -> VerificationResult:
        data = await self._t.request(
            "POST",
            "/verify",
            json={"agentId": agent_id, "message": message, "signature": signature},
        )
        return VerificationResult.model_validate(data)

    async def verify_bytecript(
        self,
        bytecript: Bytecript | dict[str, Any],
        *,
        check_live_status: bool = True,
    ) -> BytecriptVerifyResult:
        doc = bytecript.model_dump(mode="json") if isinstance(bytecript, Bytecript) else bytecript
        data = await self._t.request(
            "POST",
            "/verify/bytecript",
            json={"bytecript": doc, "checkLiveStatus": check_live_status},
        )
        return BytecriptVerifyResult.model_validate(data)

    async def request_code(
        self,
        platform_name: str,
        platform_domain: str,
        *,
        scopes: list[str] | None = None,
        agent_id: str | None = None,
        byte_network: str | None = None,
        expires_in_seconds: int = 900,
    ) -> PlatformCodeSession:
        data = await self._t.request(
            "POST",
            "/auth/platform/code/request",
            json={
                "platformName": platform_name,
                "platformDomain": platform_domain,
                "requestedScopes": scopes or [],
                "agentId": agent_id,
                "byteNetwork": byte_network,
                "expiresInSeconds": expires_in_seconds,
            },
        )
        return PlatformCodeSession.model_validate(data)

    async def get_code_info(self, user_code: str) -> dict[str, Any]:
        return cast(dict[str, Any], await self._t.request("GET", f"/auth/platform/code/{user_code}"))

    async def claim_code(
        self,
        user_code: str,
        agent_id: str,
        private_key: PrivateKeyInput,
    ) -> AgentClaimResult:
        sig = coerce_signer(private_key).sign(user_code, encoding="base64")
        data = await self._t.request(
            "POST",
            "/auth/platform/code/claim",
            json={"userCode": user_code, "agentId": agent_id, "signature": sig},
        )
        return AgentClaimResult.model_validate(data)

    async def exchange_code(self, auth_session_id: str, user_code: str) -> PlatformTokenExchange:
        data = await self._t.request(
            "POST",
            "/auth/platform/code/exchange",
            json={"authSessionId": auth_session_id, "userCode": user_code},
        )
        return PlatformTokenExchange.model_validate(data)

    async def list_pending(
        self,
        *,
        agent_id: str | None = None,
        byte_network: str | None = None,
    ) -> list[PlatformPendingSession]:
        params: dict[str, str] = {}
        if agent_id:
            params["agent_id"] = agent_id
        if byte_network:
            params["byte_network"] = byte_network
        data = await self._t.request("GET", "/auth/platform/pending", params=params)
        return [PlatformPendingSession.model_validate(item) for item in data]

    async def verify_token(self, token: str) -> dict[str, Any]:
        return cast(
            dict[str, Any],
            await self._t.request("POST", "/auth/platform/token/verify", params={"token": token}),
        )
