import json
import pytest
from fastapi import HTTPException
from fastapi.testclient import TestClient
from types import SimpleNamespace

from nickel_agent import main
from nickel_agent.main import ChatBody, RegisterBody
from nickel_agent.auth import user_id_from_authorization


def test_chat_persists_to_nickie_user_and_verifies_nickel_session(monkeypatch):
    observed: dict[str, object] = {}

    class FakeNickelClient:
        def __init__(self, _base_url, session):
            observed["session"] = session

        def get_customer_tenant(self):
            return "customer-from-nickel"

    class FakeRuntime:
        def __init__(self, _settings, session):
            observed["runtime_session"] = session

        def respond(self, message, conversation_id, on_event=None):
            observed["respond"] = (message, conversation_id)
            if on_event:
                on_event({"type": "action", "message": "Opening Nickel account"})
            return {"message": "Hello"}

    class FakeConversationStore:
        def __init__(self, database_url):
            observed["database_url"] = database_url

        def save_turn(self, tenant_id, conversation_id, user_message, assistant_message):
            observed["saved_turn"] = (tenant_id, conversation_id, user_message, assistant_message)

    monkeypatch.setattr(
        main,
        "settings",
        SimpleNamespace(
            google_api_key="google-test",
            nickie_database_url="postgresql://nickie-runtime",
            nickie_token_secret="nickie-test-secret-value-with-32-chars",
            nickel_api_url="http://nickel.test",
        ),
    )
    monkeypatch.setattr(main, "_nickie_user", lambda _authorization: {"id": "nickie-user-1"})
    monkeypatch.setattr(main, "NickelClient", FakeNickelClient)
    monkeypatch.setattr(main, "AgentRuntime", FakeRuntime)
    monkeypatch.setattr(main, "ConversationStore", FakeConversationStore)

    response = TestClient(main.app).post(
        "/api/v1/agent/chat",
        json={
            "message": "Show my balance",
            "conversation_id": "thread-1",
            "agent_session": "verified-session-token",
        },
        headers={"Authorization": "Bearer nickie-session-token"},
    )

    assert response.status_code == 200
    assert response.headers["content-type"].startswith("text/event-stream")
    events = [
        json.loads(line.removeprefix("data: "))
        for line in response.text.splitlines()
        if line.startswith("data: ")
    ]
    assert events == [
        {"type": "action", "message": "Opening Nickel account"},
        {"type": "complete", "result": {"message": "Hello", "history_saved": True}},
    ]
    assert "model_id" not in response.text
    assert observed["session"] == "verified-session-token"
    assert observed["runtime_session"] == "verified-session-token"
    assert observed["respond"] == ("Show my balance", "thread-1")
    assert observed["saved_turn"] == (
        "nickie-user-1",
        "thread-1",
        "Show my balance",
        "Hello",
    )


def test_chat_requires_nickie_account_database(monkeypatch):
    monkeypatch.setattr(
        main,
        "settings",
        SimpleNamespace(
            google_api_key="google-test",
            nickie_database_url="",
            nickie_token_secret="nickie-test-secret-value-with-32-chars",
            nickel_api_url="http://nickel.test",
        ),
    )

    with pytest.raises(HTTPException) as exc:
        main.chat(
            ChatBody(
                message="Hello",
                conversation_id="thread-2",
                agent_session="verified-session-token",
            ),
            authorization="Bearer nickie-session-token",
        )
    assert exc.value.status_code == 503
    assert exc.value.detail == "Configure NICKIE_DATABASE_URL to enable Nickie accounts"


def test_registration_creates_a_separate_nickie_user_session(monkeypatch):
    class FakeAuthStore:
        def __init__(self, _database_url):
            pass

        def register(self, name, email, password):
            assert (name, email, password) == ("Nickie User", "user@example.com", "long-test-password")
            return {"id": "nickie-user-2", "name": name, "email": email}

    secret = "nickie-test-secret-value-with-32-chars"
    monkeypatch.setattr(
        main,
        "settings",
        SimpleNamespace(nickie_database_url="postgresql://nickie-runtime", nickie_token_secret=secret),
    )
    monkeypatch.setattr(main, "NickieAuthStore", FakeAuthStore)

    result = main.register(
        RegisterBody(name="Nickie User", email="USER@example.com", password="long-test-password")
    )

    assert result["user"]["id"] == "nickie-user-2"
    assert user_id_from_authorization(secret, f"Bearer {result['access_token']}") == "nickie-user-2"


def test_chat_rejects_missing_nickie_account_session(monkeypatch):
    monkeypatch.setattr(
        main,
        "settings",
        SimpleNamespace(
            nickie_database_url="postgresql://nickie-runtime",
            nickie_token_secret="nickie-test-secret-value-with-32-chars",
        ),
    )

    with pytest.raises(HTTPException) as exc:
        main._nickie_user(None)

    assert exc.value.status_code == 401


def test_health_endpoints_check_nickie_schema_access(monkeypatch):
    observed_queries = []

    class FakeConnection:
        def __enter__(self):
            return self

        def __exit__(self, *_args):
            return None

        def execute(self, query):
            observed_queries.append(query)

    monkeypatch.setattr(main, "settings", SimpleNamespace(nickie_database_url="postgresql://test"))
    monkeypatch.setattr(main.psycopg, "connect", lambda *_args, **_kwargs: FakeConnection())

    client = TestClient(main.app)
    for path in ("/health", "/healthz", "/readyz"):
        response = client.get(path)
        assert response.status_code == 200
        assert response.json()["service"] == "nickie"
        assert response.json()["databaseConnected"] is True

    assert observed_queries == [
        "SELECT 1 FROM nickie.users LIMIT 0",
        "SELECT 1 FROM nickie.conversations LIMIT 0",
        "SELECT 1 FROM nickie.messages LIMIT 0",
    ] * 3


def test_health_endpoint_reports_unconfigured_database(monkeypatch):
    monkeypatch.setattr(main, "settings", SimpleNamespace(nickie_database_url=""))

    response = TestClient(main.app).get("/health")

    assert response.status_code == 503
    assert response.json()["status"] == "degraded"
    assert response.json()["detail"] == "NICKIE_DATABASE_URL is not configured"
