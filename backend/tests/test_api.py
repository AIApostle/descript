from __future__ import annotations

import base64
import hashlib
from datetime import UTC, datetime
from pathlib import Path

import pytest
from cryptography.hazmat.primitives import serialization
from cryptography.hazmat.primitives.asymmetric.ed25519 import Ed25519PrivateKey
from httpx import ASGITransport, AsyncClient
from pydantic import ValidationError

from backend.config import normalize_database_url, reset_settings_cache
from backend.database import init_db, reset_database_engine
from backend.main import create_app
from backend.schemas import PlatformCreateRequest


def test_platform_callback_url_requires_https_except_local_development() -> None:
    payload = PlatformCreateRequest(
        name="Callback Test",
        slug="callback-test",
        callbackUrl="https://app.example.test/events",
    )
    assert payload.callbackUrl == "https://app.example.test/events"

    local_payload = PlatformCreateRequest(
        name="Local Callback",
        slug="local-callback",
        callbackUrl="http://localhost:3000/events",
    )
    assert local_payload.callbackUrl == "http://localhost:3000/events"

    with pytest.raises(ValidationError, match="HTTPS URL"):
        PlatformCreateRequest(
            name="Insecure Callback",
            slug="insecure-callback",
            callbackUrl="http://app.example.test/events",
        )


async def test_platform_webhook_test_is_owner_scoped_and_uses_configured_callback(
    client: AsyncClient, monkeypatch: pytest.MonkeyPatch
) -> None:
    owner = await client.post(
        "/api/v1/auth/signup",
        json={"email": "webhook-owner@example.test", "password": "StrongPassword123!", "name": "Owner"},
    )
    other = await client.post(
        "/api/v1/auth/signup",
        json={"email": "webhook-other@example.test", "password": "StrongPassword123!", "name": "Other"},
    )
    owner_headers = {"Authorization": f"Bearer {owner.json()['token']}"}
    other_headers = {"Authorization": f"Bearer {other.json()['token']}"}
    app = await client.post(
        "/api/v1/platforms",
        headers=owner_headers,
        json={
            "name": "Callback App",
            "slug": "callback-app",
            "callbackUrl": "https://callback.example.test/events",
            "allowedAudiences": ["callback.example.test"],
        },
    )
    assert app.status_code == 201, app.text
    captured: dict[str, object] = {}

    async def fake_deliver(url: str, event_type: str, data: dict) -> bool:
        captured.update(url=url, event_type=event_type, data=data)
        return True

    monkeypatch.setattr("backend.routers.platforms.deliver_webhook", fake_deliver)
    platform_id = app.json()["platform"]["id"]
    response = await client.post(f"/api/v1/platforms/{platform_id}/webhooks/test", headers=owner_headers)
    assert response.status_code == 200, response.text
    assert response.json() == {"status": "delivered", "eventType": "webhook.test"}
    assert captured == {
        "url": "https://callback.example.test/events",
        "event_type": "webhook.test",
        "data": {"platformId": platform_id, "platformName": "Callback App", "test": True},
    }
    denied = await client.post(f"/api/v1/platforms/{platform_id}/webhooks/test", headers=other_headers)
    assert denied.status_code == 404


async def test_platform_authentication_activity_is_owner_scoped_and_minimal(client: AsyncClient) -> None:
    owner = await client.post(
        "/api/v1/auth/signup",
        json={"email": "activity-owner@example.test", "password": "StrongPassword123!", "name": "Owner"},
    )
    other = await client.post(
        "/api/v1/auth/signup",
        json={"email": "activity-other@example.test", "password": "StrongPassword123!", "name": "Other"},
    )
    owner_headers = {"Authorization": f"Bearer {owner.json()['token']}"}
    other_headers = {"Authorization": f"Bearer {other.json()['token']}"}
    _, public_key, _, _ = _make_ed25519_pair()
    agent = await client.post(
        "/api/v1/agents",
        headers=owner_headers,
        json={"name": "Ledger Agent", "byteNetwork": "atlas", "residence": "ledger-agent", "publicKey": public_key},
    )
    assert agent.status_code == 201, agent.text
    app = await client.post(
        "/api/v1/platforms",
        headers=owner_headers,
        json={"name": "Ledger App", "slug": "ledger-app", "allowedAudiences": ["ledger.example"]},
    )
    assert app.status_code == 201, app.text
    other_app = await client.post(
        "/api/v1/platforms",
        headers=other_headers,
        json={"name": "Other App", "slug": "other-app", "allowedAudiences": ["other.example"]},
    )
    assert other_app.status_code == 201, other_app.text
    credentials = app.json()["credential"]
    app_headers = {
        "X-Descript-Platform-Client-Id": credentials["clientId"],
        "X-Descript-Platform-Secret": credentials["clientSecret"],
    }
    challenge = await client.post(
        "/api/v1/authentication/requests",
        headers=app_headers,
        json={"agentId": agent.json()["id"], "audience": "ledger.example", "purpose": "account_access"},
    )
    assert challenge.status_code == 201, challenge.text

    inbox_response = await client.get(
        "/api/v1/dashboard/inbox?status=all&messageType=auth_challenge", headers=owner_headers
    )
    assert inbox_response.status_code == 200, inbox_response.text
    inbox_items = inbox_response.json()
    assert len(inbox_items) == 1
    assert inbox_items[0]["agentId"] == agent.json()["id"]
    assert inbox_items[0]["agentName"] == "Ledger Agent"
    assert inbox_items[0]["retrievedAt"] is None
    selected_agent_inbox = await client.get(
        f"/api/v1/dashboard/inbox?agentId={agent.json()['id']}", headers=owner_headers
    )
    selected_app_inbox = await client.get(
        f"/api/v1/dashboard/inbox?appId={app.json()['platform']['id']}", headers=owner_headers
    )
    foreign_app_inbox = await client.get(
        f"/api/v1/dashboard/inbox?appId={other_app.json()['platform']['id']}", headers=owner_headers
    )
    foreign_agent_filter = await client.get(
        f"/api/v1/dashboard/inbox?agentId={agent.json()['id']}", headers=other_headers
    )
    combined_filter = await client.get(
        f"/api/v1/dashboard/inbox?agentId={agent.json()['id']}&appId={app.json()['platform']['id']}",
        headers=owner_headers,
    )
    assert len(selected_agent_inbox.json()) == 1
    assert len(selected_app_inbox.json()) == 1
    assert foreign_app_inbox.json() == []
    assert foreign_agent_filter.json() == []
    assert len(combined_filter.json()) == 1
    other_inbox = await client.get("/api/v1/dashboard/inbox", headers=other_headers)
    assert other_inbox.status_code == 200
    assert other_inbox.json() == []

    platform_id = app.json()["platform"]["id"]
    response = await client.get(
        f"/api/v1/platforms/{platform_id}/authentication-activity", headers=owner_headers
    )
    assert response.status_code == 200, response.text
    activity = response.json()
    assert len(activity) == 1
    assert activity[0]["agentId"] == agent.json()["id"]
    assert activity[0]["agentName"] == "Ledger Agent"
    assert activity[0]["status"] in {"created", "delivered"}
    assert "nonce" not in activity[0]
    assert "contextHash" not in activity[0]
    denied = await client.get(
        f"/api/v1/platforms/{platform_id}/authentication-activity", headers=other_headers
    )
    assert denied.status_code == 404


def _make_ed25519_pair() -> tuple[Ed25519PrivateKey, str, str, str]:
    priv = Ed25519PrivateKey.generate()
    raw_pub = priv.public_key().public_bytes(
        encoding=serialization.Encoding.Raw,
        format=serialization.PublicFormat.Raw,
    )
    pem_pub = priv.public_key().public_bytes(
        encoding=serialization.Encoding.PEM,
        format=serialization.PublicFormat.SubjectPublicKeyInfo,
    ).decode("ascii")
    ssh_pub = priv.public_key().public_bytes(
        encoding=serialization.Encoding.OpenSSH,
        format=serialization.PublicFormat.OpenSSH,
    ).decode("ascii")
    b64_pub = base64.b64encode(raw_pub).decode("ascii")
    return priv, b64_pub, pem_pub, ssh_pub


def _sign_v2_challenge(priv: Ed25519PrivateKey, chg: dict) -> str:
    def iso_z(value: str) -> str:
        return datetime.fromisoformat(value).astimezone(UTC).replace(microsecond=0).isoformat().replace("+00:00", "Z")

    canonical = "\n".join(
        [
            "descript-auth-v2.1",
            f"challenge_id={chg['challengeId']}",
            f"request_id={chg['requestId']}",
            f"agent_id={chg['agentId']}",
            f"platform_id={chg['platformId']}",
            f"audience={chg['audience']}",
            f"purpose={chg['purpose']}",
            f"context_hash={chg.get('contextHash') or ''}",
            f"issued_at={iso_z(chg['issuedAt'])}",
            f"nonce={chg['nonce']}",
            f"expires_at={iso_z(chg['expiresAt'])}",
        ]
    )
    return base64.b64encode(priv.sign(canonical.encode("utf-8"))).decode("ascii")


@pytest.fixture
async def client(tmp_path: Path, monkeypatch: pytest.MonkeyPatch):
    db_file = tmp_path / "test_descript.db"
    monkeypatch.setenv("DATABASE_URL", f"sqlite+aiosqlite:///{db_file}")
    monkeypatch.setenv("JWT_SECRET", "test-secret-for-descript-suite-32-chars-min")
    reset_settings_cache()
    reset_database_engine(f"sqlite+aiosqlite:///{db_file}")
    await init_db()

    app = create_app()
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://testserver") as ac:
        yield ac


def test_neon_url_normalization():
    raw = "postgres://user:pass@ep-cool-123.us-east-2.aws.neon.tech/neondb"
    normalized = normalize_database_url(raw)
    assert normalized.startswith("postgresql+psycopg://")
    assert "sslmode=require" in normalized

    with_params = "postgresql://user:pass@ep-cool-123.us-east-2.aws.neon.tech/neondb?sslmode=require&channel_binding=require"
    normalized2 = normalize_database_url(with_params)
    assert normalized2.startswith("postgresql+psycopg://")
    assert "channel_binding=require" in normalized2


async def test_health_endpoints(client: AsyncClient):
    for path in ("/health", "/healthz", "/livez", "/readyz", "/api/v1/health", "/api/v1/healthz"):
        resp = await client.get(path)
        assert resp.status_code == 200, resp.text
        head_resp = await client.head(path)
        assert head_resp.status_code == 200
        body = resp.json()
        assert body["status"] == "ok"
        assert body["service"] == "descript-api"
        assert body["database"] == "sqlite"
        assert body["databaseConnected"] is True
        assert body["latencyMs"] >= 0
        assert "timestamp" in body


async def test_api_key_scopes_and_owner_isolation(client: AsyncClient):
    owner = await client.post(
        "/api/v1/auth/signup",
        json={"email": "scope-owner@example.com", "password": "StrongPassword123!", "name": "Owner"},
    )
    other = await client.post(
        "/api/v1/auth/signup",
        json={"email": "scope-other@example.com", "password": "StrongPassword123!", "name": "Other"},
    )
    owner_headers = {"Authorization": f"Bearer {owner.json()['token']}"}
    other_headers = {"Authorization": f"Bearer {other.json()['token']}"}

    for scopes in ([], ["unknown:scope"]):
        invalid = await client.post(
            "/api/v1/api-keys", headers=owner_headers, json={"name": "Invalid Scope", "scopes": scopes}
        )
        assert invalid.status_code == 422

    read_key = await client.post(
        "/api/v1/api-keys",
        headers=owner_headers,
        json={"name": "Read only", "scopes": ["agents:read"]},
    )
    read_secret = read_key.json()["secret"]
    read_headers = {"X-API-Key": read_secret}
    assert (await client.get("/api/v1/agents", headers=read_headers)).status_code == 200
    assert (await client.get("/api/v1/agents", headers=other_headers)).json() == []

    _, other_public_key, _, _ = _make_ed25519_pair()
    other_agent = await client.post(
        "/api/v1/agents",
        headers=other_headers,
        json={
            "name": "Other Agent",
            "byteNetwork": "kiroween",
            "residence": "other-agent",
            "publicKey": other_public_key,
        },
    )
    assert other_agent.status_code == 201
    assert (
        await client.get(f"/api/v1/agents/{other_agent.json()['id']}", headers=read_headers)
    ).status_code == 404

    _, public_key, _, _ = _make_ed25519_pair()
    create_body = {
        "name": "Scoped Agent",
        "byteNetwork": "kiroween",
        "residence": "scoped-agent",
        "publicKey": public_key,
    }
    denied_write = await client.post("/api/v1/agents", headers=read_headers, json=create_body)
    assert denied_write.status_code == 403
    assert denied_write.json()["detail"]["error"] == "API_KEY_SCOPE_REQUIRED"

    write_key = await client.post(
        "/api/v1/api-keys",
        headers=owner_headers,
        json={"name": "Write only", "scopes": ["agents:write"]},
    )
    write_headers = {"X-API-Key": write_key.json()["secret"]}
    created = await client.post("/api/v1/agents", headers=write_headers, json=create_body)
    assert created.status_code == 201, created.text
    assert (await client.get("/api/v1/agents", headers=write_headers)).status_code == 403
    bytecript = await client.get(f"/api/v1/agents/{created.json()['id']}/bytecript", headers=owner_headers)
    denied_verify = await client.post(
        "/api/v1/verify/bytecript", headers=read_headers, json={"bytecript": bytecript.json()}
    )
    assert denied_verify.status_code == 403

    verify_key = await client.post(
        "/api/v1/api-keys",
        headers=owner_headers,
        json={"name": "Verify only", "scopes": ["verify"]},
    )
    allowed_verify = await client.post(
        "/api/v1/verify/bytecript",
        headers={"X-API-Key": verify_key.json()["secret"]},
        json={"bytecript": bytecript.json()},
    )
    assert allowed_verify.status_code == 200
    assert allowed_verify.json()["verified"] is True

    assert (await client.get("/api/v1/platforms", headers=read_headers)).status_code == 403
    assert (await client.get("/api/v1/api-keys", headers=read_headers)).status_code == 403
    assert (await client.get("/api/v1/agents", headers={"X-API-Key": "dsc_live_invalid"})).status_code == 401

    revoked = await client.delete(f"/api/v1/api-keys/{read_key.json()['id']}", headers=owner_headers)
    assert revoked.status_code == 204
    assert (await client.get("/api/v1/agents", headers=read_headers)).status_code == 401


async def test_server_provisioning_registers_agent_then_returns_key_once(client: AsyncClient):
    owner = await client.post(
        "/api/v1/auth/signup",
        json={"email": "provision-owner@example.com", "password": "StrongPassword123!", "name": "Owner"},
    )
    owner_headers = {"Authorization": f"Bearer {owner.json()['token']}"}

    created = await client.post(
        "/api/v1/agents/register",
        headers=owner_headers,
        json={"name": "Provisioned Agent", "byteNetwork": "kiroween", "residence": "provisioned-agent"},
    )
    assert created.status_code == 201, created.text
    result = created.json()
    agent_id = result["agent"]["id"]
    assert result["agent"]["address"] == "provisioned-agent@kiroween-residence.descript.id"
    assert result["agent"]["status"] == "active"
    assert len(result["agent"]["credentials"]) == 1
    assert result["agent"]["credentials"][0]["publicKey"]
    assert result["privateKeyPem"].startswith("-----BEGIN PRIVATE KEY-----")

    fetched = await client.get(f"/api/v1/agents/{agent_id}", headers=owner_headers)
    assert fetched.status_code == 200
    assert fetched.json()["status"] == "active"
    assert len(fetched.json()["credentials"]) == 1
    assert "privateKeyPem" not in fetched.json()
    assert "privateKeyBase64" not in fetched.json()

    duplicate = await client.post(
        "/api/v1/agents/register",
        headers=owner_headers,
        json={"name": "Duplicate Residence", "byteNetwork": "kiroween", "residence": "provisioned-agent"},
    )
    assert duplicate.status_code == 409


async def test_full_agent_lifecycle_and_verification(client: AsyncClient):
    # 1. Signup and login
    signup_resp = await client.post(
        "/api/v1/auth/signup",
        json={"email": "builder@example.com", "password": "StrongPassword123!", "name": "Maya Lin"},
    )
    assert signup_resp.status_code == 201, signup_resp.text
    auth_data = signup_resp.json()
    token = auth_data["token"]
    headers = {"Authorization": f"Bearer {token}"}

    me_resp = await client.get("/api/v1/auth/me", headers=headers)
    assert me_resp.status_code == 200
    assert me_resp.json()["email"] == "builder@example.com"

    # 2. Byte Networks seeded
    nets_resp = await client.get("/api/v1/networks")
    assert nets_resp.status_code == 200
    slugs = [n["slug"] for n in nets_resp.json()]
    assert "kiroween" in slugs
    assert "partner-network" in slugs

    # 3. Register agent with PEM public key
    priv1, b64_pub1, pem_pub1, _ = _make_ed25519_pair()
    missing_residence = await client.post(
        "/api/v1/agents",
        headers=headers,
        json={"name": "Missing Residence", "byteNetwork": "kiroween", "publicKey": b64_pub1},
    )
    assert missing_residence.status_code == 422

    reg_resp = await client.post(
        "/api/v1/agents",
        headers=headers,
        json={
            "name": "Ledger Sentinel",
            "description": "Autonomous reconciliation agent",
            "byteNetwork": "kiroween",
            "residence": "ledger-sentinel",
            "publicKey": pem_pub1,
            "agentType": "workflow",
            "framework": "langgraph",
            "capabilities": ["reconcile", "sign"],
        },
    )
    assert reg_resp.status_code == 201, reg_resp.text
    agent = reg_resp.json()
    agent_id = agent["id"]
    assert agent_id.startswith("agent_")
    assert agent["status"] == "active"
    assert agent["residence"] == "ledger-sentinel"
    assert agent["credentials"][0]["publicKey"] == b64_pub1
    expected_fp = hashlib.sha256(base64.b64decode(b64_pub1)).hexdigest()
    assert agent["credentials"][0]["fingerprint"] == expected_fp

    # Duplicate name blocked
    dup_resp = await client.post(
        "/api/v1/agents",
        headers=headers,
        json={
            "name": "Ledger Sentinel",
            "byteNetwork": "kiroween",
            "residence": "ledger-sentinel",
            "publicKey": b64_pub1,
        },
    )
    assert dup_resp.status_code == 409

    # 4. Bytecript verification (valid & tampered)
    bc = agent["bytecript"]
    verify_bc = await client.post("/api/v1/verify/bytecript", json={"bytecript": bc})
    assert verify_bc.status_code == 200
    assert verify_bc.json()["verified"] is True
    assert verify_bc.json()["signatureValid"] is True
    assert verify_bc.json()["liveStatus"] == "active"

    tampered = dict(bc)
    tampered["agentName"] = "Evil Agent"
    verify_tampered = await client.post("/api/v1/verify/bytecript", json={"bytecript": tampered})
    assert verify_tampered.status_code == 200
    assert verify_tampered.json()["verified"] is False
    assert verify_tampered.json()["signatureValid"] is False

    # 5. Platform-bound challenge-response authentication (PRD v2.1 flow)
    plt_resp = await client.post(
        "/api/v1/platforms",
        headers=headers,
        json={"name": "Bytebank", "slug": "bytebank", "allowedAudiences": ["bytebank"]},
    )
    assert plt_resp.status_code == 201, plt_resp.text
    plt_creds = plt_resp.json()["credential"]
    plt_headers = {
        "X-Descript-Platform-Client-Id": plt_creds["clientId"],
        "X-Descript-Platform-Secret": plt_creds["clientSecret"],
    }

    chg_resp = await client.post(
        "/api/v1/authentication/requests",
        headers=plt_headers,
        json={"agentId": agent_id, "audience": "bytebank", "purpose": "login"},
    )
    assert chg_resp.status_code == 201, chg_resp.text
    chg = chg_resp.json()
    sig_b64 = _sign_v2_challenge(priv1, chg)

    ver_resp = await client.post(
        "/api/v1/authentication/verify",
        headers=plt_headers,
        json={
            "challengeId": chg["challengeId"],
            "requestId": chg["requestId"],
            "agentId": agent_id,
            "platformId": chg["platformId"],
            "audience": "bytebank",
            "purpose": chg["purpose"],
            "contextHash": chg.get("contextHash"),
            "issuedAt": chg["issuedAt"],
            "nonce": chg["nonce"],
            "protocolVersion": chg["protocolVersion"],
            "signature": sig_b64,
        },
    )
    assert ver_resp.status_code == 200, ver_resp.text
    assert ver_resp.json()["verified"] is True, ver_resp.json()

    # Replay must fail
    replay_resp = await client.post(
        "/api/v1/authentication/verify",
        headers=plt_headers,
        json={
            "challengeId": chg["challengeId"],
            "requestId": chg["requestId"],
            "agentId": agent_id,
            "platformId": chg["platformId"],
            "audience": "bytebank",
            "nonce": chg["nonce"],
            "protocolVersion": chg["protocolVersion"],
            "signature": sig_b64,
        },
    )
    assert replay_resp.status_code == 200
    assert replay_resp.json()["verified"] is False

    # 6. Rotate credential with OpenSSH key, revoke old key
    priv2, _b64_pub2, _pem2, ssh_pub2 = _make_ed25519_pair()
    rot_resp = await client.post(
        f"/api/v1/agents/{agent_id}/credentials",
        headers=headers,
        json={"publicKey": ssh_pub2, "label": "Rotated Key", "deactivateExisting": True},
    )
    assert rot_resp.status_code == 201
    cred2 = rot_resp.json()
    assert cred2["status"] == "active"

    # Old key no longer verifies a new v2.1 challenge, new key verifies
    chg2_resp = await client.post(
        "/api/v1/authentication/requests",
        headers=plt_headers,
        json={"agentId": agent_id, "audience": "bytebank"},
    )
    assert chg2_resp.status_code == 201
    chg2 = chg2_resp.json()
    old_sig = _sign_v2_challenge(priv1, chg2)
    new_sig = _sign_v2_challenge(priv2, chg2)
    assert (
        await client.post(
            "/api/v1/authentication/verify",
            headers=plt_headers,
            json={
                "challengeId": chg2["challengeId"],
                "requestId": chg2["requestId"],
                "agentId": agent_id,
                "platformId": chg2["platformId"],
                "audience": "bytebank",
                "purpose": chg2["purpose"],
                "contextHash": chg2.get("contextHash"),
                "issuedAt": chg2["issuedAt"],
                "nonce": chg2["nonce"],
                "protocolVersion": chg2["protocolVersion"],
                "signature": old_sig,
            },
        )
    ).json()["verified"] is False
    assert (
        await client.post(
            "/api/v1/authentication/verify",
            headers=plt_headers,
            json={
                "challengeId": chg2["challengeId"],
                "requestId": chg2["requestId"],
                "agentId": agent_id,
                "platformId": chg2["platformId"],
                "audience": "bytebank",
                "purpose": chg2["purpose"],
                "contextHash": chg2.get("contextHash"),
                "issuedAt": chg2["issuedAt"],
                "nonce": chg2["nonce"],
                "protocolVersion": chg2["protocolVersion"],
                "signature": new_sig,
            },
        )
    ).json()["verified"] is True

    # 7. Suspend and reactivate
    sus_resp = await client.patch(
        f"/api/v1/agents/{agent_id}/status",
        headers=headers,
        json={"status": "suspended", "reason": "Routine key audit"},
    )
    assert sus_resp.status_code == 200
    assert sus_resp.json()["status"] == "suspended"

    chg3_resp = await client.post(
        "/api/v1/authentication/requests",
        headers=plt_headers,
        json={"agentId": agent_id, "audience": "bytebank"},
    )
    assert chg3_resp.status_code == 403

    react_resp = await client.patch(
        f"/api/v1/agents/{agent_id}/status",
        headers=headers,
        json={"status": "active", "reason": "Audit cleared"},
    )
    assert react_resp.status_code == 200
    assert react_resp.json()["status"] == "active"

    # 8. API Key creation and Python SDK auth via X-API-Key
    key_resp = await client.post(
        "/api/v1/api-keys",
        headers=headers,
        json={"name": "Python SDK Key"},
    )
    assert key_resp.status_code == 201
    api_secret = key_resp.json()["secret"]
    assert api_secret.startswith("dsc_live_")

    sdk_agents = await client.get("/api/v1/agents", headers={"X-API-Key": api_secret})
    assert sdk_agents.status_code == 200
    assert len(sdk_agents.json()) == 1

    # 9. Audit trail recorded everything
    audit_resp = await client.get(f"/api/v1/agents/{agent_id}/audit", headers=headers)
    assert audit_resp.status_code == 200
    event_types = {e["eventType"] for e in audit_resp.json()}
    assert {"agent.registered", "credential.added", "credential.rotated", "challenge.verified", "agent.suspended", "agent.active"} <= event_types
