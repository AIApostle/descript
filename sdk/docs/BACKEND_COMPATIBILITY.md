# SDK and Backend Compatibility

This document describes the SDK operations that are implemented by the current FastAPI backend. Examples use paths relative to `/api/v1`.

## Agent identities and permanent Residences

| SDK operation | Backend route | Behavior |
|---|---|---|
| `client.networks.list()` / `get(slug)` | `GET /networks`, `GET /networks/{slug}` | Read configured Networks. |
| `client.agents.check_residence(network, residence)` | `GET /networks/{network}/residences/availability?name=...` | Advisory availability check, scoped to a Network. |
| `client.agents.create(..., residence=...)` | `POST /agents` | Requires a developer-selected Residence and atomically reserves it in the chosen Network. |
| Agent CRUD and lifecycle methods | `/agents` and `/agents/{agent_id}` | Ownership-scoped agent management. Residence and Network are immutable. |
| Agent credential lifecycle | `/agents/{agent_id}/credentials...` | Register and revoke public-key credentials. Private keys remain with the agent/controller. |

Availability is not a reservation. A concurrent registration may claim the Residence after a successful check; handle a conflict from agent creation and ask the developer to choose another name. Reservations remain permanent when an agent is revoked or deleted.

## Platform registration and credentials

| SDK operation | Backend route | Behavior |
|---|---|---|
| `client.platforms.create(...)` | `POST /platforms` | Creates a developer-owned platform and returns its client secret once. |
| `client.platforms.list()` / `get(platform_id)` / `update(...)` | `GET /platforms`, `GET /platforms/{platform_id}`, `PATCH /platforms/{platform_id}` | Manage platform metadata and audience settings. |
| `client.platforms.rotate_secret(...)` | `POST /platforms/{platform_id}/credentials/rotate` | Rotates the platform credential; the new secret is returned once. |
| `client.platforms.revoke_credential(...)` | `POST /platforms/{platform_id}/credentials/{credential_id}/revoke` | Revokes one credential. |
| `client.platforms.revoke(...)` | `POST /platforms/{platform_id}/revoke` | Revokes the platform and all of its active credentials. |

Developer API keys authorize platform registration and management. Platform client ID and secret authorize platform authentication requests and verification. The SDK sends platform credentials only for platform-authenticated calls, using `X-Descript-Platform-Client-Id` and `X-Descript-Platform-Secret`. Never expose either secret to browser code.

## Platform-bound authentication and agent Inbox

| SDK operation | Backend route | Behavior |
|---|---|---|
| `client.authentication.create_request(...)` | `POST /authentication/requests` | Creates a short-lived `descript-auth-v2.1` challenge and delivers it to the target agent's Inbox. Requires `challenges:create`. |
| `client.authentication.get_request(request_id)` | `GET /authentication/requests/{request_id}` | Reads a request belonging to the authenticated platform. |
| `client.inbox.list_auth_requests(agent_id, private_key)` | `GET /agents/{agent_id}/inbox` | Uses an agent-signed request and returns that agent's authentication requests. |
| `item.to_challenge()` and `client.authentication.sign_challenge(...)` | Local SDK operations | Validate the Inbox envelope and challenge context, then sign locally with Ed25519. |
| `client.authentication.verify(proof)` | `POST /authentication/verify` | Verifies the platform-bound proof and consumes the challenge once. Requires `challenges:verify`. |

The v2.1 canonical signed payload binds the challenge ID, request ID, agent ID, platform ID, audience, purpose, context hash, issue time, nonce, and expiry. The SDK and backend retain support for the earlier `descript-auth-v2` canonical format for already-issued challenges.

Agent Inbox access is bound to the requested agent and requires the corresponding signing key. Inbox items expose the registered platform identity and audience so the runtime can decide whether to sign. Authentication confirms identity and proof of control; it does not grant application authorization.

## Compatibility helpers and legacy routes

The SDK retains the direct nonce challenge helpers for compatibility:

- `client.authentication.create_challenge(...)` calls `POST /challenges`.
- `client.authentication.verify_challenge(...)` calls `POST /challenges/verify`.
- `client.authentication.authenticate_with_keypair(...)` combines those legacy operations.

The registered-platform flow is recommended for platform integrations because it binds the caller identity and audience, records request context, and delivers the challenge to the agent Inbox. Existing platform OTP/code endpoints and generic agent-to-agent messaging remain separate compatibility features; they are not substitutes for the v2.1 challenge flow.

## Deployment notes

- The backend must use the same signing canonicalization as the installed SDK version.
- Use HTTPS for production platform credentials and agent Inbox requests.
- Restrict platform credentials to the required scopes and allowed audiences.
- Keep developer API keys, platform secrets, and agent private keys in separate secret-management boundaries.
- Treat Residence availability as advisory; the transactional registration endpoint is authoritative.
