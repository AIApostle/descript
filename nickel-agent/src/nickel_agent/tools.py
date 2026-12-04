from __future__ import annotations

from typing import Any

from strands import ToolContext, tool

from .config import Settings
from .descript_auth import DescriptAgentAuthenticator
from .nickel_client import NickelClient


def _client(tool_context: ToolContext) -> NickelClient:
    agent_session = tool_context.invocation_state.get("agent_session")
    nickel_url = tool_context.invocation_state["nickel_url"]
    return NickelClient(nickel_url, agent_session)


def _mark_tool_call(tool_context: ToolContext, action: str) -> None:
    tool_context.invocation_state["tool_call_started"] = True
    callback = tool_context.invocation_state.get("event_callback")
    if callable(callback):
        callback({"type": "action", "message": action})


@tool(context=True)
def list_accounts(tool_context: ToolContext) -> dict[str, Any]:
    """List the customer's accounts that this agent is authorized to access."""
    _mark_tool_call(tool_context, "Checking Nickel accounts")
    return {"accounts": _client(tool_context).get("/api/v1/agent/accounts")}


@tool(context=True)
def get_account_balance(account_id: str, tool_context: ToolContext) -> dict[str, Any]:
    """Get the balance of an account authorized for this agent.

    Args:
        account_id: The authorized Nickel account identifier.
    """
    _mark_tool_call(tool_context, "Checking account balance")
    return _client(tool_context).get(f"/api/v1/agent/accounts/{account_id}/balance")


@tool(context=True)
def list_transactions(tool_context: ToolContext, limit: int = 25) -> dict[str, Any]:
    """List recent transactions from accounts authorized for this agent.

    Args:
        limit: Maximum number of transactions to retrieve, from 1 to 100.
    """
    _mark_tool_call(tool_context, "Loading recent transactions")
    limit = max(1, min(limit, 100))
    return {"transactions": _client(tool_context).get(f"/api/v1/agent/transactions?limit={limit}")}


@tool(context=True)
def list_beneficiaries(tool_context: ToolContext) -> dict[str, Any]:
    """List saved beneficiaries that this agent is authorized to access."""
    _mark_tool_call(tool_context, "Loading saved beneficiaries")
    return {"beneficiaries": _client(tool_context).get("/api/v1/agent/beneficiaries")}


@tool(context=True)
def prepare_transfer(
    source_account_id: str,
    beneficiary_id: str,
    amount_kobo: int,
    tool_context: ToolContext,
    description: str = "Transfer",
) -> dict[str, Any]:
    """Prepare a transfer for customer approval. This never executes or approves a transfer.

    Args:
        source_account_id: Authorized source account identifier.
        beneficiary_id: Authorized saved beneficiary identifier.
        amount_kobo: Transfer amount in kobo. It must be positive.
        description: A short transfer description.
    """
    _mark_tool_call(tool_context, "Preparing a transfer for approval")
    if amount_kobo <= 0:
        raise ValueError("amount_kobo must be positive")
    return _client(tool_context).post(
        "/api/v1/agent/transfers",
        {
            "source_account_id": source_account_id,
            "beneficiary_id": beneficiary_id,
            "amount_kobo": amount_kobo,
            "description": description,
        },
    )


def create_open_agent_account_tool(
    settings: Settings,
    tool_activity: list[dict[str, str]],
    invocation_state: dict[str, Any],
) -> Any:
    @tool
    def open_nickel_agent_account() -> dict[str, Any]:
        """Open or retrieve Nickie's own simulated Nickel bank account using its verified Descript identity."""
        invocation_state["tool_call_started"] = True
        callback = invocation_state.get("event_callback")
        if callable(callback):
            callback({"type": "action", "message": "Checking Nickie's Descript identity"})
        authenticator = DescriptAgentAuthenticator(settings)
        identity = authenticator.register_if_needed()
        nickel = NickelClient(settings.nickel_api_url)
        if callable(callback):
            callback({"type": "action", "message": "Requesting an account-opening challenge from Nickel"})
        challenge = nickel.post(
            "/api/v1/agents/accounts/open/start",
            {
                "agent_id": identity["agent_id"],
                "agent_address": identity["agent_address"],
            },
        )
        challenge_id = challenge.get("challengeId")
        if not challenge_id:
            raise RuntimeError("Nickel returned an invalid agent account-opening challenge")

        if callable(callback):
            callback({"type": "action", "message": "Signing Nickel's one-time challenge"})
        proofs = authenticator.authenticate_pending_requests(challenge_id)
        if len(proofs) != 1:
            raise RuntimeError("Nickie could not sign the requested Nickel account-opening challenge")

        if callable(callback):
            callback({"type": "action", "message": "Verifying the signed identity with Nickel"})
        result = nickel.post(
            "/api/v1/agents/accounts/open/verify",
            {"proof": proofs[0]},
        )
        action = "Agent account opened" if result["created"] else "Existing agent account found"
        tool_activity.append({"tool": "Nickel", "action": action})
        if callable(callback):
            callback({"type": "action", "message": action})
        return result

    return open_nickel_agent_account
