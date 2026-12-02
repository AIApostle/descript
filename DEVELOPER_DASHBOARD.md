# Descript — Developer Dashboard Specification

**Version:** 1.0
**Applies to:** Pivoted Descript identity and authentication network

---

## 1. Purpose

The Descript dashboard is the control plane developers use to manage Descript resources: agents, Networks, permanent Residences, agent credentials, platforms, platform credentials and authentication activity.

There is **one developer dashboard**. A developer who builds agents and a developer who integrates platforms use the same account and dashboard. The interface should not force users to choose a permanent account type.

The dashboard does not become the dashboard for DemoBank, DeployDesk or any other relying platform. Those products build and operate their own dashboards.

## 2. Core UX principles

1. Make the distinction between Agent, Platform and Credential unmistakable.
2. Make permanent Residence assignment deliberate and hard to misunderstand.
3. Show the Agent ID and human-readable address together, but explain that they are different identifiers.
4. Never display an existing private key or platform secret again after one-time creation.
5. Show lifecycle status and recent activity clearly.
6. Make platform ownership and resource boundaries visible.
7. Prefer actionable empty states over blank tables.
8. Provide consistent loading, empty, success, error and permission-denied states.
9. Use confirmation for destructive or security-sensitive operations.
10. Do not imply that authentication grants authorization.

---

## 3. Global Application Shell

### 3.1 Layout

- Left sidebar navigation.
- Top header with current page title/breadcrumb.
- Global quick action for registering an Agent or Platform.
- Developer/account menu.
- Main content area with responsive layout.
- Toast/inline feedback for completed and failed operations.
- Consistent table, filter, status badge, detail panel and confirmation dialog patterns.

### 3.2 Primary navigation

1. Overview
2. My Agents
3. My Platforms
4. Networks
5. Credentials & Keys
6. Authentication Activity
7. API & SDK
8. Settings

A developer can access all sections from the same account. Hide or disable actions based on ownership/role, not because the user selected an account category at signup.

### 3.3 Global header

Include:
- Descript logo/name.
- Current page title.
- Optional breadcrumbs on detail pages.
- Quick action: **Register Agent**.
- Quick action: **Register Platform**.
- Developer avatar/menu.
- Notifications only if real notification functionality exists; do not add decorative or nonfunctional controls.

---

## 4. Overview Page

### Purpose
Give the developer a concise operational picture of their Descript resources and recent identity/authentication activity.

### Summary cards
- Total Agents.
- Active Agents.
- Registered Platforms.
- Authentication Requests (time range).
- Successful Verifications (time range).
- Failed/Expired Verifications (time range).

Counts must come from actual backend data. Do not use hard-coded dashboard metrics outside a clearly labelled demo seed.

### Main sections
**Recent Authentication Activity**
- Timestamp.
- Agent address / Agent ID.
- Platform.
- Outcome.
- Failure reason where safe.
- Link to event detail.

**Your Agents**
- Small list of recently created or active agents.
- Address.
- Network.
- Status.
- Link to My Agents.

**Your Platforms**
- Platform name.
- Platform ID.
- Status.
- Recent verification count.
- Link to My Platforms.

**Quick Start**
- Register an agent.
- Register a platform.
- Install/use the Python SDK.
- Read the integration guide.
- Run the local demo.

### States
- New account: show onboarding checklist and no fake activity.
- Populated account: show real metrics and recent events.
- Loading: skeletons.
- Failure: explain that data could not be loaded and provide retry.
- Partial failure: render available sections and identify failed sections.

---

## 5. My Agents — Agent List

### Purpose
Allow developers to find, register and manage agents they control.

### Table columns
- Agent / Display Name.
- Descript Address.
- Agent ID (shortened with copy action).
- Network.
- Residence.
- Status.
- Credentials (active count).
- Created date.
- Last authentication activity.

### Controls
- Search by display name, address, Agent ID or Residence.
- Filter by Network.
- Filter by status.
- Sort by created date, name or recent activity.
- Pagination.
- Register Agent action.

### Empty state
Explain what an agent is and provide a Register Agent action. Include a short note that every agent receives an immutable Agent ID and a permanent Residence within its Network.

### Row actions
- View details.
- Edit mutable metadata.
- Suspend (if active).
- Revoke (with confirmation).
- Do not offer rename Residence, transfer Residence or release Residence actions.

---

## 6. Register Agent Workflow

This is a high-importance flow because Residence is permanent.

### Step 1 — Agent details
Fields:
- Display name (required).
- Description (optional).
- Agent type (optional metadata only; do not make classification a blocker).
- Do not require or display a runtime framework selection.
- Optional tags if genuinely supported.

Validation:
- Clear length limits.
- Sanitize text.
- Display name is mutable and does not reserve a unique identity.

### Step 2 — Network selection
- Show available Networks.
- Each Network has a human-readable name, slug, description and availability/status.
- Explain that Residence uniqueness is scoped to the selected Network.
- If a Network is unavailable or restricted, explain why.
- A developer must not be able to create an arbitrary protected Network by typing a slug.

### Step 3 — Choose Residence
- Input for Residence.
- Live availability check, debounced or explicitly triggered.
- Normalize consistently with backend.
- Explain allowed characters and reserved words.
- Show availability only after server confirmation.
- If taken, suggest alternatives only if suggestions are genuinely checked or label them as unverified suggestions.
- Explain: same Residence may exist in another Network, but not twice in this Network.

### Step 4 — Credential setup
Preferred path:
- Generate the Ed25519 keypair locally using the SDK or a trusted local helper.
- Submit only the public key.
- Display public-key fingerprint.
- Explain that the private key stays with the developer/agent runtime and is not sent to Descript.

If the implementation offers a one-time key-generation download, it must be treated as a sensitive operation: private key generated securely, delivered once, never stored or logged, and clearly labelled as a less-preferred alternative to local generation.

### Step 5 — Permanent reservation review
Show a prominent review panel:
- Selected Network.
- Residence.
- Derived Descript address.
- Display name.
- Public-key fingerprint.
- Controller/developer account.

Require an explicit checkbox such as:
“I understand this Residence is permanent within this Network. It cannot be renamed, transferred, released or assigned to another agent—even if this agent is later deleted or revoked.”

The Register Agent button remains disabled until required fields and acknowledgement are valid.

### Step 6 — Success
Show:
- Agent ID.
- Descript address.
- Network and Residence.
- Public-key fingerprint.
- Status.
- Created timestamp.
- Copy actions.
- Next steps: install SDK, configure runtime, test Inbox.

Never show private key in this success view.

### Failure handling
- Residence collision: retain form values, explain conflict and ask for a different Residence.
- Public key invalid: explain accepted format.
- Network unavailable: do not create partial agent.
- Server error: safe retry; avoid duplicate reservation.
- Registration outcome uncertain: query operation status before allowing a second registration attempt.

---

## 7. Agent Detail Page

### Header
- Display name.
- Descript address.
- Status badge.
- Actions: Edit metadata, Suspend, Revoke (based on state and permission).

### Identity panel
- Agent ID (full copyable value).
- Network name and immutable Network ID.
- Residence (read-only, permanent).
- Canonical address.
- Display name.
- Description.
- Controller/developer.
- Created date.
- Last updated date.
- Lifecycle status.

Include an explanatory note:
“Residence is permanently assigned within this Network. It cannot be renamed, transferred or reused. Display name and description can be changed.”

### Credentials panel
- Credential ID.
- Algorithm.
- Public-key fingerprint.
- Status.
- Created date.
- Last used.
- Add credential / rotate key.
- Revoke credential.

Do not reveal private key material.

### Authentication activity panel
- Timestamp.
- Platform.
- Challenge/request ID.
- Outcome.
- Credential used.
- Safe failure reason.
- Link to event detail.

### Inbox visibility
For MVP, show operational Inbox activity metadata (pending/consumed/expired challenge count and recent delivery records) if supported. Do not build a human chat interface. The agent runtime retrieves its actual messages programmatically.

### Lifecycle actions
Suspend:
- Explain that new authentication should fail while suspended.
- Preserve Residence.
- Confirm action.

Revoke:
- Explain security implications and that Residence remains permanently reserved.
- Confirm action.
- Revoke active credentials or make them unusable according to defined lifecycle semantics.

Delete/archive:
- If supported, explain retained audit/tombstone data.
- Residence reservation must remain.
- Never present deletion as freeing the Residence.

---

## 8. My Platforms — Platform List

### Purpose
Manage external services that use Descript to authenticate agents.

### Table columns
- Platform name.
- Platform ID.
- Integration status.
- Credential status.
- Authentication requests.
- Successful verifications.
- Created date.
- Last activity.

### Controls
- Search by name or Platform ID.
- Filter by status.
- Sort and paginate.
- Register Platform.

### Empty state
Explain that a platform is an application/service that verifies agents through Descript. It must authenticate from its backend and maintain its own users, sessions, database, dashboard and authorization policies.

---

## 9. Register Platform Workflow

Fields:
- Platform display name.
- Stable slug/identifier.
- Description (optional).
- Website or origin metadata (optional and validated).
- Intended audience/identifier configuration if required by the protocol.

On successful registration:
- Assign Platform ID.
- Issue platform credential.
- Display secret once only.
- Provide copy action and warning: store it in a backend secret manager/environment variable; never put it in browser code or source control.
- Provide a server-side integration snippet matching the actual SDK/API.
- Provide a clear “I have saved this secret” acknowledgement before dismissing the one-time display.

Do not claim that an allowed website origin alone authenticates a backend. Server-to-server platform credentials are required.

---

## 10. Platform Detail Page

### Platform overview
- Name.
- Platform ID.
- Status.
- Created date.
- Last activity.
- Configured audience values.
- Integration notes.

### Credentials
- Credential identifier.
- Created date.
- Last used.
- Status.
- Rotate.
- Revoke.

Never display existing secret again. Rotation produces a new one-time secret.

### Verification activity
- Time.
- Agent ID/address.
- Challenge ID.
- Result.
- Credential/key fingerprint used.
- Safe error code.

### Integration setup
- API endpoint base URL.
- SDK installation instructions.
- Server-side configuration example.
- Challenge creation example.
- Verification example.
- Link to API documentation.

The code shown must match the implemented API and SDK exactly.

---

## 11. Networks Page

### Purpose
Show the namespaces available for Residence registration and explain their governance.

### Network list
- Network name.
- Slug.
- Description.
- Status.
- Residence count (only if available).
- Ownership/issuer or governance label.
- Registration policy.

### Network detail
- Immutable Network ID.
- Slug.
- Display name.
- Description.
- Status.
- Registration policy.
- Number of active agents and reserved Residences if available.

### Network governance
MVP should prefer administratively provisioned Networks or a controlled request/approval process. Do not let users claim names such as `finance` or an organization's identity without review.

A Network slug/ID is part of identity addressing. Do not casually rename or recycle it. If display labels change, retain stable identity semantics.

### Residence explanation
Show a short explanation that Residence names are unique within one Network, may repeat in other Networks, and are permanent once assigned.

---

## 12. Credentials & Keys Page

### Purpose
Provide a consolidated view of credential types without conflating them.

### Credential categories
1. Developer API keys / developer sessions.
2. Platform credentials.
3. Agent public-key credentials.

### Table/filter
- Credential type.
- Owner/resource.
- Credential ID/fingerprint.
- Status.
- Created.
- Last used.
- Expiry (if applicable).

### Security rules
- Never show existing secrets.
- New secret is shown once only.
- Revoke/rotate actions require confirmation.
- Clearly distinguish public-key fingerprint from private key.
- Provide documentation on where each credential is used.
- Do not allow a platform credential to be used as an agent signing key or developer API key.

---

## 13. Authentication Activity

### Purpose
Make identity verification observable and debuggable without leaking secrets.

### Filters
- Time range.
- Agent.
- Platform.
- Result.
- Error category.
- Credential ID.

### Table columns
- Timestamp.
- Agent address / Agent ID.
- Platform.
- Request/challenge ID.
- Outcome.
- Credential fingerprint.
- Duration if measured.

### Event detail
- Event ID.
- Request ID.
- Agent ID.
- Network and Residence.
- Platform ID/audience.
- Challenge state.
- Verification result.
- Credential status at verification.
- Timestamp and duration.
- Safe failure code and explanation.

Never display private key material, platform secrets, full bearer tokens or reusable challenge secrets.

---

## 14. API & SDK Page

Include:
- Base API URL by environment.
- Python SDK installation.
- Quickstart for agent registration.
- Quickstart for Inbox retrieval and signing.
- Quickstart for platform challenge request and verification.
- Authentication model and credential types.
- API reference.
- Error codes.
- Rate limits.
- Webhook documentation only if implemented.
- Example environment variables using placeholders.
- Sandbox/demo instructions.

Every example must be generated from or tested against the actual API contract. Do not present illustrative pseudo-methods as working SDK methods.

---

## 15. Settings and Security

### Account
- Developer profile.
- Email and verification state.
- Organization name if supported.
- Account deletion/export policy if implemented.

### Security
- Change password.
- Active sessions and revoke sessions.
- MFA if implemented.
- Developer API key management.
- Security activity.

### Team access
Defer complex RBAC unless required. If implemented, define owner/admin/developer/read-only permissions and enforce them server-side.

### Danger zone
- Account closure.
- Explain effects on agents, platforms, credentials and permanent Residence reservations.
- Account deletion must not make reserved Residences reusable.

---

## 16. Shared UI States and Components

Build reusable components for:
- Status badge.
- Data table with pagination.
- Search/filter toolbar.
- Copy-to-clipboard field.
- Secret-once display.
- Public-key fingerprint display.
- Confirmation dialog.
- Permanent Residence warning panel.
- Empty state.
- Error state with retry.
- Loading skeleton.
- Activity timeline.
- Detail key/value panel.
- Form field validation.
- Toast/inline feedback.

Do not create controls that look interactive but have no behavior. Every button, menu item and link must work or be visibly disabled with an explanation.

---

## 17. Responsive and Accessibility Requirements

- Desktop-first dashboard, but functional on tablet and mobile.
- Sidebar collapses to a mobile navigation pattern.
- Tables have usable horizontal overflow or responsive row layouts.
- Keyboard navigation for all actions.
- Visible focus states.
- Form labels and errors programmatically associated.
- Dialog focus management.
- Do not communicate status by color alone.
- Respect reduced motion.

---

## 18. Dashboard Acceptance Criteria

1. A single developer account can access Agents and Platforms.
2. Dashboard navigation has no separate “agent developer dashboard” and “platform developer dashboard”.
3. Agent registration requires Network and Residence.
4. Residence availability is checked against the selected Network.
5. Permanent Residence warning and acknowledgement are required.
6. Residence is read-only on the Agent detail page.
7. No rename/transfer/release action exists.
8. Deleting an agent does not free its Residence.
9. Agent detail shows Agent ID, address, Network, Residence, display name, status and key fingerprints.
10. Platform registration issues a secret shown only once.
11. Existing platform secrets cannot be viewed again.
12. Agent and platform credentials are clearly distinguished.
13. Authentication activity can be filtered and inspected.
14. The dashboard does not show platform business data such as DemoBank balances or DeployDesk deployment logs.
15. Every displayed metric and status is backed by real API data or explicitly labelled demo data.
16. Every control is functional or clearly disabled.
17. UI is keyboard accessible and responsive.
