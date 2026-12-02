from __future__ import annotations

import json
from datetime import UTC, datetime, timedelta

import httpx
import pytest

from descript import (
    AsyncDescript,
    Descript,
    KeyPair,
    ValidationError,
)


def test_platforms_backend_dependency_and_credentials_and_inbox(deterministic_keypair: KeyPair):
    def handler(request: httpx.Request) -> httpx.Response:
        if request.method == "POST" and request.url.path == "/api/v1/platforms":
            body = json.loads(request.content.decode())
            platform = {
                "id": "plt_1",
                "developerId": "user_1",
                "name": body["name"],
                "slug": body["slug"],
                "domain": body.get("domain"),
                "description": body.get("description"),
                "allowedAudiences": body.get("allowedAudiences", []),
                "status": "active",
                "createdAt": "2026-12-02T12:00:00Z",
                "updatedAt": "2026-12-02T12:00:00Z",
                "credentials": [],
            }
            credential = {
                "id": "pcred_1",
                "platformId": "plt_1",
                "clientId": "dsc_plt_test",
                "secretPrefix": "dsc_sec_prefix",
                "clientSecret": "dsc_sec_one_time_secret",
                "scopes": body.get("scopes", []),
                "status": "active",
                "createdAt": "2026-12-02T12:00:00Z",
            }
            return httpx.Response(201, json={"platform": platform, "credential": credential})
        if request.method == "GET" and request.url.path == "/api/v1/platforms":
            return httpx.Response(200, json=[])
        if request.method == "GET" and request.url.path == "/api/v1/platforms/plt_1":
            return httpx.Response(
                200,
                json={
                    "id": "plt_1",
                    "developerId": "user_1",
                    "name": "DemoBank",
                    "slug": "demobank",
                    "allowedAudiences": ["demobank.example.com"],
                    "status": "active",
                    "createdAt": "2026-12-02T12:00:00Z",
                    "updatedAt": "2026-12-02T12:00:00Z",
                    "credentials": [],
                },
            )
        if request.method == "POST" and request.url.path == "/api/v1/platforms/plt_1/credentials/rotate":
            return httpx.Response(
                201,
                json={
                    "id": "pcred_2",
                    "platformId": "plt_1",
                    "clientId": "dsc_plt_new",
                    "secretPrefix": "dsc_sec_new",
                    "clientSecret": "dsc_sec_rotated",
                    "scopes": ["challenges:create", "challenges:verify"],
                    "status": "active",
                    "createdAt": "2026-12-03T12:00:00Z",
                },
            )
        if (
            request.method == "POST"
            and request.url.path == "/api/v1/platforms/plt_1/credentials/pcred_2/revoke"
        ):
            return httpx.Response(
                200,
                json={
                    "id": "pcred_2",
                    "platformId": "plt_1",
                    "clientId": "dsc_plt_new",
                    "secretPrefix": "dsc_sec_new",
                    "scopes": ["challenges:create", "challenges:verify"],
                    "status": "revoked",
                    "createdAt": "2026-12-03T12:00:00Z",
                },
            )
        if request.method == "POST" and request.url.path == "/api/v1/platforms/plt_1/revoke":
            return httpx.Response(
                200,
                json={
                    "id": "plt_1",
                    "developerId": "user_1",
                    "name": "DemoBank",
                    "slug": "demobank",
                    "status": "revoked",
                    "allowedAudiences": ["demobank.example.com"],
                    "createdAt": "2026-12-02T12:00:00Z",
                    "updatedAt": "2026-12-03T12:00:00Z",
                    "credentials": [],
                },
            )
        if request.method == "POST" and request.url.path == "/api/v1/agents/agent_1/credentials":
            body = json.loads(request.content.decode())
            return httpx.Response(
                201,
                json={
                    "id": "cred_2",
                    "agentId": "agent_1",
                    "algorithm": "ed25519",
                    "publicKey": body["publicKey"],
                    "publicKeyPem": deterministic_keypair.public_key_pem,
                    "fingerprint": deterministic_keypair.fingerprint,
                    "publicKeyFingerprint": deterministic_keypair.fingerprint,
                    "label": body.get("label"),
                    "status": "active",
                    "createdAt": "2026-12-02T12:00:00Z",
                },
            )
        if request.method == "POST" and request.url.path == "/api/v1/api-keys":
            return httpx.Response(
                201,
                json={
                    "id": "key_1",
                    "name": "CI",
                    "keyPrefix": "dsc_live_1234",
                    "scopes": ["agents:read"],
                    "createdAt": "2026-12-02T12:00:00Z",
                    "secret": "dsc_live_1234_secret_xyz",
                },
            )
        if request.method == "GET" and request.url.path == "/api/v1/auth/platform/pending":
            return httpx.Response(
                200,
                json=[
                    {
                        "authSessionId": "pas_1",
                        "userCode": "DSC-123-456",
                        "platformName": "DemoBank",
                        "platformDomain": "demobank.example.com",
                        "requestedScopes": ["account:read"],
                        "byteNetwork": "fintech-settlement",
                        "agentId": "agent_1",
                        "status": "pending",
                        "expiresAt": (datetime.now(UTC) + timedelta(minutes=10)).isoformat(),
                        "createdAt": datetime.now(UTC).isoformat(),
                    }
                ],
            )
        if request.method == "GET" and request.url.path == "/api/v1/messages":
            return httpx.Response(
                200,
                json=[
                    {
                        "id": "msg_1",
                        "senderAgentId": "agent_0",
                        "recipientAgentId": "agent_1",
                        "messageType": "text",
                        "subject": "Ping",
                        "content": "Ready",
                        "metadata": {},
                        "signature": "c2ln",
                        "status": "unread",
                        "createdAt": datetime.now(UTC).isoformat(),
                    }
                ],
            )
        if request.method == "GET" and request.url.path == "/api/v1/agents/agent_1/inbox":
            assert request.headers.get("X-Descript-Agent-Id") == "agent_1"
            assert request.headers.get("X-Descript-Timestamp")
            assert request.headers.get("X-Descript-Signature")
            issued = datetime.now(UTC)
            expires = issued + timedelta(minutes=5)
            return httpx.Response(
                200,
                json=[
                    {
                        "id": "inbox_1",
                        "agentId": "agent_1",
                        "messageType": "auth_challenge",
                        "challengeId": "chg_1",
                        "platformId": "plt_1",
                        "platformName": "DemoBank",
                        "audience": "demobank.example.com",
                        "payload": {
                            "challengeId": "chg_1",
                            "requestId": "req_1",
                            "agentId": "agent_1",
                            "platformId": "plt_1",
                            "platformName": "DemoBank",
                            "audience": "demobank.example.com",
                            "purpose": "account_access",
                            "nonce": "nonce_1",
                            "issuedAt": issued.isoformat(),
                            "expiresAt": expires.isoformat(),
                            "protocolVersion": "descript-auth-v2.1",
                            "contextHash": "a" * 64,
                        },
                        "status": "pending",
                        "createdAt": issued.isoformat(),
                        "expiresAt": expires.isoformat(),
                    }
                ],
            )
        return httpx.Response(404)

    http = httpx.Client(base_url="http://testserver", transport=httpx.MockTransport(handler))
    with Descript(
        api_key="dsc_test",
        base_url="http://testserver",
        environment="development",
        http_client=http,
    ) as client:
        platform, platform_credential = client.platforms.create(
            name="DemoBank",
            slug="demobank",
            allowed_audiences=["demobank.example.com"],
        )
        assert platform.id == "plt_1"
        assert platform_credential.clientSecret == "dsc_sec_one_time_secret"
        assert "dsc_sec_one_time_secret" not in repr(platform_credential)
        assert client.platforms.list() == []
        assert client.platforms.get("plt_1").slug == "demobank"
        rotated = client.platforms.rotate_secret("plt_1")
        assert rotated.clientSecret == "dsc_sec_rotated"
        assert client.platforms.revoke_credential("plt_1", "pcred_2").status == "revoked"
        assert client.platforms.revoke("plt_1", reason="No longer used").status == "revoked"

        # Credential rotation
        cred = client.credentials.rotate("agent_1", new_public_key=deterministic_keypair.public_key)
        assert cred.status == "active"

        # API key creation + secret redaction in repr
        api_key = client.credentials.create_api_key("CI")
        assert api_key.secret == "dsc_live_1234_secret_xyz"
        assert "dsc_live_1234_secret_xyz" not in repr(api_key)

        # Inbox: pending auth requests vs messages
        pending = client.inbox.list(agent_id="agent_1", status="pending")
        assert len(pending) == 1
        assert pending[0].userCode == "DSC-123-456"

        msgs = client.inbox.list(agent_id="agent_1")
        assert len(msgs) == 1
        assert msgs[0].content == "Ready"

        auth_items = client.inbox.list_auth_requests("agent_1", deterministic_keypair)
        assert len(auth_items) == 1
        assert auth_items[0].platformName == "DemoBank"
        assert auth_items[0].audience == "demobank.example.com"
        assert auth_items[0].to_challenge().contextHash == "a" * 64

        with pytest.raises(ValidationError, match="agent_id is required"):
            client.inbox.list()


async def test_async_inbox_sse_stream():
    sse_payload = (
        b"event: auth_request\n"
        b'data: {"authSessionId":"pas_9","userCode":"DSC-999-111","platformName":"DeployDesk",'
        b'"platformDomain":"deploydesk.dev","requestedScopes":["deploy"],'
        b'"byteNetwork":"cloud-ops-fabric","agentId":"agent_9","expiresAt":"2099-01-01T00:00:00Z"}\n\n'
    )

    def handler(request: httpx.Request) -> httpx.Response:
        if request.url.path == "/api/v1/auth/platform/stream":
            return httpx.Response(200, content=sse_payload, headers={"Content-Type": "text/event-stream"})
        return httpx.Response(404)

    http = httpx.AsyncClient(base_url="http://testserver", transport=httpx.MockTransport(handler))
    async with AsyncDescript(
        api_key="dsc_test",
        base_url="http://testserver",
        environment="development",
        http_client=http,
    ) as client:
        items = [item async for item in client.inbox.stream_auth_requests(agent_id="agent_9")]
        assert len(items) == 1
        assert items[0].user_code == "DSC-999-111"
        assert items[0].platformDomain == "deploydesk.dev"


async def test_async_platform_revoke():
    def handler(request: httpx.Request) -> httpx.Response:
        assert request.method == "POST"
        assert request.url.path == "/api/v1/platforms/plt_9/revoke"
        assert json.loads(request.content.decode()) == {"reason": "Retired"}
        return httpx.Response(
            200,
            json={
                "id": "plt_9",
                "developerId": "user_9",
                "name": "DeployDesk",
                "slug": "deploydesk",
                "status": "revoked",
                "allowedAudiences": ["deploydesk.example"],
                "createdAt": "2026-12-02T12:00:00Z",
                "updatedAt": "2026-12-03T12:00:00Z",
                "credentials": [],
            },
        )

    http = httpx.AsyncClient(base_url="http://testserver", transport=httpx.MockTransport(handler))
    async with AsyncDescript(
        api_key="dsc_test",
        base_url="http://testserver",
        environment="development",
        http_client=http,
    ) as client:
        platform = await client.platforms.revoke("plt_9", reason="Retired")
        assert platform.status == "revoked"
