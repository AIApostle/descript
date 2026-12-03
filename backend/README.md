# Descript Backend API

FastAPI identity and authentication backend for Descript, backed by Neon PostgreSQL (and SQLite for local tests).

## Local Development

```bash
cd backend
uv sync --group dev
uv run uvicorn backend.main:app --reload
```

## Health Endpoints

- `GET` / `HEAD /health` (also `/healthz`, `/livez`, `/readyz`)
- `GET` / `HEAD /api/v1/health` (also `/api/v1/healthz`)

Production service URL: `https://descript-ffch.onrender.com`

## Developer API key scopes

Developer API keys accept one or more of `agents:read`, `agents:write`, and `verify`; empty or unknown scope sets are rejected. Agent reads, audits, bytecripts, and public-key credential listings require `agents:read`. Agent and credential creation or changes require `agents:write`. The bytecript verification endpoint requires `verify` for API-key callers while remaining usable without a key and by signed-in developer sessions.

Scoped API keys cannot manage platforms or developer API keys. Those operations require a signed-in developer session. Networks and Residence availability endpoints remain public catalog reads. Owner Inbox reads through an API key require `agents:read`; agent signature based Inbox reads remain independent of developer API-key scopes. Existing owner checks apply to all owner-scoped agent and Inbox operations.

## App callback events

Apps may register an HTTPS callback URL (loopback HTTP is accepted for local development). Descript posts `auth.request.created` after creating an agent Inbox challenge and `auth.verification.completed` after a proof result. Events are best-effort and retried up to three times without blocking the authentication response. Each request is signed with the Descript Ed25519 issuer key over `<timestamp>.<raw request body>`; the matching public key is available from `GET /api/v1/issuer`. Receivers should verify the signature, enforce a short timestamp window, and deduplicate `X-Descript-Webhook-Id` values.

App owners can test a configured callback with `POST /api/v1/platforms/{platform_id}/webhooks/test`. It sends a signed `webhook.test` event and returns `{"status":"delivered","eventType":"webhook.test"}` or `{"status":"failed","eventType":"webhook.test"}`. The test endpoint is rate limited and follows the same callback URL safety checks as regular deliveries.
