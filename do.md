# Backend handoff: credentials, scopes, and Inbox

This handoff describes backend work needed to align with the frontend. The frontend changes do not modify backend behavior.

Platform registration and credential management belong inside the unified **Credentials & Keys** page. The old `/platforms` dashboard URL redirects to `/dashboard/credentials?section=platforms`; platform management is not a separate dashboard area.

## Current compatibility

- **Platforms:** The frontend sends `name`, `slug`, `domain`, `description`, `allowedAudiences`, and `scopes` to `POST /api/v1/platforms`. The backend accepts these fields and returns a platform plus its newly issued credential. Platform list responses include the client ID and secret prefix, not the secret.
- **Platform secrets:** The backend hashes secrets at rest and returns `clientSecret` only when a credential is created or rotated. The frontend can copy the full secret at that time. The dashboard and platform list can copy client IDs, public keys, key prefixes, and other non-secret identifiers; a prefix is not an authentication secret.
- **Developer API keys:** `POST /api/v1/api-keys` returns the full secret once. List responses contain metadata and a prefix; `DELETE /api/v1/api-keys/{key_id}` revokes the key. The frontend matches this contract.
- **Inbox:** The frontend requests `/api/v1/agents/{agent_id}/inbox?status=all&messageType=auth_challenge`. The backend supports this route and query shape. The frontend label is now **Inbox**; the API route and payload remain unchanged.
- **Platform scopes:** `challenges:create` and `challenges:verify` are validated at creation and enforced on platform authentication endpoints.

## Backend work required

### 1. Enforce developer API-key scopes

The API currently stores developer key scopes but does not check them when authenticating API-key requests. The frontend labels these as `agents:read`, `agents:write`, and `verify`, and now warns users they are not enforced.

- Validate the supported scope names when creating a key. Reject unsupported and empty scope sets.
- Add authorization checks for API-key-authenticated requests. Suggested baseline:
  - `agents:read`: read agent records and their public credentials.
  - `agents:write`: create or change agents and their public credentials.
  - `verify`: call the supported signature/identity verification endpoints.
- Define and document how scopes apply to platform management, Networks/Residences, Inbox access, and API-key management before allowing these operations through a scoped key.
- Apply scope checks to API-key actors without changing normal signed-in developer-session behavior or existing owner checks.
- Add tests for allowed and denied requests, unknown scopes, keys with no scopes, revoked keys, and owner isolation.
- Once enforcement is deployed, remove the frontend warning that scopes are not enforced.

### 2. Preserve the one-time secret contract

- Continue storing only a one-way cryptographic hash and a display prefix for API and platform secrets. Do not store raw secrets in plaintext or return them from list endpoints.
- Ensure create and rotate responses return the new secret exactly once and use the camelCase fields expected by the frontend (`secret` for developer API keys; `clientSecret` for platform credentials).
- Keep credential rotation as the way to obtain a new copyable secret. The current backend cannot recover an existing secret from its hash. If repeat retrieval is a product requirement, stop for a security design review rather than adding plaintext secret storage.

### 3. Keep platform and Inbox contracts stable

- Preserve the platform create/list/rotate/revoke response shapes and owner scoping used by the frontend.
- Keep validating platform scopes, unique slugs, audiences, and revoked-credential behavior.
- Preserve Inbox access rules: the requesting account owner or the matching agent signature may access that agent's Inbox; a platform credential must not read an agent Inbox.
- No backend change is required just to remove manual Refresh buttons. The frontend loads data on entry and reloads affected lists after successful mutations.

## Acceptance checks

- A developer API key with a scope cannot access endpoints outside that scope; ordinary signed-in developer requests retain current behavior.
- Platform credentials with only `challenges:create` cannot verify, and credentials with only `challenges:verify` cannot create authentication requests.
- Full API and platform secrets are absent from list/get responses and remain copyable from their successful create/rotate response only.
- Frontend platform registration, credential listing, rotation, revocation, and Inbox loading continue to match the backend schemas and routes.
