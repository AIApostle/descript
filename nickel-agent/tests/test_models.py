import httpx
import pytest

from nickel_agent.config import Settings
from nickel_agent.models import list_available_gemini_models


def test_settings_prefers_gemini_key_and_keeps_google_key_compatibility(monkeypatch):
    monkeypatch.setenv("GEMINI_API_KEY", "canonical-test-key")
    monkeypatch.setenv("GOOGLE_API_KEY", "legacy-test-key")
    assert Settings.from_env().google_api_key == "canonical-test-key"

    monkeypatch.delenv("GEMINI_API_KEY")
    assert Settings.from_env().google_api_key == "legacy-test-key"


def test_model_discovery_returns_all_available_gemini_generation_models(monkeypatch):
    pages = [
        {
            "models": [
                {
                    "baseModelId": "gemini-2.5-flash",
                    "displayName": "Gemini 2.5 Flash",
                    "supportedGenerationMethods": ["generateContent"],
                },
                {
                    "baseModelId": "gemini-embedding-001",
                    "supportedGenerationMethods": ["embedContent"],
                },
                {
                    "baseModelId": "gemma-3-27b",
                    "supportedGenerationMethods": ["generateContent"],
                },
            ],
            "nextPageToken": "next",
        },
        {
            "models": [
                {
                    "baseModelId": "gemini-2.5-pro",
                    "displayName": "Gemini 2.5 Pro",
                    "supportedGenerationMethods": ["generateContent"],
                },
            ],
        },
    ]
    requests = []

    class FakeResponse:
        def __init__(self, payload):
            self.payload = payload

        def raise_for_status(self):
            return None

        def json(self):
            return self.payload

    class FakeClient:
        def __init__(self, **_kwargs):
            pass

        def __enter__(self):
            return self

        def __exit__(self, *_args):
            return None

        def get(self, _url, *, params, headers):
            requests.append((params, headers))
            return FakeResponse(pages[0] if not params.get("pageToken") else pages[1])

    monkeypatch.setattr(httpx, "Client", FakeClient)

    models = list_available_gemini_models("private-key")

    assert [model["id"] for model in models] == ["gemini-2.5-flash", "gemini-2.5-pro"]
    assert requests[0][1] == {"x-goog-api-key": "private-key"}
    assert requests[1][0]["pageToken"] == "next"


def test_model_discovery_requires_a_gemini_api_key():
    with pytest.raises(ValueError, match="GEMINI_API_KEY"):
        list_available_gemini_models("")
