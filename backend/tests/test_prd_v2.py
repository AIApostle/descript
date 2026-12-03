from __future__ import annotations

import asyncio
import base64
import time
from datetime import UTC, datetime, timedelta
from pathlib import Path

import pytest
from cryptography.hazmat.primitives import serialization
from cryptography.hazmat.primitives.asymmetric.ed25519 import Ed25519PrivateKey
from httpx import ASGITransport, AsyncClient
from sqlalchemy import select

from backend.config import reset_settings_cache
from backend.database import get_session_factory, init_db, reset_database_engine
from backend.main import create_app
from backend.models import AuthChallenge
from backend.rate_limit import reset_rate_limits


def _make_keypair() -> tuple[Ed25519PrivateKey, str]:
    priv = Ed25519PrivateKey.generate()
    raw_pub = priv.public_key().public_bytes(
        encoding=serialization.Encoding.Raw,
        format=serialization.PublicFormat.Raw,
    )
    return priv, base64.b64encode(raw_pub).decode("ascii")


def _sign_v2_challenge(priv: Ed25519PrivateKey, challenge: dict) -> str:
    def iso_z(value: str) -> str:
        dt = datetime.fromisoformat(value).astimezone(UTC).replace(microsecond=0)
        return dt.isoformat().replace("+00:00", "Z")

    canonical = "\n".join(
        [
            "descript-auth-v2.1",
            f"challenge_id={challenge['challengeId']}",
            f"request_id={challenge['requestId']}",
            f"agent_id={challenge['agentId']}",
            f"platform_id={challenge['platformId']}",
            f"audience={challenge['audience']}",
            f"purpose={challenge['purpose']}",
            f"context_hash={challenge.get('contextHash') or ''}",
            f"issued_at={iso_z(challenge['issuedAt'])}",
            f"nonce={challenge['nonce']}",
            f"expires_at={iso_z(challenge['expiresAt'])}",
        ]
    )
    return base64.b64encode(priv.sign(canonical.encode("utf-8"))).decode("ascii")


@pytest.fixture
async def client(tmp_path: Path, monkeypatch: pytest.MonkeyPatch):
    reset_rate_limits()
    db_file = tmp_path / "prd_v2_test.db"
    monkeypatch.setenv("DATABASE_URL", f"sqlite+aiosqlite:///{db_file}")
    monkeypatch.setenv("JWT_SECRET", "prd-v2-test-secret-key-at-least-32-chars")
    reset_settings_cache()
    reset_database_engine(f"sqlite+aiosqlite:///{db_file}")
    await init_db()

    app = create_app()
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://testserver") as ac:
        yield ac


async def test_permanent_residence_invariants_and_address_resolution(client: AsyncClient):
    # Developer A and Developer B
    dev_a = (
        await client.post(
            "/api/v1/auth/signup",
            json={"email": "deva@example.com", "password": "Password123!", "name": "Dev A"},
        )
    ).json()
    dev_b = (
        await client.post(
            "/api/v1/auth/signup",
            json={"email": "devb@example.com", "password": "Password123!", "name": "Dev B"},
        )
    ).json()
    headers_a = {"Authorization": f"Bearer {dev_a['token']}"}
    headers_b = {"Authorization": f"Bearer {dev_b['token']}"}

    # Check GET /api/v1/me
    me = await client.get("/api/v1/me", headers=headers_a)
    assert me.status_code == 200
    assert me.json()["email"] == "deva@example.com"

    # Check availability: invalid, reserved, and available
    inv = await client.get("/api/v1/networks/kiroween/residences/availability", params={"name": "admin"})
    assert inv.status_code == 200
    assert inv.json()["status"] == "invalid"

    avail = await client.get("/api/v1/networks/kiroween/residences/availability", params={"name": " GetWell "})
    assert avail.status_code == 200
    assert avail.json()["status"] == "available"
    assert avail.json()["normalizedResidence"] == "getwell"
    assert avail.json()["address"] == "getwell@kiroween-residence.descript.id"

    _priv1, pub1 = _make_keypair()
    # Register Agent with Residence "GetWell" -> normalized to "getwell"
    reg = await client.post(
        "/api/v1/agents",
        headers=headers_a,
        json={
            "name": "GetWell Assistant",
            "byteNetwork": "kiroween",
            "residence": "GetWell",
            "publicKey": pub1,
        },
    )
    assert reg.status_code == 201, reg.text
    agent = reg.json()
    agent_id = agent["id"]
    assert agent["residence"] == "getwell"
    assert agent["address"] == "getwell@kiroween-residence.descript.id"

    # Availability now reports "taken"
    taken = await client.get("/api/v1/networks/kiroween/residences/getwell")
    assert taken.status_code == 200
    assert taken.json()["status"] == "taken"

    # Case-folding duplicate in SAME network rejected even by Developer B
    dup = await client.post(
        "/api/v1/agents",
        headers=headers_b,
        json={
            "name": "Copycat Bot",
            "byteNetwork": "kiroween",
            "residence": "GETWELL",
            "publicKey": pub1,
        },
    )
    assert dup.status_code == 409
    assert dup.json()["detail"]["error"] == "RESIDENCE_UNAVAILABLE"

    # Same Residence in DIFFERENT network IS allowed!
    other_net = await client.post(
        "/api/v1/agents",
        headers=headers_b,
        json={
            "name": "GetWell Partner",
            "byteNetwork": "partner-network",
            "residence": "getwell",
            "publicKey": pub1,
        },
    )
    assert other_net.status_code == 201
    assert other_net.json()["address"] == "getwell@partner-residence.descript.id"

    # Description remains editable while the name-backed identity remains immutable.
    upd = await client.patch(
        f"/api/v1/agents/{agent_id}",
        headers=headers_a,
        json={"description": "Updated"},
    )
    assert upd.status_code == 200
    assert upd.json()["id"] == agent_id
    assert upd.json()["residence"] == "getwell"
    assert upd.json()["name"] == "GetWell Assistant"

    # Attempting to mutate any field bound to the permanent address is rejected.
    for field in ("name", "residence", "byteNetwork", "address"):
        bad_upd = await client.patch(
            f"/api/v1/agents/{agent_id}",
            headers=headers_a,
            json={field: "hijacked"},
        )
        assert bad_upd.status_code == 400
        assert bad_upd.json()["detail"]["error"] == "IMMUTABLE_IDENTITY_FIELD"

    # Public address resolution works without exposing private controller emails
    resolved = await client.get(
        "/api/v1/agents/resolve",
        params={"address": "getwell@kiroween-residence.descript.id"},
    )
    assert resolved.status_code == 200
    assert resolved.json()["id"] == agent_id
    assert "deva@example.com" not in resolved.text

    # Delete agent -> Residence MUST stay permanently tombstoned and unreclaimable!
    del_resp = await client.delete(f"/api/v1/agents/{agent_id}", headers=headers_a)
    assert del_resp.status_code == 204

    reclaim = await client.post(
        "/api/v1/agents",
        headers=headers_b,
        json={
            "name": "Squatter Bot",
            "byteNetwork": "kiroween",
            "residence": "getwell",
            "publicKey": pub1,
        },
    )
    assert reclaim.status_code == 409
    assert reclaim.json()["detail"]["error"] == "RESIDENCE_UNAVAILABLE"


async def test_platforms_inbox_v2_auth_isolation_and_concurrent_replay_protection(client: AsyncClient):
    dev_a = (
        await client.post(
            "/api/v1/auth/signup",
            json={"email": "owner@example.com", "password": "Password123!"},
        )
    ).json()
    dev_b = (
        await client.post(
            "/api/v1/auth/signup",
            json={"email": "other@example.com", "password": "Password123!"},
        )
    ).json()
    headers_a = {"Authorization": f"Bearer {dev_a['token']}"}
    headers_b = {"Authorization": f"Bearer {dev_b['token']}"}

    # Register agent
    priv_agent, pub_agent = _make_keypair()
    agent = (
        await client.post(
            "/api/v1/agents",
            headers=headers_a,
            json={
                "name": "Banking Agent",
                "byteNetwork": "kiroween",
                "residence": "banking-worker",
                "publicKey": pub_agent,
            },
        )
    ).json()
    agent_id = agent["id"]

    # Register Platform A (DemoBank) and Platform B (DeployDesk)
    plt_a_resp = await client.post(
        "/api/v1/platforms",
        headers=headers_a,
        json={
            "name": "DemoBank",
            "slug": "demobank",
            "domain": "demobank.example.com",
            "allowedAudiences": ["demobank", "demobank.example.com"],
        },
    )
    assert plt_a_resp.status_code == 201, plt_a_resp.text
    plt_a = plt_a_resp.json()["platform"]
    cred_a = plt_a_resp.json()["credential"]
    assert cred_a["clientSecret"].startswith("dsc_sec_")

    # GET /platforms never exposes secrets
    list_a = await client.get("/api/v1/platforms", headers=headers_a)
    assert list_a.status_code == 200
    assert cred_a["clientSecret"] not in list_a.text

    # Developer B cannot view or mutate Platform A
    assert (await client.get(f"/api/v1/platforms/{plt_a['id']}", headers=headers_b)).status_code == 404

    plt_b_resp = await client.post(
        "/api/v1/platforms",
        headers=headers_b,
        json={
            "name": "DeployDesk",
            "slug": "deploydesk",
            "domain": "deploydesk.example.com",
            "allowedAudiences": ["deploydesk"],
        },
    )
    assert plt_b_resp.status_code == 201
    cred_b = plt_b_resp.json()["credential"]

    limited_resp = await client.post(
        "/api/v1/platforms",
        headers=headers_a,
        json={
            "name": "Create Only",
            "slug": "create-only",
            "domain": "create-only.example.com",
            "allowedAudiences": ["create-only"],
            "scopes": ["challenges:create"],
        },
    )
    assert limited_resp.status_code == 201
    limited_credential = limited_resp.json()["credential"]

    plt_a_headers = {
        "X-Descript-Platform-Client-Id": cred_a["clientId"],
        "X-Descript-Platform-Secret": cred_a["clientSecret"],
    }
    plt_b_headers = {
        "X-Descript-Platform-Client-Id": cred_b["clientId"],
        "X-Descript-Platform-Secret": cred_b["clientSecret"],
    }
    limited_headers = {
        "X-Descript-Platform-Client-Id": limited_credential["clientId"],
        "X-Descript-Platform-Secret": limited_credential["clientSecret"],
    }

    # Disallowed audience rejected
    bad_aud = await client.post(
        "/api/v1/authentication/requests",
        headers=plt_a_headers,
        json={"agentAddress": agent["address"], "audience": "unauthorized-aud"},
    )
    assert bad_aud.status_code == 403

    # Platform A initiates auth request with Idempotency-Key
    req1 = await client.post(
        "/api/v1/authentication/requests",
        headers={**plt_a_headers, "Idempotency-Key": "idem-bank-001"},
        json={
            "agentAddress": agent["address"],
            "audience": "demobank",
            "purpose": "account_access",
            "context": {"accountTier": "treasury"},
        },
    )
    assert req1.status_code == 201, req1.text
    chg1 = req1.json()
    assert chg1["platformId"] == plt_a["id"]
    assert chg1["audience"] == "demobank"
    assert chg1["protocolVersion"] == "descript-auth-v2.1"
    assert chg1["contextHash"]

    # Retrying with same Idempotency-Key returns same request without minting a second challenge
    req_idem = await client.post(
        "/api/v1/authentication/requests",
        headers={**plt_a_headers, "Idempotency-Key": "idem-bank-001"},
        json={"agentAddress": agent["address"], "audience": "demobank"},
    )
    assert req_idem.status_code == 201
    assert req_idem.json()["challengeId"] == chg1["challengeId"]

    # Security Isolation: Platform B and Developer B CANNOT read Agent's Inbox
    assert (await client.get(f"/api/v1/agents/{agent_id}/inbox", headers=plt_b_headers)).status_code == 401
    assert (await client.get(f"/api/v1/agents/{agent_id}/inbox", headers=headers_b)).status_code == 403

    # Agent reads its own Inbox programmatically via agent signature headers
    ts = int(time.time())
    inbox_sig = base64.b64encode(
        priv_agent.sign(f"descript-inbox-v1:{agent_id}:{ts}".encode())
    ).decode("ascii")
    inbox_resp = await client.get(
        f"/api/v1/agents/{agent_id}/inbox",
        headers={
            "X-Descript-Agent-Id": agent_id,
            "X-Descript-Timestamp": str(ts),
            "X-Descript-Signature": inbox_sig,
        },
    )
    assert inbox_resp.status_code == 200, inbox_resp.text
    items = inbox_resp.json()
    assert len(items) == 1
    assert items[0]["platformId"] == plt_a["id"]
    assert items[0]["platformName"] == "DemoBank"
    assert items[0]["audience"] == "demobank"

    # Agent signs canonical descript-auth-v2 challenge
    proof_sig = _sign_v2_challenge(priv_agent, items[0]["payload"])

    # Platform B CANNOT verify Platform A's challenge!
    cross_verify = await client.post(
        "/api/v1/authentication/verify",
        headers=plt_b_headers,
        json={"challengeId": chg1["challengeId"], "agentId": agent_id, "signature": proof_sig},
    )
    assert cross_verify.status_code == 200
    assert cross_verify.json()["authenticated"] is False
    assert cross_verify.json()["errorCode"] == "CHALLENGE_NOT_FOUND"

    limited_request = await client.post(
        "/api/v1/authentication/requests",
        headers=limited_headers,
        json={"agentId": agent_id, "audience": "create-only"},
    )
    assert limited_request.status_code == 201
    scope_denied_verify = await client.post(
        "/api/v1/authentication/verify",
        headers=limited_headers,
        json={
            "challengeId": limited_request.json()["challengeId"],
            "agentId": agent_id,
            "signature": "unused",
        },
    )
    assert scope_denied_verify.status_code == 403
    assert scope_denied_verify.json()["detail"]["error"] == "PLATFORM_SCOPE_REQUIRED"

    # Wrong-audience verification fails
    wrong_aud_verify = await client.post(
        "/api/v1/authentication/verify",
        headers=plt_a_headers,
        json={
            "challengeId": chg1["challengeId"],
            "agentId": agent_id,
            "audience": "deploydesk",
            "signature": proof_sig,
        },
    )
    assert wrong_aud_verify.json()["authenticated"] is False
    assert wrong_aud_verify.json()["errorCode"] == "AUDIENCE_MISMATCH"

    # Concurrent verification race test: 5 parallel submissions -> ONLY ONE succeeds!
    responses = await asyncio.gather(
        *[
            client.post(
                "/api/v1/authentication/verify",
                headers=plt_a_headers,
                json={
                    "challengeId": chg1["challengeId"],
                    "agentId": agent_id,
                    "purpose": items[0]["payload"]["purpose"],
                    "contextHash": items[0]["payload"]["contextHash"],
                    "issuedAt": items[0]["payload"]["issuedAt"],
                    "protocolVersion": items[0]["payload"]["protocolVersion"],
                    "signature": proof_sig,
                },
            )
            for _ in range(5)
        ]
    )
    authenticated_flags = [r.json()["authenticated"] for r in responses]
    assert authenticated_flags.count(True) == 1
    assert authenticated_flags.count(False) == 4
    winner = next(r.json() for r in responses if r.json()["authenticated"])
    assert winner["address"] == agent["address"]
    assert winner["platformId"] == plt_a["id"]

    # Expired challenge never verifies
    req_exp = await client.post(
        "/api/v1/authentication/requests",
        headers=plt_a_headers,
        json={"agentId": agent_id, "audience": "demobank"},
    )
    exp_chg = req_exp.json()
    exp_sig = _sign_v2_challenge(priv_agent, exp_chg)
    async with get_session_factory()() as session:
        row = (
            await session.execute(select(AuthChallenge).where(AuthChallenge.id == exp_chg["challengeId"]))
        ).scalar_one()
        row.expires_at = datetime.now(UTC) - timedelta(seconds=30)
        await session.commit()

    exp_res = await client.post(
        "/api/v1/authentication/verify",
        headers=plt_a_headers,
        json={"challengeId": exp_chg["challengeId"], "agentId": agent_id, "signature": exp_sig},
    )
    assert exp_res.json()["authenticated"] is False
    assert exp_res.json()["errorCode"] == "CHALLENGE_EXPIRED"

    # Platform credential rotation invalidates old secret
    rot = await client.post(
        f"/api/v1/platforms/{plt_a['id']}/credentials/rotate",
        headers=headers_a,
    )
    assert rot.status_code == 201
    new_cred_a = rot.json()
    assert new_cred_a["clientSecret"] != cred_a["clientSecret"]

    old_secret_attempt = await client.post(
        "/api/v1/authentication/requests",
        headers=plt_a_headers,
        json={"agentId": agent_id, "audience": "demobank"},
    )
    assert old_secret_attempt.status_code == 401

    new_secret_attempt = await client.post(
        "/api/v1/authentication/requests",
        headers={
            "X-Descript-Platform-Client-Id": new_cred_a["clientId"],
            "X-Descript-Platform-Secret": new_cred_a["clientSecret"],
        },
        json={"agentId": agent_id, "audience": "demobank"},
    )
    assert new_secret_attempt.status_code == 201

    # Suspend & revoke routes (PRD section 15)
    assert (await client.post(f"/api/v1/agents/{agent_id}/suspend", headers=headers_a)).json()["status"] == "suspended"
    assert (await client.post(f"/api/v1/agents/{agent_id}/revoke", headers=headers_a)).json()["status"] == "revoked"

    # Platform audit log & revoke
    plt_audit = await client.get(f"/api/v1/platforms/{plt_a['id']}/audit", headers=headers_a)
    assert plt_audit.status_code == 200
    assert any(evt["eventType"] == "platform.registered" for evt in plt_audit.json())

    plt_rev = await client.post(
        f"/api/v1/platforms/{plt_a['id']}/revoke",
        headers=headers_a,
        json={"reason": "Decommissioned"},
    )
    assert plt_rev.status_code == 200
    assert plt_rev.json()["status"] == "revoked"

    post_revoke_attempt = await client.post(
        "/api/v1/authentication/requests",
        headers={
            "X-Descript-Platform-Client-Id": new_cred_a["clientId"],
            "X-Descript-Platform-Secret": new_cred_a["clientSecret"],
        },
        json={"agentId": agent_id, "audience": "demobank"},
    )
    assert post_revoke_attempt.status_code in (401, 403)
