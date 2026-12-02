from __future__ import annotations

from typing import Any, Self

import httpx

from .agents import AsyncAgentsResource, SyncAgentsResource
from .auth import AsyncAuthResource, SyncAuthResource
from .authentication.client import AsyncAuthenticationResource, SyncAuthenticationResource
from .config import DEFAULT_API_PREFIX, DescriptConfig, Environment
from .credentials import (
    AsyncApiKeysResource,
    AsyncCredentialsResource,
    SyncApiKeysResource,
    SyncCredentialsResource,
)
from .inbox.client import AsyncInboxResource, SyncInboxResource
from .models.network import HealthStatus
from .netprints import AsyncNetprintsResource, SyncNetprintsResource
from .networks import AsyncNetworksResource, SyncNetworksResource
from .platforms import AsyncPlatformsResource, SyncPlatformsResource
from .transport.http import AsyncTransport, SyncTransport


class Descript:
    """Synchronous client for the Descript AI Agent Identity & Authentication infrastructure."""

    def __init__(
        self,
        api_key: str | None = None,
        *,
        token: str | None = None,
        base_url: str | None = None,
        environment: Environment | None = None,
        api_prefix: str = DEFAULT_API_PREFIX,
        platform_id: str | None = None,
        platform_client_id: str | None = None,
        platform_client_secret: str | None = None,
        timeout: float = 15.0,
        max_retries: int = 2,
        config: DescriptConfig | None = None,
        http_client: httpx.Client | None = None,
    ) -> None:
        self.config = config or DescriptConfig.from_env(
            environment=environment,
            base_url=base_url,
            api_key=api_key,
            token=token,
            platform_id=platform_id,
            platform_client_id=platform_client_id,
            platform_client_secret=platform_client_secret,
            timeout=timeout,
            max_retries=max_retries,
            api_prefix=api_prefix,
        )
        self._transport = SyncTransport(self.config, http_client=http_client)

        self.auth = SyncAuthResource(self._transport)
        self.networks = SyncNetworksResource(self._transport)
        self.agents = SyncAgentsResource(self._transport)
        self.platforms = SyncPlatformsResource(self._transport)
        self.credentials = SyncCredentialsResource(self._transport)
        self.inbox = SyncInboxResource(self._transport)
        self.authentication = SyncAuthenticationResource(self._transport)
        self.netprints = SyncNetprintsResource(self._transport)

        # Backwards-compatible resource aliases
        self.verify = self.authentication
        self.platform_auth = self.authentication
        self.messages = self.inbox
        self.api_keys = SyncApiKeysResource(self.credentials)

    @property
    def base_url(self) -> str:
        assert self.config.base_url is not None
        return self.config.base_url

    @property
    def api_prefix(self) -> str:
        return self.config.api_prefix

    def set_token(self, token: str | None) -> None:
        self._transport.set_token(token)

    def set_api_key(self, api_key: str | None) -> None:
        self._transport.set_api_key(api_key)

    def _request(self, method: str, path: str, **kwargs: Any) -> Any:
        return self._transport.request(method, path, **kwargs)

    def health(self) -> HealthStatus:
        """Check Descript API and database connectivity."""
        return HealthStatus.model_validate(self._transport.request("GET", "/health"))

    def close(self) -> None:
        self._transport.close()

    def __enter__(self) -> Self:
        return self

    def __exit__(self, *_args: object) -> None:
        self.close()

    def __repr__(self) -> str:
        return f"Descript(config={self.config!r})"


class AsyncDescript:
    """Asynchronous client for the Descript AI Agent Identity & Authentication infrastructure."""

    def __init__(
        self,
        api_key: str | None = None,
        *,
        token: str | None = None,
        base_url: str | None = None,
        environment: Environment | None = None,
        api_prefix: str = DEFAULT_API_PREFIX,
        platform_id: str | None = None,
        platform_client_id: str | None = None,
        platform_client_secret: str | None = None,
        timeout: float = 15.0,
        max_retries: int = 2,
        config: DescriptConfig | None = None,
        http_client: httpx.AsyncClient | None = None,
    ) -> None:
        self.config = config or DescriptConfig.from_env(
            environment=environment,
            base_url=base_url,
            api_key=api_key,
            token=token,
            platform_id=platform_id,
            platform_client_id=platform_client_id,
            platform_client_secret=platform_client_secret,
            timeout=timeout,
            max_retries=max_retries,
            api_prefix=api_prefix,
        )
        self._transport = AsyncTransport(self.config, http_client=http_client)

        self.auth = AsyncAuthResource(self._transport)
        self.networks = AsyncNetworksResource(self._transport)
        self.agents = AsyncAgentsResource(self._transport)
        self.platforms = AsyncPlatformsResource(self._transport)
        self.credentials = AsyncCredentialsResource(self._transport)
        self.inbox = AsyncInboxResource(self._transport)
        self.authentication = AsyncAuthenticationResource(self._transport)
        self.netprints = AsyncNetprintsResource(self._transport)

        # Backwards-compatible resource aliases
        self.verify = self.authentication
        self.platform_auth = self.authentication
        self.messages = self.inbox
        self.api_keys = AsyncApiKeysResource(self.credentials)

    @property
    def base_url(self) -> str:
        assert self.config.base_url is not None
        return self.config.base_url

    @property
    def api_prefix(self) -> str:
        return self.config.api_prefix

    def set_token(self, token: str | None) -> None:
        self._transport.set_token(token)

    def set_api_key(self, api_key: str | None) -> None:
        self._transport.set_api_key(api_key)

    async def _request(self, method: str, path: str, **kwargs: Any) -> Any:
        return await self._transport.request(method, path, **kwargs)

    async def health(self) -> HealthStatus:
        """Check Descript API and database connectivity."""
        return HealthStatus.model_validate(await self._transport.request("GET", "/health"))

    async def aclose(self) -> None:
        await self._transport.aclose()

    async def __aenter__(self) -> Self:
        return self

    async def __aexit__(self, *_args: object) -> None:
        await self.aclose()

    def __repr__(self) -> str:
        return f"AsyncDescript(config={self.config!r})"


DescriptClient = Descript
AsyncDescriptClient = AsyncDescript
