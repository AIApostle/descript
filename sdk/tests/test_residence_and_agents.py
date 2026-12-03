from __future__ import annotations

import json

import httpx
import pytest

from descript import (
    Descript,
    KeyPair,
    NotFoundError,
    ValidationError,
    format_agent_address,
    normalize_residence,
    parse_agent_address,
    validate_residence,
)


def test_residence_normalization_and_address_formatting():
    assert normalize_residence("  GetWell  ") == "getwell"
    assert validate_residence("billing-bot-01") is True
    assert format_agent_address("GetWell", "health.descript.id") == "getwell@health.descript.id"
    assert parse_agent_address("GetWell@Health.Descript.Id") == ("getwell", "health.descript.id")

    for bad in ("ab", "-start", "end-", "bad--dash", "admin", "descript", "bad@name", "x" * 64):
        with pytest.raises(ValidationError):
            normalize_residence(bad)

    with pytest.raises(ValidationError):
        parse_agent_address("no-domain-here")


def test_server_generated_key_registration_creates_identity_before_provisioning(
    deterministic_keypair: KeyPair,
):
    sent_payloads: list[dict[str, object]] = []

    def handler(request: httpx.Request) -> httpx.Response:
        assert request.method == "POST"
        assert request.url.path == "/api/v1/agents/register"
        body = json.loads(request.content.decode())
        sent_payloads.append(body)
        return httpx.Response(
            201,
            json={
                "agent": {
                    "id": "agent_server",
                    "name": body["name"],
                    "byteNetwork": body["byteNetwork"],
                    "residence": body["residence"],
                    "address": "server-agent@developer-devtools.descript.id",
                    "status": "active",
                    "createdAt": "2026-12-03T12:00:00Z",
                    "updatedAt": "2026-12-03T12:00:00Z",
                    "credentials": [{
                        "id": "cred_server",
                        "agentId": "agent_server",
                        "algorithm": "ed25519",
                        "publicKey": deterministic_keypair.public_key,
                        "publicKeyPem": deterministic_keypair.public_key_pem,
                        "fingerprint": deterministic_keypair.fingerprint,
                        "publicKeyFingerprint": deterministic_keypair.fingerprint,
                        "status": "active",
                        "createdAt": "2026-12-03T12:00:00Z",
                    }],
                },
                "privateKeyPem": deterministic_keypair.private_key_pem,
                "privateKeyBase64": deterministic_keypair.private_key_b64,
            },
        )

    http = httpx.Client(base_url="http://testserver", transport=httpx.MockTransport(handler))
    with Descript(
        api_key="dsc_test",
        base_url="http://testserver",
        environment="development",
        http_client=http,
    ) as client:
        agent, keypair = client.agents.create_with_server_generated_key(
            name="Server Agent",
            byte_network="developer-devtools",
            residence="server-agent",
        )

    assert agent.id == "agent_server"
    assert keypair.private_key_pem == deterministic_keypair.private_key_pem
    assert "publicKey" not in sent_payloads[0]


def test_agent_creation_never_sends_private_key_and_blocks_immutable_updates(deterministic_keypair: KeyPair):
    sent_payloads: list[dict[str, object]] = []

    def handler(request: httpx.Request) -> httpx.Response:
        if request.method == "POST" and request.url.path == "/api/v1/agents":
            body = json.loads(request.content.decode())
            sent_payloads.append(body)
            return httpx.Response(
                201,
                json={
                    "id": "agent_123",
                    "name": body["name"],
                    "description": body.get("description"),
                    "byteNetwork": body["byteNetwork"],
                    "residence": body["residence"],
                    "address": f"{body['residence']}@developer-devtools.descript.id",
                    "status": "active",
                    "capabilities": body.get("capabilities", []),
                    "publicMetadata": body.get("publicMetadata", {}),
                    "createdAt": "2026-12-02T12:00:00Z",
                    "updatedAt": "2026-12-02T12:00:00Z",
                    "credentials": [],
                },
            )
        if request.method == "PATCH" and request.url.path == "/api/v1/agents/agent_123":
            body = json.loads(request.content.decode())
            return httpx.Response(
                200,
                json={
                    "id": "agent_123",
                    "name": body.get("name", "Updated"),
                    "description": body.get("description"),
                    "byteNetwork": "developer-devtools",
                    "residence": "devtools",
                    "address": "devtools@developer-devtools.descript.id",
                    "status": "active",
                    "capabilities": [],
                    "publicMetadata": {},
                    "createdAt": "2026-12-02T12:00:00Z",
                    "updatedAt": "2026-12-02T12:01:00Z",
                    "credentials": [],
                },
            )
        if request.method == "GET" and request.url.path == "/api/v1/agents/resolve":
            assert request.url.params["address"] == "devtools@developer-devtools.descript.id"
            return httpx.Response(
                200,
                json={
                    "id": "agent_123",
                    "name": "Code Reviewer",
                    "byteNetwork": "developer-devtools",
                    "residence": "devtools",
                    "address": "devtools@developer-devtools.descript.id",
                    "status": "active",
                    "createdAt": "2026-12-02T12:00:00Z",
                    "updatedAt": "2026-12-02T12:01:00Z",
                    "credentials": [],
                },
            )
        if request.method == "GET" and request.url.path == "/api/v1/agents/missing":
            return httpx.Response(
                404,
                json={"detail": {"error": "AGENT_NOT_FOUND", "message": "Agent not found"}},
            )
        if request.method == "GET" and request.url.path.endswith("/residences/availability"):
            assert request.url.params["name"] == "reviewer"
            return httpx.Response(
                200,
                json={
                    "network": "developer-devtools",
                    "residence": "reviewer",
                    "normalizedResidence": "reviewer",
                    "address": "reviewer@developer-devtools.descript.id",
                    "status": "available",
                },
            )
        return httpx.Response(500)

    http = httpx.Client(base_url="http://testserver", transport=httpx.MockTransport(handler))
    with Descript(
        api_key="dsc_test",
        base_url="http://testserver",
        environment="development",
        http_client=http,
    ) as client:
        agent, generated_kp = client.agents.create_with_generated_key(
            name="Code Reviewer",
            byte_network="developer-devtools",
            residence="devtools",
            capabilities=["code:review"],
        )
        assert agent.agent_id == "agent_123"
        assert agent.byte_network == "developer-devtools"
        resolved = client.agents.resolve("devtools@developer-devtools.descript.id")
        assert resolved.id == "agent_123"

        # Ensure private key material never crossed the wire
        raw_sent = json.dumps(sent_payloads[0])
        assert generated_kp.export_private_key_base64() not in raw_sent
        assert "private" not in raw_sent.lower()
        assert sent_payloads[0]["publicKey"] == generated_kp.public_key

        # Mutable metadata updates succeed while identity fields remain fixed.
        updated = client.agents.update("agent_123", description="Updated desc")
        assert updated.display_name == "Updated"
        assert updated.description == "Updated desc"

        # Immutable fields MUST be rejected locally
        for immutable_kw in ("name", "residence", "byte_network", "byteNetwork", "network", "id"):
            with pytest.raises(ValidationError, match="immutable"):
                client.agents.update("agent_123", **{immutable_kw: "hacked"})  # type: ignore[arg-type]

        availability = client.agents.check_residence("developer-devtools", "reviewer")
        assert availability.status == "available"
        assert availability.address == "reviewer@developer-devtools.descript.id"

        with pytest.raises(NotFoundError):
            client.agents.get("missing")
