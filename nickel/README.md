# Nickel

Nickel is an independent simulated banking application defined in [PRD.md](./PRD.md). It owns customer authentication, accounts, balances, its double-entry ledger, transfers, approvals, permissions, and audit records. Descript is used for agent identity and authentication; Nickel remains responsible for customer consent and financial authorization.

## Project layout and backend dependencies

- `frontend/` contains Nickel's independent React/TypeScript customer-facing web app, built with Vite.
- `backend/` contains Nickel's FastAPI service, launched as `nickel.main:app`.
- `backend/pyproject.toml` defines Nickel's dependencies, including FastAPI, Uvicorn, Pydantic, SQLAlchemy, PyJWT, psycopg, and `descript-sdk`.
- Nickie is a separate application in the sibling `../nickel-agent/` directory. It has its own FastAPI service, `pyproject.toml`, configuration, and runtime dependencies. The two backends are separate processes; the shared Descript SDK is the integration library, not a shared application backend.

## App links

- Nickel customer app: [https://usenickel.vercel.app/](https://usenickel.vercel.app/)
- Nickie financial agent: [https://usenickie.vercel.app/](https://usenickie.vercel.app/)
- Descript API and SDK docs: [https://descript-ffch.onrender.com/docs](https://descript-ffch.onrender.com/docs)

Nickel and Nickie use Neon Postgres with separate schemas and runtime roles. Neon is a PostgreSQL database, so its schema is managed with SQL migrations.
For the local Descript account-opening and customer-grant walkthrough, see the repository's [TESTING.md](../TESTING.md).

## Host the API on Render

Create a **Native Python web service** for Nickel with these settings:

| Render setting | Value |
| --- | --- |
| Root Directory | `nickel/backend` |
| Build Command | `uv sync --frozen` |
| Start Command | `uv run uvicorn nickel.main:app --host 0.0.0.0 --port $PORT` |
| Health Check Path | `/health` |

The readiness endpoint checks database access to Nickel's customer table and returns `503` until its schema is available. `/healthz` and `/readyz` are aliases.

`backend/uv.lock` is already in this root, so Render detects and installs `uv`. The SDK source is in the sibling `sdk/` directory. Native Render services can read files outside the root directory; Docker services cannot. If using build filters, include both `nickel/backend/**` and `sdk/**` so SDK changes also trigger a deploy. See [Render monorepo support](https://render.com/docs/monorepo-support) and [Render's uv setup](https://render.com/docs/uv-version).

Add these values in the Render service's Environment settings, not in source control:

- `NICKEL_DATABASE_URL` and `NICKEL_TOKEN_SECRET`.
- `DESCRIPT_PLATFORM_ID`, `DESCRIPT_PLATFORM_CLIENT_ID`, `DESCRIPT_PLATFORM_CLIENT_SECRET`, and `DESCRIPT_ENVIRONMENT`.
- `NICKEL_CORS_ORIGINS` set to the deployed Nickel frontend origin.
- `NICKEL_DESCRIPT_AUDIENCE` set to the same audience Nickie uses as `NICKEL_AUDIENCE`.

After deployment, set `VITE_NICKEL_API_URL` in the Nickel frontend to the public URL of this service.

## Descript SDK integration (Nickel backend)

Nickel's backend imports `Descript` and `AuthenticationProof` from the local `descript-sdk` package. The package is installed as an editable local dependency from `../../sdk` in `backend/pyproject.toml`.

The Nickel backend uses the SDK to:

- Create short-lived Descript authentication challenges for agent sign-in to a customer's existing Nickel grant and for opening an agent-owned Nickel account.
- Parse submitted proof as an `AuthenticationProof`.
- Verify that proof with the expected Nickel audience and expected Agent ID, and reject invalid or unverified identities before issuing a Nickel session or creating the agent account.

Nickel verifies signed proofs but does not store or request an agent's private key. The customer's Nickel grant and its selected scopes remain the source of authorization.

## Run locally

Run the API from this directory:

```bash
cd backend
uv sync
uv run uvicorn nickel.main:app --reload --port 8001
```

Serve the customer application separately:

```bash
cd frontend
pnpm install
pnpm dev
```

Open `http://localhost:5173`. Customers can create an account, inspect balances, grant scoped access to a Descript Agent ID, revoke that access, and review or approve agent-prepared transfers.

## Deploy the frontend to Vercel

The repository-root `vercel.json` builds Nickel's frontend and FastAPI backend as separate Vercel services. It routes `https://usenickel.vercel.app/` to the frontend and `/nickel-api/*` on that host to Nickel's backend, without colliding with Descript's `/api/*` routes. Attach `usenickel.vercel.app` to the shared repository Vercel project; if it is attached to a standalone frontend project, move the domain to the shared project.

The frontend defaults to the same-origin `/nickel-api` path in production and to `http://localhost:8001` in development. Set `VITE_NICKEL_API_URL` only when intentionally using a different API host. The frontend never contains backend secrets.

Configure `DESCRIPT_PLATFORM_ID`, `DESCRIPT_PLATFORM_CLIENT_ID`, and `DESCRIPT_PLATFORM_CLIENT_SECRET` on the backend only. Agent private keys remain in the agent runtime and are never requested by Nickel. This is a simulated bank; do not use real financial or personal data.

Copy `backend/.env.example` to `backend/.env` for local work. In the Nickel Vercel service, set `NICKEL_DATABASE_URL` to a pooled connection for the restricted `nickel_runtime` role, `NICKEL_TOKEN_SECRET` to a separate random value of at least 32 characters, and the Descript platform credentials. Set `DESCRIPT_ENVIRONMENT` and `NICKEL_DESCRIPT_AUDIENCE` to match the Descript platform registration. `DESCRIPT_API_URL` is supplied by the Vercel service binding. Set `NICKEL_CORS_ORIGINS` if the frontend origin differs from the default `https://usenickel.vercel.app`.

The Nickel schema and tenant policies live in `backend/migrations/`; apply `001_nickel_tenant_schema.sql` and `002_runtime_role_grants.sql` in order. Verify them on a development branch before applying them to production. Use a direct URL for migrations and a pooled URL for runtime traffic.

Nickel is an independent application and must not share ShopDesk's application database or business logic.
