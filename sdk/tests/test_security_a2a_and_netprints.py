from __future__ import annotations

import json

import httpx

from descript import (
    Descript,
    DescriptA2A,
    DescriptAgentAuth,
    DescriptSecurity,
    KeyPair,
)


def test_http_challenge_auth_security_and_a2a_with_mock_transport(
    deterministic_keypair: KeyPair,
    second_keypair: KeyPair,
):
    issued_challenge = "chg_http_random_999"

    def descript_backend_handler(request: httpx.Request) -> httpx.Response:
        if request.url.path == "/api/v1/verify":
            body = json.loads(request.content.decode())
            agent_id = body["agentId"]
            return httpx.Response(
                200,
                json={
                    "verified": True,
                    "agentId": agent_id,
                    "agentName": f"Name-{agent_id}",
                    "status": "active",
                    "byteNetwork": "developer-devtools",
                    "fingerprint": deterministic_keypair.fingerprint,
                    "verifiedAt": "2026-12-02T12:00:00Z",
                },
            )
        if request.url.path == "/api/v1/netprints":
            body = json.loads(request.content.decode())
            return httpx.Response(
                201,
                json={
                    "id": "netp_1",
                    "agentId": body["agentId"],
                    "platformName": body["platformName"],
                    "platformDomain": body["platformDomain"],
                    "action": body["action"],
                    "resource": body.get("resource"),
                    "status": body["status"],
                    "securityLevel": body["securityLevel"],
                    "payload": body.get("payload", {}),
                    "createdAt": "2026-12-02T12:00:00Z",
                },
            )
        return httpx.Response(404)

    descript_http = httpx.Client(
        base_url="http://descript.internal",
        transport=httpx.MockTransport(descript_backend_handler),
    )

    security = DescriptSecurity(
        platform_domain="tools.platform.io",
        network="developer-devtools",
        descript_base_url="http://descript.internal",
        http_client=descript_http,
    )

    def platform_handler(request: httpx.Request) -> httpx.Response:
        if not request.headers.get("X-Descript-Signature"):
            ch = security.create_challenge(required_scopes=["tools:read"])
            ch.challenge = issued_challenge
            return httpx.Response(401, headers={"WWW-Authenticate": ch.to_header()})
        claims = security.verify_agent_request(
            dict(request.headers),
            expected_challenge=issued_challenge,
            method=request.method,
            path=request.url.path,
            required_scopes=["tools:read"],
        )
        return httpx.Response(200, json={"agentId": claims.id, "network": claims.byte_network})

    with httpx.Client(
        base_url="http://tools.platform.io",
        transport=httpx.MockTransport(platform_handler),
        auth=DescriptAgentAuth(agent_id="agent_1", keypair=deterministic_keypair),
    ) as agent_http:
        resp = agent_http.post("/tools/query", json={"q": "SELECT 1"})
        assert resp.status_code == 200
        assert resp.json()["agentId"] == "agent_1"

    # A2A mutual identification
    a1 = DescriptA2A(
        "agent_1",
        deterministic_keypair,
        network="developer-devtools",
        descript_base_url="http://descript.internal",
    )
    a1.security._http = descript_http
    a2 = DescriptA2A(
        "agent_2", second_keypair, network="developer-devtools", descript_base_url="http://descript.internal"
    )
    a2.security._http = descript_http

    hello = a1.create_hello()
    c1 = a2.verify_peer_hello(hello)
    assert c1.id == "agent_1"
    reply = a2.respond_to_hello(hello)
    c2 = a1.verify_peer_response(hello, reply)
    assert c2.id == "agent_2"

    # Netprints
    with Descript(
        api_key="dsc_test",
        base_url="http://descript.internal",
        environment="development",
        http_client=descript_http,
    ) as client:
        np = client.netprints.record(
            agent_id="agent_1",
            platform_name="GitHub",
            platform_domain="github.com",
            action="pr.review",
            private_key=deterministic_keypair,
        )
        assert np.id == "netp_1"
