from __future__ import annotations

import builtins
from datetime import datetime
from typing import Any

from .crypto.keys import KeyPair, parse_public_key_bytes
from .models.credentials import ApiKey, Credential
from .transport.http import AsyncTransport, SyncTransport


class SyncCredentialsResource:
    """Manage agent Ed25519 public-key credentials and developer API keys."""

    def __init__(self, transport: SyncTransport) -> None:
        self._t = transport

    def list(self, agent_id: str) -> list[Credential]:
        rows = self._t.request("GET", f"/agents/{agent_id}/credentials")
        return [Credential.model_validate(row) for row in rows]

    def add(
        self,
        agent_id: str,
        *,
        public_key: str,
        label: str | None = None,
        deactivate_existing: bool = False,
        expires_at: datetime | None = None,
    ) -> Credential:
        parse_public_key_bytes(public_key)
        payload: dict[str, Any] = {
            "publicKey": public_key,
            "algorithm": "ed25519",
            "label": label,
            "deactivateExisting": deactivate_existing,
        }
        if expires_at is not None:
            payload["expiresAt"] = expires_at.isoformat()
        data = self._t.request("POST", f"/agents/{agent_id}/credentials", json=payload)
        return Credential.model_validate(data)

    def rotate(self, agent_id: str, *, new_public_key: str, label: str | None = "Rotated Key") -> Credential:
        return self.add(agent_id, public_key=new_public_key, label=label, deactivate_existing=True)

    def rotate_with_generated_key(
        self,
        agent_id: str,
        *,
        label: str | None = "Rotated Key",
    ) -> tuple[Credential, KeyPair]:
        kp = KeyPair.generate()
        cred = self.rotate(agent_id, new_public_key=kp.public_key, label=label)
        return cred, kp

    def set_status(self, agent_id: str, credential_id: str, status: str) -> Credential:
        data = self._t.request(
            "PATCH",
            f"/agents/{agent_id}/credentials/{credential_id}",
            json={"status": status},
        )
        return Credential.model_validate(data)

    def revoke(self, agent_id: str, credential_id: str, *, reason: str | None = None) -> Credential:
        data = self._t.request(
            "POST",
            f"/agents/{agent_id}/credentials/{credential_id}/revoke",
            json={"reason": reason},
        )
        return Credential.model_validate(data)

    # Developer API key management (/api/v1/api-keys)
    def list_api_keys(self) -> builtins.list[ApiKey]:
        rows = self._t.request("GET", "/api-keys")
        return [ApiKey.model_validate(row) for row in rows]

    def create_api_key(self, name: str, *, scopes: builtins.list[str] | None = None) -> ApiKey:
        payload: dict[str, Any] = {"name": name}
        if scopes is not None:
            payload["scopes"] = scopes
        return ApiKey.model_validate(self._t.request("POST", "/api-keys", json=payload))

    def revoke_api_key(self, key_id: str) -> None:
        self._t.request("DELETE", f"/api-keys/{key_id}")


class AsyncCredentialsResource:
    """Asynchronous manager for agent public-key credentials and developer API keys."""

    def __init__(self, transport: AsyncTransport) -> None:
        self._t = transport

    async def list(self, agent_id: str) -> list[Credential]:
        rows = await self._t.request("GET", f"/agents/{agent_id}/credentials")
        return [Credential.model_validate(row) for row in rows]

    async def add(
        self,
        agent_id: str,
        *,
        public_key: str,
        label: str | None = None,
        deactivate_existing: bool = False,
        expires_at: datetime | None = None,
    ) -> Credential:
        parse_public_key_bytes(public_key)
        payload: dict[str, Any] = {
            "publicKey": public_key,
            "algorithm": "ed25519",
            "label": label,
            "deactivateExisting": deactivate_existing,
        }
        if expires_at is not None:
            payload["expiresAt"] = expires_at.isoformat()
        data = await self._t.request("POST", f"/agents/{agent_id}/credentials", json=payload)
        return Credential.model_validate(data)

    async def rotate(
        self, agent_id: str, *, new_public_key: str, label: str | None = "Rotated Key"
    ) -> Credential:
        return await self.add(agent_id, public_key=new_public_key, label=label, deactivate_existing=True)

    async def rotate_with_generated_key(
        self,
        agent_id: str,
        *,
        label: str | None = "Rotated Key",
    ) -> tuple[Credential, KeyPair]:
        kp = KeyPair.generate()
        cred = await self.rotate(agent_id, new_public_key=kp.public_key, label=label)
        return cred, kp

    async def set_status(self, agent_id: str, credential_id: str, status: str) -> Credential:
        data = await self._t.request(
            "PATCH",
            f"/agents/{agent_id}/credentials/{credential_id}",
            json={"status": status},
        )
        return Credential.model_validate(data)

    async def revoke(self, agent_id: str, credential_id: str, *, reason: str | None = None) -> Credential:
        data = await self._t.request(
            "POST",
            f"/agents/{agent_id}/credentials/{credential_id}/revoke",
            json={"reason": reason},
        )
        return Credential.model_validate(data)

    async def list_api_keys(self) -> builtins.list[ApiKey]:
        rows = await self._t.request("GET", "/api-keys")
        return [ApiKey.model_validate(row) for row in rows]

    async def create_api_key(self, name: str, *, scopes: builtins.list[str] | None = None) -> ApiKey:
        payload: dict[str, Any] = {"name": name}
        if scopes is not None:
            payload["scopes"] = scopes
        return ApiKey.model_validate(await self._t.request("POST", "/api-keys", json=payload))

    async def revoke_api_key(self, key_id: str) -> None:
        await self._t.request("DELETE", f"/api-keys/{key_id}")


class SyncApiKeysResource:
    """Backwards-compatible alias resource for ``/api/v1/api-keys``."""

    def __init__(self, creds: SyncCredentialsResource) -> None:
        self._creds = creds

    def list(self) -> list[ApiKey]:
        return self._creds.list_api_keys()

    def create(self, name: str, *, scopes: builtins.list[str] | None = None) -> ApiKey:
        return self._creds.create_api_key(name, scopes=scopes)

    def revoke(self, key_id: str) -> None:
        self._creds.revoke_api_key(key_id)


class AsyncApiKeysResource:
    """Backwards-compatible async alias resource for ``/api/v1/api-keys``."""

    def __init__(self, creds: AsyncCredentialsResource) -> None:
        self._creds = creds

    async def list(self) -> list[ApiKey]:
        return await self._creds.list_api_keys()

    async def create(self, name: str, *, scopes: builtins.list[str] | None = None) -> ApiKey:
        return await self._creds.create_api_key(name, scopes=scopes)

    async def revoke(self, key_id: str) -> None:
        await self._creds.revoke_api_key(key_id)
