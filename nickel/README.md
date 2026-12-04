# Nickel

Nickel is an independent simulated banking application defined in [PRD.md](./PRD.md). It owns customer authentication, accounts, balances, its double-entry ledger, transfers, approvals, permissions, and audit records. Descript is used for agent identity and authentication; Nickel remains responsible for customer consent and financial authorization.

## Descript integration

Run the API from this directory:

```bash
cd backend
uv sync
uv run uvicorn nickel.main:app --reload --port 8001
```

Serve the customer application separately:

```bash
cd frontend
python3 -m http.server 5173
```

Open `http://localhost:5173`. Customers can create an account, inspect balances, grant scoped access to a Descript Agent ID, revoke that access, and review or approve agent-prepared transfers.
For production static hosting, set `window.NICKEL_API_URL` to the public Nickel API URL before `main.js` loads. The frontend only falls back to localhost during local development.

The backend uses this repository's `descript-sdk` package (imported as `descript`) for platform challenge creation and verification. Configure `DESCRIPT_PLATFORM_ID`, `DESCRIPT_PLATFORM_CLIENT_ID`, and `DESCRIPT_PLATFORM_CLIENT_SECRET` on the backend only. Agent private keys remain in the agent runtime and are never requested by Nickel. This is a simulated bank; do not use real financial or personal data.

Copy `backend/.env.example` to `backend/.env` and set the platform credentials before enabling live agent authentication. Set `DESCRIPT_ENVIRONMENT` and `DESCRIPT_API_URL` to match the Descript deployment; use HTTPS for production. For the shared Postgres setup, configure `NICKEL_DATABASE_URL` with the restricted `nickel_runtime` role and apply `backend/migrations/001_nickel_tenant_schema.sql` followed by `002_runtime_role_grants.sql` on a development branch. Use a pooled URL for runtime traffic and a direct URL for migrations.
Set `NICKEL_TOKEN_SECRET` to a separate random value of at least 32 characters; the API refuses to issue or accept sessions without it. Set `NICKEL_CORS_ORIGINS` to the actual hosted Nickel frontend origin.

Nickel is an independent application and must not share ShopDesk's application database or business logic.
