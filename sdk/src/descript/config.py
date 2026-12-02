from __future__ import annotations

import os
from typing import Literal
from urllib.parse import urlparse

from pydantic import BaseModel, Field, model_validator

from .exceptions import ValidationError

Environment = Literal["production", "development", "custom"]

PRODUCTION_BASE_URL = "https://descript-ffch.onrender.com"
DEVELOPMENT_BASE_URL = "http://localhost:8000"
DEFAULT_API_PREFIX = "/api/v1"
SDK_VERSION = "0.1.0"

_LOCAL_HOSTS = {"localhost", "127.0.0.1", "0.0.0.0", "::1"}


def _is_local_or_insecure(url: str) -> tuple[bool, bool]:
    parsed = urlparse(url)
    host = (parsed.hostname or "").lower()
    is_local = host in _LOCAL_HOSTS or host.endswith(".local")
    is_insecure = parsed.scheme.lower() != "https"
    return is_local, is_insecure


class DescriptConfig(BaseModel):
    """Runtime configuration for Descript sync and async clients."""

    environment: Environment = "production"
    base_url: str | None = None
    api_prefix: str = DEFAULT_API_PREFIX
    api_key: str | None = Field(default=None, repr=False)
    token: str | None = Field(default=None, repr=False)
    platform_id: str | None = None
    platform_client_id: str | None = None
    platform_client_secret: str | None = Field(default=None, repr=False)
    timeout: float = Field(default=15.0, gt=0.0, le=300.0)
    max_retries: int = Field(default=2, ge=0, le=5)
    max_connections: int = Field(default=20, ge=1, le=200)
    max_keepalive_connections: int = Field(default=10, ge=0, le=100)
    user_agent: str = f"descript-sdk/{SDK_VERSION}"

    @model_validator(mode="after")
    def _validate_and_resolve(self) -> DescriptConfig:
        if self.base_url is None:
            if self.environment == "development":
                self.base_url = DEVELOPMENT_BASE_URL
            elif self.environment == "production":
                self.base_url = PRODUCTION_BASE_URL
            else:
                raise ValidationError(
                    "base_url must be provided when environment='custom'",
                    code="INVALID_CONFIG",
                )

        cleaned_url = self.base_url.strip().rstrip("/")
        parsed = urlparse(cleaned_url)
        if parsed.scheme not in ("http", "https") or not parsed.netloc:
            raise ValidationError(
                f"Invalid Descript base_url '{self.base_url}'. Expected an http(s) URL.",
                code="INVALID_CONFIG",
            )

        is_local, is_insecure = _is_local_or_insecure(cleaned_url)
        if self.environment == "production" and (is_local or is_insecure):
            raise ValidationError(
                "Production clients cannot target a local or non-HTTPS Descript backend. "
                "Set environment='development' explicitly for local servers.",
                code="INSECURE_PRODUCTION_URL",
            )

        self.base_url = cleaned_url
        self.api_prefix = "/" + self.api_prefix.strip("/") if self.api_prefix.strip("/") else ""
        return self

    @classmethod
    def from_env(
        cls,
        *,
        environment: Environment | None = None,
        base_url: str | None = None,
        api_key: str | None = None,
        token: str | None = None,
        platform_id: str | None = None,
        platform_client_id: str | None = None,
        platform_client_secret: str | None = None,
        timeout: float | None = None,
        max_retries: int | None = None,
        api_prefix: str = DEFAULT_API_PREFIX,
    ) -> DescriptConfig:
        """Build configuration from explicit arguments falling back to environment variables."""
        resolved_base_url = base_url or os.getenv("DESCRIPT_BASE_URL") or None
        raw_env = environment or os.getenv("DESCRIPT_ENVIRONMENT")

        resolved_env: Environment
        if raw_env in ("production", "development", "custom"):
            resolved_env = raw_env  # type: ignore[assignment]
        elif raw_env is not None:
            raise ValidationError(
                f"Unsupported DESCRIPT_ENVIRONMENT '{raw_env}'. "
                "Expected 'production', 'development', or 'custom'.",
                code="INVALID_ENVIRONMENT",
            )
        elif resolved_base_url is not None:
            is_local, is_insecure = _is_local_or_insecure(resolved_base_url)
            resolved_env = "development" if (is_local or is_insecure) else "production"
        else:
            resolved_env = "production"

        resolved_timeout = timeout if timeout is not None else float(os.getenv("DESCRIPT_TIMEOUT", "15.0"))
        resolved_retries = (
            max_retries if max_retries is not None else int(os.getenv("DESCRIPT_MAX_RETRIES", "2"))
        )

        return cls(
            environment=resolved_env,
            base_url=resolved_base_url,
            api_prefix=api_prefix,
            api_key=api_key if api_key is not None else os.getenv("DESCRIPT_API_KEY"),
            token=token if token is not None else os.getenv("DESCRIPT_TOKEN"),
            platform_id=platform_id if platform_id is not None else os.getenv("DESCRIPT_PLATFORM_ID"),
            platform_client_id=(
                platform_client_id
                if platform_client_id is not None
                else os.getenv("DESCRIPT_PLATFORM_CLIENT_ID")
            ),
            platform_client_secret=(
                platform_client_secret
                if platform_client_secret is not None
                else os.getenv("DESCRIPT_PLATFORM_CLIENT_SECRET")
            ),
            timeout=resolved_timeout,
            max_retries=resolved_retries,
        )

    def __repr__(self) -> str:
        api_key_state = "***REDACTED***" if self.api_key else None
        token_state = "***REDACTED***" if self.token else None
        secret_state = "***REDACTED***" if self.platform_client_secret else None
        return (
            f"DescriptConfig(environment={self.environment!r}, base_url={self.base_url!r}, "
            f"api_key={api_key_state!r}, token={token_state!r}, "
            f"platform_id={self.platform_id!r}, platform_client_secret={secret_state!r})"
        )
