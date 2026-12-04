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
- Nickel API: [https://descriptnickel.onrender.com](https://descriptnickel.onrender.com) (`/health`)
- Nickie API: [https://descript-1.onrender.com](https://descript-1.onrender.com) (`/health`)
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

The deployed Nickel API is [https://descriptnickel.onrender.com](https://descriptnickel.onrender.com). Set the Render service's environment values there, not in source control:

- `NICKEL_DATABASE_URL`: Neon pooled URL for the restricted Nickel runtime role.
- `NICKEL_TOKEN_SECRET`: a randomly generated secret with at least 32 characters.
- `DESCRIPT_PLATFORM_ID`, `DESCRIPT_PLATFORM_CLIENT_ID`, and `DESCRIPT_PLATFORM_CLIENT_SECRET`: Nickel's relying-platform credentials from Descript.
- `DESCRIPT_ENVIRONMENT=production` and `DESCRIPT_API_URL=https://descript-ffch.onrender.com`.
- `NICKEL_DESCRIPT_AUDIENCE`: the audience registered for Nickel; set the same value as Nickie's `NICKEL_AUDIENCE`.
- `NICKEL_CORS_ORIGINS=https://usenickel.vercel.app`.

The frontend already targets this API URL in production. To override it at build time, set `VITE_NICKEL_API_URL=https://descriptnickel.onrender.com` in the Nickel Vercel project's environment variables.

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

The customer frontend is served at `https://usenickel.vercel.app/`; its production API is the Render service at `https://descriptnickel.onrender.com`. The repository-root `vercel.json` also defines a Vercel-hosted backend route at `/nickel-api/*` as an alternative deployment. The frontend defaults to the Render API; set `VITE_NICKEL_API_URL` in the Vercel project only when overriding that URL.

The frontend defaults to `https://descriptnickel.onrender.com` in production and to `http://localhost:8001` in development. Its API URL is public configuration, not a secret; do not put backend credentials in frontend environment variables.

Configure `DESCRIPT_PLATFORM_ID`, `DESCRIPT_PLATFORM_CLIENT_ID`, and `DESCRIPT_PLATFORM_CLIENT_SECRET` on the backend only. Agent private keys remain in the agent runtime and are never requested by Nickel. This is a simulated bank; do not use real financial or personal data.

Copy `backend/.env.example` to `backend/.env` for local work. On Render, set the backend values listed above in the Nickel service's Environment settings. In the separate Nickie Render service, set `NICKEL_API_URL=https://descriptnickel.onrender.com` and make `NICKEL_AUDIENCE` exactly equal to Nickel's `NICKEL_DESCRIPT_AUDIENCE`. Configure `NICKEL_CORS_ORIGINS` with the actual frontend origin if it differs from `https://usenickel.vercel.app`.

The Nickel schema and tenant policies live in `backend/migrations/`; apply `001_nickel_tenant_schema.sql` and `002_runtime_role_grants.sql` in order. Verify them on a development branch before applying them to production. Use a direct URL for migrations and a pooled URL for runtime traffic.

Nickel is an independent application and must not share ShopDesk's application database or business logic.
