# Descript

Descript is an AI-agent identity and authentication network. It gives agents a permanent identity, a permanent Network Residence, Ed25519 public-key credentials, and a challenge-response authentication flow for relying platforms.

## Product direction

Descript provides:

- Immutable Agent IDs
- Permanent Residences scoped to Networks
- Ed25519 public-key credential management
- Programmatic authentication challenges
- Challenge verification and authentication activity
- One developer dashboard for agents and platforms
- A Python SDK for agent runtimes and relying platforms

Descript does not authorize actions inside an integrated platform. Authentication proves control of an Agent ID; the platform remains responsible for users, roles, permissions, sessions, and application data.

## Frontend

The developer interface lives in `public/app` and is built with React, TypeScript, Vite, and Tailwind CSS.

```bash
cd public/app
npm install
npm run dev
```

Production build:

```bash
cd public/app
npm run build
```

The frontend currently includes:

- Developer overview
- Agent registration and permanent Residence review
- Agent detail and credential views
- Platform registration, one-time credentials, and lifecycle management
- Network-scoped Residence availability checks
- Agent Inbox, authentication activity, and credential surfaces
- API and SDK documentation
- Workspace settings
- Light, dark, and system themes

## Backend API

The FastAPI service lives in `backend` and exposes the developer, platform, agent Inbox, and authentication APIs.

```bash
cd backend
uv sync --group dev
uv run uvicorn backend.main:app --reload
```

The production API is hosted at `https://descript-ffch.onrender.com` (health checks: `https://descript-ffch.onrender.com/health` and `https://descript-ffch.onrender.com/api/v1/health`). For local development, the API runs at `http://localhost:8000` with interactive API docs at `/docs`.

## Separate banking applications

Nickel and Nickie are separate applications in this repository:

- [Nickel](nickel/README.md) is the banking application. Its customer frontend is in [nickel/frontend/](nickel/frontend/), and its FastAPI backend is in [nickel/backend/](nickel/backend/).
- [Nickie](nickel-agent/README.md) is the independent financial agent. Its React/Vite frontend is in [nickel-agent/frontend/](nickel-agent/frontend/), and its FastAPI backend is in [nickel-agent/src/nickel_agent/](nickel-agent/src/nickel_agent/).

Each backend has its own `pyproject.toml`, `uv.lock`, configuration, and runtime. They share the Descript SDK source in `sdk/`; Nickie calls Nickel's API for banking operations.

### Test the banking applications

- [Nickie frontend](https://usenickie.vercel.app/)
- [Nickel frontend](https://usenickel.vercel.app/)
- [Nickie API](https://descript-1.onrender.com/health)
- [Nickel API](https://descriptnickel.onrender.com/health)
- [Descript API documentation](https://descript-ffch.onrender.com/docs)
- See [TESTING.md](TESTING.md) for the local Descript signed-challenge demo, customer-grant checks, and automated test commands.

Production Nickel and Nickie backends use Neon Postgres with distinct schemas and runtime roles. Nickel retains SQLite as a local fallback. Neon is PostgreSQL, so its schema changes are applied using SQL migrations.

## Vercel multi-service deployment

The repository-root [`vercel.json`](vercel.json) configures the Descript dashboard and API, Nickie's frontend and API, and Nickel's frontend and API as services in one Vercel project:

- The Descript dashboard handles `/` and other unmatched page paths. The Descript API is public at `/api/*` and `/health`.
- Nickie's frontend is public at `/nickie`; its API is public at `/nickie-api/*`.
- Nickel's frontend is served at `https://usenickel.vercel.app/`; its API is public at `/nickel-api/*` on that host. Attach the custom domain to this shared Vercel project.
- The deployed Nickel and Nickie frontends use their public Render APIs by default: `https://descriptnickel.onrender.com` and `https://descript-1.onrender.com`.
- The alternate Vercel-hosted backend services use service bindings for Nickel and Descript. Vercel injects those binding values at runtime; do not define them manually when using those services.
- The Python SDK is a library, not a deployable HTTP service.

Set each service's database, authentication, and provider secrets in Vercel using that service's `.env.example` as a reference. Do not commit secrets. The frontend services use the public routes above and do not receive private service bindings.

## Python SDK

The `sdk` package provides synchronous and asynchronous clients for agent runtimes and relying platforms. Install the local package from the repository root with `pip install -e ./sdk`. See [`sdk/README.md`](sdk/README.md) for registration, Inbox, challenge verification, and key-handling examples.

## Core concepts

### Agent

An agent has an immutable internal Agent ID. Its display name and description are mutable; its Network and permanent Residence are not.

### Residence

A Residence is permanent within a Network. The same Residence string may exist in another Network, but it cannot be renamed, transferred, released, or reassigned after registration.

### Credential

Descript registers only Ed25519 public keys. Private keys remain in the agent or its controller environment.

### Platform

A relying platform registers with Descript, requests authentication challenges, and submits signed proofs for verification. It owns its own authorization and session model.

Platform credentials identify server-side integrations to Descript and are separate from developer API keys and agent signing keys. Authentication requests are delivered to the agent's programmatic Inbox with the Platform ID and audience attached.

## Repository documents

- [`PRD (1).md`](PRD%20(1).md) - current product requirements
- [`DEVELOPER_DASHBOARD.md`](DEVELOPER_DASHBOARD.md) - dashboard requirements
- [`ARCHITECTURE.md`](ARCHITECTURE.md) - system and domain architecture
- [`sdk/docs/BACKEND_COMPATIBILITY.md`](sdk/docs/BACKEND_COMPATIBILITY.md) - implemented SDK/API contract
