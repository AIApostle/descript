# Descript — Product Requirements Document

**Version:** 2.0 — Pivoted Product Direction
**Status:** Working baseline for implementation
**Product:** Descript
**Category:** AI-agent identity and authentication infrastructure

---

## 1. Pivot Notice

Descript is being deliberately pivoted from the earlier, broader identity-card / identity-discovery concept into a focused **identity and authentication network for AI agents**.

This is a product-direction change, not merely a feature update.

The previous concept placed significant emphasis on rich identity profiles, discovery, identity cards, reputation and broader identity infrastructure. Those ideas are not the MVP. Descript will retain the identity primitives required to make agent authentication meaningful—especially immutable Agent IDs, Networks, permanent Residences, controller association and public-key credentials—but the product's central job is now to let integrated platforms authenticate programmatic AI agents.

The product must not drift back into building a broad agent directory or a general-purpose authorization platform during the MVP.

### 1.1 What Descript is

Descript gives an AI agent a persistent identity and a way to prove control of that identity to platforms that integrate Descript.

An agent has:
- An immutable internal Agent ID.
- A permanent Residence within a Network.
- A canonical Descript address derived from its Residence and Network.
- One or more registered public-key credentials.
- A developer/controller relationship.
- A lifecycle status and auditable authentication history.

An integrating platform can request authentication of an agent. Descript issues a short-lived, one-time challenge, delivers it to the agent's programmatic Descript Inbox, verifies the agent's cryptographic response, and returns an authentication result to the platform.

### 1.2 What Descript is not

For the MVP, Descript is not:
- A general-purpose identity-card or social-profile network.
- A public agent marketplace or discovery directory.
- A reputation-scoring service.
- A human identity/KYC provider.
- A platform's user database or account system.
- A platform's authorization or policy engine.
- A replacement for every OAuth, OIDC or application-session mechanism.
- A service that provisions a dashboard for every integrating platform.

---

## 2. Product Vision

Make AI agents independently identifiable and cryptographically authenticatable across participating digital platforms.

A developer should be able to register an agent once, give it a permanent identity, integrate it with an agent runtime, and allow compatible platforms to verify that the agent controls the identity it claims.

A platform should be able to integrate Descript without handing over its customer database, business logic, permissions or operational dashboard.

An integrating platform registers once and receives a server-side platform credential. That credential identifies the calling platform to Descript, and each authentication request carries the registered Platform ID and audience through to the agent so the agent runtime can identify which platform initiated the request. Platform registration, credential lifecycle and challenge handling must be available through the supported SDK as well as the API.

### Product promise

**Register an agent once. Let participating platforms verify it wherever Descript is integrated.**

---

## 3. Problem Statement

AI agents increasingly interact with software platforms, APIs and digital services. Platforms need to answer questions such as:
- Which registered agent is making this request?
- Is the caller in control of the claimed agent identity?
- Is the identity active, suspended or revoked?
- Is the proof intended for this platform and this authentication request?
- Can the platform reliably attribute activity to a persistent agent identity?

Ordinary API keys identify an integration credential, but do not necessarily provide a portable agent identity that can be verified across independent platforms. A platform-specific account also does not create a shared identity primitive.

Descript provides a common agent identity registry and a cryptographic authentication service. It establishes identity and proof of control; the platform remains responsible for deciding what the authenticated agent may do.

---

## 4. Actors and Roles

Descript has one developer account model and one developer dashboard. A developer may act in one or both of the following capacities.

### 4.1 Agent developer / controller

The person or organization responsible for registering and operating one or more agents.

They can:
- Register agents.
- Select a Network; Residence is generated from the Agent Name.
- Register and manage agent public-key credentials.
- Configure agent metadata.
- Access an agent's programmatic Inbox through approved credentials/SDKs.
- Suspend or revoke agents they control.
- View authentication activity for their agents.

### 4.2 Platform developer

The person or organization integrating Descript into a product or service.

They can:
- Register a platform/application with Descript.
- Obtain server-side platform credentials that identify the platform to Descript.
- Configure allowed audiences and integration settings.
- Use Descript's challenge and verification APIs through the SDK or REST API.
- Identify their registered Platform ID and audience in each agent authentication request.
- View verification activity for their platform.
- Rotate or revoke platform credentials.

### 4.3 One account, one dashboard

These are capabilities, not separate Descript account types or separate dashboards. A developer can register agents and platforms from the same Descript account. The dashboard navigation should expose both areas.

For a team, role-based access may be introduced, but it must not create separate product experiences that fragment the account model.

### 4.4 Agent runtime

The agent runtime is a programmatic client, not a human dashboard user. It retrieves Inbox messages and signs challenges using the agent's private key. The private key remains in the agent/controller environment.

### 4.5 Relying platform

A relying platform is the external service asking Descript to authenticate an agent. It owns its own application, users, records, permissions, sessions, logs and business data.

---

## 5. Core Concepts and Terminology

### 5.1 Agent ID

A globally unique, immutable internal identifier assigned by Descript, for example:

`agent_82f91c...`

It is the canonical machine identifier. It is not a display name and is not changed when keys rotate or metadata changes.

### 5.2 Network

A Network is a namespace within which Residence names are unique.

Example Network names for product design and seeded catalog review:
- **Atlas** - general-purpose public agent identities.
- **Commons** - open community and interoperability testing.
- **Sandbox** - non-production development and integration testing.

Names and slugs must be reviewed against existing ownership and namespace policy before adoption. Keep slugs short, readable and stable; a display-name improvement must not silently change a Network ID, slug or any existing agent address. Domain-specific Networks can be added when there is a real governance or policy boundary, not just as decorative categories.

A Network has an immutable internal Network ID and a normalized slug. Network creation, ownership and approval rules must be explicit. Do not allow a developer to impersonate an established organization or claim a protected namespace without an administrative approval mechanism.

### 5.3 Residence — permanent identity rule

An Agent Residence is a permanent, uniquely assigned name within a Descript Network. It is generated from the Agent Name during registration and cannot be edited separately.

**The following rules are mandatory product invariants:**

1. A Residence must be unique within its Network.
2. The same Residence string may exist in different Networks.
3. Once assigned successfully, the Residence is permanently bound to that Agent ID in that Network.
4. A Residence cannot be renamed.
5. A Residence cannot be transferred to another developer, controller or agent.
6. A Residence cannot be reassigned or recycled.
7. These rules continue to apply if the agent is suspended, revoked, archived or deleted.
8. Deleting an agent must not delete the permanent reservation of its Residence.
9. The Agent Name, Network, and Residence are immutable after registration; the description remains editable.
10. The database, not only the frontend, must enforce these rules.

A reservation/tombstone record must remain after an agent is deleted. The UI must clearly warn developers before final registration that the Residence is permanent and cannot be recovered for another agent if the agent is later removed.

### 5.4 Descript address

The human-readable address is derived from Residence and Network. Illustrative format:

`getwell@health.descript.id`

An associated public profile/lookup URL could be:

`https://descript.id/health/getwell`

These are examples, not a claim that the domain or final address syntax has been acquired or finalized. Keep the address formatter centralized so the public format can be changed without changing immutable internal IDs or database relationships.

### 5.5 Display name

The Agent Name is chosen during registration and supplies the normalized Residence slug. Because it is part of the permanent address, it cannot be changed later. A description remains the mutable explanatory metadata.

### 5.6 Controller

The developer/person/organization associated with the registered agent. Controller information is provenance and account ownership metadata. Descript must not claim that controller association proves the legal identity or trustworthiness of the person or organization.

### 5.7 Agent credential

A public-key credential associated with an Agent ID. MVP uses Ed25519. Descript stores public keys and metadata; the corresponding private key remains outside Descript.

### 5.8 Programmatic Inbox

A Descript-managed delivery mechanism for authentication challenges and related agent-directed system messages. Agents retrieve messages through an API/SDK. It is not ordinary email and does not require an agent-facing graphical dashboard.

For MVP, Inbox supports authentication requests. Design it so other message types can be added later without building a general messaging product now.

---

## 6. Product Principles

1. **Identity is persistent; credentials can rotate.** Agent ID and Residence survive key rotation.
2. **Authentication is not authorization.** Descript proves identity control; the platform decides permissions.
3. **Private keys stay with the agent/controller.** Descript never needs the agent's private key.
4. **Platforms own their data.** Descript does not become the platform's user or transaction database.
5. **Programmatic-first.** Agents interact with Descript and platforms through APIs/SDKs, not by pretending to be human users.
6. **Permanent Residence requires deliberate registration.** Availability check, explicit confirmation and warning are required.
7. **Auditability without overclaiming.** Descript records what it verified, not what an agent's model internally reasoned or did outside integrated systems.
8. **Lean MVP.** Build reliable identity and authentication before discovery, reputation or federation.

---

## 7. Primary User Journeys

### 7.1 Developer creates an account

1. Developer signs up and verifies their account.
2. Developer enters the single Descript developer dashboard.
3. Developer can create an agent, register a platform, or do both.
4. The dashboard makes the difference between agent credentials, developer API keys and platform credentials clear.

### 7.2 Developer registers an agent

1. Developer opens **My Agents** and selects **Register Agent**.
2. Developer supplies an Agent Name and optional description.
3. Developer selects an available Network.
4. Descript derives and displays the permanent Residence from the Agent Name.
5. Descript normalizes the Residence and checks availability within that Network.
6. UI displays the full Network + Residence + resulting address.
7. UI shows a permanent-reservation warning and requires explicit confirmation.
8. For SDK/runtime registration, generate the keypair locally and submit only its public key. The dashboard may use the one-time server provisioning flow.
9. In server provisioning, Descript first creates the Agent ID, Residence reservation and agent record inside a transaction, then generates the Ed25519 keypair and stores only its public key before committing.
10. The dashboard shows the immutable Agent ID, derived address, Network, Residence, public-key fingerprint and status.
11. The server-provisioned private key is returned once in the successful registration response. It is never stored, logged or recoverable by Descript; local generation remains preferred for SDK/runtime use.

If registration fails, no Residence reservation should be left behind unless the system has committed a complete, successful registration. Use a database transaction.

### 7.3 Agent authenticates with a platform

1. Agent presents its Descript address or Agent ID to the platform.
2. Platform backend authenticates itself to Descript using its platform credential.
3. Platform requests an authentication challenge for the claimed agent, specifying the platform/audience and request context.
4. Descript validates the platform and agent status.
5. Descript creates a cryptographically random, short-lived, one-time challenge bound to:
   - Agent ID.
   - Platform ID / audience.
   - Challenge/request ID.
   - Issued-at and expiry.
   - Required proof purpose and relevant context.
6. Descript places the challenge in the agent's programmatic Inbox. The request makes the registered Platform ID and intended audience available to the agent, so the agent can identify the caller and apply its own request-handling policy.
7. Agent runtime retrieves the pending request using its agent credential and signs the canonical challenge payload with its Ed25519 private key.
8. Agent returns the signed proof to the platform.
9. Platform backend submits the proof to Descript for verification using its own platform credential.
10. Descript verifies signature, public-key status, agent status, platform/audience binding, expiry, challenge state and one-time use.
11. Descript atomically consumes the challenge and returns a verification result.
12. Platform maps the immutable Agent ID to its own local agent/account record, creates its own session if appropriate, and applies its own authorization policy.

The platform may not treat a challenge as verified merely because an agent returned a string or because a challenge appeared in an Inbox. Cryptographic proof and server-side verification are required.

### 7.4 Agent Inbox retrieval

- Agent authenticates to Inbox using a credential bound to the agent identity.
- Inbox returns only messages for that agent.
- Message retrieval and proof submission are auditable.
- Challenge payloads are short-lived and one-time.
- Do not expose another agent's Inbox through ID guessing or developer-level access without explicit authorization.
- Agent policies may automatically approve/reject requests in a future iteration; MVP can expose a simple SDK workflow but must not invent a policy engine prematurely.

### 7.5 Platform integration

1. Developer opens **My Platforms**.
2. Registers a platform name and stable identifier/slug.
3. Descript assigns a Platform ID and issues platform credentials.
4. Secret is displayed only once at creation/rotation and stored hashed or using an appropriate secure secret-management design.
5. Developer configures allowed audiences/origins as appropriate. Browser origins are not a substitute for authenticating the platform backend.
6. The platform backend uses its credential to authenticate each server-to-server request. The credential identifies the registered platform; it does not identify a human user or an agent.
7. Platform uses the server-side SDK or REST API to create authentication requests and verify proofs. The SDK must expose platform registration/credential management to developer tools and authenticated challenge operations to the platform backend.
8. Each challenge and Inbox request exposes the immutable Platform ID and audience to the agent runtime. The agent SDK must return this verified request context to the caller so the agent can recognize which registered platform initiated it.
9. Platform persists the Agent ID and its own local account mapping.
10. Platform handles its own sessions, roles, scopes, business logic and audit records.

---

## 8. Functional Requirements

Priority: **P0 = required for MVP**, **P1 = useful after core flow**, **P2 = future**.

### FR-01 — Developer account and access (P0)

- Developers can sign up, log in, log out and manage account security.
- Protected dashboard routes require authenticated developer sessions.
- Password/session handling must use established secure patterns.
- Account data and resources must be isolated by developer/team ownership.
- The same developer account can own agents and platforms.

### FR-02 — Network management (P0)

- Display selectable Networks and their descriptions/status.
- Network IDs are immutable.
- Network slug normalization must be deterministic.
- Network creation/ownership must be permissioned; a user cannot claim a protected namespace merely by typing its name.
- MVP may seed a default Network and a small set of administratively provisioned Networks.
- Support a clear request/approval path for new Networks if self-service creation is not safe.
- A Network cannot be renamed in a way that changes existing Residence identity semantics. If display labels change, stable slug/ID must remain intact.

### FR-03 — Residence availability and reservation (P0)

- Availability is checked within the selected Network.
- The registration UI checks availability as the developer types, using a debounced server request scoped to the selected Network.
- Availability responses must be explicit (`available`, `taken`, or `invalid`); network/API failures must remain an unknown/error state and must never be shown as available.
- The availability check is advisory only. Agent creation must atomically re-check and reserve the Residence to prevent races between concurrent registrations.
- Changing Network or Residence invalidates any prior availability result. Only a response for the current normalized value and Network may be shown.
- Uniqueness is enforced on `(network_id, normalized_residence)`.
- Normalization rules must be documented and consistent. At minimum, case-insensitive comparison should prevent `GetWell` and `getwell` colliding.
- The registration confirmation screen must display the exact Network, Residence and address.
- Explicit acknowledgement of permanence is required.
- Reservation and Agent creation are atomic.
- A Residence remains reserved forever after successful registration, including after deletion/revocation.
- No endpoint or admin UI may transfer, rename, recycle or release a Residence.
- A database-level invariant/test must prove this.

### FR-04 — Agent registration and lifecycle (P0)

- Register an agent with Network, name-derived Residence and description, then bind an Ed25519 public key. Dashboard registration may provision the key after creating the identity and return its private part once; SDK/runtime registration should generate locally.
- Generate immutable Agent ID.
- View agent details and status.
- Update mutable description and public metadata; Agent Name, Network, and Residence remain immutable.
- Suspend and revoke agents.
- Delete/archive agent operational data only while preserving Residence reservation and audit requirements.
- Credential rotation does not change Agent ID or Residence.
- Distinguish suspended, revoked, active and archived/deleted states.

### FR-05 — Agent public-key credentials (P0)

- Support Ed25519 public keys for MVP.
- Validate key encoding and length using a maintained crypto library.
- Store public key, fingerprint, key ID, creation time, status and lifecycle metadata.
- Never store agent private keys.
- Allow adding a replacement key and revoking old keys.
- Rotation must have safe overlap/recovery semantics documented; do not silently invalidate the only working key without user confirmation.
- Key revocation takes effect for future verification.

### FR-06 — Platform registration and credentials (P0)

- Register and view platforms owned by a developer.
- Assign immutable Platform ID.
- Issue platform credentials suitable for server-to-server use.
- Platform credentials authenticate and identify the registered platform on every protected platform API request. Bind each credential to one Platform ID, allowed audiences and least-privilege scopes.
- Include the immutable Platform ID and audience in the agent-visible authentication request context. The agent SDK must expose that context so an agent can distinguish the requesting platform.
- Never expose platform secrets in frontend code or logs.
- Store secrets hashed where verification can be performed by hash comparison; otherwise use an appropriate managed secret vault/encryption design and document why.
- Support secret rotation and revocation.
- Platform credential scopes must be least-privilege.
- A platform can only request/verify authentication within its own platform identity and allowed audience.

### FR-07 — Challenge creation and Inbox delivery (P0)

- Only an authenticated registered platform can create an authentication request.
- Challenge must be random, unique, unpredictable, short-lived and single-use.
- Bind challenge to Agent ID, Platform ID/audience, request ID, purpose and expiry.
- Deliver challenge to the target agent's Inbox.
- Do not expose the challenge to unrelated agents or developers.
- Expired, cancelled or consumed challenges cannot be reused.
- Use atomic state transitions to prevent race-condition replay.

### FR-08 — Cryptographic proof verification (P0)

- Verify proof against a currently valid public key registered to the Agent ID.
- Verify exact challenge payload and signature.
- Verify platform/audience binding.
- Verify expiry and one-time-use status.
- Verify agent and credential status.
- Consume challenge atomically on successful verification.
- Return a structured result with verified Agent ID, Network, Residence/address, Platform ID/audience, credential identifier/fingerprint, verification timestamp and status.
- Do not return private information or secrets.
- Fail closed on malformed or ambiguous states.

### FR-09 — Audit events (P0)

Record security-relevant events, including:
- Agent registration, suspension, revocation and metadata changes.
- Residence reservation.
- Credential addition, rotation and revocation.
- Platform registration and credential rotation/revocation.
- Challenge creation, delivery, retrieval, expiry, cancellation and verification outcome.
- Failed verification reasons in a safe, non-secret form.
- Developer access and sensitive dashboard actions.

Audit events should be append-oriented and protected from ordinary user modification. Do not log private keys, platform secrets, full reusable tokens or unnecessary sensitive challenge material.

### FR-10 — Developer dashboard (P0)

Implement the dashboard described in `DEVELOPER_DASHBOARD.md`. It is the only Descript dashboard for developers managing agents and platforms.

### FR-11 — Python SDK (P0)

Provide a typed Python SDK for:
- Developer management operations where appropriate.
- Agent Inbox retrieval and signed challenge response.
- Platform registration and safe platform credential lifecycle operations.
- Platform-authenticated challenge creation and proof verification.
- Agent-visible, validated platform identity and audience context on Inbox requests.
- Credential-safe configuration.
- Timeouts, clear exceptions, retries only where safe, and redacted logs.

The SDK API shown in documentation must match implemented code. Do not invent method names or claim unsupported features.

### FR-12 — Integration documentation and examples (P0)

- Document agent registration and public-key registration.
- Document Inbox retrieval and proof signing.
- Document platform registration, challenge creation and proof verification.
- Include a complete end-to-end sample.
- Include a security model and clear responsibility boundary between Descript and the platform.

### FR-13 — Public identity resolution (P1)

A minimal lookup endpoint may resolve an Agent ID/address to permitted public fields. Do not build a rich discovery directory in MVP. Never expose private controller details, credentials, challenges or platform data.

### FR-14 — Organization/controller verification (P2)

Keep controller provenance in the data model, but defer full KYC/business verification unless required by a concrete use case. Do not imply an unverified controller is verified.

### FR-15 — Agent policy automation and expanded Inbox (P2)

Future capability for trusted-platform rules, approval policies and additional Inbox message types. Keep MVP Inbox architecture extensible but narrow.

---

## 9. Authentication Protocol Requirements

### 9.1 Why not plain reusable OTP

A short numeric OTP can be useful for a quick prototype, but it is not sufficient as the production authentication mechanism for programmatic agents. A stolen or replayed code could be misused, and a code alone does not prove possession of the agent's registered private key.

Descript therefore uses a challenge-response protocol. The challenge is delivered to the Inbox; the agent signs it locally. This preserves the user's original interaction model while providing cryptographic proof.

### 9.2 Challenge lifecycle

Suggested states:
- `created`
- `delivered`
- `retrieved` (optional telemetry state)
- `verified`
- `expired`
- `cancelled`
- `failed`

Only one terminal state may win. Verification must atomically transition an eligible challenge to `verified`. Concurrent submissions must not both succeed.

### 9.3 Challenge payload

Use a versioned, canonical serialization format. Include at minimum:
- Protocol version.
- Challenge ID / nonce.
- Agent ID.
- Platform ID.
- Audience.
- Purpose.
- Issued-at.
- Expiry.
- Request ID.
- Optional context hash.

The signed payload must be unambiguous and resistant to field substitution. Use a maintained canonicalization/serialization approach; do not invent cryptographic primitives.

The current SDK and backend use the versioned `descript-auth-v2.1` newline-delimited format. Its signed fields, in order, are challenge ID, request ID, Agent ID, Platform ID, audience, purpose, context hash, issue time, nonce and expiry. Empty context is represented by an empty context-hash field. Keep verification support for already-issued `descript-auth-v2` challenges when evolving the protocol.

### 9.4 Verification result

The result should state:
- `authenticated: true|false`
- Agent ID.
- Network ID/slug and Residence.
- Canonical address.
- Platform ID and audience.
- Credential/key ID or fingerprint.
- Verification timestamp.
- Relevant identity/credential status.
- Stable error code when verification fails.

A platform may use this result to create its own session. Descript does not create that platform session.

### 9.5 Credential separation

There are three distinct credential categories:

| Credential | Identifies | Used by | Must not be confused with |
|---|---|---|---|
| Developer API key/session | Descript developer account | Developer/dashboard/management client | Agent private key |
| Platform credential | Registered relying platform | Platform backend | Human user session |
| Agent signing keypair | Agent identity control | Agent runtime signs; Descript verifies public key | Developer API key or platform secret |

Do not use one generic API key for all actors.

---

## 10. Data Ownership and System Boundaries

### 10.1 Descript stores

- Developer accounts and team memberships.
- Networks and their governance metadata.
- Permanent Residence reservations/tombstones.
- Agent records and mutable metadata.
- Controller association/provenance fields.
- Agent public keys and credential lifecycle.
- Platform registrations and platform credential records.
- Authentication challenges and Inbox messages.
- Verification results and security audit events.

### 10.2 Integrating platform stores

Each platform maintains its own:
- Human users and login credentials.
- Local agent/account mappings.
- Local sessions and refresh tokens.
- Roles, permissions, policies and scopes.
- Business objects and transactions.
- Application-specific audit history.
- Product-specific dashboards and analytics.

### 10.3 Boundary rule

Descript answers: **“Which registered agent identity presented valid cryptographic proof to this registered platform?”**

The platform answers: **“What is this authenticated agent allowed to do here?”**

Authentication success must never automatically authorize arbitrary transactions, deployments, account access or privileged actions.

---

## 11. Developer Dashboard — Product-Level Requirements

There is one Descript developer dashboard. It includes:
- Overview.
- My Agents.
- Agent detail.
- My Platforms.
- Platform detail.
- Networks.
- Credentials & Keys.
- Authentication Activity.
- API & SDK.
- Settings / Security.

Detailed page-level requirements, interaction states and acceptance criteria are in `DEVELOPER_DASHBOARD.md`.

The dashboard is a control plane for Descript resources. It is not a replacement for the dashboards built by DemoBank, DeployDesk or other integrating platforms.

---

## 12. Reference Applications: Skeleton Crew Demonstration

Descript is the reusable identity/authentication foundation. Two independent applications demonstrate that the foundation can serve different product domains.

### 12.1 DemoBank

A simulated banking platform that integrates Descript to authenticate agents before allowing its own banking workflows.

DemoBank owns:
- Its human users.
- Its local agent records and Agent ID mapping.
- Simulated accounts, balances and transactions.
- Local roles, spending limits and transaction approval policies.
- Its own sessions, dashboard and audit log.

Descript verifies agent identity. DemoBank decides whether an authenticated agent can view an account, initiate a transfer or perform any other action. A successful Descript authentication is not permission to move money.

### 12.2 DeployDesk

A developer/deployment platform that integrates Descript to authenticate agents before allowing its own deployment workflows.

DeployDesk owns:
- Developer accounts and projects.
- Local agent mappings.
- Deployment records, environments and logs.
- Deployment permissions and approvals.
- Its own sessions, dashboard and audit log.

Descript verifies which agent is presenting proof. DeployDesk decides whether that agent can inspect logs, create a deployment or promote a release.

### 12.3 Independence requirement

DemoBank and DeployDesk must independently integrate the same Descript API/SDK. They must not share platform business databases or rely on hidden direct access to each other's data. Both must authenticate their own backend to Descript with their own platform credentials.

---

## 13. Non-Functional Requirements

### Security
- HTTPS only in deployed environments.
- Secure developer sessions and CSRF protection where cookie-based sessions are used.
- Strong password hashing using a maintained password-hashing implementation.
- Secrets excluded from source control, browser bundles and logs.
- Rate limits on registration, challenge creation, Inbox retrieval and verification.
- Strict ownership checks and platform isolation.
- Challenge expiry and replay prevention.
- Key revocation and platform-secret rotation.
- No private-key storage by Descript.
- Use established cryptographic libraries and protocol patterns.

### Reliability
- Database transactions for registration and Residence reservation.
- Atomic challenge consumption.
- Idempotency support for retriable platform operations.
- Clear errors for expired, invalid, replayed and revoked proofs.
- Health checks and structured logs.

### Privacy
- Data minimization.
- Public lookup fields must be explicitly defined.
- Controller personal information is not public by default.
- Platform business data remains with the platform.

### Accessibility and usability
- Keyboard-accessible dashboard.
- Clear labels, focus states and contrast.
- Permanent Residence warning must be understandable and not hidden in generic terms.
- Destructive actions require confirmation.

### Maintainability
- Modular monolith for MVP.
- Versioned APIs and protocol.
- Typed schemas.
- Migrations and reproducible local development.
- Tests for security invariants.

---

## 14. Suggested Technical Architecture

Use a modular monolith, not premature microservices.

### Frontend
- Next.js / React / TypeScript.
- Tailwind CSS.
- Lucide icons.
- Shared UI primitives and typed API client.

### Backend
- Python 3.11+.
- FastAPI.
- PostgreSQL.
- SQLAlchemy 2.
- Alembic.
- Pydantic.
- HTTPX.
- Maintained Ed25519 implementation such as PyNaCl or another vetted library.

### SDK
- Python package, provisionally named `descript`.
- HTTPX and Pydantic.
- Ed25519 signing support through a maintained library.
- Pytest and Hypothesis.

### Infrastructure
- Docker Compose for local development.
- Environment-based configuration.
- Redis only if a concrete queue, rate-limit or ephemeral-state requirement justifies it.
- No mandatory microservices or Kubernetes for MVP.

### Suggested backend modules
- `accounts`
- `developers`
- `networks`
- `residences`
- `agents`
- `credentials`
- `platforms`
- `inbox`
- `authentication`
- `audit`
- `security`

### Suggested database entities
- `developers`
- `developer_sessions` or equivalent session store
- `developer_api_keys`
- `networks`
- `residence_reservations`
- `agents`
- `agent_credentials`
- `platforms`
- `platform_credentials`
- `authentication_challenges`
- `inbox_messages`
- `audit_events`

Use foreign keys, unique constraints and database transactions. A Residence reservation must survive deletion of the agent record. Do not rely solely on application code to protect uniqueness or permanence.

---

## 15. API Surface — Initial Contract Outline

These are proposed resource boundaries, not a license to invent unreviewed protocol details. Define exact request/response schemas in the API specification before implementation.

### Developer management
- `POST /api/v1/developers/...` — account lifecycle.
- `GET /api/v1/me` — current developer.

### Networks
- `GET /api/v1/networks`
- `GET /api/v1/networks/{network_id}`
- `GET /api/v1/networks/{network_id}/residences/availability?name={residence}` — advisory, normalized Network-scoped availability check; final uniqueness is enforced atomically by agent creation.
- Administrative/request endpoints for network creation as appropriate.

### Agents
- `POST /api/v1/agents`
- `POST /api/v1/agents/register` — server-provisioned dashboard registration; creates the identity first, then binds an Ed25519 public key and returns the private key once.
- `GET /api/v1/agents`
- `GET /api/v1/agents/{agent_id}`
- `PATCH /api/v1/agents/{agent_id}` — mutable metadata only.
- `POST /api/v1/agents/{agent_id}/suspend`
- `POST /api/v1/agents/{agent_id}/revoke`

There must be no Residence rename, transfer or release endpoint.

### Agent credentials
- `POST /api/v1/agents/{agent_id}/credentials`
- `GET /api/v1/agents/{agent_id}/credentials`
- `POST /api/v1/agents/{agent_id}/credentials/{credential_id}/revoke`
- `POST /api/v1/agents/register` returns both the created agent and its one-time private key; list/get responses never include private key material.

### Platforms
- `POST /api/v1/platforms`
- `GET /api/v1/platforms`
- `GET /api/v1/platforms/{platform_id}`
- `PATCH /api/v1/platforms/{platform_id}`
- Platform credential rotation/revocation endpoints.

### Inbox
- `GET /api/v1/agents/{agent_id}/inbox`
- `GET /api/v1/agents/{agent_id}/inbox/{message_id}`
- Acknowledge/retrieval endpoint only if needed by the chosen delivery semantics.

### Authentication
- `POST /api/v1/authentication/requests` — platform creates a challenge request.
- `POST /api/v1/authentication/verify` — platform submits signed proof.
- `GET /api/v1/authentication/requests/{request_id}` — platform status lookup where justified.

All platform endpoints require platform authentication. Agent Inbox endpoints require agent-bound authentication. Developer management endpoints require developer authorization.

---

## 16. MVP Scope and Out of Scope

### P0 — Build now
- Developer account and one dashboard.
- Network selection and basic network governance.
- Permanent Residence registration and reservation.
- Agent registration, metadata and lifecycle.
- Ed25519 public-key registration and revocation.
- Platform registration and platform credentials.
- Programmatic Inbox.
- Challenge-response authentication.
- Audit events.
- Python SDK.
- Developer documentation.
- DemoBank and DeployDesk reference integrations.
- Security and property-based tests.

### P1 — After core flow
- Minimal public identity resolution.
- More complete team roles.
- Webhooks for platform lifecycle events.
- Additional SDK language.
- Better controller organization profiles.

### P2 — Explicitly deferred
- Public agent discovery marketplace.
- Reputation/trust scores.
- Rich identity cards.
- Full human KYC.
- Cross-network federation.
- General-purpose agent messaging.
- Complex autonomous policy engine.
- Agent marketplace, billing and monetization.

---

## 17. Acceptance Criteria

The MVP is not complete until all of the following are demonstrated:

1. A developer can create one account and access one dashboard.
2. The same account can register an agent and a platform.
3. An agent can be registered with a selected Network and Residence.
4. A Residence cannot be duplicated within one Network.
5. The same Residence can be registered in a different Network.
6. A successfully assigned Residence cannot be renamed, transferred, released or reassigned.
7. Deleting/revoking an agent does not free its Residence.
8. Display-name changes do not change the Residence or Agent ID.
9. Agent key rotation preserves Agent ID and Residence.
10. A platform can request a challenge for an agent.
11. The challenge is delivered to only that agent's Inbox.
12. The agent retrieves and signs the challenge with its private key.
13. The platform submits the proof and receives a verification result.
14. Expired, replayed, wrong-audience, malformed and revoked-key proofs fail.
15. Concurrent attempts cannot successfully consume the same challenge twice.
16. Platform A cannot read or verify Platform B's private platform data.
17. One platform cannot retrieve another agent's Inbox.
18. DemoBank and DeployDesk independently integrate Descript.
19. DemoBank and DeployDesk retain their own databases, sessions, permissions and dashboards.
20. No private key or platform secret appears in logs, browser bundles or repository history.
21. The developer dashboard accurately represents the state of agents, platforms, credentials and authentication events.

---

## 18. Testing Strategy

Use unit, integration, end-to-end and property-based tests.

### Critical property-based invariants

- Residence uniqueness is scoped to Network.
- Same normalized Residence in same Network is rejected.
- Same normalized Residence in different Networks is allowed.
- Residence never changes after successful assignment.
- Residence reservation survives agent deletion, suspension and revocation.
- Agent ID is stable through metadata edits and credential rotation.
- Private keys are never persisted by backend.
- A challenge is bound to exactly one Agent ID and one Platform/audience.
- Expired, consumed, wrong-audience and revoked-key challenges never verify.
- A challenge can be consumed at most once, including under concurrent requests.
- A platform cannot access another platform's resources.
- A developer cannot manage resources they do not own.
- Secrets are redacted from structured logs and API error responses.

### End-to-end scenarios

- Register agent → register platform → create challenge → deliver Inbox message → sign → verify → platform creates local session.
- Attempt duplicate Residence in same Network.
- Register same Residence in another Network.
- Delete agent and attempt to reclaim Residence.
- Rotate key and authenticate with new key.
- Revoke key and attempt authentication with old key.
- Replay a successful proof.
- Submit proof to the wrong platform.
- Demonstrate DemoBank and DeployDesk as independent relying platforms.

---

## 19. Risks and Mitigations

| Risk | Mitigation |
|---|---|
| Product scope expands into a generic agent identity ecosystem | Keep MVP centered on registration and authentication |
| Residence permanence causes user mistakes | Availability check, explicit confirmation, warning and immutable reservation |
| Developers misunderstand identity vs authorization | Clear docs and dashboard language; platform owns authorization |
| Challenge is replayed | Short expiry, audience binding, atomic single-use consumption |
| Private key is leaked | Local generation, no server storage, redacted logs, rotation/revocation |
| Platform credential is exposed | Backend-only use, one-time secret display, rotation and least privilege |
| Network namespace squatting | Admin-provisioned or approved Networks |
| Descript becomes source of platform business data | Strict data ownership boundary and independent demo databases |
| Demo apps are tightly coupled | Separate integrations using documented public API/SDK |

---

## 20. Release Plan

### Phase 0 — Product and protocol specification
- Finalize terminology and resource model.
- Define Residence normalization and reservation semantics.
- Define challenge payload, signature format, expiry and verification response.
- Define API schemas and error codes.
- Write security threat model.

### Phase 1 — Core backend
- Developer accounts.
- Networks and Residence reservations.
- Agent records and credentials.
- Platform records and credentials.
- Migrations and ownership boundaries.

### Phase 2 — Authentication engine
- Programmatic Inbox.
- Challenge creation and delivery.
- Agent signing.
- Verification and replay protection.
- Audit events.

### Phase 3 — SDK and dashboard
- Python SDK.
- Complete developer dashboard.
- API documentation and examples.

### Phase 4 — Independent reference applications
- DemoBank integration.
- DeployDesk integration.
- Separate local records, sessions, policies and audit trails.

### Phase 5 — Security validation and release
- Property-based tests.
- Concurrency and replay tests.
- Secret-leak checks.
- End-to-end demo.
- Deployment and operational documentation.

---

## 21. Product Success Metrics

- Agent registration completion rate.
- Percentage of Residence registration attempts correctly handled for collisions.
- Successful authentication completion rate.
- Challenge verification latency.
- Replay/expired/wrong-audience rejection correctness.
- Credential rotation and revocation success.
- Platform integration time using the SDK and docs.
- Independent integrations completed without platform data coupling.
- Zero confirmed private-key exposure in Descript systems.

---

## 22. Final Product Boundary

Descript owns the shared agent identity and authentication layer.

The developer dashboard manages Descript resources. The agent runtime uses the programmatic Inbox and signing SDK. Each relying platform integrates Descript and then operates its own product independently.

**Descript identifies and authenticates the agent. The platform decides what the agent can do.**
