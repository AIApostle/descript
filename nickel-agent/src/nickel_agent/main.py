from __future__ import annotations

import logging
import re

from fastapi import FastAPI, HTTPException
from fastapi import Header
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field
import httpx
import psycopg

from .config import Settings
from .conversations import ConversationStore
from .descript_auth import DescriptAgentAuthenticator
from .models import list_available_gemini_models
from .nickel_client import NickelClient
from .runtime import AgentRuntime, GeminiModelsUnavailable


logger = logging.getLogger(__name__)
settings = Settings.from_env()
app = FastAPI(title="Nickie", version="0.1.0")
app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "http://localhost:5174",
        "http://127.0.0.1:5174",
        "http://localhost:3000",
        "http://127.0.0.1:3000",
    ],
    allow_methods=["*"],
    allow_headers=["*"],
)


class ChatBody(BaseModel):
    message: str = Field(min_length=1, max_length=2000)
    conversation_id: str = Field(pattern=r"^[a-zA-Z0-9_-]{1,120}$")
    model_id: str = Field(pattern=r"^gemini-[a-zA-Z0-9._-]{1,120}$")
    fallback_model_ids: list[str] = Field(default_factory=list, max_length=50)
    agent_session: str | None = None


class AuthenticateBody(BaseModel):
    customer_id: str | None = None


@app.get("/health")
def health() -> dict[str, str]:
    return {"status": "ok", "service": "nickel-agent"}


@app.get("/api/v1/models")
def google_models() -> dict[str, object]:
    if not settings.google_api_key:
        raise HTTPException(503, "Configure GOOGLE_API_KEY in Nickie's backend to load Gemini models")
    try:
        models = list_available_gemini_models(settings.google_api_key)
    except httpx.HTTPStatusError as exc:
        logger.warning("Google model discovery returned HTTP %s", exc.response.status_code)
        status_code = 503 if exc.response.status_code in (401, 403) else 502
        message = (
            "Google rejected GOOGLE_API_KEY. Check the key and Gemini API access."
            if status_code == 503
            else "Google Gemini model discovery is temporarily unavailable."
        )
        raise HTTPException(status_code, message) from exc
    except (httpx.TimeoutException, httpx.RequestError) as exc:
        logger.warning("Google model discovery failed: %s", exc.__class__.__name__)
        raise HTTPException(502, "Google Gemini model discovery is temporarily unavailable") from exc
    except ValueError as exc:
        raise HTTPException(502, str(exc)) from exc

    available_ids = {model["id"] for model in models}
    default_model = (
        settings.gemini_default_model
        if settings.gemini_default_model in available_ids
        else None
    )
    return {
        "provider": "Google Gemini",
        "default_model_id": default_model,
        "models": models,
    }


@app.get("/api/v1/agent/status")
def status() -> dict[str, object]:
    try:
        authenticator = DescriptAgentAuthenticator(settings)
        identity = authenticator.register_if_needed()
        return {
            "state": "registered",
            "agent_id": identity["agent_id"],
            "agent_address": identity["agent_address"],
            "nickel_url": settings.nickel_api_url,
        }
    except Exception as exc:
        return {
            "state": "configuration_required",
            "agent_id": settings.descript_agent_id,
            "agent_address": settings.descript_agent_address,
            "error": str(exc),
        }


@app.post("/api/v1/agent/authenticate")
def authenticate(body: AuthenticateBody = AuthenticateBody()) -> dict[str, object]:
    authenticator = DescriptAgentAuthenticator(settings)
    identity = authenticator.register_if_needed()
    with httpx.Client(timeout=15) as client:
        response = client.post(
            f"{settings.nickel_api_url}/api/v1/agents/authenticate/start",
            json={
                "agent_id": identity["agent_id"],
                "agent_address": identity["agent_address"],
                "customer_id": body.customer_id,
            },
        )
        try:
            response.raise_for_status()
        except httpx.HTTPStatusError as exc:
            try:
                detail = response.json().get("detail", "Nickel authentication request failed")
            except ValueError:
                detail = "Nickel authentication request failed"
            raise HTTPException(response.status_code, detail) from exc
        challenge = response.json()
    challenge_id = challenge.get("challengeId")
    if not challenge_id:
        raise HTTPException(502, "Nickel returned an invalid Descript challenge")
    try:
        proofs = authenticator.authenticate_pending_requests(challenge_id)
    except RuntimeError as exc:
        raise HTTPException(409, str(exc)) from exc
    try:
        result = NickelClient(settings.nickel_api_url).authenticate(proofs[0])
    except httpx.HTTPStatusError as exc:
        try:
            detail = exc.response.json().get("detail", "Nickel could not verify the agent")
        except ValueError:
            detail = "Nickel could not verify the agent"
        raise HTTPException(exc.response.status_code, detail) from exc
    return {"signed_proofs": len(proofs), "sessions": [result]}


@app.post("/api/v1/agent/chat")
def chat(body: ChatBody) -> dict[str, object]:
    if not settings.google_api_key:
        raise HTTPException(503, "Configure GOOGLE_API_KEY in Nickie's backend before chatting")
    tenant_id = _verified_tenant(body.agent_session)
    if tenant_id and not settings.nickie_database_url:
        raise HTTPException(503, "Configure NICKIE_DATABASE_URL to use tenant conversation history")
    runtime = AgentRuntime(settings, body.agent_session)
    try:
        result = runtime.respond(
            body.message,
            body.conversation_id,
            body.model_id,
            body.fallback_model_ids,
        )
    except GeminiModelsUnavailable as exc:
        logger.warning("All Nickie Gemini model attempts failed: %s", exc)
        raise HTTPException(503, str(exc)) from exc
    if tenant_id:
        try:
            ConversationStore(settings.nickie_database_url).save_turn(
                tenant_id,
                body.conversation_id,
                body.message,
                str(result["message"]),
            )
            result["history_saved"] = True
        except psycopg.Error as exc:
            logger.warning("Nickie conversation persistence failed: %s", exc.__class__.__name__)
            result["history_saved"] = False
            result["warning"] = "Nickie replied, but could not save this conversation to history."
    return result


def _verified_tenant(agent_session: str | None) -> str | None:
    if not agent_session:
        return None
    try:
        return NickelClient(settings.nickel_api_url, agent_session).get_customer_tenant()
    except httpx.HTTPStatusError as exc:
        raise HTTPException(401, "Nickel agent session is invalid or expired") from exc
    except httpx.RequestError as exc:
        logger.warning("Nickel session verification failed: %s", exc.__class__.__name__)
        raise HTTPException(502, "Nickel session verification is temporarily unavailable") from exc
    except RuntimeError as exc:
        raise HTTPException(502, str(exc)) from exc


def _tenant_from_authorization(authorization: str | None) -> str:
    if not authorization or not authorization.startswith("Bearer "):
        raise HTTPException(401, "Connect a Nickel agent session to view tenant conversations")
    tenant_id = _verified_tenant(authorization[7:])
    if not tenant_id:
        raise HTTPException(401, "Connect a Nickel agent session to view tenant conversations")
    if not settings.nickie_database_url:
        raise HTTPException(503, "Configure NICKIE_DATABASE_URL to use tenant conversation history")
    return tenant_id


@app.get("/api/v1/agent/conversations")
def conversations(authorization: str | None = Header(default=None)) -> dict[str, object]:
    tenant_id = _tenant_from_authorization(authorization)
    try:
        items = ConversationStore(settings.nickie_database_url).list_conversations(tenant_id)
    except psycopg.Error as exc:
        logger.warning("Nickie conversation history lookup failed: %s", exc.__class__.__name__)
        raise HTTPException(503, "Nickie conversation history is temporarily unavailable") from exc
    return {"conversations": items}


@app.get("/api/v1/agent/conversations/{conversation_id}")
def conversation(
    conversation_id: str,
    authorization: str | None = Header(default=None),
) -> dict[str, object]:
    if not re.fullmatch(r"[a-zA-Z0-9_-]{1,120}", conversation_id):
        raise HTTPException(422, "Invalid conversation ID")
    tenant_id = _tenant_from_authorization(authorization)
    try:
        item = ConversationStore(settings.nickie_database_url).get_conversation(tenant_id, conversation_id)
    except psycopg.Error as exc:
        logger.warning("Nickie conversation lookup failed: %s", exc.__class__.__name__)
        raise HTTPException(503, "Nickie conversation is temporarily unavailable") from exc
    if item is None:
        raise HTTPException(404, "Conversation not found")
    return item
