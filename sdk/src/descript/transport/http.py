from __future__ import annotations

import asyncio
import time
import uuid
from typing import Any

import httpx

from ..config import DescriptConfig
from ..exceptions import (
    APIError,
    AuthenticationError,
    AuthorizationError,
    ConflictError,
    CredentialRevokedError,
    DescriptTimeoutError,
    ExpiredChallengeError,
    InvalidChallengeError,
    InvalidSignatureError,
    NetworkError,
    NotFoundError,
    RateLimitError,
    ResidenceUnavailableError,
    ValidationError,
    redact_sensitive_mapping,
)

_IDEMPOTENT_METHODS = frozenset({"GET", "HEAD", "OPTIONS"})
_RETRYABLE_STATUS_CODES = frozenset({429, 502, 503, 504})


def _parse_retry_after(header_value: str | None) -> float | None:
    if not header_value:
        return None
    try:
        return max(0.0, float(header_value.strip()))
    except ValueError:
        return None


def _extract_error_payload(response: httpx.Response) -> tuple[str | None, str, dict[str, Any]]:
    status_code = response.status_code
    code: str | None = None
    message = response.reason_phrase or f"HTTP {status_code}"
    details: dict[str, Any] = {}

    try:
        body = response.json()
        detail = body.get("detail", body) if isinstance(body, dict) else body
        if isinstance(detail, dict):
            raw_code = detail.get("error") or detail.get("code")
            code = str(raw_code) if raw_code is not None else None
            raw_msg = detail.get("message")
            if isinstance(raw_msg, str) and raw_msg.strip():
                message = raw_msg
            raw_details = detail.get("details")
            if isinstance(raw_details, dict):
                details = raw_details
        elif isinstance(detail, str) and detail.strip():
            message = detail
        elif isinstance(detail, list):
            message = "; ".join(
                str(item.get("msg", item)) if isinstance(item, dict) else str(item) for item in detail
            )
            details = {"errors": detail}
    except (ValueError, KeyError, TypeError):
        # Never expose raw HTML/stacktraces from unexpected server responses
        message = f"HTTP {status_code}: {response.reason_phrase or 'Unexpected API response'}"

    return code, message, redact_sensitive_mapping(details)


def map_http_error(response: httpx.Response, *, request_id: str | None = None) -> Exception:
    """Convert an unsuccessful HTTPX response into a structured DescriptError subclass."""
    status_code = response.status_code
    resp_req_id = response.headers.get("x-request-id") or response.headers.get("X-Request-ID") or request_id
    code, message, details = _extract_error_payload(response)
    upper_code = (code or "").upper()

    if status_code == 401:
        if "EXPIRED" in upper_code:
            return ExpiredChallengeError(
                message, status_code=status_code, code=code, request_id=resp_req_id, details=details
            )
        if "SIGNATURE" in upper_code:
            return InvalidSignatureError(
                message, status_code=status_code, code=code, request_id=resp_req_id, details=details
            )
        if "REVOKED" in upper_code or "INVALID_API_KEY" in upper_code:
            return CredentialRevokedError(
                message, status_code=status_code, code=code, request_id=resp_req_id, details=details
            )
        return AuthenticationError(
            message, status_code=status_code, code=code, request_id=resp_req_id, details=details
        )

    if status_code == 403:
        if "REVOKED" in upper_code:
            return CredentialRevokedError(
                message, status_code=status_code, code=code, request_id=resp_req_id, details=details
            )
        return AuthorizationError(
            message, status_code=status_code, code=code, request_id=resp_req_id, details=details
        )

    if status_code == 404:
        return NotFoundError(
            message, status_code=status_code, code=code, request_id=resp_req_id, details=details
        )

    if status_code == 409:
        if "RESIDENCE" in upper_code:
            return ResidenceUnavailableError(
                message, status_code=status_code, code=code, request_id=resp_req_id, details=details
            )
        return ConflictError(
            message, status_code=status_code, code=code, request_id=resp_req_id, details=details
        )

    if status_code == 429:
        retry_after = _parse_retry_after(response.headers.get("Retry-After"))
        return RateLimitError(
            message,
            retry_after=retry_after,
            status_code=status_code,
            code=code or "RATE_LIMIT_EXCEEDED",
            request_id=resp_req_id,
            details=details,
        )

    if status_code in (400, 422):
        if "CODE_EXPIRED" in upper_code or "TIMESTAMP_EXPIRED" in upper_code:
            return ExpiredChallengeError(
                message, status_code=status_code, code=code, request_id=resp_req_id, details=details
            )
        if "CHALLENGE" in upper_code:
            return InvalidChallengeError(
                message, status_code=status_code, code=code, request_id=resp_req_id, details=details
            )
        if "REVOKED" in upper_code:
            return CredentialRevokedError(
                message, status_code=status_code, code=code, request_id=resp_req_id, details=details
            )
        return ValidationError(
            message, status_code=status_code, code=code, request_id=resp_req_id, details=details
        )

    return APIError(message, status_code=status_code, code=code, request_id=resp_req_id, details=details)


class _BaseTransport:
    def __init__(self, config: DescriptConfig) -> None:
        self.config = config
        self._api_key = config.api_key
        self._token = config.token

    def set_token(self, token: str | None) -> None:
        self._token = token

    def set_api_key(self, api_key: str | None) -> None:
        self._api_key = api_key

    def platform_auth_headers(self) -> dict[str, str]:
        client_id = self.config.platform_client_id
        client_secret = self.config.platform_client_secret
        if not client_id or not client_secret:
            raise AuthenticationError(
                "Platform authentication requires both platform_client_id and platform_client_secret",
                code="PLATFORM_AUTH_REQUIRED",
            )
        return {
            "X-Descript-Platform-Client-Id": client_id,
            "X-Descript-Platform-Secret": client_secret,
        }

    def build_url(self, path: str) -> str:
        cleaned = path if path.startswith("/") else f"/{path}"
        return f"{self.config.api_prefix}{cleaned}"

    def build_headers(
        self,
        *,
        request_id: str,
        idempotency_key: str | None = None,
        extra_headers: dict[str, str] | None = None,
    ) -> dict[str, str]:
        headers: dict[str, str] = {
            "Accept": "application/json",
            "User-Agent": self.config.user_agent,
            "X-Request-ID": request_id,
        }
        if self._token:
            headers["Authorization"] = f"Bearer {self._token}"
        elif self._api_key:
            headers["X-API-Key"] = self._api_key

        if idempotency_key:
            headers["Idempotency-Key"] = idempotency_key
        if extra_headers:
            headers.update(extra_headers)
        return headers

    @staticmethod
    def _is_retryable(method: str, idempotency_key: str | None) -> bool:
        return method.upper() in _IDEMPOTENT_METHODS or idempotency_key is not None

    @staticmethod
    def _backoff_seconds(attempt: int, retry_after: float | None = None) -> float:
        if retry_after is not None:
            return float(min(retry_after, 10.0))
        return float(min(0.25 * (2**attempt), 4.0))


class SyncTransport(_BaseTransport):
    """Synchronous HTTPX transport with pooling, timeouts, request IDs, and safe retries."""

    def __init__(self, config: DescriptConfig, *, http_client: httpx.Client | None = None) -> None:
        super().__init__(config)
        self._owns_http = http_client is None
        limits = httpx.Limits(
            max_connections=config.max_connections,
            max_keepalive_connections=config.max_keepalive_connections,
        )
        assert config.base_url is not None
        self._http = http_client or httpx.Client(
            base_url=config.base_url,
            timeout=httpx.Timeout(config.timeout),
            limits=limits,
        )

    def request(
        self,
        method: str,
        path: str,
        *,
        params: dict[str, Any] | None = None,
        json: Any = None,
        headers: dict[str, str] | None = None,
        idempotency_key: str | None = None,
        request_id: str | None = None,
    ) -> Any:
        req_id = request_id or f"req_{uuid.uuid4().hex[:16]}"
        url = self.build_url(path)
        can_retry = self._is_retryable(method, idempotency_key)
        max_attempts = 1 + (self.config.max_retries if can_retry else 0)

        for attempt in range(max_attempts):
            req_headers = self.build_headers(
                request_id=req_id,
                idempotency_key=idempotency_key,
                extra_headers=headers,
            )
            try:
                response = self._http.request(
                    method,
                    url,
                    params=params,
                    json=json,
                    headers=req_headers,
                )
            except httpx.TimeoutException as exc:
                if attempt + 1 < max_attempts:
                    time.sleep(self._backoff_seconds(attempt))
                    continue
                raise DescriptTimeoutError(
                    f"Request to {method} {url} timed out after {self.config.timeout}s",
                    code="TIMEOUT",
                    request_id=req_id,
                ) from exc
            except httpx.RequestError as exc:
                if attempt + 1 < max_attempts:
                    time.sleep(self._backoff_seconds(attempt))
                    continue
                raise NetworkError(
                    f"Network error contacting Descript API ({exc.__class__.__name__})",
                    code="NETWORK_ERROR",
                    request_id=req_id,
                ) from exc

            if response.status_code in _RETRYABLE_STATUS_CODES and attempt + 1 < max_attempts:
                retry_after = _parse_retry_after(response.headers.get("Retry-After"))
                time.sleep(self._backoff_seconds(attempt, retry_after))
                continue

            if not response.is_success:
                raise map_http_error(response, request_id=req_id)

            if response.status_code == 204 or not response.content:
                return None
            return response.json()

        raise NetworkError("Request failed after retries", code="NETWORK_ERROR", request_id=req_id)

    def close(self) -> None:
        if self._owns_http:
            self._http.close()


class AsyncTransport(_BaseTransport):
    """Asynchronous HTTPX transport with pooling, timeouts, request IDs, and safe retries."""

    def __init__(
        self,
        config: DescriptConfig,
        *,
        http_client: httpx.AsyncClient | None = None,
    ) -> None:
        super().__init__(config)
        self._owns_http = http_client is None
        limits = httpx.Limits(
            max_connections=config.max_connections,
            max_keepalive_connections=config.max_keepalive_connections,
        )
        assert config.base_url is not None
        self._http = http_client or httpx.AsyncClient(
            base_url=config.base_url,
            timeout=httpx.Timeout(config.timeout),
            limits=limits,
        )

    async def request(
        self,
        method: str,
        path: str,
        *,
        params: dict[str, Any] | None = None,
        json: Any = None,
        headers: dict[str, str] | None = None,
        idempotency_key: str | None = None,
        request_id: str | None = None,
    ) -> Any:
        req_id = request_id or f"req_{uuid.uuid4().hex[:16]}"
        url = self.build_url(path)
        can_retry = self._is_retryable(method, idempotency_key)
        max_attempts = 1 + (self.config.max_retries if can_retry else 0)

        for attempt in range(max_attempts):
            req_headers = self.build_headers(
                request_id=req_id,
                idempotency_key=idempotency_key,
                extra_headers=headers,
            )
            try:
                response = await self._http.request(
                    method,
                    url,
                    params=params,
                    json=json,
                    headers=req_headers,
                )
            except httpx.TimeoutException as exc:
                if attempt + 1 < max_attempts:
                    await asyncio.sleep(self._backoff_seconds(attempt))
                    continue
                raise DescriptTimeoutError(
                    f"Request to {method} {url} timed out after {self.config.timeout}s",
                    code="TIMEOUT",
                    request_id=req_id,
                ) from exc
            except httpx.RequestError as exc:
                if attempt + 1 < max_attempts:
                    await asyncio.sleep(self._backoff_seconds(attempt))
                    continue
                raise NetworkError(
                    f"Network error contacting Descript API ({exc.__class__.__name__})",
                    code="NETWORK_ERROR",
                    request_id=req_id,
                ) from exc

            if response.status_code in _RETRYABLE_STATUS_CODES and attempt + 1 < max_attempts:
                retry_after = _parse_retry_after(response.headers.get("Retry-After"))
                await asyncio.sleep(self._backoff_seconds(attempt, retry_after))
                continue

            if not response.is_success:
                raise map_http_error(response, request_id=req_id)

            if response.status_code == 204 or not response.content:
                return None
            return response.json()

        raise NetworkError("Request failed after retries", code="NETWORK_ERROR", request_id=req_id)

    def stream(
        self,
        method: str,
        path: str,
        *,
        params: dict[str, Any] | None = None,
        request_id: str | None = None,
    ) -> Any:
        req_id = request_id or f"req_{uuid.uuid4().hex[:16]}"
        headers = self.build_headers(request_id=req_id)
        return self._http.stream(method, self.build_url(path), params=params, headers=headers)

    async def aclose(self) -> None:
        if self._owns_http:
            await self._http.aclose()
