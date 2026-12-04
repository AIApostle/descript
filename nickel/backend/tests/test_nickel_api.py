import os
import sqlite3
import sys
import time
from datetime import UTC, datetime, timedelta
from pathlib import Path
from types import SimpleNamespace

from fastapi.testclient import TestClient

TEST_DB = Path(__file__).with_name("nickel-test.sqlite3")
TEST_DB.unlink(missing_ok=True)
os.environ["NICKEL_DATABASE_PATH"] = str(TEST_DB)
os.environ["NICKEL_DATABASE_URL"] = ""
os.environ.setdefault("NICKEL_TOKEN_SECRET", "test-only-nickel-token-secret-value")
sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from nickel import main as nickel_main
from nickel.main import PostgresConnection, app, db, init_db, issue_agent_token


def test_postgres_connection_restores_local_tenant_context_after_commit():
    from psycopg.pq import TransactionStatus

    class FakeConnection:
        def __init__(self):
            self.info = SimpleNamespace(transaction_status=TransactionStatus.IDLE)
            self.statements = []

        def execute(self, query, parameters=()):
            self.statements.append((query, parameters))
            self.info.transaction_status = TransactionStatus.INTRANS
            return self

        def cursor(self):
            return self

        def commit(self):
            self.info.transaction_status = TransactionStatus.IDLE

        def rollback(self):
            self.info.transaction_status = TransactionStatus.IDLE

        def close(self):
            self.commit()

    raw_connection = FakeConnection()
    connection = PostgresConnection(raw_connection, {"app.current_tenant": "customer-a"})
    assert raw_connection.statements == [
        ("SET LOCAL search_path TO nickel", ()),
        ("SELECT set_config(%s, %s, true)", ("app.current_tenant", "customer-a")),
    ]

    connection.execute("BEGIN IMMEDIATE")
    connection.execute("SELECT * FROM accounts WHERE customer_id = ?", ("customer-a",))
    assert raw_connection.statements[-1] == (
        "SELECT * FROM accounts WHERE customer_id = %s",
        ("customer-a",),
    )
    connection.commit()

    assert raw_connection.statements[-2:] == [
        ("SET LOCAL search_path TO nickel", ()),
        ("SELECT set_config(%s, %s, true)", ("app.current_tenant", "customer-a")),
    ]
    connection.close()
    assert raw_connection.info.transaction_status == TransactionStatus.IDLE


def test_registration_accounts_transfer_and_approval():
    init_db()
    client = TestClient(app)

    customer_a = client.post(
        "/api/v1/auth/register",
        json={"name": "Ada Okafor", "email": "ada@example.com", "password": "password-123"},
    )
    assert customer_a.status_code == 201
    token_a = customer_a.json()["access_token"]

    customer_b = client.post(
        "/api/v1/auth/register",
        json={"name": "Tunde Bello", "email": "tunde@example.com", "password": "password-123"},
    )
    assert customer_b.status_code == 201
    token_b = customer_b.json()["access_token"]

    accounts_a = client.get(
        "/api/v1/accounts",
        headers={"Authorization": f"Bearer {token_a}"},
    )
    accounts_b = client.get(
        "/api/v1/accounts",
        headers={"Authorization": f"Bearer {token_b}"},
    )
    assert accounts_a.status_code == 200
    assert accounts_b.status_code == 200

    beneficiary = client.post(
        "/api/v1/beneficiaries",
        headers={"Authorization": f"Bearer {token_b}"},
        json={
            "account_number": accounts_a.json()[0]["number"],
            "nickname": "Ada",
        },
    )
    assert beneficiary.status_code == 201

    customer_a_id = customer_a.json()["customer"]["id"]
    customer_b_id = customer_b.json()["customer"]["id"]
    with db() as conn:
        conn.execute(
            "INSERT INTO agent_grants VALUES (?,?,?,?,?,?,?)",
            (
                "grant-test",
                customer_a_id,
                "agent-test",
                "agent://test",
                '["accounts:read","balances:read","transactions:read","beneficiaries:read","transfers:prepare","transfers:read"]',
                None,
                int(time.time()),
            ),
        )
        conn.execute(
            "INSERT INTO agent_sessions VALUES (?,?,?,?,?,?)",
            (
                "session-test",
                "agent-test",
                "agent://test",
                customer_a_id,
                int(time.time()) + 1800,
                int(time.time()),
            ),
        )

    agent_header = {"Authorization": f"Bearer {issue_agent_token('session-test')}"}
    grant_response = client.post(
        "/api/v1/customer/agent-grants",
        headers={"Authorization": f"Bearer {token_a}"},
        json={
            "agent_id": "agent-test",
            "agent_address": "agent://test",
            "scopes": ["accounts:read", "balances:read", "beneficiaries:read", "transfers:prepare", "transfers:read"],
        },
    )
    assert grant_response.status_code == 201

    beneficiary = client.post(
        "/api/v1/beneficiaries",
        headers={"Authorization": f"Bearer {token_a}"},
        json={
            "account_number": accounts_b.json()[0]["number"],
            "nickname": "Tunde",
        },
    )
    assert beneficiary.status_code == 201

    prepared = client.post(
        "/api/v1/agent/transfers",
        headers={**agent_header, "Idempotency-Key": "agent-transfer-test"},
        json={
            "source_account_id": accounts_a.json()[0]["id"],
            "beneficiary_id": beneficiary.json()["id"],
            "amount_kobo": 100000,
            "description": "Test transfer",
        },
    )
    assert prepared.status_code == 201
    assert prepared.json()["status"] == "pending_approval"

    approvals = client.get(
        "/api/v1/customer/approvals",
        headers={"Authorization": f"Bearer {token_a}"},
    )
    assert approvals.status_code == 200
    assert len(approvals.json()) == 1
    approval_id = approvals.json()[0]["id"]

    approved = client.post(
        f"/api/v1/customer/approvals/{approval_id}/approve",
        headers={"Authorization": f"Bearer {token_a}"},
    )
    assert approved.status_code == 200
    assert approved.json()["status"] == "completed"

    repeated = client.post(
        f"/api/v1/customer/approvals/{approval_id}/approve",
        headers={"Authorization": f"Bearer {token_a}"},
    )
    assert repeated.status_code == 409

    with db() as conn:
        ledger = conn.execute(
            "SELECT SUM(amount_kobo) AS total FROM ledger_entries"
        ).fetchone()
        assert ledger["total"] is not None


def test_agent_scope_and_revocation():
    init_db()
    client = TestClient(app)
    registered = client.post(
        "/api/v1/auth/register",
        json={"name": "Grace Nwosu", "email": "grace@example.com", "password": "password-123"},
    )
    token = registered.json()["access_token"]
    customer_id = registered.json()["customer"]["id"]

    grant = client.post(
        "/api/v1/customer/agent-grants",
        headers={"Authorization": f"Bearer {token}"},
        json={"agent_id": "agent-scope-test", "scopes": ["accounts:read"]},
    )
    assert grant.status_code == 201

    with db() as conn:
        conn.execute(
            "INSERT INTO agent_sessions VALUES (?,?,?,?,?,?)",
            (
                "scope-session",
                "agent-scope-test",
                "agent://scope",
                customer_id,
                int(time.time()) + 1800,
                int(time.time()),
            ),
        )
    agent_header = {"Authorization": f"Bearer {issue_agent_token('scope-session')}"}

    accounts = client.get("/api/v1/agent/accounts", headers=agent_header)
    assert accounts.status_code == 200

    denied = client.get("/api/v1/agent/transactions", headers=agent_header)
    assert denied.status_code == 403

    revoked = client.delete(
        f"/api/v1/customer/agent-grants/{grant.json()['id']}",
        headers={"Authorization": f"Bearer {token}"},
    )
    assert revoked.status_code == 200


def test_agent_authentication_is_bound_to_selected_customer(monkeypatch):
    init_db()
    client = TestClient(app)
    customers = []
    for name, email in (
        ("Customer One", "one-auth@example.com"),
        ("Customer Two", "two-auth@example.com"),
    ):
        response = client.post(
            "/api/v1/auth/register",
            json={"name": name, "email": email, "password": "password-123"},
        )
        customers.append(response.json()["customer"]["id"])

    agent_id = "agent-multi-customer"
    with db() as conn:
        for index, customer_id in enumerate(customers):
            conn.execute(
                "INSERT INTO agent_grants VALUES (?,?,?,?,?,?,?)",
                (
                    f"grant-multi-{index}",
                    customer_id,
                    agent_id,
                    f"agent-{index}@atlas.descript.id",
                    '["accounts:read"]',
                    None,
                    int(time.time()),
                ),
            )

    class FakePlatformClient:
        def __enter__(self):
            return self

        def __exit__(self, *_args):
            return None

        class authentication:
            @staticmethod
            def create_request(**kwargs):
                challenge = SimpleNamespace(
                    challengeId="challenge-customer-one",
                    agentId=kwargs["agent_id"],
                    expiresAt=datetime.now(UTC) + timedelta(minutes=5),
                )
                challenge.model_dump = lambda **_kwargs: {
                    "challengeId": challenge.challengeId,
                    "agentId": challenge.agentId,
                    "expiresAt": challenge.expiresAt.isoformat(),
                }
                return challenge

            @staticmethod
            def verify(proof, **_kwargs):
                return SimpleNamespace(
                    verified=True,
                    agentId=proof.agentId,
                    address="agent@atlas.descript.id",
                )

    monkeypatch.setattr("nickel.main.platform_descript_client", FakePlatformClient)

    ambiguous = client.post(
        "/api/v1/agents/authenticate/start",
        json={"agent_id": agent_id},
    )
    assert ambiguous.status_code == 409

    challenge = client.post(
        "/api/v1/agents/authenticate/start",
        json={"agent_id": agent_id, "customer_id": customers[0]},
    )
    assert challenge.status_code == 200
    proof = {
        "protocolVersion": "descript-auth-v2.1",
        "challengeId": challenge.json()["challengeId"],
        "agentId": agent_id,
        "nonce": "nonce",
        "audience": "nickel.example.com",
        "expiresAt": (datetime.now(UTC) + timedelta(minutes=5)).isoformat(),
        "signedAt": datetime.now(UTC).isoformat(),
        "canonicalPayload": "test-payload",
        "signature": "test-signature",
    }

    verified = client.post("/api/v1/agents/authenticate/verify", json={"proof": proof})
    assert verified.status_code == 200
    assert verified.json()["customer_id"] == customers[0]
    assert verified.json()["agent_id"] == agent_id


def test_descript_agent_can_open_only_one_owned_nickel_account(monkeypatch):
    init_db()
    client = TestClient(app)
    agent_id = "agent-owned-account"
    challenge_count = 0

    class FakePlatformClient:
        def __enter__(self):
            return self

        def __exit__(self, *_args):
            return None

        class authentication:
            @staticmethod
            def create_request(**kwargs):
                nonlocal challenge_count
                challenge_count += 1
                challenge = SimpleNamespace(
                    challengeId=f"agent-account-challenge-{challenge_count}",
                    agentId=kwargs["agent_id"],
                    expiresAt=datetime.now(UTC) + timedelta(minutes=5),
                )
                challenge.model_dump = lambda **_kwargs: {
                    "challengeId": challenge.challengeId,
                    "agentId": challenge.agentId,
                    "expiresAt": challenge.expiresAt.isoformat(),
                }
                return challenge

            @staticmethod
            def verify(proof, **_kwargs):
                return SimpleNamespace(
                    verified=True,
                    agentId=proof.agentId,
                    address="nickie@atlas.descript.id",
                )

    monkeypatch.setattr("nickel.main.platform_descript_client", FakePlatformClient)

    def open_account():
        challenge = client.post(
            "/api/v1/agents/accounts/open/start",
            json={"agent_id": agent_id, "agent_address": "nickie@atlas.descript.id"},
        )
        assert challenge.status_code == 200
        proof = {
            "protocolVersion": "descript-auth-v2.1",
            "challengeId": challenge.json()["challengeId"],
            "agentId": agent_id,
            "nonce": "nonce",
            "audience": "nickel.example.com",
            "expiresAt": (datetime.now(UTC) + timedelta(minutes=5)).isoformat(),
            "signedAt": datetime.now(UTC).isoformat(),
            "canonicalPayload": "test-payload",
            "signature": "test-signature",
        }
        return client.post("/api/v1/agents/accounts/open/verify", json={"proof": proof})

    first = open_account()
    assert first.status_code == 201
    assert first.json()["created"] is True
    assert first.json()["account"]["agent_id"] == agent_id
    assert first.json()["account"]["balance_kobo"] == 0

    repeated = open_account()
    assert repeated.status_code == 201
    assert repeated.json()["created"] is False
    assert repeated.json()["account"]["id"] == first.json()["account"]["id"]

    replay = client.post(
        "/api/v1/agents/accounts/open/verify",
        json={"proof": {
            "protocolVersion": "descript-auth-v2.1",
            "challengeId": "agent-account-challenge-1",
            "agentId": agent_id,
            "nonce": "nonce",
            "audience": "nickel.example.com",
            "expiresAt": (datetime.now(UTC) + timedelta(minutes=5)).isoformat(),
            "signedAt": datetime.now(UTC).isoformat(),
            "canonicalPayload": "test-payload",
            "signature": "test-signature",
        }},
    )
    assert replay.status_code == 401

    with db() as conn:
        assert conn.execute(
            "SELECT COUNT(*) AS count FROM agent_accounts WHERE agent_id=?",
            (agent_id,),
        ).fetchone()["count"] == 1


def test_health_endpoints_report_database_readiness():
    init_db()
    client = TestClient(app)

    for path in ("/health", "/healthz", "/readyz"):
        response = client.get(path)
        assert response.status_code == 200
        assert response.json()["service"] == "nickel"
        assert response.json()["database"] == "sqlite"
        assert response.json()["databaseConnected"] is True


def test_health_endpoint_reports_database_failure_without_exposing_error(monkeypatch):
    class FailedConnection:
        def __enter__(self):
            return self

        def __exit__(self, *_args):
            return None

        def execute(self, _query):
            raise sqlite3.OperationalError("private connection detail")

    monkeypatch.setattr(nickel_main, "db", FailedConnection)

    response = TestClient(app).get("/health")

    assert response.status_code == 503
    assert response.json()["status"] == "degraded"
    assert response.json()["databaseConnected"] is False
    assert "private connection detail" not in response.text
