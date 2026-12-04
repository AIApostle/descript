from __future__ import annotations

import hashlib
import logging
import re
from collections.abc import Callable
from typing import Any

import httpx
from google.genai.errors import APIError
from strands import Agent
from strands.models.gemini import GeminiModel
from strands.session import SnapshotSessionManager
from strands.storage import LocalFileStorage
from strands.types.exceptions import ContextWindowOverflowException, ModelThrottledException

from .config import Settings
from .models import list_available_gemini_models
from .nickel_client import NickelClient
from .tools import (
    create_open_agent_account_tool,
    get_account_balance,
    list_accounts,
    list_beneficiaries,
    list_transactions,
    prepare_transfer,
)

logger = logging.getLogger(__name__)


class GeminiModelsUnavailable(RuntimeError):
    pass


class AgentRuntime:
    def __init__(self, settings: Settings, agent_session: str | None = None) -> None:
        self.settings = settings
        self.nickel = NickelClient(settings.nickel_api_url, agent_session)
        self.agent_session = agent_session

    def respond(
        self,
        message: str,
        conversation_id: str,
        on_event: Callable[[dict[str, str]], None] | None = None,
    ) -> dict[str, Any]:
        if not self.settings.google_api_key:
            raise ValueError("Configure GOOGLE_API_KEY before starting a Gemini conversation")

        candidates = self._model_candidates()
        principal = hashlib.sha256((self.agent_session or "public").encode()).hexdigest()[:20]
        tool_activity: list[dict[str, str]] = []
        invocation_state: dict[str, Any] = {
            "agent_session": self.agent_session,
            "nickel_url": self.settings.nickel_api_url,
            "tool_call_started": False,
        }
        if on_event is not None:
            invocation_state["event_callback"] = on_event
        failures: list[Exception] = []

        for candidate in candidates:
            try:
                model = GeminiModel(
                    client_args={"api_key": self.settings.google_api_key},
                    model_id=candidate,
                    params={"temperature": 0.2, "max_output_tokens": 1200},
                )
                session_manager = SnapshotSessionManager(
                    session_id=f"{principal}-{conversation_id}",
                    storage=LocalFileStorage("./.strands/nickie"),
                )
                tools = [create_open_agent_account_tool(self.settings, tool_activity, invocation_state)]
                if self.agent_session:
                    tools.extend(
                        [
                            list_accounts,
                            get_account_balance,
                            list_transactions,
                            list_beneficiaries,
                            prepare_transfer,
                        ]
                    )

                agent = Agent(
                    name="Nickie",
                    model=model,
                    system_prompt=(
                        "You are Nickie, an independent financial AI agent. Nickel is the bank you use for "
                        "financial accounts and services; it is not your parent application. Nickie's own "
                        "bank account is identified by its verified Descript Agent ID, separate from any "
                        "human customer's accounts. When asked to open or get Nickie's own Nickel account, "
                        "call open_nickel_agent_account and only confirm success when the tool returns an "
                        "account. The tool is safe to repeat and returns the existing account if one is "
                        "already open. Never present Nickie's account as the user's account. Access a "
                        "customer's accounts only through the authorized Nickel tools and a valid customer "
                        "session. Never execute or approve a transfer. Prepare transfers only for exact "
                        "customer review and approval."
                    ),
                    tools=tools,
                    session_manager=session_manager,
                )
                result = agent(message, invocation_state=invocation_state)
            except (
                APIError,
                httpx.RequestError,
                ModelThrottledException,
                ContextWindowOverflowException,
            ) as exc:
                if isinstance(exc, APIError) and exc.code in (401, 403):
                    raise GeminiModelsUnavailable(
                        "Google rejected GOOGLE_API_KEY. Check the key and Gemini API access."
                    ) from exc
                if invocation_state["tool_call_started"]:
                    raise
                failures.append(exc)
                logger.warning(
                    "Gemini model %s failed before a Nickie tool ran: %s",
                    candidate,
                    exc.__class__.__name__,
                )
                continue
            return {
                "message": str(result),
                "tool_calls": tool_activity,
            }

        raise GeminiModelsUnavailable(
            f"All {len(candidates)} available Gemini model attempts failed. Check Google API access and try again."
        ) from (failures[-1] if failures else None)

    def _model_candidates(self) -> list[str]:
        configured = self.settings.gemini_default_model
        ordered = [configured] if re.fullmatch(r"gemini-[A-Za-z0-9._-]{1,120}", configured) else []
        try:
            available = list_available_gemini_models(self.settings.google_api_key)
        except (httpx.HTTPError, ValueError) as exc:
            logger.warning("Gemini fallback catalog unavailable: %s", exc.__class__.__name__)
            if ordered:
                return ordered
            raise GeminiModelsUnavailable(
                "Nickie could not load Google's available models. Configure GEMINI_DEFAULT_MODEL on the API host or try again."
            ) from exc

        available_ids = [
            model["id"]
            for model in available
            if re.fullmatch(r"gemini-[A-Za-z0-9._-]{1,120}", model["id"])
        ]
        ordered.extend(available_ids)
        candidates = list(dict.fromkeys(ordered))
        if not candidates:
            raise GeminiModelsUnavailable("Google did not report any Gemini models available to Nickie.")
        return candidates
