from __future__ import annotations

import secrets
import time
from dataclasses import dataclass
from typing import Any

from .config import PRODUCTION_BASE_URL
from .crypto.signing import PrivateKeyInput, coerce_signer
from .exceptions import AuthenticationError, AuthorizationError, ExpiredChallengeError
from .security import AgentClaims, DescriptSecurity


@dataclass
class A2AHandshakeHello:
    """Initial greeting sent from Agent A to Agent B."""

    agent_id: str
    network: str | None
    nonce: str
    timestamp: int
    signature: str

    def to_dict(self) -> dict[str, Any]:
        return {
            "agentId": self.agent_id,
            "network": self.network,
            "nonce": self.nonce,
            "timestamp": self.timestamp,
            "signature": self.signature,
        }

    @classmethod
    def from_dict(cls, data: dict[str, Any]) -> A2AHandshakeHello:
        return cls(
            agent_id=data["agentId"],
            network=data.get("network"),
            nonce=data["nonce"],
            timestamp=int(data["timestamp"]),
            signature=data["signature"],
        )


@dataclass
class A2AHandshakeResponse:
    """Mutual identification response sent back from Agent B to Agent A."""

    responder_agent_id: str
    peer_agent_id: str
    nonce: str
    timestamp: int
    signature: str
    status: str = "verified"

    def to_dict(self) -> dict[str, Any]:
        return {
            "responderAgentId": self.responder_agent_id,
            "peerAgentId": self.peer_agent_id,
            "nonce": self.nonce,
            "timestamp": self.timestamp,
            "signature": self.signature,
            "status": self.status,
        }

    @classmethod
    def from_dict(cls, data: dict[str, Any]) -> A2AHandshakeResponse:
        return cls(
            responder_agent_id=data["responderAgentId"],
            peer_agent_id=data["peerAgentId"],
            nonce=data["nonce"],
            timestamp=int(data["timestamp"]),
            signature=data["signature"],
            status=data.get("status", "verified"),
        )


class DescriptA2A:
    """Agent-to-Agent (A2A) mutual cryptographic identification protocol."""

    def __init__(
        self,
        agent_id: str,
        keypair: PrivateKeyInput,
        network: str | None = None,
        *,
        descript_base_url: str = PRODUCTION_BASE_URL,
    ) -> None:
        self.agent_id = agent_id
        self.signer = coerce_signer(keypair)
        self.network = network
        self.security = DescriptSecurity(
            platform_domain=f"a2a:{agent_id}",
            network=network,
            descript_base_url=descript_base_url,
        )

    def create_hello(self) -> A2AHandshakeHello:
        now = int(time.time())
        nonce = secrets.token_hex(16)
        payload = f"descript-a2a-hello:{self.agent_id}:{self.network or ''}:{nonce}:{now}"
        sig = self.signer.sign(payload, encoding="base64")
        return A2AHandshakeHello(
            agent_id=self.agent_id,
            network=self.network,
            nonce=nonce,
            timestamp=now,
            signature=sig,
        )

    def _prepare_hello_verification(
        self,
        hello: A2AHandshakeHello | dict[str, Any],
        *,
        max_age_seconds: int,
    ) -> tuple[A2AHandshakeHello, str]:
        if isinstance(hello, dict):
            hello = A2AHandshakeHello.from_dict(hello)
        now = int(time.time())
        if abs(now - hello.timestamp) > max_age_seconds:
            raise ExpiredChallengeError("Peer A2A hello message has expired or timestamp skewed")
        if self.network and hello.network and hello.network != self.network:
            raise AuthorizationError(
                f"Peer agent belongs to network '{hello.network}', expected '{self.network}'"
            )
        payload = f"descript-a2a-hello:{hello.agent_id}:{hello.network or ''}:{hello.nonce}:{hello.timestamp}"
        return hello, payload

    def verify_peer_hello(
        self,
        hello: A2AHandshakeHello | dict[str, Any],
        *,
        max_age_seconds: int = 60,
    ) -> AgentClaims:
        parsed, payload = self._prepare_hello_verification(hello, max_age_seconds=max_age_seconds)
        return self.security._verify_with_descript_sync(
            agent_id=parsed.agent_id,
            canonical_message=payload,
            signature=parsed.signature,
            required_scopes=None,
        )

    async def verify_peer_hello_async(
        self,
        hello: A2AHandshakeHello | dict[str, Any],
        *,
        max_age_seconds: int = 60,
    ) -> AgentClaims:
        parsed, payload = self._prepare_hello_verification(hello, max_age_seconds=max_age_seconds)
        return await self.security._verify_with_descript_async(
            agent_id=parsed.agent_id,
            canonical_message=payload,
            signature=parsed.signature,
            required_scopes=None,
        )

    def respond_to_hello(self, hello: A2AHandshakeHello) -> A2AHandshakeResponse:
        now = int(time.time())
        nonce = secrets.token_hex(16)
        payload = f"descript-a2a-reply:{self.agent_id}:{hello.agent_id}:{hello.nonce}:{nonce}:{now}"
        sig = self.signer.sign(payload, encoding="base64")
        return A2AHandshakeResponse(
            responder_agent_id=self.agent_id,
            peer_agent_id=hello.agent_id,
            nonce=nonce,
            timestamp=now,
            signature=sig,
        )

    def _prepare_response_verification(
        self,
        original_hello: A2AHandshakeHello,
        response: A2AHandshakeResponse | dict[str, Any],
        *,
        max_age_seconds: int,
    ) -> tuple[A2AHandshakeResponse, str]:
        if isinstance(response, dict):
            response = A2AHandshakeResponse.from_dict(response)
        now = int(time.time())
        if abs(now - response.timestamp) > max_age_seconds:
            raise ExpiredChallengeError("Peer A2A response has expired or timestamp skewed")
        if response.peer_agent_id != self.agent_id:
            raise AuthenticationError(f"Peer response bound to wrong agent: '{response.peer_agent_id}'")
        payload = (
            f"descript-a2a-reply:{response.responder_agent_id}:{self.agent_id}:"
            f"{original_hello.nonce}:{response.nonce}:{response.timestamp}"
        )
        return response, payload

    def verify_peer_response(
        self,
        original_hello: A2AHandshakeHello,
        response: A2AHandshakeResponse | dict[str, Any],
        *,
        max_age_seconds: int = 60,
    ) -> AgentClaims:
        parsed, payload = self._prepare_response_verification(
            original_hello, response, max_age_seconds=max_age_seconds
        )
        return self.security._verify_with_descript_sync(
            agent_id=parsed.responder_agent_id,
            canonical_message=payload,
            signature=parsed.signature,
            required_scopes=None,
        )

    async def verify_peer_response_async(
        self,
        original_hello: A2AHandshakeHello,
        response: A2AHandshakeResponse | dict[str, Any],
        *,
        max_age_seconds: int = 60,
    ) -> AgentClaims:
        parsed, payload = self._prepare_response_verification(
            original_hello, response, max_age_seconds=max_age_seconds
        )
        return await self.security._verify_with_descript_async(
            agent_id=parsed.responder_agent_id,
            canonical_message=payload,
            signature=parsed.signature,
            required_scopes=None,
        )
