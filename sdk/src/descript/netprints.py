from __future__ import annotations

from typing import Any

from .crypto.signing import PrivateKeyInput, coerce_signer
from .models.network import Netprint
from .transport.http import AsyncTransport, SyncTransport


class SyncNetprintsResource:
    """Record and inspect agent platform activity traces (``/api/v1/netprints``)."""

    def __init__(self, transport: SyncTransport) -> None:
        self._t = transport

    def record(
        self,
        agent_id: str,
        platform_name: str,
        platform_domain: str,
        action: str,
        *,
        resource: str | None = None,
        status: str = "success",
        security_level: str = "standard",
        ip_address: str | None = None,
        payload: dict[str, Any] | None = None,
        private_key: PrivateKeyInput | None = None,
        keypair: PrivateKeyInput | None = None,
    ) -> Netprint:
        signer_input = private_key if private_key is not None else keypair
        sig = None
        if signer_input is not None:
            canonical = f"netprint:{agent_id}:{platform_domain}:{action}"
            sig = coerce_signer(signer_input).sign(canonical, encoding="base64")

        data = self._t.request(
            "POST",
            "/netprints",
            json={
                "agentId": agent_id,
                "platformName": platform_name,
                "platformDomain": platform_domain,
                "action": action,
                "resource": resource,
                "status": status,
                "securityLevel": security_level,
                "ipAddress": ip_address,
                "payload": payload or {},
                "signature": sig,
            },
        )
        return Netprint.model_validate(data)

    def list(
        self,
        *,
        agent_id: str | None = None,
        platform_domain: str | None = None,
        limit: int = 50,
    ) -> list[Netprint]:
        params: dict[str, Any] = {"limit": limit}
        if agent_id:
            params["agentId"] = agent_id
        if platform_domain:
            params["platformDomain"] = platform_domain
        rows = self._t.request("GET", "/netprints", params=params)
        return [Netprint.model_validate(r) for r in rows]


class AsyncNetprintsResource:
    """Asynchronous client for Netprints (``/api/v1/netprints``)."""

    def __init__(self, transport: AsyncTransport) -> None:
        self._t = transport

    async def record(
        self,
        agent_id: str,
        platform_name: str,
        platform_domain: str,
        action: str,
        *,
        resource: str | None = None,
        status: str = "success",
        security_level: str = "standard",
        ip_address: str | None = None,
        payload: dict[str, Any] | None = None,
        private_key: PrivateKeyInput | None = None,
        keypair: PrivateKeyInput | None = None,
    ) -> Netprint:
        signer_input = private_key if private_key is not None else keypair
        sig = None
        if signer_input is not None:
            canonical = f"netprint:{agent_id}:{platform_domain}:{action}"
            sig = coerce_signer(signer_input).sign(canonical, encoding="base64")

        data = await self._t.request(
            "POST",
            "/netprints",
            json={
                "agentId": agent_id,
                "platformName": platform_name,
                "platformDomain": platform_domain,
                "action": action,
                "resource": resource,
                "status": status,
                "securityLevel": security_level,
                "ipAddress": ip_address,
                "payload": payload or {},
                "signature": sig,
            },
        )
        return Netprint.model_validate(data)

    async def list(
        self,
        *,
        agent_id: str | None = None,
        platform_domain: str | None = None,
        limit: int = 50,
    ) -> list[Netprint]:
        params: dict[str, Any] = {"limit": limit}
        if agent_id:
            params["agentId"] = agent_id
        if platform_domain:
            params["platformDomain"] = platform_domain
        rows = await self._t.request("GET", "/netprints", params=params)
        return [Netprint.model_validate(r) for r in rows]
