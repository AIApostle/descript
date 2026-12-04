# Nickel

Nickel is an independent simulated banking application defined in [PRD.md](./PRD.md). It owns customer authentication, accounts, balances, its double-entry ledger, transfers, approvals, permissions, and audit records. Descript is used for agent identity and authentication; Nickel remains responsible for customer consent and financial authorization.

## Project layout and backend dependencies

- `frontend/` contains Nickel's independent React/TypeScript customer-facing web app, built with Vite.
- `backend/` contains Nickel's FastAPI service, launched as `nickel.main:app`.
- `backend/pyproject.toml` defines Nickel's dependencies, including FastAPI, Uvicorn, Pydantic, SQLAlchemy, PyJWT, psycopg, and `descript-sdk`.
- Nickie is a separate application in the sibling `../nickel-agent/` directory. It has its own FastAPI service, `pyproject.toml`, configuration, and runtime dependencies. The two backends are separate processes; the shared Descript SDK is the integration library, not a shared application backend.

## App links

- Nickel customer app: run locally at [http://localhost:5173](http://localhost:5173). No Nickel Vercel deployment URL is configured in this repository yet.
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

Create a separate Vercel project for this repository and set its **Root Directory** to `nickel/frontend`. Vercel will detect Vite from `package.json`.

| Vercel setting | Value |
| --- | --- |
| Build Command | `pnpm build` |
| Output Directory | `dist` |
| Environment Variable | `VITE_NICKEL_API_URL` set to the deployed Nickel API URL |

After the first successful deployment, add its public URL to this section and set that same origin in the Nickel API's `NICKEL_CORS_ORIGINS`. The frontend never contains backend secrets.

Configure `DESCRIPT_PLATFORM_ID`, `DESCRIPT_PLATFORM_CLIENT_ID`, and `DESCRIPT_PLATFORM_CLIENT_SECRET` on the backend only. Agent private keys remain in the agent runtime and are never requested by Nickel. This is a simulated bank; do not use real financial or personal data.

Copy `backend/.env.example` to `backend/.env` and set the platform credentials before enabling live agent authentication. Set `DESCRIPT_ENVIRONMENT` and `DESCRIPT_API_URL` to match the Descript deployment; use HTTPS for production. For the shared Postgres setup, configure `NICKEL_DATABASE_URL` with the restricted `nickel_runtime` role and apply `backend/migrations/001_nickel_tenant_schema.sql` followed by `002_runtime_role_grants.sql` on a development branch. Use a pooled URL for runtime traffic and a direct URL for migrations.
Set `NICKEL_TOKEN_SECRET` to a separate random value of at least 32 characters; the API refuses to issue or accept sessions without it. Set `NICKEL_CORS_ORIGINS` to the actual hosted Nickel frontend origin.

Nickel is an independent application and must not share ShopDesk's application database or business logic.
