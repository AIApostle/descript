from __future__ import annotations

from typing import Any

import httpx


GOOGLE_MODELS_URL = "https://generativelanguage.googleapis.com/v1beta/models"


def list_available_gemini_models(api_key: str) -> list[dict[str, str]]:
    if not api_key:
        raise ValueError("Set GOOGLE_API_KEY in Nickie's backend environment")

    models: dict[str, dict[str, str]] = {}
    page_token: str | None = None
    seen_page_tokens: set[str] = set()

    with httpx.Client(timeout=20) as client:
        while True:
            params: dict[str, str | int] = {"pageSize": 1000}
            if page_token:
                if page_token in seen_page_tokens:
                    raise ValueError("Google returned a repeated model-list page token")
                seen_page_tokens.add(page_token)
                params["pageToken"] = page_token

            response = client.get(
                GOOGLE_MODELS_URL,
                params=params,
                headers={"x-goog-api-key": api_key},
            )
            response.raise_for_status()
            payload: Any = response.json()
            if not isinstance(payload, dict) or not isinstance(payload.get("models"), list):
                raise ValueError("Google returned an invalid model list")

            for item in payload["models"]:
                if not isinstance(item, dict):
                    continue
                methods = item.get("supportedGenerationMethods", [])
                if "generateContent" not in methods:
                    continue

                model_id = item.get("baseModelId")
                if not isinstance(model_id, str):
                    resource_name = item.get("name", "")
                    model_id = resource_name.removeprefix("models/") if isinstance(resource_name, str) else ""
                if not model_id.startswith("gemini-"):
                    continue

                models.setdefault(
                    model_id,
                    {
                        "id": model_id,
                        "name": item.get("displayName") or model_id,
                        "description": item.get("description") or "",
                    },
                )

            page_token = payload.get("nextPageToken")
            if not page_token:
                break
            if not isinstance(page_token, str):
                raise ValueError("Google returned an invalid model-list page token")

    return sorted(models.values(), key=lambda model: model["name"].casefold())
