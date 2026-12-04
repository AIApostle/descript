---
inclusion: always
---

# Repository map

- `backend/`, `public/app/`, and `sdk/` at the repository root implement the Descript identity platform, developer frontend, and Python SDK.
- `nickel/backend/` is Nickel's independent FastAPI backend. Its tests are in `nickel/backend/tests/`, migrations in `nickel/backend/migrations/`, and customer UI in `nickel/frontend/`.
- `nickel-agent/src/nickel_agent/` is Nickie's independent FastAPI backend. Its tests are in `nickel-agent/tests/`, and its React/Vite UI is in `nickel-agent/frontend/`.
- `nickel/README.md` and `nickel-agent/README.md` are the application-specific setup and deployment references. `TESTING.md` documents end-to-end checks for all three products.
- `.kiro/steering/` contains workspace-scoped Kiro guidance. Keep always-included files concise; put detailed guidance in focused conditional or on-demand steering files.

Do not move code between the three application roots or merge their package manifests, backend runtimes, frontend projects, or database migrations without an explicit request.
