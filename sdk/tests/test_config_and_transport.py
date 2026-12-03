from __future__ import annotations

import json

import httpx
import pytest

from descript import (
    DEVELOPMENT_BASE_URL,
    PRODUCTION_BASE_URL,
    APIError,
    Descript,
    DescriptConfig,
    DescriptError,
    DescriptTimeoutError,
    NetworkError,
    RateLimitError,
    ValidationError,
)


def test_config_environment_resolution_and_security_guards():
    prod = DescriptConfig.from_env(api_key="dsc_live_secret_123")
    assert prod.environment == "production"
    assert prod.base_url == PRODUCTION_BASE_URL

    dev = DescriptConfig.from_env(environment="development", api_key="dsc_dev_secret")
    assert dev.environment == "development"
    assert dev.base_url == DEVELOPMENT_BASE_URL

    # Production clients must never point to localhost or plaintext HTTP
    with pytest.raises(ValidationError, match="Production clients cannot target"):
        DescriptConfig(environment="production", base_url="http://localhost:8000")

    with pytest.raises(ValidationError, match="Production clients cannot target"):
        DescriptConfig(environment="production", base_url="http://api.example.com")

    with pytest.raises(ValidationError, match="base_url must be provided"):
        DescriptConfig(environment="custom")

    with pytest.raises(ValidationError, match="Unsupported DESCRIPT_ENVIRONMENT"):
        DescriptConfig.from_env(environment="staging")  # type: ignore[arg-type]


def test_config_and_exception_secret_redaction():
    cfg = DescriptConfig(
        environment="development",
        api_key="dsc_live_top_secret_key",
        token="jwt_top_secret_token",
        platform_client_secret="plt_top_secret_val",
    )
    rendered = repr(cfg)
    assert "dsc_live_top_secret_key" not in rendered
    assert "jwt_top_secret_token" not in rendered
    assert "plt_top_secret_val" not in rendered
    assert "***REDACTED***" in rendered

    err = DescriptError(
        "Failure",
        status_code=400,
        request_id="req_abc",
        details={
            "privateKey": "super-secret-priv",
            "api_key": "dsc_123",
            "nested": {"authorization": "Bearer abc"},
            "safeField": "visible",
        },
    )
    assert err.details["privateKey"] == "***REDACTED***"
    assert err.details["api_key"] == "***REDACTED***"
    assert err.details["nested"]["authorization"] == "***REDACTED***"
    assert err.details["safeField"] == "visible"
    assert "request_id=req_abc" in str(err)


def test_transport_request_id_and_idempotent_retries():
    attempts = {"get": 0, "post_unkeyed": 0, "post_idempotent": 0}

    def handler(request: httpx.Request) -> httpx.Response:
        assert request.headers.get("X-Request-ID")
        assert "descript-sdk/" in request.headers.get("User-Agent", "")
        if request.url.path == "/api/v1/health":
            attempts["get"] += 1
            if attempts["get"] == 1:
                return httpx.Response(503, json={"detail": {"error": "UNAVAILABLE", "message": "Busy"}})
            return httpx.Response(
                200,
                json={
                    "status": "ok",
                    "service": "descript-api",
                    "version": "0.1.0",
                    "environment": "development",
                    "database": "postgres",
                    "databaseConnected": True,
                    "latencyMs": 3.1,
                    "timestamp": "2026-12-02T12:00:00Z",
                },
            )
        if request.url.path == "/api/v1/authentication/requests":
            if request.headers.get("Idempotency-Key"):
                attempts["post_idempotent"] += 1
                if attempts["post_idempotent"] == 1:
                    return httpx.Response(502, text="Bad Gateway")
                return httpx.Response(
                    201,
                    json={
                        "challengeId": "chg_1",
                        "requestId": "req_1",
                        "agentId": "agent_1",
                        "platformId": "plt_1",
                        "platformName": "DemoBank",
                        "audience": "demobank",
                        "purpose": "authentication",
                        "nonce": "nonce_1",
                        "protocolVersion": "descript-auth-v2.1",
                        "issuedAt": "2026-12-02T12:00:00Z",
                        "expiresAt": "2099-01-01T00:00:00Z",
                    },
                )
            attempts["post_unkeyed"] += 1
            return httpx.Response(502, text="Bad Gateway")
        return httpx.Response(404, json={"detail": "Not found"})

    http = httpx.Client(base_url="http://testserver", transport=httpx.MockTransport(handler))
    with Descript(
        api_key="dsc_test",
        platform_client_id="dsc_plt_1",
        platform_client_secret="dsc_sec_1",
        base_url="http://testserver",
        environment="development",
        max_retries=2,
        http_client=http,
    ) as client:
        # GET retries safely on 503
        health = client.health()
        assert health.database_connected is True
        assert attempts["get"] == 2

        # Un-keyed POST MUST NOT retry automatically
        with pytest.raises(APIError) as exc_info:
            client.authentication.create_request(agent_id="agent_1", audience="demobank")
        assert exc_info.value.status_code == 502
        assert attempts["post_unkeyed"] == 1

        # Keyed POST with Idempotency-Key retries safely
        ch = client.authentication.create_request(
            agent_id="agent_1",
            audience="demobank",
            idempotency_key="idem-req-1",
        )
        assert ch.challenge_id == "chg_1"
        assert attempts["post_idempotent"] == 2


def test_transport_rate_limit_timeout_and_network_errors():
    def rate_limit_handler(request: httpx.Request) -> httpx.Response:
        return httpx.Response(
            429,
            headers={"Retry-After": "12", "X-Request-ID": "req_srv_99"},
            json={"detail": {"error": "RATE_LIMIT", "message": "Too many requests"}},
        )

    http = httpx.Client(base_url="http://testserver", transport=httpx.MockTransport(rate_limit_handler))
    with Descript(
        base_url="http://testserver", environment="development", max_retries=0, http_client=http
    ) as c:
        with pytest.raises(RateLimitError) as exc:
            c.health()
        assert exc.value.retry_after == 12.0
        assert exc.value.request_id == "req_srv_99"

    def timeout_handler(request: httpx.Request) -> httpx.Response:
        raise httpx.ReadTimeout("timed out", request=request)

    http_to = httpx.Client(base_url="http://testserver", transport=httpx.MockTransport(timeout_handler))
    with (
        Descript(
            base_url="http://testserver", environment="development", max_retries=0, http_client=http_to
        ) as c,
        pytest.raises(DescriptTimeoutError),
    ):
        c.health()

    def network_handler(request: httpx.Request) -> httpx.Response:
        raise httpx.ConnectError("connection refused", request=request)

    http_net = httpx.Client(base_url="http://testserver", transport=httpx.MockTransport(network_handler))
    with (
        Descript(
            base_url="http://testserver", environment="development", max_retries=0, http_client=http_net
        ) as c,
        pytest.raises(NetworkError),
    ):
        c.health()


def test_sdk_auth_methods_and_client_aliases():
    captured_bodies: list[dict[str, object]] = []

    def handler(request: httpx.Request) -> httpx.Response:
        if request.content:
            captured_bodies.append(json.loads(request.content.decode()))
        if request.url.path == "/api/v1/auth/login":
            return httpx.Response(
                200,
                json={
                    "user": {
                        "id": "user_1",
                        "email": "dev@example.com",
                        "name": "Dev",
                        "organization": "Acme",
                        "role": "user",
                        "emailVerified": True,
                        "createdAt": "2026-12-02T12:00:00Z",
                    },
                    "token": "jwt_tok_1",
                    "refreshToken": "jwt_ref_1",
                    "expiresAt": 1999999999,
                },
            )
        if request.url.path == "/api/v1/auth/refresh":
            assert json.loads(request.content)["refreshToken"] == "jwt_ref_1"
            return httpx.Response(
                200,
                json={
                    "user": {
                        "id": "user_1",
                        "email": "dev@example.com",
                        "name": "Dev",
                        "organization": "Acme",
                        "role": "user",
                        "emailVerified": True,
                        "createdAt": "2026-12-02T12:00:00Z",
                    },
                    "token": "jwt_tok_2",
                    "refreshToken": "jwt_ref_2",
                    "expiresAt": 1999999999,
                },
            )
        return httpx.Response(404)

    http = httpx.Client(base_url="http://testserver", transport=httpx.MockTransport(handler))
    with Descript(base_url="http://testserver", environment="development", http_client=http) as client:
        sess = client.auth.login("dev@example.com", "Password123!")
        assert sess.token == "jwt_tok_1"
        refreshed = client.auth.refresh(sess.refresh_token)
        assert refreshed.token == "jwt_tok_2"
