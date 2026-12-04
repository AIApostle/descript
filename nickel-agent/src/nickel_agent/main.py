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
from .auth import (
    NickieAccountExists,
    NickieAuthStore,
    issue_user_token,
    user_id_from_authorization,
    validate_user_token_secret,
)
from .models import list_available_gemini_models
from .nickel_client import NickelClient
from .runtime import AgentRuntime, GeminiModelsUnavailable


logger = logging.getLogger(__name__)
settings = Settings.from_env()
app = FastAPI(title="Nickie", version="0.1.0")
app.add_middleware(
    CORSMiddleware,
    allow_origins=list(settings.nickie_cors_origins),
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


class RegisterBody(BaseModel):
    name: str = Field(min_length=1, max_length=120)
    email: str = Field(min_length=3, max_length=254)
    password: str = Field(min_length=10, max_length=256)


class LoginBody(BaseModel):
    email: str = Field(min_length=3, max_length=254)
    password: str = Field(min_length=1, max_length=256)


@app.get("/health")
def health() -> dict[str, str]:
    return {"status": "ok", "service": "nickel-agent"}


@app.post("/api/v1/auth/register", status_code=201)
def register(body: RegisterBody) -> dict[str, object]:
    email = body.email.strip().lower()
    if not re.fullmatch(r"[^@\s]+@[^@\s]+\.[^@\s]+", email):
        raise HTTPException(422, "Enter a valid email address")
    _require_nickie_auth_config()
    try:
        validate_user_token_secret(settings.nickie_token_secret)
    except RuntimeError as exc:
        raise HTTPException(503, str(exc)) from exc
    try:
        user = NickieAuthStore(settings.nickie_database_url).register(
            body.name,
            email,
            body.password,
        )
    except NickieAccountExists as exc:
        raise HTTPException(409, "An account with this email already exists") from exc
    except psycopg.Error as exc:
        logger.warning("Nickie registration failed: %s", exc.__class__.__name__)
        raise HTTPException(503, "Nickie registration is temporarily unavailable") from exc
    return {"user": user, "access_token": issue_user_token(settings.nickie_token_secret, user["id"])}


@app.post("/api/v1/auth/login")
def login(body: LoginBody) -> dict[str, object]:
    email = body.email.strip().lower()
    if not re.fullmatch(r"[^@\s]+@[^@\s]+\.[^@\s]+", email):
        raise HTTPException(422, "Enter a valid email address")
    _require_nickie_auth_config()
    try:
        validate_user_token_secret(settings.nickie_token_secret)
    except RuntimeError as exc:
        raise HTTPException(503, str(exc)) from exc
    try:
        user = NickieAuthStore(settings.nickie_database_url).authenticate(email, body.password)
    except psycopg.Error as exc:
        logger.warning("Nickie sign-in failed: %s", exc.__class__.__name__)
        raise HTTPException(503, "Nickie sign-in is temporarily unavailable") from exc
    if not user:
        raise HTTPException(401, "Email or password is incorrect")
    return {"user": user, "access_token": issue_user_token(settings.nickie_token_secret, user["id"])}


@app.get("/api/v1/auth/me")
def current_user(authorization: str | None = Header(default=None)) -> dict[str, object]:
    return {"user": _nickie_user(authorization)}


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
def chat(
    body: ChatBody,
    authorization: str | None = Header(default=None),
) -> dict[str, object]:
    if not settings.google_api_key:
        raise HTTPException(503, "Configure GOOGLE_API_KEY in Nickie's backend before chatting")
    user = _nickie_user(authorization)
    if body.agent_session:
        _verified_tenant(body.agent_session)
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
    try:
        ConversationStore(settings.nickie_database_url).save_turn(
            user["id"],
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


def _require_nickie_auth_config() -> None:
    if not settings.nickie_database_url:
        raise HTTPException(503, "Configure NICKIE_DATABASE_URL to enable Nickie accounts")
    if len(settings.nickie_token_secret.encode()) < 32:
        raise HTTPException(503, "Configure NICKIE_TOKEN_SECRET with at least 32 random characters")


def _nickie_user(authorization: str | None) -> dict[str, str]:
    _require_nickie_auth_config()
    try:
        user_id = user_id_from_authorization(settings.nickie_token_secret, authorization)
    except ValueError as exc:
        raise HTTPException(401, str(exc)) from exc
    except RuntimeError as exc:
        raise HTTPException(503, str(exc)) from exc
    try:
        user = NickieAuthStore(settings.nickie_database_url).get_user(user_id)
    except psycopg.Error as exc:
        logger.warning("Nickie account lookup failed: %s", exc.__class__.__name__)
        raise HTTPException(503, "Nickie account service is temporarily unavailable") from exc
    if not user:
        raise HTTPException(401, "Nickie account no longer exists")
    return user


@app.get("/api/v1/agent/conversations")
def conversations(authorization: str | None = Header(default=None)) -> dict[str, object]:
    user = _nickie_user(authorization)
    try:
        items = ConversationStore(settings.nickie_database_url).list_conversations(user["id"])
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
    user = _nickie_user(authorization)
    try:
        item = ConversationStore(settings.nickie_database_url).get_conversation(user["id"], conversation_id)
    except psycopg.Error as exc:
        logger.warning("Nickie conversation lookup failed: %s", exc.__class__.__name__)
        raise HTTPException(503, "Nickie conversation is temporarily unavailable") from exc
    if item is None:
        raise HTTPException(404, "Conversation not found")
    return item
