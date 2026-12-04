from __future__ import annotations

import hashlib
import re
from typing import Any

from strands import Agent
from strands.models.gemini import GeminiModel
from strands.session import SnapshotSessionManager
from strands.storage import LocalFileStorage

from .config import Settings
from .nickel_client import NickelClient
from .tools import (
    create_open_agent_account_tool,
    get_account_balance,
    list_accounts,
    list_beneficiaries,
    list_transactions,
    prepare_transfer,
)


class AgentRuntime:
    def __init__(self, settings: Settings, agent_session: str | None = None) -> None:
        self.settings = settings
        self.nickel = NickelClient(settings.nickel_api_url, agent_session)
        self.agent_session = agent_session

    def respond(
        self,
        message: str,
        conversation_id: str,
        model_id: str,
    ) -> dict[str, Any]:
        if not self.settings.google_api_key:
            raise ValueError("Configure GOOGLE_API_KEY before starting a Gemini conversation")
        if not re.fullmatch(r"gemini-[A-Za-z0-9._-]{1,120}", model_id):
            raise ValueError("Select an available Google Gemini model")

        model = GeminiModel(
            client_args={"api_key": self.settings.google_api_key},
            model_id=model_id,
            params={"temperature": 0.2, "max_output_tokens": 1200},
        )
        principal = hashlib.sha256((self.agent_session or "public").encode()).hexdigest()[:20]
        session_manager = SnapshotSessionManager(
            session_id=f"{principal}-{conversation_id}",
            storage=LocalFileStorage("./.strands/nickie"),
        )
        tool_activity: list[dict[str, str]] = []
        tools = [create_open_agent_account_tool(self.settings, tool_activity)]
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
        result = agent(
            message,
            invocation_state={
                "agent_session": self.agent_session,
                "nickel_url": self.settings.nickel_api_url,
            },
        )
        return {"message": str(result), "tool_calls": tool_activity}
