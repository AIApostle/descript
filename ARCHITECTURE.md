# Descript — Architecture and Domain Model

**Version:** 1.0
**Status:** Implementation companion to `PRD.md`

## 1. Architecture Summary

Descript should begin as a modular monolith with a separately deployable web dashboard and Python API. Keep domain boundaries explicit without introducing microservices prematurely.

The core domains are:
- Developer accounts and access.
- Networks and permanent Residence reservations.
- Agent identity and credentials.
- Platform registrations and credentials.
- Programmatic Inbox.
- Authentication challenge and verification.
- Audit.

DemoBank and DeployDesk are separate relying applications. They integrate through the public Descript API/SDK and keep their own databases.

## 2. Domain Relationships

- Developer owns many Agents.
- Developer owns many Platforms.
- Network contains many Residence reservations.
- Residence reservation is permanently associated with one Agent ID after successful registration.
- Agent has one Network and one permanent Residence.
- Agent has many public-key credentials over time.
- Platform has one or more platform credentials over time.
- Platform creates many authentication challenges.
- Challenge targets exactly one Agent and one Platform/audience.
- Challenge is delivered as an Inbox message to that Agent.
- Verification consumes one eligible challenge at most once.
- Audit events reference relevant actors and resources.

## 3. Suggested Tables

### developers
- `id`
- `email`
- `password_hash` or external auth subject
- `status`
- `created_at`
- `updated_at`

### networks
- `id`
- `slug` (unique, stable)
- `display_name`
- `description`
- `status`
- `governance_type`
- `created_at`

### residence_reservations
- `id`
- `network_id`
- `normalized_residence`
- `display_residence`
- `agent_id` (nullable only if needed during transactional creation; final reservation must be bound)
- `reserved_at`
- `reservation_status` (reserved/tombstoned; never released)
- Unique constraint: `(network_id, normalized_residence)`

This table must survive agent deletion. Avoid cascading deletion from agents to reservations.

### agents
- `id` (immutable Agent ID)
- `developer_id`
- `network_id`
- `residence_reservation_id`
- `display_name`
- `description`
- `status`
- `created_at`
- `updated_at`
- `deleted_at` or archive state if applicable

The agent's address is derived from Network + Residence, not independently mutable.

### agent_credentials
- `id`
- `agent_id`
- `algorithm`
- `public_key`
- `fingerprint`
- `status`
- `created_at`
- `revoked_at`
- `last_used_at`

No private-key column.

### platforms
- `id`
- `developer_id`
- `name`
- `slug`
- `description`
- `status`
- `created_at`
- `updated_at`

### platform_credentials
- `id`
- `platform_id`
- `credential_hash` or secure secret reference
- `key_prefix` / public identifier
- `status`
- `created_at`
- `rotated_at`
- `revoked_at`
- `last_used_at`

Never store recoverable platform secrets without an explicit secure-vault design.

### authentication_challenges
- `id`
- `agent_id`
- `platform_id`
- `audience`
- `request_id`
- `nonce_hash` or protected challenge reference
- `signed_payload` or canonical payload fields
- `status`
- `issued_at`
- `expires_at`
- `consumed_at`
- `verification_credential_id`

### inbox_messages
- `id`
- `agent_id`
- `message_type`
- `challenge_id`
- `payload`
- `status`
- `created_at`
- `retrieved_at`
- `expires_at`

Keep payloads minimal and expire sensitive challenge data according to retention policy.

### audit_events
- `id`
- `actor_type`
- `actor_id`
- `event_type`
- `resource_type`
- `resource_id`
- `metadata_redacted`
- `created_at`
- `correlation_id`

Audit events should be append-oriented. Restrict mutation and deletion.

## 4. Residence Normalization

Define one normalization function and use it in both availability checks and registration. Suggested approach:
- Trim leading/trailing whitespace.
- Apply Unicode normalization (NFKC).
- Apply case-folding for uniqueness.
- Enforce an explicit character allowlist and length range.
- Reject ambiguous or reserved values.
- Store both the normalized comparison value and original display form.

Do not silently change the user's intended Residence after they confirm it. Show the normalized result in the confirmation screen.

## 5. Registration Transaction

Within one database transaction:
1. Validate developer ownership and Network availability.
2. Normalize Residence.
3. Insert permanent reservation under unique `(network_id, normalized_residence)`.
4. Create Agent with immutable ID and reservation link.
5. For local-key registration, validate and create the public-key credential. For server-provisioned dashboard registration, generate the Ed25519 key only after the Agent row is flushed, then create its public-key credential.
6. Append audit event.
7. Commit.

For server-provisioned registration, return the private key only in the successful response; never persist or log it. If any step fails, roll back the entire transaction. A successful reservation is never released later.

## 6. Challenge Protocol

A challenge must be:
- Cryptographically random and unpredictable.
- Bound to one Agent ID.
- Bound to one Platform ID and audience.
- Bound to one request ID and purpose.
- Short-lived.
- Single-use.
- Signed in a canonical, versioned representation.

Suggested state machine:
`created -> delivered -> verified`
or terminal:
`expired`, `cancelled`, `failed`.

A retrieval event may be recorded separately. Challenge verification must use an atomic conditional update or transaction so two concurrent requests cannot both consume the same challenge.

## 7. Verification Logic

Before success:
- Authenticate the platform credential.
- Confirm platform is active.
- Confirm challenge belongs to that platform.
- Confirm audience exactly matches.
- Confirm challenge is unexpired and unconsumed.
- Confirm target agent is active.
- Confirm signing credential belongs to that agent and is active.
- Verify signature over canonical payload.
- Atomically mark challenge consumed.
- Append verification audit event.

Return only the fields the platform is entitled to receive.

## 8. Isolation

All developer-managed resources require ownership checks. All platform operations require platform credential authentication and platform scoping. Agent Inbox access requires agent-bound authentication.

Do not rely on unguessable IDs as authorization. Every resource lookup must include ownership/scope validation.

## 9. Addressing

Keep address generation behind a formatter. Example only:
`residence@network.descript.id`

Do not make the address the primary database key. Agent ID and Network ID are immutable internal identifiers; address is a human-readable derived representation.

## 10. Operational Considerations

- Rate-limit sensitive endpoints.
- Use structured logs with secret redaction.
- Add health/readiness endpoints.
- Use migrations.
- Add idempotency to retryable platform calls.
- Use UTC timestamps internally.
- Keep API and protocol versions explicit.
- Document retention policy for Inbox messages and challenge payloads.
