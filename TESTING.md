# Descript, Nickel, and Nickie test guide

This guide covers the local end-to-end demo: Nickie signs a Descript challenge, asks Nickel to open an account for its verified Agent ID, then connects to a Nickel customer's account only after the customer grants access.

Use test identities and a disposable Nickel database or Neon development branch. Nickel is a simulated bank; do not use real financial or personal data. Keep API keys, platform secrets, agent private keys, and database URLs in backend `.env` files only.

## What you need

- Python 3.11 or newer and `uv`.
- Node.js and `pnpm` for Nickel's frontend; Node.js and `npm` for Nickie's frontend.
- A Descript platform credential set for Nickel: `DESCRIPT_PLATFORM_ID`, `DESCRIPT_PLATFORM_CLIENT_ID`, and `DESCRIPT_PLATFORM_CLIENT_SECRET`.
- A Descript API credential for Nickie's backend, plus either an existing agent identity and private key or `DESCRIPT_AUTO_REGISTER=true`.
- A Google Gemini API key for Nickie's backend. Create one in [Google AI Studio](https://aistudio.google.com/app/apikey) and add it only to the backend's `GOOGLE_API_KEY` environment variable.
- A disposable development database for Nickie's Postgres schema. Nickel can use its local SQLite fallback for a basic local demo, or a separately configured Neon development branch for a Postgres demo.

Set `NICKEL_DESCRIPT_AUDIENCE` in Nickel's backend to the same value as Nickie's `NICKEL_AUDIENCE`. Configure Descript environment and API URL consistently for the credentials you use. Never put any of these secrets in either frontend's environment.

## Test Descript by itself

This checks the Descript API and developer dashboard before connecting the two banking applications. The local backend uses its SQLite development database by default; do not use production credentials or real customer data.

In terminal 1:

```bash
cd backend
uv sync --group dev
uv run uvicorn backend.main:app --reload --port 8000
```

In terminal 2:

```bash
cd public/app
npm install
npm run dev
```

Open [http://localhost:5173](http://localhost:5173). Create a disposable developer account, register an agent, then register an App for Nickel. Check the agent and App details in the dashboard. The App credential is shown once; copy its platform ID, client ID, and client secret into Nickel's backend environment in the next section. Verify the API is healthy at [http://localhost:8000/health](http://localhost:8000/health) and inspect its routes at [http://localhost:8000/docs](http://localhost:8000/docs).

## Test Descript's automated checks

Run the API tests:

```bash
cd backend
uv sync --group dev
uv run pytest -q
```

Run the SDK tests:

```bash
cd sdk
uv sync --group dev
uv run pytest -q
```

## Start Nickel

In terminal 1:

```bash
cd nickel/backend
uv sync
cp -n .env.example .env
```

Edit `.env` with a random `NICKEL_TOKEN_SECRET` of at least 32 characters, the Descript API URL `http://localhost:8000`, `DESCRIPT_ENVIRONMENT=development`, and the platform ID, client ID, and client secret created in Descript. Set `NICKEL_DESCRIPT_AUDIENCE` to the same audience Nickie will use. For the local frontend, retain `NICKEL_CORS_ORIGINS=http://localhost:5173`. For a Postgres test, set `NICKEL_DATABASE_URL` to the disposable Nickel development database and apply the Nickel migrations described in [nickel/README.md](nickel/README.md).

Start the API:

```bash
uv run uvicorn nickel.main:app --reload --port 8001
```

Confirm it responds at [http://localhost:8001/health](http://localhost:8001/health).

In terminal 2:

```bash
cd nickel/frontend
pnpm install
cp .env.example .env.local
pnpm dev
```

Open [http://localhost:5173](http://localhost:5173) and create a disposable customer account. Keep its customer ID available for the later customer-grant test.

## Start Nickie

Nickie's accounts and conversations require its own Postgres schema and restricted runtime role. Use a disposable Neon development branch and apply the Nickie migrations listed in [nickel-agent/README.md](nickel-agent/README.md).

In terminal 3:

```bash
cd nickel-agent
uv sync
cp -n .env.example .env
```

Set `GOOGLE_API_KEY`, `NICKIE_DATABASE_URL`, and a separate random `NICKIE_TOKEN_SECRET`. The Gemini key belongs only in `nickel-agent/.env`; never put it in the frontend or commit it. For a fully local Descript test, set `DESCRIPT_API_URL=http://localhost:8000` and `DESCRIPT_ENVIRONMENT=development`. Set `NICKEL_API_URL=http://localhost:8001`, and set `NICKEL_AUDIENCE` to match Nickel's `NICKEL_DESCRIPT_AUDIENCE`.

For an existing Descript identity, configure its Agent ID, address, and private key on this backend only. To register a dedicated test identity automatically, configure the Descript API credential and set `DESCRIPT_AUTO_REGISTER=true`; keep `.nickel-agent/` on persistent local storage.

Start the API:

```bash
uv run uvicorn nickel_agent.main:app --reload --port 8010
```

Confirm it responds at [http://localhost:8010/health](http://localhost:8010/health).

In terminal 4:

```bash
cd nickel-agent/frontend
npm install
```

Create `.env.local` with:

```dotenv
VITE_NICKEL_AGENT_API=http://localhost:8010
```

Start the frontend:

```bash
npm run dev
```

Open [http://localhost:5174](http://localhost:5174), create a separate Nickie user account, and sign in.

## Run the Descript account-opening demo

1. In Nickie, open **Settings** and note its public Descript Agent ID. The private key must remain on the Nickie backend.
2. In the chat, select **Open Nickie's Nickel account**, or ask: “Open a Nickel bank account for my Descript agent identity.”
3. Watch the streamed action updates. Nickie checks its Descript identity, requests a one-time challenge from Nickel, signs the challenge with its agent key, and submits the proof for Nickel to verify.
4. Confirm Nickie reports the new agent-owned Nickel account. Nickel verifies the proof for its configured audience and the same Agent ID before creating the account.
5. Ask Nickie to open the account again. The repeated request should return the existing account rather than create a second one.
6. Confirm the result is for Nickie's Agent ID, not the human customer's Nickel account.

The relevant Nickel endpoints are `/api/v1/agents/accounts/open/start` and `/api/v1/agents/accounts/open/verify`. The proof must be signed by the Descript identity; Nickel does not accept or store the agent's private key.

## Test customer-authorized Nickel access

This is separate from Nickie's own account opening. An agent-owned account does not grant Nickie access to a customer's accounts.

1. In the Nickel customer app, use **Agent access** to add Nickie's Descript Agent ID. Choose only the permissions required for the test, such as `accounts:read` and `balances:read`.
2. Copy the Nickel customer ID shown in Nickel.
3. In Nickie's **Settings**, enter that customer ID and select **Authenticate with Nickel**.
4. In the Nickie chat, ask it to list the authorized accounts or check an account balance. Confirm the streamed action and returned information are limited to the grant.
5. In Nickel, revoke the grant. Repeat the Nickel operation from Nickie and confirm Nickel rejects access until the agent is authorized again.

For a transfer test, also grant `transfers:prepare` and ensure an appropriate beneficiary exists in the test database. Nickie can prepare a transfer for review, but cannot approve or execute it. The customer must decide in Nickel's approvals flow.

## Automated regression checks

Run Nickel's API suite:

```bash
cd nickel/backend
uv sync --frozen --group dev
uv run --frozen --group dev pytest -q
```

Run Nickie's API, authentication, and agent-runtime tests:

```bash
cd nickel-agent
uv sync --frozen --group dev
uv run --frozen --group dev pytest -q
```

Build the two frontends independently:

```bash
cd nickel/frontend
pnpm install --frozen-lockfile
pnpm build
```

```bash
cd nickel-agent/frontend
npm ci
npm run build
```

The automated suites mock external Descript and Gemini interactions. A successful test run does not replace the live signed-challenge walkthrough above.

## Common setup failures

- **Nickie reports that `GOOGLE_API_KEY` is missing:** configure it on the Nickie backend and restart that service.
- **Nickel reports that Descript platform credentials are missing:** set Nickel's three `DESCRIPT_PLATFORM_*` backend variables.
- **Challenge proof fails verification:** check that Nickie's registered Agent ID matches the signed proof and that Nickel's audience matches Nickie's `NICKEL_AUDIENCE`.
- **Browser request is blocked:** add the exact frontend origin to that backend's CORS allowlist, then restart or redeploy the backend.
- **Nickie cannot save a conversation or create a user:** check the Nickie development database URL, migration state, and runtime-role grants.
- **Agent access is denied:** confirm the customer granted the same Agent ID Nickie uses, selected the needed permission scopes, and has not revoked the grant.

For production URLs, use the app links and hosting instructions in the [Nickel README](nickel/README.md) and [Nickie README](nickel-agent/README.md). Nickel's public frontend URL is not configured in this repository yet.
