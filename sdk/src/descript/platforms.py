from __future__ import annotations

from .exceptions import UnsupportedBackendOperationError
from .models.credentials import PlatformCredential
from .models.platform import Platform
from .transport.http import AsyncTransport, SyncTransport


class SyncPlatformsResource:
    """Platform registration and platform credential lifecycle client.

    [BACKEND DEPENDENCY]: The current Descript backend exposes ``/api/v1/auth/platform/*``
    session flows (available on ``client.authentication`` / ``client.platform_auth``) but does
    not yet implement persistent ``/api/v1/platforms`` resource CRUD or server-side platform
    ``client_id`` / ``client_secret`` issuance.
    """

    def __init__(self, transport: SyncTransport) -> None:
        self._t = transport

    def create(
        self,
        *,
        name: str,
        slug: str,
        domain: str | None = None,
        allowed_audiences: list[str] | None = None,
        description: str | None = None,
    ) -> tuple[Platform, PlatformCredential]:
        del name, slug, domain, allowed_audiences, description
        raise UnsupportedBackendOperationError("platforms.create", "POST /api/v1/platforms")

    def list(self) -> list[Platform]:
        raise UnsupportedBackendOperationError("platforms.list", "GET /api/v1/platforms")

    def get(self, platform_id: str) -> Platform:
        raise UnsupportedBackendOperationError("platforms.get", f"GET /api/v1/platforms/{platform_id}")

    def rotate_secret(self, platform_id: str) -> PlatformCredential:
        raise UnsupportedBackendOperationError(
            "platforms.rotate_secret",
            f"POST /api/v1/platforms/{platform_id}/credentials/rotate",
        )

    def revoke_credential(self, platform_id: str, credential_id: str) -> PlatformCredential:
        raise UnsupportedBackendOperationError(
            "platforms.revoke_credential",
            f"POST /api/v1/platforms/{platform_id}/credentials/{credential_id}/revoke",
        )


class AsyncPlatformsResource:
    """Asynchronous platform registration and platform credential lifecycle client.

    See ``SyncPlatformsResource`` and ``docs/BACKEND_COMPATIBILITY.md`` for backend status.
    """

    def __init__(self, transport: AsyncTransport) -> None:
        self._t = transport

    async def create(
        self,
        *,
        name: str,
        slug: str,
        domain: str | None = None,
        allowed_audiences: list[str] | None = None,
        description: str | None = None,
    ) -> tuple[Platform, PlatformCredential]:
        del name, slug, domain, allowed_audiences, description
        raise UnsupportedBackendOperationError("platforms.create", "POST /api/v1/platforms")

    async def list(self) -> list[Platform]:
        raise UnsupportedBackendOperationError("platforms.list", "GET /api/v1/platforms")

    async def get(self, platform_id: str) -> Platform:
        raise UnsupportedBackendOperationError("platforms.get", f"GET /api/v1/platforms/{platform_id}")

    async def rotate_secret(self, platform_id: str) -> PlatformCredential:
        raise UnsupportedBackendOperationError(
            "platforms.rotate_secret",
            f"POST /api/v1/platforms/{platform_id}/credentials/rotate",
        )

    async def revoke_credential(self, platform_id: str, credential_id: str) -> PlatformCredential:
        raise UnsupportedBackendOperationError(
            "platforms.revoke_credential",
            f"POST /api/v1/platforms/{platform_id}/credentials/{credential_id}/revoke",
        )
