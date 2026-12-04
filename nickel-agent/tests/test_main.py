import pytest
from fastapi import HTTPException
from types import SimpleNamespace

from nickel_agent import main
from nickel_agent.main import ChatBody


def test_chat_persists_to_verified_nickel_tenant(monkeypatch):
    observed: dict[str, object] = {}

    class FakeNickelClient:
        def __init__(self, _base_url, session):
            observed["session"] = session

        def get_customer_tenant(self):
            return "customer-from-nickel"

    class FakeRuntime:
        def __init__(self, _settings, session):
            observed["runtime_session"] = session

        def respond(self, message, conversation_id, model_id, fallback_model_ids):
            observed["respond"] = (message, conversation_id, model_id, fallback_model_ids)
            return {"message": "Hello", "model_id": model_id}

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
            nickel_api_url="http://nickel.test",
        ),
    )
    monkeypatch.setattr(main, "NickelClient", FakeNickelClient)
    monkeypatch.setattr(main, "AgentRuntime", FakeRuntime)
    monkeypatch.setattr(main, "ConversationStore", FakeConversationStore)

    response = main.chat(
        ChatBody(
            message="Show my balance",
            conversation_id="thread-1",
            model_id="gemini-test",
            fallback_model_ids=["gemini-fallback"],
            agent_session="verified-session-token",
        )
    )

    assert response["history_saved"] is True
    assert observed["session"] == "verified-session-token"
    assert observed["runtime_session"] == "verified-session-token"
    assert observed["saved_turn"] == (
        "customer-from-nickel",
        "thread-1",
        "Show my balance",
        "Hello",
    )


def test_chat_requires_database_for_authenticated_tenant(monkeypatch):
    monkeypatch.setattr(
        main,
        "settings",
        SimpleNamespace(
            google_api_key="google-test",
            nickie_database_url="",
            nickel_api_url="http://nickel.test",
        ),
    )
    monkeypatch.setattr(main, "NickelClient", lambda *_args: SimpleNamespace(
        get_customer_tenant=lambda: "customer-from-nickel",
    ))

    with pytest.raises(HTTPException) as exc:
        main.chat(
            ChatBody(
                message="Hello",
                conversation_id="thread-2",
                model_id="gemini-test",
                agent_session="verified-session-token",
            )
        )
    assert exc.value.status_code == 503
    assert exc.value.detail == "Configure NICKIE_DATABASE_URL to use tenant conversation history"
