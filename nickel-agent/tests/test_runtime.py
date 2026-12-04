import httpx
import pytest
from types import SimpleNamespace

import nickel_agent.runtime as runtime_module
from nickel_agent.runtime import AgentRuntime, GeminiModelsUnavailable
from nickel_agent.config import Settings
from nickel_agent.descript_auth import DescriptAgentAuthenticator


def test_gemini_runtime_uses_selected_model_and_scoped_session(monkeypatch):
    settings = Settings(
        nickel_api_url="http://nickel.test",
        nickel_audience="nickel.example.com",
        descript_api_key="",
        descript_api_url=None,
        descript_agent_id="agent_test",
        descript_agent_address="nickel-assistant@atlas.descript.id",
        descript_private_key="",
        descript_environment="development",
        descript_auto_register=False,
        descript_network="atlas",
        descript_residence="nickel-assistant",
        google_api_key="google-test-key",
        gemini_default_model="gemini-2.5-flash",
    )
    captured: dict[str, object] = {}

    class FakeGeminiModel:
        def __init__(self, **kwargs):
            captured["model"] = kwargs

    class FakeAgent:
        def __init__(self, **kwargs):
            captured["agent"] = kwargs

        def __call__(self, message, invocation_state):
            captured["invocation_state"] = invocation_state
            return f"Handled: {message}"

    monkeypatch.setattr(runtime_module, "GeminiModel", FakeGeminiModel)
    monkeypatch.setattr(runtime_module, "Agent", FakeAgent)
    monkeypatch.setattr(runtime_module, "SnapshotSessionManager", lambda **kwargs: kwargs)
    monkeypatch.setattr(runtime_module, "LocalFileStorage", lambda path: path)
    monkeypatch.setattr(
        runtime_module,
        "list_available_gemini_models",
        lambda _api_key: [{"id": "gemini-2.5-flash"}],
    )

    runtime = AgentRuntime(settings, "customer-agent-session")
    result = runtime.respond("Open my Nickel account", "thread-123", "gemini-2.5-flash")

    model = captured["model"]
    agent = captured["agent"]
    assert model["model_id"] == "gemini-2.5-flash"
    assert agent["name"] == "Nickie"
    assert captured["invocation_state"]["agent_session"] == "customer-agent-session"
    assert captured["agent"]["session_manager"]["session_id"].endswith("-thread-123")
    assert result == {
        "message": "Handled: Open my Nickel account",
        "tool_calls": [],
        "model_id": "gemini-2.5-flash",
        "model_fallback": False,
    }


def test_gemini_runtime_falls_back_through_available_models(monkeypatch):
    settings = Settings(
        nickel_api_url="http://nickel.test",
        nickel_audience="nickel.example.com",
        descript_api_key="",
        descript_api_url=None,
        descript_agent_id="agent_test",
        descript_agent_address="nickel-assistant@atlas.descript.id",
        descript_private_key="",
        descript_environment="development",
        descript_auto_register=False,
        descript_network="atlas",
        descript_residence="nickel-assistant",
        google_api_key="google-test-key",
        gemini_default_model="gemini-default",
    )
    attempts: list[str] = []

    class FakeGeminiModel:
        def __init__(self, *, model_id, **_kwargs):
            self.model_id = model_id

    class FakeAgent:
        def __init__(self, *, model, **_kwargs):
            self.model_id = model.model_id

        def __call__(self, _message, invocation_state):
            attempts.append(self.model_id)
            if self.model_id != "gemini-available":
                raise httpx.ConnectError("model unavailable")
            return "Recovered with fallback"

    monkeypatch.setattr(runtime_module, "GeminiModel", FakeGeminiModel)
    monkeypatch.setattr(runtime_module, "Agent", FakeAgent)
    monkeypatch.setattr(runtime_module, "SnapshotSessionManager", lambda **kwargs: kwargs)
    monkeypatch.setattr(runtime_module, "LocalFileStorage", lambda path: path)
    monkeypatch.setattr(
        runtime_module,
        "list_available_gemini_models",
        lambda _api_key: [{"id": "gemini-default"}, {"id": "gemini-available"}],
    )

    result = AgentRuntime(settings).respond(
        "Hello",
        "thread-456",
        "gemini-selected",
        ["gemini-ui-fallback", "gemini-available"],
    )

    assert attempts == [
        "gemini-selected",
        "gemini-default",
        "gemini-ui-fallback",
        "gemini-available",
    ]
    assert result["model_id"] == "gemini-available"
    assert result["model_fallback"] is True


def test_gemini_runtime_does_not_retry_after_tool_starts(monkeypatch):
    settings = Settings(
        nickel_api_url="http://nickel.test",
        nickel_audience="nickel.example.com",
        descript_api_key="",
        descript_api_url=None,
        descript_agent_id="agent_test",
        descript_agent_address="nickel-assistant@atlas.descript.id",
        descript_private_key="",
        descript_environment="development",
        descript_auto_register=False,
        descript_network="atlas",
        descript_residence="nickel-assistant",
        google_api_key="google-test-key",
        gemini_default_model="gemini-default",
    )
    attempts: list[str] = []

    class FakeGeminiModel:
        def __init__(self, *, model_id, **_kwargs):
            self.model_id = model_id

    class FakeAgent:
        def __init__(self, *, model, **_kwargs):
            self.model_id = model.model_id

        def __call__(self, _message, invocation_state):
            attempts.append(self.model_id)
            invocation_state["tool_call_started"] = True
            raise httpx.ConnectError("failed after a tool call")

    monkeypatch.setattr(runtime_module, "GeminiModel", FakeGeminiModel)
    monkeypatch.setattr(runtime_module, "Agent", FakeAgent)
    monkeypatch.setattr(runtime_module, "SnapshotSessionManager", lambda **kwargs: kwargs)
    monkeypatch.setattr(runtime_module, "LocalFileStorage", lambda path: path)
    monkeypatch.setattr(
        runtime_module,
        "list_available_gemini_models",
        lambda _api_key: [{"id": "gemini-default"}, {"id": "gemini-available"}],
    )

    with pytest.raises(httpx.ConnectError, match="failed after a tool call"):
        AgentRuntime(settings, "verified-session").respond("Transfer", "thread-789", "gemini-selected")

    assert attempts == ["gemini-selected"]


def test_gemini_runtime_reports_exhausted_model_candidates(monkeypatch):
    settings = Settings(
        nickel_api_url="http://nickel.test",
        nickel_audience="nickel.example.com",
        descript_api_key="",
        descript_api_url=None,
        descript_agent_id="agent_test",
        descript_agent_address="nickel-assistant@atlas.descript.id",
        descript_private_key="",
        descript_environment="development",
        descript_auto_register=False,
        descript_network="atlas",
        descript_residence="nickel-assistant",
        google_api_key="google-test-key",
        gemini_default_model="",
    )
    attempts: list[str] = []

    class FakeGeminiModel:
        def __init__(self, *, model_id, **_kwargs):
            self.model_id = model_id

    class FakeAgent:
        def __init__(self, *, model, **_kwargs):
            self.model_id = model.model_id

        def __call__(self, _message, invocation_state):
            attempts.append(self.model_id)
            raise httpx.ConnectError("offline")

    monkeypatch.setattr(runtime_module, "GeminiModel", FakeGeminiModel)
    monkeypatch.setattr(runtime_module, "Agent", FakeAgent)
    monkeypatch.setattr(runtime_module, "SnapshotSessionManager", lambda **kwargs: kwargs)
    monkeypatch.setattr(runtime_module, "LocalFileStorage", lambda path: path)
    monkeypatch.setattr(
        runtime_module,
        "list_available_gemini_models",
        lambda _api_key: [{"id": "gemini-a"}, {"id": "gemini-b"}],
    )

    with pytest.raises(GeminiModelsUnavailable, match="All 3 available Gemini model attempts failed"):
        AgentRuntime(settings).respond("Hello", "thread-999", "gemini-selected")

    assert attempts == ["gemini-selected", "gemini-a", "gemini-b"]


def test_authenticator_signs_only_the_requested_challenge(monkeypatch):
    settings = Settings(
        nickel_api_url="http://nickel.test",
        nickel_audience="nickel.example.com",
        descript_api_key="",
        descript_api_url=None,
        descript_agent_id="agent_test",
        descript_agent_address="nickel-assistant@atlas.descript.id",
        descript_private_key="",
        descript_environment="development",
        descript_auto_register=False,
        descript_network="atlas",
        descript_residence="nickel-assistant",
        google_api_key="",
        gemini_default_model="",
    )
    authenticator = DescriptAgentAuthenticator(settings)
    target = SimpleNamespace(challengeId="requested", agentId="agent_test", audience="nickel.example.com")
    other = SimpleNamespace(challengeId="other", agentId="agent_test", audience="other.example.com")

    class InboxItem:
        def __init__(self, challenge):
            self.challengeId = challenge.challengeId

        def to_challenge(self):
            return target if self.challengeId == target.challengeId else other

    class FakeClient:
        def __enter__(self):
            return self

        def __exit__(self, *_args):
            return None

        class inbox:
            @staticmethod
            def list_auth_requests(*_args, **_kwargs):
                return [InboxItem(other), InboxItem(target)]

        class authentication:
            @staticmethod
            def sign_challenge(challenge, *_args, **_kwargs):
                return SimpleNamespace(
                    model_dump=lambda **_kwargs: {"challenge_id": challenge.challengeId}
                )

    monkeypatch.setattr(authenticator, "_keypair", lambda: object())
    monkeypatch.setattr(authenticator, "_client", FakeClient)

    proofs = authenticator.authenticate_pending_requests("requested")

    assert proofs == [{"challenge_id": "requested"}]


def test_auto_registration_persists_identity_and_private_key(monkeypatch, tmp_path):
    from descript import KeyPair

    settings = Settings(
        nickel_api_url="http://nickel.test",
        nickel_audience="nickel.example.com",
        descript_api_key="",
        descript_api_url=None,
        descript_agent_id="",
        descript_agent_address="",
        descript_private_key="",
        descript_environment="development",
        descript_auto_register=True,
        descript_network="atlas",
        descript_residence="nickel-assistant",
        google_api_key="",
        gemini_default_model="",
        descript_private_key_file=str(tmp_path / "identity" / "agent.pem"),
        descript_identity_file=str(tmp_path / "identity" / "agent.json"),
    )
    registered_key = KeyPair.generate()

    class FakeClient:
        def __enter__(self):
            return self

        def __exit__(self, *_args):
            return None

        class agents:
            @staticmethod
            def create(**kwargs):
                assert kwargs["public_key"] == registered_key.public_key
                return SimpleNamespace(id="agent_registered", address="nickel@atlas.descript.id")

    authenticator = DescriptAgentAuthenticator(settings)
    monkeypatch.setattr("nickel_agent.descript_auth.KeyPair.generate", lambda: registered_key)
    monkeypatch.setattr(authenticator, "_client", FakeClient)

    identity = authenticator.register_if_needed()
    reloaded = DescriptAgentAuthenticator(settings)

    assert identity == {
        "agent_id": "agent_registered",
        "agent_address": "nickel@atlas.descript.id",
    }
    assert reloaded.identity() == identity
    assert reloaded._keypair().public_key == registered_key.public_key
    assert (tmp_path / "identity" / "agent.pem").stat().st_mode & 0o777 == 0o600
