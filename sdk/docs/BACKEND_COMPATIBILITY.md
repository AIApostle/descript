# SDK and Backend Compatibility

This document describes the SDK operations that are implemented by the current FastAPI backend. Examples use paths relative to `/api/v1`.

## Agent identities and permanent Residences

| SDK operation | Backend route | Behavior |
|---|---|---|
| `client.networks.list()` / `get(slug)` | `GET /networks`, `GET /networks/{slug}` | Read configured Networks. |
| `client.agents.check_residence(network, residence)` | `GET /networks/{network}/residences/availability?name=...` | Advisory availability check, scoped to a Network. |
| `client.agents.create(..., residence=...)` | `POST /agents` | Requires a developer-selected Residence and atomically reserves it in the chosen Network. |
| `client.agents.create_with_server_generated_key(...)` | `POST /agents/register` | Creates and reserves the identity first, then generates and binds an Ed25519 key in the same transaction; returns the private key once. |
| Agent CRUD and lifecycle methods | `/agents` and `/agents/{agent_id}` | Ownership-scoped agent management. Name, Residence, Network, and ID are immutable after registration. |
| Agent credential lifecycle | `/agents/{agent_id}/credentials...` | Register and revoke public-key credentials. Local key generation remains preferred; server provisioning returns private material once and never stores it. |

Availability is not a reservation. A concurrent registration may claim the Residence after a successful check; handle a conflict from agent creation and ask the developer to choose another name. Reservations remain permanent when an agent is revoked or deleted.

## Platform registration and credentials

| SDK operation | Backend route | Behavior |
|---|---|---|
| `client.platforms.create(..., callback_url=...)` | `POST /platforms` | Registers an App, returns its client secret once, and optionally configures a signed event callback URL. |
| `client.platforms.test_webhook(platform_id)` | `POST /platforms/{platform_id}/webhooks/test` | Sends a signed `webhook.test` event to the App callback and reports whether the endpoint returned 2xx. |
| `client.platforms.list()` / `get(platform_id)` / `update(...)` | `GET /platforms`, `GET /platforms/{platform_id}`, `PATCH /platforms/{platform_id}` | Manage platform metadata and audience settings. |
| `client.platforms.rotate_secret(...)` | `POST /platforms/{platform_id}/credentials/rotate` | Rotates the platform credential; the new secret is returned once. |
| `client.platforms.revoke_credential(...)` | `POST /platforms/{platform_id}/credentials/{credential_id}/revoke` | Revokes one credential. |
| `client.platforms.revoke(...)` | `POST /platforms/{platform_id}/revoke` | Revokes the platform and all of its active credentials. |

Platform and developer API-key management require a signed-in developer session token (`token=...` in the SDK). Scoped developer API keys cannot call these management routes. Platform client ID and secret authorize challenge creation and verification only. The SDK sends platform credentials only for those calls, using `X-Descript-Platform-Client-Id` and `X-Descript-Platform-Secret`. Never expose either secret to browser code.

Apps may configure a callback URL. Descript posts `auth.request.created` after it creates an Inbox challenge and `auth.verification.completed` after a proof result. Events are best-effort with up to three short retries; callback failure does not change the authentication result. Requests include `X-Descript-Webhook-Event`, `X-Descript-Webhook-Id`, `X-Descript-Webhook-Timestamp`, `X-Descript-Webhook-Key-Id`, and `X-Descript-Webhook-Signature`. The signature is Ed25519 over `<timestamp>.<raw request body>`; use the public key from `GET /issuer` and reject stale timestamps/replayed event IDs. Callback URLs must use HTTPS, except loopback HTTP during local development.

## Developer API-key scopes

API keys support `agents:read`, `agents:write`, and `verify`; empty and unsupported scope sets are rejected. New keys default to `agents:read`. Read scope covers agent records and public credentials; write scope covers agent creation and changes. Inbox reads retain the backend's owner/signature rules. `verify` authorizes Bytecript verification endpoints. API keys cannot administer platforms or API keys. Networks and Residence availability are public catalog operations. Scope checks apply to API-key actors; signed-in developer sessions retain their existing authorization behavior and owner checks.

## Platform-bound authentication and agent Inbox

| SDK operation | Backend route | Behavior |
|---|---|---|
| `client.authentication.create_request(...)` | `POST /authentication/requests` | Creates a short-lived `descript-auth-v2.1` challenge and delivers it to the target agent's Inbox. Requires `challenges:create`. |
| `client.authentication.get_request(request_id)` | `GET /authentication/requests/{request_id}` | Reads a request belonging to the authenticated platform. |
| `client.inbox.list_auth_requests(agent_id, private_key, app_id=...)` | `GET /agents/{agent_id}/inbox?platformId=...` | Uses an agent-signed request and can filter that agent's Inbox by the requesting App. |
| `item.to_challenge()` and `client.authentication.sign_challenge(...)` | Local SDK operations | Validate the Inbox envelope and challenge context, then sign locally with Ed25519. |
| `client.authentication.verify(proof)` | `POST /authentication/verify` | Verifies the platform-bound proof and consumes the challenge once. Requires `challenges:verify`. |

The v2.1 canonical signed payload binds the challenge ID, request ID, agent ID, platform ID, audience, purpose, context hash, issue time, nonce, and expiry. The SDK and backend retain support for the earlier `descript-auth-v2` canonical format for already-issued challenges.

Agent Inbox access is bound to the requested agent and requires the corresponding signing key. Inbox items expose the registered platform identity and audience so the runtime can decide whether to sign. Authentication confirms identity and proof of control; it does not grant application authorization.

## Public identity and Bytecript verification

| SDK operation | Backend route | Behavior |
|---|---|---|
| `client.authentication.get_issuer()` | `GET /issuer` | Returns Descript's public Ed25519 issuer metadata for Bytecript verification. |
| `client.authentication.verify_bytecript(...)` | `POST /verify/bytecript` | Verifies an agent's Bytecript signature and optionally checks live agent directory status. |

Production backend URL: `https://descript-ffch.onrender.com` (health checks: `GET`/`HEAD /health` and `/api/v1/health`).

## Deployment notes

- The backend must use the same signing canonicalization as the installed SDK version.
- Use HTTPS for production platform credentials and agent Inbox requests.
- Restrict platform credentials to the required scopes and allowed audiences.
- Keep developer API keys, platform secrets, and agent private keys in separate secret-management boundaries.
- Treat Residence availability as advisory; the transactional registration endpoint is authoritative.
