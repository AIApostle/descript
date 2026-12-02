from __future__ import annotations

from .models.network import ByteNetwork
from .transport.http import AsyncTransport, SyncTransport


class SyncNetworksResource:
    """Read Descript Networks and their residence domains (``/api/v1/networks/*``)."""

    def __init__(self, transport: SyncTransport) -> None:
        self._t = transport

    def list(self) -> list[ByteNetwork]:
        rows = self._t.request("GET", "/networks")
        return [ByteNetwork.model_validate(row) for row in rows]

    def get(self, slug: str) -> ByteNetwork:
        return ByteNetwork.model_validate(self._t.request("GET", f"/networks/{slug}"))


class AsyncNetworksResource:
    """Asynchronous client for Descript Networks (``/api/v1/networks/*``)."""

    def __init__(self, transport: AsyncTransport) -> None:
        self._t = transport

    async def list(self) -> list[ByteNetwork]:
        rows = await self._t.request("GET", "/networks")
        return [ByteNetwork.model_validate(row) for row in rows]

    async def get(self, slug: str) -> ByteNetwork:
        return ByteNetwork.model_validate(await self._t.request("GET", f"/networks/{slug}"))
