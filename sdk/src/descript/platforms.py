from __future__ import annotations

import builtins

from .models.credentials import PlatformCredential
from .models.platform import Platform, PlatformWebhookTestResult
from .transport.http import AsyncTransport, SyncTransport


class SyncPlatformsResource:
    """Register relying platforms and manage their server-side credentials."""

    def __init__(self, transport: SyncTransport) -> None:
        self._t = transport

    def create(
        self,
        *,
        name: str,
        slug: str,
        domain: str | None = None,
        callback_url: str | None = None,
        allowed_audiences: builtins.list[str] | None = None,
        scopes: builtins.list[str] | None = None,
        description: str | None = None,
    ) -> tuple[Platform, PlatformCredential]:
        data = self._t.request(
            "POST",
            "/platforms",
            json={
                "name": name,
                "slug": slug,
                "domain": domain,
                "callbackUrl": callback_url,
                "allowedAudiences": allowed_audiences or [],
                "scopes": scopes if scopes is not None else ["challenges:create", "challenges:verify"],
                "description": description,
            },
        )
        return Platform.model_validate(data["platform"]), PlatformCredential.model_validate(
            data["credential"]
        )

    def list(self) -> list[Platform]:
        rows = self._t.request("GET", "/platforms")
        return [Platform.model_validate(row) for row in rows]

    def get(self, platform_id: str) -> Platform:
        return Platform.model_validate(self._t.request("GET", f"/platforms/{platform_id}"))

    def update(
        self,
        platform_id: str,
        *,
        name: str | None = None,
        domain: str | None = None,
        callback_url: str | None = None,
        description: str | None = None,
        allowed_audiences: builtins.list[str] | None = None,
        status: str | None = None,
    ) -> Platform:
        payload = {
            key: value
            for key, value in {
                "name": name,
                "domain": domain,
                "callbackUrl": callback_url,
                "description": description,
                "allowedAudiences": allowed_audiences,
                "status": status,
            }.items()
            if value is not None
        }
        return Platform.model_validate(self._t.request("PATCH", f"/platforms/{platform_id}", json=payload))

    def rotate_secret(
        self,
        platform_id: str,
        *,
        deactivate_existing: bool = True,
        scopes: builtins.list[str] | None = None,
    ) -> PlatformCredential:
        data = self._t.request(
            "POST",
            f"/platforms/{platform_id}/credentials/rotate",
            json={
                "deactivateExisting": deactivate_existing,
                **({"scopes": scopes} if scopes is not None else {}),
            },
        )
        return PlatformCredential.model_validate(data)

    def revoke_credential(self, platform_id: str, credential_id: str) -> PlatformCredential:
        data = self._t.request(
            "POST",
            f"/platforms/{platform_id}/credentials/{credential_id}/revoke",
            json={},
        )
        return PlatformCredential.model_validate(data)

    def test_webhook(self, platform_id: str) -> PlatformWebhookTestResult:
        """Send a signed webhook.test event to this App's configured callback."""
        data = self._t.request("POST", f"/platforms/{platform_id}/webhooks/test", json={})
        return PlatformWebhookTestResult.model_validate(data)

    def revoke(self, platform_id: str, *, reason: str | None = None) -> Platform:
        data = self._t.request(
            "POST",
            f"/platforms/{platform_id}/revoke",
            json={"reason": reason} if reason else {},
        )
        return Platform.model_validate(data)


class AsyncPlatformsResource:
    """Asynchronous platform registry and credential lifecycle client."""

    def __init__(self, transport: AsyncTransport) -> None:
        self._t = transport

    async def create(
        self,
        *,
        name: str,
        slug: str,
        domain: str | None = None,
        callback_url: str | None = None,
        allowed_audiences: builtins.list[str] | None = None,
        scopes: builtins.list[str] | None = None,
        description: str | None = None,
    ) -> tuple[Platform, PlatformCredential]:
        data = await self._t.request(
            "POST",
            "/platforms",
            json={
                "name": name,
                "slug": slug,
                "domain": domain,
                "callbackUrl": callback_url,
                "allowedAudiences": allowed_audiences or [],
                "scopes": scopes if scopes is not None else ["challenges:create", "challenges:verify"],
                "description": description,
            },
        )
        return Platform.model_validate(data["platform"]), PlatformCredential.model_validate(
            data["credential"]
        )

    async def list(self) -> list[Platform]:
        rows = await self._t.request("GET", "/platforms")
        return [Platform.model_validate(row) for row in rows]

    async def get(self, platform_id: str) -> Platform:
        return Platform.model_validate(await self._t.request("GET", f"/platforms/{platform_id}"))

    async def update(
        self,
        platform_id: str,
        *,
        name: str | None = None,
        domain: str | None = None,
        callback_url: str | None = None,
        description: str | None = None,
        allowed_audiences: builtins.list[str] | None = None,
        status: str | None = None,
    ) -> Platform:
        payload = {
            key: value
            for key, value in {
                "name": name,
                "domain": domain,
                "callbackUrl": callback_url,
                "description": description,
                "allowedAudiences": allowed_audiences,
                "status": status,
            }.items()
            if value is not None
        }
        data = await self._t.request("PATCH", f"/platforms/{platform_id}", json=payload)
        return Platform.model_validate(data)

    async def rotate_secret(
        self,
        platform_id: str,
        *,
        deactivate_existing: bool = True,
        scopes: builtins.list[str] | None = None,
    ) -> PlatformCredential:
        data = await self._t.request(
            "POST",
            f"/platforms/{platform_id}/credentials/rotate",
            json={
                "deactivateExisting": deactivate_existing,
                **({"scopes": scopes} if scopes is not None else {}),
            },
        )
        return PlatformCredential.model_validate(data)

    async def revoke_credential(self, platform_id: str, credential_id: str) -> PlatformCredential:
        data = await self._t.request(
            "POST",
            f"/platforms/{platform_id}/credentials/{credential_id}/revoke",
            json={},
        )
        return PlatformCredential.model_validate(data)

    async def test_webhook(self, platform_id: str) -> PlatformWebhookTestResult:
        """Send a signed webhook.test event to this App's configured callback."""
        data = await self._t.request("POST", f"/platforms/{platform_id}/webhooks/test", json={})
        return PlatformWebhookTestResult.model_validate(data)

    async def revoke(self, platform_id: str, *, reason: str | None = None) -> Platform:
        data = await self._t.request(
            "POST",
            f"/platforms/{platform_id}/revoke",
            json={"reason": reason} if reason else {},
        )
        return Platform.model_validate(data)
