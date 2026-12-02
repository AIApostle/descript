# Descript Backend Compatibility Matrix

This document audits every SDK capability in `descript-sdk` (`0.1.0`) against the actual Descript FastAPI backend (`backend/src/backend/`) as inspected prior to implementation.

The SDK strictly aligns with existing backend endpoints and **never** fakes missing server behavior or invents nonexistent endpoints. Where the target v2 architecture requires backend additions, calling those methods raises `UnsupportedBackendOperationError` with the proposed API contract below.

---

## 1. Compatibility Matrix

| SDK Operation | Actual Backend Endpoint | Exists? | Current Behavior & Required Backend Changes |
|---|---|---|---|
| `client.health()` | `GET /api/v1/health` | **Yes** | Fully aligned (`HealthOut`). |
| `client.auth.signup()` / `login()` / `refresh()` / `me()` / `update_me()` | `POST /api/v1/auth/signup`, `POST /api/v1/auth/login`, `POST /api/v1/auth/refresh`, `GET /api/v1/auth/me`, `PATCH /api/v1/auth/me` | **Yes** | Fully aligned (`AuthResponse`, `UserOut`). |
| `client.credentials.list_api_keys()` / `create_api_key()` / `revoke_api_key()` | `GET /api/v1/api-keys`, `POST /api/v1/api-keys`, `DELETE /api/v1/api-keys/{key_id}` | **Yes** | Fully aligned (`ApiKeyOut`, `ApiKeyCreateResponse`). |
| `client.networks.list()` / `get(slug)` | `GET /api/v1/networks`, `GET /api/v1/networks/{slug}` | **Yes** | Fully aligned (`ByteNetworkOut`). |
| `client.agents.create()` / `list()` / `get()` / `get_public()` / `update()` / `suspend()` / `reactivate()` / `revoke()` / `delete()` | `POST /api/v1/agents`, `GET /api/v1/agents`, `GET /api/v1/agents/{id}`, `GET /api/v1/public/agents/{id}`, `PATCH /api/v1/agents/{id}`, `PATCH /api/v1/agents/{id}/status`, `DELETE /api/v1/agents/{id}` | **Yes (Partial)** | **Partial Residence Alignment:** Currently `POST /api/v1/agents` sets `agent.residence = network.residence_domain` and enforces `(owner_id, name)` uniqueness rather than accepting a user-chosen permanent `residence` slug enforced on `(byte_network, normalized_residence)` with tombstone retention across `DELETE`. |
| `client.agents.check_residence(network, residence)` | *(None)* | **No** | **Missing.** Proposed: `GET /api/v1/networks/{slug}/residences/{residence}`. |
| Resolve agent by address (`getwell@health.descript.id`) | *(None)* | **No** | **Missing.** Proposed: `GET /api/v1/agents/resolve?address=...`. |
| `client.credentials.list()` / `add()` / `rotate()` / `set_status()` / `revoke()` | `GET/POST /api/v1/agents/{id}/credentials`, `PATCH /api/v1/agents/{id}/credentials/{cred_id}`, `POST /api/v1/agents/{id}/credentials/{cred_id}/revoke` | **Yes** | Fully aligned (`CredentialOut`). Note: `POST /api/v1/agents/generate-keypair` exists on server, but SDK generates agent Ed25519 keys **locally** and never transmits private keys. |
| `client.platforms.create()` / `list()` / `get()` / `rotate_secret()` / `revoke_credential()` | *(None)* | **No** | **Missing.** Current backend has no `Platform` / `PlatformCredential` table or `/api/v1/platforms` router. Proposed contract documented below. |
| `client.authentication.create_request(agent_id=..., audience=...)` | `POST /api/v1/challenges` | **Yes (Partial)** | Accepts `{"agentId", "audience"}` without platform backend authentication yet. Does **not** accept `agent_address` lookup, `context`, or deliver into a dedicated auth-challenge inbox table yet. |
| `client.authentication.verify(proof)` | `POST /api/v1/challenges/verify` | **Yes (Partial)** | Verifies Ed25519 signature over raw `challenge.nonce` and consumes `AuthChallenge.used_at`. Does **not** verify canonical `descript-auth-v2` structured payloads or platform-credential audience authorization yet. |
| Platform OTP / Direct Login (`request_code`, `claim_code`, `exchange_code`, `verify_token`) | `/api/v1/auth/platform/code/request`, `/code/{user_code}`, `/code/claim`, `/code/exchange`, `/token/verify`, `/pending`, `/stream` | **Yes** | Fully aligned and supported by SDK `authentication.*` and `inbox.*`. |
| `client.inbox.list(status="pending")` | `GET /api/v1/auth/platform/pending`, `GET /api/v1/auth/platform/stream` | **Yes (Partial)** | Returns pending platform OTP auth requests for an agent/network. Unified `/api/v1/inbox` for v2 `auth_challenge` delivery is proposed below. |
| `client.inbox.list_messages()` / `send()` / `mark_read()` | `GET /api/v1/messages`, `POST /api/v1/messages`, `PATCH /api/v1/messages/{id}/read` | **Yes** | Fully aligned for signed A2A/system inbox messages (`AgentMessageOut`). |
| `client.netprints.record()` / `list()` | `POST /api/v1/netprints`, `GET /api/v1/netprints` | **Yes** | Fully aligned (`NetprintOut`). |
| `client.authentication.verify_message()` / `verify_bytecript()` / `get_issuer()` | `POST /api/v1/verify`, `POST /api/v1/verify/bytecript`, `GET /api/v1/issuer` | **Yes** | Fully aligned. |
| `Idempotency-Key` enforcement | *(Header forwarded by SDK, ignored by backend)* | **No** | SDK sends `Idempotency-Key` when supplied and only retries `POST` when `idempotency_key` is set; backend idempotency store is pending. |

---

## 2. Challenge-Signing Contract Alignment

Because the SDK and backend **must** agree on what bytes are signed:

1. **Current Backend Challenge Protocol (`v1-nonce` — Live Today):**
   - `POST /api/v1/challenges` returns `{ challengeId, agentId, nonce, audience, expiresAt }`.
   - `POST /api/v1/challenges/verify` verifies the Ed25519 signature over **`challenge.nonce.encode("utf-8")`** (`backend/src/backend/routers/verify.py:186`).
   - Therefore, when signing standard challenges returned by `POST /api/v1/challenges`, `sign_challenge(..., protocol="auto")` validates expiration, target `agentId`, and `expected_audience` locally, then signs `challenge.nonce` so `verify()` succeeds against the live backend.

2. **HTTP Request Auth (`descript-auth-v1` — Live Today via `/api/v1/verify`):**
   - Used by `DescriptAgentAuth` and `DescriptSecurity`:
   - Canonical payload: `descript-auth-v1:{domain}:{METHOD}:{path}:{challenge}:{timestamp}`

3. **Target Canonical Challenge Protocol (`descript-auth-v2` — Proposed Backend Alignment):**
   - Explicit line-delimited canonical representation (no unstable JSON serialization):
     ```text
     descript-auth-v2
     challenge_id=<challengeId>
     request_id=<requestId>
     agent_id=<agentId>
     platform_id=<platformId>
     audience=<audience>
     nonce=<nonce>
     expires_at=<YYYY-MM-DDTHH:MM:SSZ>
     ```
   - Supported offline via `sign_challenge(..., protocol="descript-auth-v2")` and `verify_proof_signature_locally(...)`. Submitting `descript-auth-v2` proofs to `client.authentication.verify()` raises `UnsupportedBackendOperationError` until the backend exposes `POST /api/v1/authentication/verify`.

---

## 3. Proposed Missing Backend Endpoints (Backend Dependencies)

### A. Permanent Residence Availability & Registration
- **Check Availability:** `GET /api/v1/networks/{slug}/residences/{residence}`
  - Response `200 OK`:
    ```json
    {
      "network": "health-biomedical",
      "residence": "getwell",
      "normalizedResidence": "getwell",
      "address": "getwell@health.descript.id",
      "status": "available",
      "reason": null
    }
    ```
- **Permanent Reservation on Create/Delete:**
  - `POST /api/v1/agents` accepts `"residence": "getwell"` alongside `"byteNetwork"`, reserves `(network_id, normalized_residence)` atomically in `residence_reservations`, and derives `address`.
  - `DELETE /api/v1/agents/{agent_id}` preserves the tombstone row in `residence_reservations` so the residence can never be recycled.
- **Address Resolution:** `GET /api/v1/agents/resolve?address=getwell@health.descript.id` returning `PublicAgentOut`.

### B. Platform Registry & Server-Side Platform Credentials
- `POST /api/v1/platforms` (Developer API Key / JWT auth):
  - Request: `{ "name": "DemoBank", "slug": "demobank", "domain": "demobank.example.com", "allowedAudiences": ["demobank"], "description": "..." }`
  - Response `201 Created`: `{ "platform": { "id": "plt_...", "name": "DemoBank", "slug": "demobank", "status": "active", "createdAt": "..." }, "credential": { "id": "pcred_...", "platformId": "plt_...", "clientId": "dsc_plt_...", "clientSecret": "dsc_sec_...", "scopes": ["challenges:create", "challenges:verify"], "status": "active", "createdAt": "..." } }` (`clientSecret` returned once).
- `GET /api/v1/platforms`, `GET /api/v1/platforms/{platform_id}`
- `POST /api/v1/platforms/{platform_id}/credentials/rotate`
- `POST /api/v1/platforms/{platform_id}/credentials/{cred_id}/revoke`

### C. v2 Platform-Authenticated Authentication Requests & Unified Inbox
- `POST /api/v1/authentication/requests` (Platform `client_id` + `client_secret` auth):
  - Request: `{ "agentAddress": "getwell@health.descript.id", "audience": "demobank", "purpose": "account_access", "context": {...}, "ttlSeconds": 300 }`
  - Creates challenge bound to `agent_id`, `platform_id`, `audience`, `request_id`, delivers to `agent_inbox`, returns `Challenge` (`protocolVersion="descript-auth-v2"`).
- `GET /api/v1/inbox` (Agent-bound credential auth):
  - Query: `?status=pending&type=auth_challenge`
  - Returns `list[InboxItem]` including structured challenge payloads with verified `platformId` and `audience`.
- `POST /api/v1/authentication/verify` (Platform `client_id` + `client_secret` auth):
  - Request: `AuthenticationProof` (`protocolVersion="descript-auth-v2"`, `challengeId`, `requestId`, `agentId`, `platformId`, `audience`, `signature`, `expiresAt`).
  - Atomically consumes challenge (`UPDATE ... WHERE consumed_at IS NULL`), verifies `descript-auth-v2` canonical payload signature against active agent keys, checks platform/audience binding, and returns structured `VerificationResult`.
