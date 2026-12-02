from __future__ import annotations

import json
from datetime import UTC, datetime, timedelta

import httpx
import pytest

from descript import (
    AsyncDescript,
    Descript,
    KeyPair,
    UnsupportedBackendOperationError,
    ValidationError,
)


def test_platforms_backend_dependency_and_credentials_and_inbox(deterministic_keypair: KeyPair):
    def handler(request: httpx.Request) -> httpx.Response:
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
        return httpx.Response(404)

    http = httpx.Client(base_url="http://testserver", transport=httpx.MockTransport(handler))
    with Descript(
        api_key="dsc_test",
        base_url="http://testserver",
        environment="development",
        http_client=http,
    ) as client:
        # Platforms resource explicitly documents pending backend endpoint instead of faking
        with pytest.raises(UnsupportedBackendOperationError):
            client.platforms.create(name="DemoBank", slug="demobank")
        with pytest.raises(UnsupportedBackendOperationError):
            client.platforms.list()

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
