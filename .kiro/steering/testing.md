---
inclusion: auto
name: app-testing
description: Testing conventions and local integration steps for the Descript, Nickel, and Nickie applications.
---

# Testing guidance

- Nickel API tests: from `nickel/backend`, run `uv sync --frozen --group dev` and `uv run --frozen --group dev pytest -q`.
- Nickie API/runtime tests: from `nickel-agent`, run `uv sync --frozen --group dev` and `uv run --frozen --group dev pytest -q`.
- Nickel frontend: from `nickel/frontend`, run `pnpm install --frozen-lockfile` and `pnpm build`.
- Nickie frontend: from `nickel-agent/frontend`, run `npm ci` and `npm run build`.
- For cross-app testing, follow [`TESTING.md`](../../TESTING.md). Use disposable development data and never use production customer data or secrets in frontend configuration.
- Unit tests should mock external services. The live Descript challenge flow and live Gemini call are manual/opt-in integration checks and must not run as an implicit part of the default test suite.
- Verify the security boundary in tests: customer access requires an active scoped grant; a Descript Agent ID alone is not authorization; transfers require customer approval.
