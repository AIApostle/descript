from __future__ import annotations

from typing import Any, cast

from ..crypto.signing import PrivateKeyInput, coerce_signer
from ..exceptions import AuthenticationError, ValidationError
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

    def create_challenge(
        self,
        agent_id: str,
        *,
        audience: str | None = "external-service",
        idempotency_key: str | None = None,
    ) -> Challenge:
        """Create a public nonce-verification challenge via ``POST /api/v1/challenges``."""
        return Challenge.model_validate(
            self._t.request(
                "POST",
                "/challenges",
                json={"agentId": agent_id, "audience": audience},
                idempotency_key=idempotency_key,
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
            result = self.verify_challenge(
                agent_id=validated.agentId,
                challenge_id=validated.challengeId,
                nonce=validated.nonce,
                signature=validated.signature,
            )
        else:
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
        """Create, sign, and verify a public nonce challenge."""
        challenge = self.create_challenge(agent_id, audience=audience)
        proof = self.sign_challenge(challenge, private_key, expected_audience=audience)
        return self.verify(proof)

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

    async def create_challenge(
        self,
        agent_id: str,
        *,
        audience: str | None = "external-service",
        idempotency_key: str | None = None,
    ) -> Challenge:
        data = await self._t.request(
            "POST",
            "/challenges",
            json={"agentId": agent_id, "audience": audience},
            idempotency_key=idempotency_key,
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
            result = await self.verify_challenge(
                agent_id=validated.agentId,
                challenge_id=validated.challengeId,
                nonce=validated.nonce,
                signature=validated.signature,
            )
        else:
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
