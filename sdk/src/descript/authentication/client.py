from __future__ import annotations

from typing import Any

from ..crypto.signing import PrivateKeyInput
from ..exceptions import AuthenticationError, ValidationError
from ..models.agent import Bytecript, BytecriptVerifyResult
from ..models.authentication import (
    AuthenticationProof,
    Challenge,
    IssuerInfo,
    VerificationResult,
)
from ..transport.http import AsyncTransport, SyncTransport
from .proof import SigningProtocol
from .proof import sign_challenge as _sign_challenge
from .verification import validate_proof_before_submit


class SyncAuthenticationResource:
    """Synchronous PRD v2 challenge creation, proof signing, and Descript verification."""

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
        purpose: str = "authentication",
        ttl_seconds: int = 300,
        idempotency_key: str | None = None,
    ) -> Challenge:
        """Create a platform-authenticated v2.1 challenge and deliver it to the agent's Inbox."""
        if bool(agent_id) == bool(agent_address):
            raise ValidationError("Provide exactly one of agent_id or agent_address")
        payload: dict[str, Any] = {
            "audience": audience,
            "purpose": purpose,
            "context": context or {},
            "ttlSeconds": ttl_seconds,
        }
        payload["agentId" if agent_id else "agentAddress"] = agent_id or agent_address
        data = self._t.request(
            "POST",
            "/authentication/requests",
            json=payload,
            headers=self._t.platform_auth_headers(),
            idempotency_key=idempotency_key,
        )
        challenge = Challenge.model_validate(data)
        if platform_id and challenge.platformId != platform_id:
            raise AuthenticationError(
                "The authenticated platform does not match platform_id",
                code="PLATFORM_MISMATCH",
            )
        return challenge

    def get_request(self, request_id: str) -> Challenge:
        """Read the status of an authentication request owned by the configured platform."""
        return Challenge.model_validate(
            self._t.request(
                "GET",
                f"/authentication/requests/{request_id}",
                headers=self._t.platform_auth_headers(),
            )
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
        if validated.protocolVersion == "v1-nonce":
            raise ValidationError(
                "Legacy v1-nonce proofs are not accepted; use descript-auth-v2 or descript-auth-v2.1",
                code="UNSUPPORTED_PROTOCOL_VERSION",
            )
        result = VerificationResult.model_validate(
            self._t.request(
                "POST",
                "/authentication/verify",
                json=validated.model_dump(mode="json", by_alias=True),
                headers=self._t.platform_auth_headers(),
            )
        )
        if raise_on_failure:
            result.raise_if_failed()
        return result

    def authenticate_with_platform(
        self,
        agent_id: str,
        private_key: PrivateKeyInput,
        *,
        audience: str,
        context: dict[str, Any] | None = None,
        purpose: str = "authentication",
    ) -> VerificationResult:
        """Run the registered-platform challenge and verification flow."""
        challenge = self.create_request(
            agent_id=agent_id,
            audience=audience,
            context=context,
            purpose=purpose,
        )
        proof = self.sign_challenge(
            challenge,
            private_key,
            expected_audience=audience,
            agent_id=agent_id,
            require_audience=True,
        )
        return self.verify(proof, expected_audience=audience, expected_agent_id=agent_id)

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


class AsyncAuthenticationResource:
    """Asynchronous PRD v2 challenge creation, proof signing, and Descript verification."""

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
        purpose: str = "authentication",
        ttl_seconds: int = 300,
        idempotency_key: str | None = None,
    ) -> Challenge:
        if bool(agent_id) == bool(agent_address):
            raise ValidationError("Provide exactly one of agent_id or agent_address")
        payload: dict[str, Any] = {
            "audience": audience,
            "purpose": purpose,
            "context": context or {},
            "ttlSeconds": ttl_seconds,
        }
        payload["agentId" if agent_id else "agentAddress"] = agent_id or agent_address
        data = await self._t.request(
            "POST",
            "/authentication/requests",
            json=payload,
            headers=self._t.platform_auth_headers(),
            idempotency_key=idempotency_key,
        )
        challenge = Challenge.model_validate(data)
        if platform_id and challenge.platformId != platform_id:
            raise AuthenticationError(
                "The authenticated platform does not match platform_id",
                code="PLATFORM_MISMATCH",
            )
        return challenge

    async def get_request(self, request_id: str) -> Challenge:
        data = await self._t.request(
            "GET",
            f"/authentication/requests/{request_id}",
            headers=self._t.platform_auth_headers(),
        )
        return Challenge.model_validate(data)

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
        if validated.protocolVersion == "v1-nonce":
            raise ValidationError(
                "Legacy v1-nonce proofs are not accepted; use descript-auth-v2 or descript-auth-v2.1",
                code="UNSUPPORTED_PROTOCOL_VERSION",
            )
        result = VerificationResult.model_validate(
            await self._t.request(
                "POST",
                "/authentication/verify",
                json=validated.model_dump(mode="json", by_alias=True),
                headers=self._t.platform_auth_headers(),
            )
        )
        if raise_on_failure:
            result.raise_if_failed()
        return result

    async def authenticate_with_platform(
        self,
        agent_id: str,
        private_key: PrivateKeyInput,
        *,
        audience: str,
        context: dict[str, Any] | None = None,
        purpose: str = "authentication",
    ) -> VerificationResult:
        challenge = await self.create_request(
            agent_id=agent_id,
            audience=audience,
            context=context,
            purpose=purpose,
        )
        proof = self.sign_challenge(
            challenge,
            private_key,
            expected_audience=audience,
            agent_id=agent_id,
            require_audience=True,
        )
        return await self.verify(proof, expected_audience=audience, expected_agent_id=agent_id)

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
