from __future__ import annotations

from collections.abc import Mapping
from typing import Any

_SENSITIVE_KEYWORDS = (
    "private_key",
    "privatekey",
    "secret",
    "api_key",
    "apikey",
    "password",
    "token",
    "authorization",
    "x-api-key",
    "signature",
)


def redact_sensitive_value(key: str, value: Any) -> Any:
    """Redact credential and secret values before exposing them in logs or error details."""
    lowered = key.lower().replace("-", "_")
    if any(token in lowered for token in _SENSITIVE_KEYWORDS):
        return "***REDACTED***"
    if isinstance(value, Mapping):
        return redact_sensitive_mapping(value)
    if isinstance(value, list):
        return [redact_sensitive_mapping(v) if isinstance(v, Mapping) else v for v in value]
    return value


def redact_sensitive_mapping(data: Mapping[str, Any] | None) -> dict[str, Any]:
    """Return a shallow-sanitized copy of a mapping with secret fields redacted."""
    if not data:
        return {}
    return {str(k): redact_sensitive_value(str(k), v) for k, v in data.items()}


class DescriptError(Exception):
    """Base exception for all Descript SDK errors."""

    def __init__(
        self,
        message: str,
        *,
        status_code: int | None = None,
        code: str | None = None,
        request_id: str | None = None,
        details: dict[str, Any] | None = None,
    ) -> None:
        super().__init__(message)
        self.message = message
        self.status_code = status_code
        self.code = code
        self.request_id = request_id
        self.details = redact_sensitive_mapping(details)

    def __str__(self) -> str:
        parts = [self.message]
        meta: list[str] = []
        if self.code:
            meta.append(f"code={self.code}")
        if self.status_code is not None:
            meta.append(f"status={self.status_code}")
        if self.request_id:
            meta.append(f"request_id={self.request_id}")
        if meta:
            parts.append(f"({', '.join(meta)})")
        return " ".join(parts)


class APIError(DescriptError):
    """Raised when the Descript API returns an unexpected HTTP error response."""


class NetworkError(DescriptError):
    """Raised when a transport or network connectivity failure prevents a request."""


class DescriptTimeoutError(NetworkError):
    """Raised when a request to Descript exceeds the configured timeout.

    Named ``DescriptTimeoutError`` to avoid shadowing Python's built-in ``TimeoutError``.
    """


class AuthenticationError(DescriptError):
    """Raised when caller or agent authentication fails (typically HTTP 401)."""


class AuthorizationError(DescriptError):
    """Raised when an authenticated actor lacks permission or is inactive/suspended (HTTP 403)."""


class ValidationError(DescriptError):
    """Raised when client or server input validation fails (HTTP 400/422)."""


class NotFoundError(DescriptError):
    """Raised when a requested agent, network, credential, or challenge does not exist (HTTP 404)."""


class ConflictError(DescriptError):
    """Raised on resource conflicts such as duplicate agent names (HTTP 409)."""


class RateLimitError(APIError):
    """Raised when the Descript API enforces rate limiting (HTTP 429)."""

    def __init__(
        self,
        message: str,
        *,
        retry_after: float | None = None,
        status_code: int | None = 429,
        code: str | None = "RATE_LIMIT_EXCEEDED",
        request_id: str | None = None,
        details: dict[str, Any] | None = None,
    ) -> None:
        super().__init__(
            message,
            status_code=status_code,
            code=code,
            request_id=request_id,
            details=details,
        )
        self.retry_after = retry_after


class CryptographicError(DescriptError):
    """Raised when Ed25519 key parsing, signing, or verification fails locally."""


class InvalidChallengeError(ValidationError):
    """Raised when a challenge payload is malformed, missing bindings, or mismatched for an audience."""


class ExpiredChallengeError(AuthenticationError):
    """Raised when an authentication challenge or timestamp has expired."""


class InvalidSignatureError(AuthenticationError):
    """Raised when an Ed25519 signature fails verification."""


class CredentialRevokedError(AuthenticationError):
    """Raised when an agent credential, API key, or agent identity has been revoked or deactivated."""


class ResidenceUnavailableError(ConflictError):
    """Raised when a requested agent Residence in a Network is invalid, reserved, or unavailable."""


class UnsupportedBackendOperationError(DescriptError):
    """Raised when an operation requires a backend endpoint not yet exposed by the Descript server."""

    def __init__(
        self,
        operation: str,
        proposed_endpoint: str,
        message: str | None = None,
    ) -> None:
        detail_msg = message or (
            f"Operation '{operation}' is not supported by the current Descript backend "
            f"(proposed backend endpoint: {proposed_endpoint}). "
            "See docs/BACKEND_COMPATIBILITY.md for the required server contract."
        )
        super().__init__(
            detail_msg,
            code="UNSUPPORTED_BACKEND_OPERATION",
            details={"operation": operation, "proposed_endpoint": proposed_endpoint},
        )
        self.operation = operation
        self.proposed_endpoint = proposed_endpoint


# Convenience alias avoiding Python built-in shadow
RequestTimeoutError = DescriptTimeoutError
