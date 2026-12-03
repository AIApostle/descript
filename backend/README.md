# Descript Backend API

FastAPI identity and authentication backend for Descript, backed by Neon PostgreSQL (and SQLite for local tests).

## Local Development

```bash
cd backend
uv sync --group dev
uv run uvicorn backend.main:app --reload
```

## Health Endpoints

- `GET` / `HEAD /health` (also `/healthz`, `/livez`, `/readyz`)
- `GET` / `HEAD /api/v1/health` (also `/api/v1/healthz`)

Production service URL: `https://descript-ffch.onrender.com`
