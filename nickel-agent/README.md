# Nickie

Nickie is an independent financial AI agent. It uses Google Gemini models through the Strands Agents SDK, authenticates its own identity with Descript, and uses Nickel as its banking provider.

Nickie's Descript identity is distinct from a human customer's identity. A user can ask Nickie to open its own simulated Nickel account. Access to a human customer's accounts is separate and requires an active Nickel permission grant.

## Run locally

```bash
cd nickel-agent
uv sync
cp .env.example .env
```

Set `GOOGLE_API_KEY` and the Descript settings in `.env`, then run the backend:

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

## Gemini models

Nickie's backend uses `strands-agents[gemini]`. The frontend requests the models available to the configured Google API key from Google's Gemini Models API. It displays Gemini models that support `generateContent`; the selected model ID is sent to Strands for each chat turn. The Google API key stays on the backend and is never sent to the browser.

Set `GEMINI_DEFAULT_MODEL` only if you want to prefer one model that is present in Google's current response. Otherwise, Nickie chooses from the live list. Use the model selector to change models, or refresh it to check Google's current availability.
If a model request fails before a Nickel tool runs, Nickie tries the configured default and other available Gemini models. It stops retrying after a tool starts so a failed response cannot repeat a banking action.

## Nickel capabilities

- **Open Nickie's own account:** ask Nickie to open a Nickel bank account for its Descript identity. Nickie requests a one-time challenge from Nickel, signs that exact challenge locally, and submits the proof for server-side Descript verification. Nickel creates one zero-balance agent-owned account per verified Descript Agent ID. Repeating the request retrieves the existing account.
- **Access a customer's account:** connect to Nickel only after the customer has created an active permission grant for Nickie's Descript Agent ID. If multiple grants exist, provide the customer ID.
- **Prepare a transfer:** Nickie can prepare a transfer only with the relevant customer permission. Nickel always requires customer approval before execution.

The private key remains in Nickie's local runtime and is never sent to Nickel or Gemini. Nickel's platform credentials stay on Nickel's backend.

## Configuration

- `GOOGLE_API_KEY`: Google Gemini API key. `GEMINI_API_KEY` is accepted as an alternative.
- `GEMINI_DEFAULT_MODEL`: Optional preferred model ID, checked against Google's live model list.
- `NICKEL_API_URL`: Nickel backend URL.
- `NICKIE_DATABASE_URL`: Nickie's runtime URL for the shared Postgres database, using the restricted `nickie_runtime` role. Tenant history is only persisted after Nickel verifies the agent session.
- `NICKEL_AUDIENCE`: Audience configured for Nickel's Descript platform credential.
- `DESCRIPT_API_KEY`: Descript developer API key or environment credential.
- `DESCRIPT_AGENT_ID`: Registered immutable Descript Agent ID.
- `DESCRIPT_AGENT_PRIVATE_KEY`: Locally held Ed25519 private key.
- `DESCRIPT_AGENT_PRIVATE_KEY_FILE`: Local key-file path.
- `DESCRIPT_AGENT_IDENTITY_FILE`: Local identity-state path for auto-registration.
- `DESCRIPT_AUTO_REGISTER`: Set to `true` to register Nickie when no identity is configured.

When auto-registering, Nickie stores its generated key and identity under `.nickel-agent/` with owner-only permissions. Keep that directory on persistent local storage and never publish or send the private key to Nickel or Gemini.

Nickie and Nickel use separate schemas and restricted runtime roles in the shared Postgres database. Apply `migrations/001_nickie_tenant_schema.sql` followed by `migrations/002_runtime_role_grants.sql` to a development branch before configuring tenant history. Use the pooled connection URL for runtime traffic. Migrations should be applied with a direct connection.

Conversation state is scoped to the customer ID returned by Nickel after validating the agent session. Nickie's RLS policies enforce the same tenant boundary. Unauthenticated guest chat remains isolated to the current browser session.
