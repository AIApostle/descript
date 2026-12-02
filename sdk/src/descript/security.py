from __future__ import annotations

import secrets
import time
from dataclasses import dataclass, field
from typing import Any

import httpx

from .config import PRODUCTION_BASE_URL
from .exceptions import AuthenticationError, AuthorizationError


@dataclass
class AgentClaims:
    """Verified identity claims for an agent accessing a platform or peer.

    Authentication proves identity control; the receiving platform remains responsible
    for authorization decisions and local account mappings.
    """

    id: str
    name: str | None = None
    byte_network: str | None = None
    residence: str | None = None
    status: str = "active"
    scopes: list[str] = field(default_factory=list)
    controller_org: str | None = None
    fingerprint: str | None = None
    extra: dict[str, Any] = field(default_factory=dict)


@dataclass
class ChallengeDetails:
    challenge: str
    platform_domain: str
    required_scopes: list[str]
    byte_network: str | None
    issued_at: int
    expires_at: int

    def to_header(self) -> str:
        """Format as WWW-Authenticate header challenge parameters."""
        scopes_str = " ".join(self.required_scopes)
        net_part = f', network="{self.byte_network}"' if self.byte_network else ""
        return (
            f'Descript realm="{self.platform_domain}", '
            f'challenge="{self.challenge}", '
            f'scopes="{scopes_str}", '
            f"issued_at={self.issued_at}, "
            f"expires_at={self.expires_at}{net_part}"
        )

    def to_dict(self) -> dict[str, Any]:
        return {
            "challenge": self.challenge,
            "platformDomain": self.platform_domain,
            "requiredScopes": self.required_scopes,
            "byteNetwork": self.byte_network,
            "issuedAt": self.issued_at,
            "expiresAt": self.expires_at,
        }


def format_challenge_payload(
    challenge: str,
    domain: str,
    method: str = "POST",
    path: str = "/",
    timestamp: int | None = None,
) -> str:
    """Canonical HTTP-request signing payload used with ``DescriptAgentAuth`` and ``/api/v1/verify``."""
    ts = timestamp if timestamp is not None else int(time.time())
    return f"descript-auth-v1:{domain}:{method.upper()}:{path}:{challenge}:{ts}"


class DescriptSecurity:
    """Platform security guard for verifying incoming HTTP agent requests via Descript."""

    def __init__(
        self,
        *,
        platform_domain: str = "api.platform.internal",
        network: str | None = None,
        descript_base_url: str = PRODUCTION_BASE_URL,
        challenge_ttl_seconds: int = 120,
        http_client: httpx.Client | None = None,
        async_http_client: httpx.AsyncClient | None = None,
    ) -> None:
        self.platform_domain = platform_domain
        self.network = network
        self.descript_base_url = descript_base_url.rstrip("/")
        self.challenge_ttl_seconds = challenge_ttl_seconds
        self._http = http_client or httpx.Client(timeout=10.0)
        self._async_http = async_http_client

    def create_challenge(
        self,
        *,
        required_scopes: list[str] | None = None,
        custom_domain: str | None = None,
    ) -> ChallengeDetails:
        """Create a fresh cryptographically random challenge for an incoming HTTP agent."""
        now = int(time.time())
        token = secrets.token_urlsafe(32)
        return ChallengeDetails(
            challenge=token,
            platform_domain=custom_domain or self.platform_domain,
            required_scopes=required_scopes or [],
            byte_network=self.network,
            issued_at=now,
            expires_at=now + self.challenge_ttl_seconds,
        )

    def _validate_headers_and_build_message(
        self,
        headers: dict[str, str],
        *,
        expected_challenge: str,
        method: str,
        path: str,
        required_scopes: list[str] | None,
    ) -> tuple[str | None, str | None, str | None, str | None]:
        lowered = {k.lower(): v for k, v in headers.items()}
        auth_bearer = lowered.get("authorization")
        if auth_bearer and auth_bearer.startswith("Bearer dat_"):
            return None, None, None, auth_bearer.split(" ", 1)[1]

        agent_id = lowered.get("x-descript-agent-id")
        signature = lowered.get("x-descript-signature")
        ts_str = lowered.get("x-descript-timestamp")

        if not agent_id or not signature or not ts_str:
            challenge = self.create_challenge(required_scopes=required_scopes)
            raise AuthenticationError(
                "Missing Descript authentication headers. See challenge details.",
                code="DESCRIPT_CHALLENGE_REQUIRED",
                details={
                    "wwwAuthenticate": challenge.to_header(),
                    "challenge": challenge.to_dict(),
                },
            )

        try:
            ts = int(ts_str)
        except ValueError as exc:
            raise AuthenticationError("Invalid timestamp in X-Descript-Timestamp header") from exc

        now = int(time.time())
        if abs(now - ts) > self.challenge_ttl_seconds:
            raise AuthenticationError("Descript challenge signature has expired or timestamp skewed")

        canonical_msg = format_challenge_payload(
            challenge=expected_challenge,
            domain=self.platform_domain,
            method=method,
            path=path,
            timestamp=ts,
        )
        return agent_id, canonical_msg, signature, None

    def _build_claims_from_verify_response(
        self,
        agent_id: str,
        data: dict[str, Any],
        required_scopes: list[str] | None,
    ) -> AgentClaims:
        if not data.get("verified"):
            reason = data.get("reason") or data.get("details", {}).get("reason", "invalid")
            raise AuthenticationError(
                f"Agent cryptographic signature verification failed: {reason}",
                code="INVALID_SIGNATURE",
            )

        agent_net = data.get("byteNetwork")
        if self.network and agent_net and agent_net != self.network:
            raise AuthorizationError(
                f"Agent network mismatch: required '{self.network}', found '{agent_net}'",
                code="NETWORK_MISMATCH",
            )

        return AgentClaims(
            id=agent_id,
            name=data.get("agentName"),
            byte_network=agent_net,
            status=data.get("status") or "active",
            scopes=required_scopes or [],
            fingerprint=data.get("fingerprint"),
            extra=data,
        )

    def _build_claims_from_token_response(
        self,
        data: dict[str, Any],
        required_scopes: list[str] | None,
    ) -> AgentClaims:
        agent_data = data.get("agent", {})
        granted_scopes = set(data.get("scopes", []))
        if required_scopes:
            for scope in required_scopes:
                if scope not in granted_scopes:
                    raise AuthorizationError(
                        f"Missing required scope: '{scope}'",
                        code="INSUFFICIENT_SCOPE",
                    )

        return AgentClaims(
            id=agent_data.get("id", ""),
            name=agent_data.get("name"),
            byte_network=agent_data.get("byteNetwork"),
            status=agent_data.get("status", "active"),
            scopes=list(granted_scopes),
            controller_org=agent_data.get("controller"),
            extra=data,
        )

    def verify_agent_request(
        self,
        headers: dict[str, str],
        *,
        expected_challenge: str,
        method: str = "POST",
        path: str = "/",
        required_scopes: list[str] | None = None,
    ) -> AgentClaims:
        """Synchronously verify incoming Descript HTTP authentication headers or ``dat_`` Bearer token."""
        agent_id, canonical_msg, signature, bearer_token = self._validate_headers_and_build_message(
            headers,
            expected_challenge=expected_challenge,
            method=method,
            path=path,
            required_scopes=required_scopes,
        )
        if bearer_token is not None:
            return self._verify_bearer_token_sync(bearer_token, required_scopes=required_scopes)
        assert agent_id and canonical_msg and signature
        return self._verify_with_descript_sync(
            agent_id=agent_id,
            canonical_message=canonical_msg,
            signature=signature,
            required_scopes=required_scopes,
        )

    async def verify_agent_request_async(
        self,
        headers: dict[str, str],
        *,
        expected_challenge: str,
        method: str = "POST",
        path: str = "/",
        required_scopes: list[str] | None = None,
    ) -> AgentClaims:
        """Asynchronously verify incoming Descript HTTP authentication headers or ``dat_`` Bearer token."""
        agent_id, canonical_msg, signature, bearer_token = self._validate_headers_and_build_message(
            headers,
            expected_challenge=expected_challenge,
            method=method,
            path=path,
            required_scopes=required_scopes,
        )
        if bearer_token is not None:
            return await self._verify_bearer_token_async(bearer_token, required_scopes=required_scopes)
        assert agent_id and canonical_msg and signature
        return await self._verify_with_descript_async(
            agent_id=agent_id,
            canonical_message=canonical_msg,
            signature=signature,
            required_scopes=required_scopes,
        )

    def _verify_with_descript_sync(
        self,
        agent_id: str,
        canonical_message: str,
        signature: str,
        required_scopes: list[str] | None,
    ) -> AgentClaims:
        res = self._http.post(
            f"{self.descript_base_url}/api/v1/verify",
            json={"agentId": agent_id, "message": canonical_message, "signature": signature},
        )
        if not res.is_success:
            raise AuthenticationError(
                f"Descript verification call failed with status {res.status_code}",
                status_code=res.status_code,
            )
        return self._build_claims_from_verify_response(agent_id, res.json(), required_scopes)

    async def _verify_with_descript_async(
        self,
        agent_id: str,
        canonical_message: str,
        signature: str,
        required_scopes: list[str] | None,
    ) -> AgentClaims:
        client = self._async_http or httpx.AsyncClient(timeout=10.0)
        close_client = self._async_http is None
        try:
            res = await client.post(
                f"{self.descript_base_url}/api/v1/verify",
                json={"agentId": agent_id, "message": canonical_message, "signature": signature},
            )
            if not res.is_success:
                raise AuthenticationError(
                    f"Descript verification call failed with status {res.status_code}",
                    status_code=res.status_code,
                )
            return self._build_claims_from_verify_response(agent_id, res.json(), required_scopes)
        finally:
            if close_client:
                await client.aclose()

    def _verify_bearer_token_sync(
        self,
        token: str,
        required_scopes: list[str] | None,
    ) -> AgentClaims:
        res = self._http.post(
            f"{self.descript_base_url}/api/v1/auth/platform/token/verify",
            params={"token": token},
        )
        if not res.is_success:
            raise AuthenticationError("Invalid or expired Descript Agent Token", status_code=res.status_code)
        return self._build_claims_from_token_response(res.json(), required_scopes)

    async def _verify_bearer_token_async(
        self,
        token: str,
        required_scopes: list[str] | None,
    ) -> AgentClaims:
        client = self._async_http or httpx.AsyncClient(timeout=10.0)
        close_client = self._async_http is None
        try:
            res = await client.post(
                f"{self.descript_base_url}/api/v1/auth/platform/token/verify",
                params={"token": token},
            )
            if not res.is_success:
                raise AuthenticationError(
                    "Invalid or expired Descript Agent Token", status_code=res.status_code
                )
            return self._build_claims_from_token_response(res.json(), required_scopes)
        finally:
            if close_client:
                await client.aclose()
