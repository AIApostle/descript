---
inclusion: always
---

# Technology and implementation constraints

- Python backends target Python 3.11 or newer, use `uv`, FastAPI, and Pydantic. Keep each backend's dependencies and lockfile independent.
- Nickel's API is under `nickel/backend` and runs as `nickel.main:app`. Nickie's API is under `nickel-agent/src/nickel_agent` and runs as `nickel_agent.main:app`.
- Nickel's customer frontend is a React/TypeScript/Vite app under `nickel/frontend`; use `pnpm`. Nickie's React/TypeScript/Vite frontend is under `nickel-agent/frontend`; use its existing `npm` lockfile and scripts.
- Nickel and Nickie communicate through the Nickel API. Preserve the API's tenant isolation, customer grant scopes, agent session checks, and transfer-approval boundary.
- Production persistence uses Neon Postgres with separate schemas and restricted runtime roles. Nickel also has a local SQLite fallback; do not treat it as production persistence.
- Descript API credentials, platform secrets, Gemini keys, database URLs, token-signing secrets, and agent private keys are backend-only. Frontends may receive public API URLs, never credentials.
- Keep external provider behavior behind existing integration clients. Mock Descript, Gemini, Neon/Postgres, and network calls in unit tests unless a test is explicitly an opt-in live integration test.
- Follow the repository's existing formatting and focused-test patterns. Run the smallest relevant test suite and frontend build after changes.
