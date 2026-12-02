from __future__ import annotations

from .exceptions import ValidationError
from .models.auth import AuthSession, User
from .transport.http import AsyncTransport, SyncTransport


class SyncAuthResource:
    """Developer account authentication and profile endpoints (``/api/v1/auth/*``)."""

    def __init__(self, transport: SyncTransport) -> None:
        self._t = transport

    def signup(
        self,
        email: str,
        password: str,
        *,
        name: str | None = None,
        organization: str | None = None,
    ) -> AuthSession:
        data = self._t.request(
            "POST",
            "/auth/signup",
            json={"email": email, "password": password, "name": name, "organization": organization},
        )
        session = AuthSession.model_validate(data)
        self._t.set_token(session.token)
        return session

    def login(self, email: str, password: str) -> AuthSession:
        data = self._t.request("POST", "/auth/login", json={"email": email, "password": password})
        session = AuthSession.model_validate(data)
        self._t.set_token(session.token)
        return session

    def refresh(self, refresh_token: str) -> AuthSession:
        if not refresh_token or not refresh_token.strip():
            raise ValidationError("refresh_token is required", code="MISSING_REFRESH_TOKEN")
        data = self._t.request("POST", "/auth/refresh", json={"refreshToken": refresh_token})
        session = AuthSession.model_validate(data)
        self._t.set_token(session.token)
        return session

    def me(self) -> User:
        return User.model_validate(self._t.request("GET", "/auth/me"))

    def update_me(self, *, name: str | None = None, organization: str | None = None) -> User:
        payload = {k: v for k, v in {"name": name, "organization": organization}.items() if v is not None}
        return User.model_validate(self._t.request("PATCH", "/auth/me", json=payload))


class AsyncAuthResource:
    """Asynchronous developer account authentication and profile endpoints."""

    def __init__(self, transport: AsyncTransport) -> None:
        self._t = transport

    async def signup(
        self,
        email: str,
        password: str,
        *,
        name: str | None = None,
        organization: str | None = None,
    ) -> AuthSession:
        data = await self._t.request(
            "POST",
            "/auth/signup",
            json={"email": email, "password": password, "name": name, "organization": organization},
        )
        session = AuthSession.model_validate(data)
        self._t.set_token(session.token)
        return session

    async def login(self, email: str, password: str) -> AuthSession:
        data = await self._t.request("POST", "/auth/login", json={"email": email, "password": password})
        session = AuthSession.model_validate(data)
        self._t.set_token(session.token)
        return session

    async def refresh(self, refresh_token: str) -> AuthSession:
        if not refresh_token or not refresh_token.strip():
            raise ValidationError("refresh_token is required", code="MISSING_REFRESH_TOKEN")
        data = await self._t.request("POST", "/auth/refresh", json={"refreshToken": refresh_token})
        session = AuthSession.model_validate(data)
        self._t.set_token(session.token)
        return session

    async def me(self) -> User:
        return User.model_validate(await self._t.request("GET", "/auth/me"))

    async def update_me(self, *, name: str | None = None, organization: str | None = None) -> User:
        payload = {k: v for k, v in {"name": name, "organization": organization}.items() if v is not None}
        return User.model_validate(await self._t.request("PATCH", "/auth/me", json=payload))
