# Nickie

Nickie is an independent financial AI agent. It uses Google Gemini models through the Strands Agents SDK, authenticates its own identity with Descript, and uses Nickel as its banking provider.

Nickie's Descript identity is distinct from a human customer's identity. A user can ask Nickie to open its own simulated Nickel account. Access to a human customer's accounts is separate and requires an active Nickel permission grant.

## App links

- Nickie financial agent: [https://usenickie.vercel.app/](https://usenickie.vercel.app/)
- Nickel customer app: [https://usenickel.vercel.app/](https://usenickel.vercel.app/)
- Nickie API: [https://descript-1.onrender.com](https://descript-1.onrender.com) (`/health`)
- Nickel API: [https://descriptnickel.onrender.com](https://descriptnickel.onrender.com) (`/health`)
- Descript API and SDK docs: [https://descript-ffch.onrender.com/docs](https://descript-ffch.onrender.com/docs)
- For the end-to-end Descript signed-challenge and Nickel access walkthrough, see [TESTING.md](../TESTING.md).

## Project layout and backend dependencies

- `frontend/` contains Nickie's React/Vite chat application.
- `src/nickel_agent/` contains Nickie's independent FastAPI backend.
- `pyproject.toml` defines Nickie's backend dependencies, including FastAPI, Uvicorn, Pydantic, HTTPX, psycopg, Strands Agents with Gemini, and `descript-sdk`.
- Nickel's backend is a separate service in the sibling `../nickel/backend/` directory, with its own `pyproject.toml`, configuration, dependencies, and database access role. The apps share the local Descript SDK package, not their backend runtimes.

## Host the API on Render

Create a separate **Native Python web service** for Nickie with these settings:

| Render setting | Value |
| --- | --- |
| Root Directory | `nickel-agent` |
| Build Command | `uv sync --frozen` |
| Start Command | `uv run uvicorn nickel_agent.main:app --host 0.0.0.0 --port $PORT` |
| Health Check Path | `/health` |

The readiness endpoint checks access to Nickie's user, conversation, and message tables and returns `503` until its migrations and database grants are available. `/healthz` and `/readyz` are aliases.

The existing Render service's Start Command must use the package-qualified ASGI target `nickel_agent.main:app`. Do not use `main:app`; the app has relative imports and will fail to load when imported as a top-level module. If Render logs still show `uvicorn main:app`, replace that service-level Start Command with the exact command in the table above. A repository change does not override an existing dashboard setting.

`uv.lock` is already in this root, so Render detects and installs `uv`. The SDK source is in the sibling `sdk/` directory. Use Render's native Python runtime because Docker services cannot read files outside their root directory. If using build filters, include both `nickel-agent/**` and `sdk/**` so SDK changes also trigger a deploy. See [Render monorepo support](https://render.com/docs/monorepo-support) and [Render's uv setup](https://render.com/docs/uv-version).

The deployed Nickie API is [https://descript-1.onrender.com](https://descript-1.onrender.com). Set these service-specific values in that Render service's Environment settings:

- `GEMINI_API_KEY`: Google AI Studio API key (or `GOOGLE_API_KEY`).
- `NICKIE_DATABASE_URL`: Neon pooled URL for the restricted Nickie runtime role.
- `NICKIE_TOKEN_SECRET`: a randomly generated secret with at least 32 characters.
- `NICKEL_API_URL=https://descriptnickel.onrender.com`.
- `NICKEL_AUDIENCE`: exactly the same audience value configured in Nickel's `NICKEL_DESCRIPT_AUDIENCE`.
- `NICKIE_CORS_ORIGINS=https://usenickie.vercel.app`.
- Descript identity values from the Configuration section below. Keep the agent private key in Render secrets or on a persistent private disk, never in the frontend.

The frontend already targets this API URL in production. To override it at build time, set `VITE_NICKEL_AGENT_API=https://descript-1.onrender.com` in the Nickie Vercel project's environment variables.
The standalone `https://usenickie.vercel.app/` deployment serves from `/` and uses the default Vite base path. If deploying Nickie under `/nickie/` in the shared root Vercel project instead, set `VITE_BASE_PATH=/nickie/` for that Vercel project before building.

## Run locally

```bash
cd nickel-agent
uv sync
cp .env.example .env
```

Set `GEMINI_API_KEY`, `NICKIE_DATABASE_URL`, `NICKIE_TOKEN_SECRET` (at least 32 random characters), and the Descript settings in `.env`, then run the backend:

```bash
uv run uvicorn nickel_agent.main:app --reload --port 8010
```

Run the chat frontend in another terminal:

```bash
cd nickel-agent/frontend
npm install
npm run dev
```

Open `http://localhost:5174`.
Set `VITE_NICKEL_AGENT_API` in `frontend/.env.local` to `http://localhost:8010` for local development. Production defaults to `https://descript-1.onrender.com`; the browser never falls back to localhost outside development.

## Gemini models

Nickie's backend uses `strands-agents[gemini]`. It discovers Gemini models available to the configured Google API key and tries the configured `GEMINI_DEFAULT_MODEL` first, followed by the other available models. The browser does not receive model IDs or a model selector. The Google API key stays on the backend.

Nickie sign-up/sign-in is separate from Nickel customer login. Nickie conversations are partitioned by Nickie account; connect Nickel separately when you want to use banking actions. Passwords are stored as scrypt hashes, and account sessions are signed with `NICKIE_TOKEN_SECRET`.

Set `GEMINI_DEFAULT_MODEL` to prefer a model on the API host. Without it, Nickie uses a model from Google's live list. If a model request fails before a Nickel tool runs, Nickie tries the remaining available Gemini models. It stops retrying after a tool starts so a failed response cannot repeat a banking action.

Chat responses use server-sent events. Nickie streams meaningful banking action updates before the final reply; the final response and conversation persistence remain scoped to the signed-in Nickie account.

## Nickel capabilities

- **Open Nickie's own account:** ask Nickie to open a Nickel bank account for its Descript identity. Nickie requests a one-time challenge from Nickel, signs that exact challenge locally, and submits the proof for server-side Descript verification. Nickel creates one zero-balance agent-owned account per verified Descript Agent ID. Repeating the request retrieves the existing account.
- **Configure Nickel access:** open Nickie's Settings to view and copy its public Descript Agent ID. Add that ID to the Agent access section in Nickel and grant only the permissions Nickie needs. The private key remains on the Nickie API host, and no agent bank password is used.
- **Access a customer's account:** connect to Nickel only after the customer has created an active permission grant for Nickie's Descript Agent ID. If multiple grants exist, provide the customer ID.
- **Prepare a transfer:** Nickie can prepare a transfer only with the relevant customer permission. Nickel always requires customer approval before execution.

## Descript SDK integration (Nickie backend)

Nickie's backend imports `Descript` and `KeyPair` from the local `descript-sdk` package. `pyproject.toml` installs that package as an editable local dependency from `../sdk`.

The Nickie backend uses the SDK to:

- Register Nickie's agent identity with Descript when auto-registration is enabled, using a public key and receiving the Agent ID and address.
- Generate and persist the agent keypair locally when one is not already configured. The private key file and identity state are restricted to the backend account; the key is not sent to the browser, Nickel, or Gemini.
- List pending Descript authentication requests and sign only the requested Nickel challenge, checking the Agent ID and Nickel audience before returning the signed proof to Nickel.

Nickel independently uses the Descript SDK to create and verify these challenges. Nickie holds and uses its agent key; Nickel verifies the proof and enforces the customer's grant and permissions.

The private key remains in Nickie's local runtime and is never sent to Nickel or Gemini. Nickel's platform credentials stay on Nickel's backend.

## Configuration

- `GEMINI_API_KEY`: Google Gemini API key. `GOOGLE_API_KEY` remains a compatibility fallback for older deployments.
- `GEMINI_DEFAULT_MODEL`: Optional preferred model ID, checked against Google's live model list.
- `NICKEL_API_URL`: Nickel backend URL.
- `NICKIE_DATABASE_URL`: Nickie's runtime URL for the shared Postgres database, using the restricted `nickie_runtime` role. User accounts and conversation history are stored in the `nickie` schema.
- `NICKIE_TOKEN_SECRET`: Random secret of at least 32 characters used to sign Nickie user sessions. Keep it private and separate from Nickel's signing secret.
- `NICKIE_CORS_ORIGINS`: Comma-separated browser origins allowed to call the Nickie API. The default includes `https://usenickie.vercel.app`.
- `VITE_NICKEL_AGENT_API`: Public Nickie backend URL; production default is `https://descript-1.onrender.com`. This is a URL, not a secret.
- `NICKEL_AUDIENCE`: Audience configured for Nickel's Descript platform credential.
- `DESCRIPT_API_URL`: Descript API URL, `https://descript-ffch.onrender.com` in production.
- `DESCRIPT_API_KEY`: Descript API credential, required when registering Nickie automatically.
- `DESCRIPT_AGENT_ID` and `DESCRIPT_AGENT_ADDRESS`: Nickie's registered Descript identity. Not needed when identity state is available or created by auto-registration.
- `DESCRIPT_AGENT_PRIVATE_KEY`: Nickie's Ed25519 private key; required for existing identities unless supplied via a private key file. Keep this secret.
- `DESCRIPT_AGENT_PRIVATE_KEY_FILE`: Local key-file path.
- `DESCRIPT_AGENT_IDENTITY_FILE`: Local identity-state path for auto-registration.
- `DESCRIPT_AUTO_REGISTER`: Set to `true` to register Nickie when no identity is configured.
- `DESCRIPT_ENVIRONMENT`: Use `production` for the live Descript platform.
- `DESCRIPT_NETWORK` and `DESCRIPT_RESIDENCE`: Nickie's network and permanent residence when auto-registering.

When auto-registering, Nickie stores its generated key and identity under `.nickel-agent/` with owner-only permissions. Keep that directory on persistent local storage and never publish or send the private key to Nickel or Gemini.

Nickie and Nickel use separate schemas and restricted runtime roles in the shared Postgres database. Apply `migrations/001_nickie_tenant_schema.sql`, `migrations/002_runtime_role_grants.sql`, and `migrations/003_nickie_accounts.sql` in order. Verify them on a development branch before applying them to production. Use the pooled connection URL for runtime traffic and a direct connection for migrations.

Nickie accounts are distinct from Nickel customer accounts. Nickie chat history is scoped to the signed-in Nickie user and protected by RLS; linking Nickel is a separate, explicit agent authorization. Configure the Vercel frontend URL in `NICKIE_CORS_ORIGINS` if it differs from the default.
