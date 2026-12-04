# Nickel — Product Requirements Document (PRD)

**Product:** Nickel  
**Category:** Digital Banking / Agentic Finance  
**Version:** 0.1.0  
**Status:** Initial Product Specification  
**Ecosystem:** Descript  
**License:** Apache License 2.0  
**Application Type:** Independent Web Application

---

# 1. Product Overview

## 1.1 What is Nickel?

Nickel is a digital banking demonstration platform designed to show how AI agents can securely interact with financial services on behalf of people.

Traditional digital banking platforms are primarily designed for human users. Customers log in, view balances, inspect transactions, transfer money and manage their accounts.

As AI agents become more capable, people will increasingly want them to perform financial tasks.

For example:
- An agent could check a customer's account balance.
- An agent could analyze recent transactions.
- An agent could prepare a transfer.
- An agent could pay a bill.
- An agent could monitor spending.
- An agent could generate financial summaries.

However, financial operations require strong identity verification, access control, customer consent and accountability.

Nickel integrates with Descript to demonstrate how an AI agent can authenticate using a persistent cryptographic identity before interacting with a financial platform.

Nickel independently manages its customers, accounts, balances, transactions, transfers, permissions and financial records.

Descript provides the agent identity and authentication infrastructure.

Nickel supports human customers and Descript-verified agents as distinct account holders. An agent may open its own simulated Nickel account using a one-time Descript authentication proof. Access to a human customer's account remains a separate, customer-approved permission grant.

## 1.2 Elevator Pitch

**A digital banking platform where AI agents can securely access and manage financial services on behalf of people.**

## 1.3 Vision

Demonstrate a future where AI agents can become trusted participants in financial services while customers retain control over their money.

## 1.4 Core Proposition

Nickel enables:

- Customers to manage simulated bank accounts.
- Customers to view balances and transaction histories.
- Customers to connect AI agents to their accounts.
- AI agents to authenticate through Descript.
- Customers to grant agents specific financial permissions.
- Authorized agents to perform permitted financial operations.
- Nickel to enforce transaction approval policies and maintain complete audit trails.

---

# 2. Product Objectives

The primary objective is to demonstrate how Descript's agent identity and authentication infrastructure can be used by a financial application.

### Primary objectives

1. Demonstrate authentication of AI agents through Descript.
2. Allow customers to connect AI agents to their Nickel accounts.
3. Implement granular customer-controlled financial permissions.
4. Allow agents to retrieve financial information within their authorized scopes.
5. Allow agents to initiate permitted financial operations.
6. Require appropriate customer approval for sensitive transactions.
7. Maintain an auditable record of every agent-initiated operation.
8. Provide a functional banking interface for customers.

### Success criteria

- A customer can create and manage a Nickel account.
- Customers can view account balances and transaction histories.
- An AI agent with a valid Descript identity can authenticate with Nickel.
- A Descript-verified AI agent can open its own simulated Nickel account.
- A customer can authorize an agent to access selected financial information.
- An authorized agent can perform permitted operations.
- An unauthorized agent cannot access protected financial information.
- Transaction approval rules are enforced on the backend.
- Every agent-initiated operation can be attributed to its Descript identity.

---

# 3. Target Users

## 3.1 Banking Customers

Individuals who use Nickel to manage their simulated financial accounts.

They can:
- Create accounts.
- View balances.
- View transaction history.
- Transfer funds.
- Manage beneficiaries.
- Review spending.
- Connect AI agents.
- Manage agent permissions.
- Approve or reject transactions.
- Review agent activities.

## 3.2 AI Agent Developers

Developers building agents that interact with financial applications.

They can:
- Register agents with Descript.
- Assign Descript identities.
- Integrate with Nickel APIs.
- Authenticate agents through Descript.
- Build financial workflows using Nickel's API.

## 3.3 AI Agents

Programmatic users that interact with Nickel on behalf of customers.

Depending on permissions, agents can:
- Open an agent-owned Nickel account after Descript verification.
- Retrieve account information.
- Inspect balances.
- Retrieve transaction history.
- Analyze spending.
- Retrieve beneficiaries.
- Prepare transfers.
- Initiate permitted transactions.
- Retrieve transaction statuses.

## 3.4 Nickel Administrators

Administrators responsible for managing the demonstration platform.

They can:
- View platform activity.
- Manage customers.
- Monitor accounts.
- Inspect transactions.
- Review agent activity.
- Investigate failed operations.
- Suspend suspicious accounts or agent connections.

---

# 4. Product Architecture and Responsibilities

Nickel is an independent application within the Descript ecosystem.

It must maintain its own database, customer authentication, financial logic and application interfaces.

## 4.1 Descript Responsibilities

Descript provides:

- Agent registration and identity.
- Agent networks and residences.
- Agent public key registration.
- Authentication challenges.
- Agent inbox infrastructure.
- Cryptographic challenge verification.
- Platform registration and credentials.
- Authentication activity.

Descript establishes the identity of the agent attempting to access Nickel.

## 4.2 Nickel Responsibilities

Nickel provides:

- Customer accounts.
- Customer authentication.
- Bank accounts.
- Account balances.
- Transaction records.
- Beneficiaries.
- Transfers.
- Transaction limits.
- Customer-agent authorization.
- Transaction approval.
- Financial audit logs.
- Customer dashboards.
- Administrative dashboards.

Nickel decides what an authenticated agent can do.

## 4.3 Architectural Principle

Descript answers:

**Who is this agent, and has it successfully authenticated?**

Nickel answers:

**Which financial resources can this agent access, and what operations can it perform?**

Descript must not manage Nickel customer accounts, account balances, transaction records or financial permissions.

---

# 5. Customer Application

## 5.1 Customer Registration and Authentication

Customers should be able to:

- Register using email and password.
- Sign in and sign out.
- Verify email addresses.
- Reset passwords.
- Manage profile information.
- Configure account security settings.

Use secure customer authentication independent of Descript.

## 5.2 Customer Dashboard

The dashboard should contain:

- Overview.
- My Accounts.
- Transactions.
- Transfers.
- Beneficiaries.
- Connected Agents.
- Agent Permissions.
- Agent Activity.
- Security.
- Settings.

## 5.3 Account Overview

The overview should show:

- Total account balance.
- Individual account balances.
- Recent transactions.
- Recent transfers.
- Spending summary.
- Connected AI agents.
- Pending transaction approvals.

The dashboard should provide a clear summary of the customer's financial activity.

## 5.4 Account Management

Customers should be able to:

- View their accounts.
- View account identifiers.
- View account balances.
- View account currency.
- Inspect account details.
- View account status.

For the initial release, use simulated accounts and balances.

Support at least NGN as the primary currency, with optional USD accounts for demonstration purposes.

Each account must have an immutable internal identifier.

### Agent-owned accounts

- An agent may open one simulated Nickel account associated with its immutable Descript Agent ID.
- Nickel must verify a single-use Descript challenge before creating the account.
- Agent-owned accounts are separate from human customer accounts and do not grant access to customer data.
- Newly opened agent accounts start with a zero balance.
- Repeating an account-opening request for the same verified identity returns the existing account.

---

# 6. Transaction Management

## 6.1 Transaction History

Customers should be able to view:

- Transaction descriptions.
- Transaction references.
- Transaction amounts.
- Transaction types.
- Transaction dates.
- Transaction statuses.
- Account affected.
- Transaction counterparties where applicable.

Supported transaction types:

- Deposits.
- Withdrawals.
- Transfers.
- Payments.
- Reversals.
- Fees.

Transactions should be filterable by:
- Date.
- Type.
- Status.
- Amount.
- Account.

## 6.2 Transaction Details

Each transaction should have a dedicated detail view showing:

- Transaction ID.
- Reference.
- Amount.
- Currency.
- Source account.
- Destination account where applicable.
- Description.
- Timestamp.
- Status.
- Initiating actor.
- Approval information.

The initiating actor should distinguish between:

- Customer-initiated.
- Agent-initiated.
- System-generated.

For agent-initiated transactions, display the associated Descript Agent ID and address.

---

# 7. Transfers

Transfers are one of the most important features of Nickel.

## 7.1 Customer-Initiated Transfers

Customers should be able to:

1. Select a source account.
2. Select an existing beneficiary or enter destination details.
3. Enter the transfer amount.
4. Enter a description.
5. Review the transfer.
6. Confirm the transaction.
7. Receive a transaction result.

## 7.2 Beneficiary Management

Customers should be able to:

- Add beneficiaries.
- Edit beneficiary nicknames.
- Remove beneficiaries.
- View saved beneficiaries.
- Select beneficiaries during transfers.

For the initial release, beneficiaries can represent accounts within Nickel.

## 7.3 Transfer Validation

The backend must validate:

- Source account ownership.
- Destination account existence.
- Account status.
- Sufficient balance.
- Currency compatibility.
- Transaction limits.
- Duplicate requests.
- Customer authorization.

Never trust a transfer amount or account ownership supplied by the frontend without server-side validation.

## 7.4 Internal Transfer Processing

For the simulated banking environment, transfers should update account balances through an atomic backend transaction.

Every transfer should produce corresponding financial ledger entries.

A transfer must not be implemented as an independent subtraction and addition without transactional guarantees.

---

# 8. Agent Integration Through Descript

This is Nickel's central differentiating feature.

AI agents must authenticate through Descript before accessing protected financial resources.

## 8.1 Platform Registration

Nickel must be registered as a platform within Descript.

Required configuration:

- Platform name: Nickel.
- Platform description.
- Environment: Test and Live, if supported.
- Platform credentials.
- Allowed authentication audience.
- Callback or verification configuration, where applicable.

Platform credentials must remain on the Nickel backend.

## 8.2 Agent Authentication Flow

1. An AI agent requests access to Nickel.
2. The agent presents its Descript address or immutable Agent ID.
3. Nickel initiates an authentication request with Descript.
4. Descript generates a unique, unpredictable challenge.
5. Descript delivers the challenge to the agent's programmatic inbox.
6. The agent retrieves the challenge.
7. The agent signs the challenge with its registered private key.
8. The agent returns the signed proof to Nickel.
9. Nickel submits the proof to Descript using its platform credentials.
10. Descript verifies the signature, registered identity, audience, expiry and one-time-use status.
11. Descript returns the authentication result.
12. Nickel associates the authenticated Descript Agent ID with its local agent record.

The agent's private key must never be sent to Nickel or Descript.

## 8.3 Authentication Requirements

- Challenges must expire.
- Challenges must be single-use.
- Challenges must be bound to Nickel.
- Suspended identities must be rejected.
- Revoked identities must be rejected.
- Authentication results must reference the correct Agent ID.
- Platform credentials must never be exposed in frontend code.

Nickel must not implement its own competing agent identity infrastructure.

---

# 9. Customer-Agent Authorization

Successful Descript authentication does not automatically authorize financial account access.

Nickel must maintain its own authorization system.

## 9.1 Connecting an Agent

Customers should have a Connected Agents section.

The process:

1. An agent requests access to a customer's Nickel account.
2. Nickel authenticates the agent through Descript.
3. Nickel identifies the agent using its immutable Descript Agent ID.
4. The customer receives an authorization request.
5. The customer reviews the agent identity and requested permissions.
6. The customer approves or rejects the request.
7. Nickel creates a local authorization grant if approved.
8. The agent receives access within the granted permissions.

## 9.2 Permission Scopes

Nickel should support granular permissions.

| Scope | Description |
|---|---|
| `accounts:read` | View permitted account information |
| `balances:read` | View account balances |
| `transactions:read` | View transaction history |
| `transactions:analyze` | Retrieve financial information for spending analysis |
| `beneficiaries:read` | View saved beneficiaries |
| `transfers:prepare` | Prepare a transfer |
| `transfers:initiate` | Submit a transfer for approval |
| `transfers:read` | View transfer status |
| `beneficiaries:manage` | Manage beneficiaries |

Transaction execution must have additional safeguards beyond these scopes.

## 9.3 Authorization Rules

- Customers must explicitly grant permissions.
- Agents cannot grant themselves additional permissions.
- Agents cannot access accounts outside the approved customer relationship.
- Permissions must be enforced on every protected backend request.
- Customers can revoke permissions.
- Revocation must take effect immediately for subsequent requests.
- Expired grants must be rejected.
- Permission changes must be recorded in the audit log.

---

# 10. Agent Financial Operations

Nickel should expose financial APIs that agents can use programmatically.

## 10.1 Account Information

Authorized agents should be able to:

- List accessible accounts.
- Retrieve account details.
- Retrieve account balances.
- Retrieve account currency.
- Retrieve account status.

Only customer-authorized account information may be returned.

## 10.2 Transaction History

Authorized agents should be able to:

- Retrieve recent transactions.
- Filter transactions.
- Retrieve transaction details.
- Analyze spending categories.
- Generate financial summaries.

Agents should only access transaction records covered by their granted permissions.

## 10.3 Spending Analysis

Agents may retrieve permitted financial data and generate insights.

Examples:

- Monthly spending summaries.
- Spending by category.
- Recent recurring payments.
- Unusual spending patterns.
- Monthly income and expense summaries.

Nickel should expose structured transaction data. The agent performs the reasoning and analysis.

Nickel should not require a particular AI model or agent framework.

## 10.4 Transfer Preparation

Agents should be able to prepare a transfer request.

A transfer request should contain:

- Customer ID.
- Source account.
- Destination beneficiary or account.
- Amount.
- Currency.
- Description.
- Authenticated Agent ID.
- Authorization grant ID.
- Idempotency key.

Nickel must independently validate the transfer request.

## 10.5 Transfer Execution and Approval

For MVP, agent-initiated transfers must require explicit customer approval.

Flow:

1. Agent prepares a transfer.
2. Nickel validates the request.
3. Nickel creates a pending transfer.
4. Customer receives an approval request.
5. Customer reviews the recipient, amount and source account.
6. Customer approves or rejects the transaction.
7. Nickel executes the transfer only after valid approval.
8. Nickel updates the financial ledger.
9. Nickel records the transaction result.
10. The agent can retrieve the transaction status.

The approval must be bound to the exact transfer details.

If the recipient, amount or source account changes, the previous approval becomes invalid.

An agent must never be able to approve its own transaction.

---

# 11. Transaction Approval Policies

Nickel should provide a customer-controlled transaction approval system.

## 11.1 MVP Policy

Every agent-initiated transfer requires customer approval.

Customers can approve or reject each pending transfer through their Nickel dashboard.

## 11.2 Future Policy Capabilities

Future releases may support:

- Maximum transfer amounts.
- Daily transfer limits.
- Monthly spending limits.
- Approved beneficiary lists.
- Restricted transaction categories.
- Time-based permissions.
- Automatic approval for low-risk operations.
- Additional verification for sensitive operations.

These policies should be enforced by Nickel's backend, not by the AI agent.

## 11.3 Approval Security

- Approval requests must expire.
- Approval must be associated with a specific customer.
- Approval must be bound to exact transaction details.
- Approval must be single-use.
- Changes to transaction details require new approval.
- Rejected requests cannot be executed.
- Expired requests cannot be executed.
- Duplicate execution requests must not result in duplicate transfers.

---

# 12. Agent Activity and Financial Accountability

Every operation performed by an agent must be traceable.

Nickel should record:

- Descript Agent ID.
- Descript agent address.
- Customer ID.
- Account ID where applicable.
- Authorization grant ID.
- Operation.
- Resource affected.
- Timestamp.
- Request ID.
- Authentication reference.
- Operation result.
- Approval status.
- Transaction reference where applicable.

## 12.1 Customer Agent Activity Interface

Customers should be able to view:

- Connected agents.
- Agent identities.
- Agent permissions.
- Last activity.
- Account information accessed.
- Transactions prepared.
- Transfers initiated.
- Transfers approved or rejected.
- Failed operations.
- Permission changes.

Customers should be able to disconnect an agent and revoke its access.

## 12.2 Transaction Attribution

Every transaction should identify its initiating actor.

For agent-initiated transfers, retain:

- Agent identity.
- Customer who authorized the operation.
- Customer approval reference.
- Transfer reference.
- Execution result.

This creates accountability even when the agent operates autonomously within its approved permissions.

---

# 13. API Requirements

Nickel must expose a versioned API for customer and agent interactions.

Initial API version:

`/api/v1/`

## 13.1 Customer APIs

| Method | Endpoint | Description |
|---|---|---|
| GET | `/api/v1/accounts` | List customer accounts |
| GET | `/api/v1/accounts/{account_id}` | Retrieve account |
| GET | `/api/v1/accounts/{account_id}/balance` | Retrieve balance |
| GET | `/api/v1/transactions` | List transactions |
| GET | `/api/v1/transactions/{transaction_id}` | Transaction details |
| GET | `/api/v1/beneficiaries` | List beneficiaries |
| POST | `/api/v1/beneficiaries` | Add beneficiary |
| DELETE | `/api/v1/beneficiaries/{id}` | Remove beneficiary |
| POST | `/api/v1/transfers` | Create customer transfer |
| GET | `/api/v1/transfers` | List transfers |

## 13.2 Agent Authentication APIs

| Method | Endpoint | Description |
|---|---|---|
| POST | `/api/v1/agents/authenticate` | Start Descript authentication |
| GET | `/api/v1/agents/me` | Retrieve authenticated agent |
| GET | `/api/v1/agents/me/permissions` | Retrieve granted permissions |
| POST | `/api/v1/agents/accounts/open/start` | Start Descript verification to open an agent-owned account |
| POST | `/api/v1/agents/accounts/open/verify` | Verify the proof and open or retrieve the agent-owned account |

## 13.3 Agent Financial APIs

| Method | Endpoint | Description |
|---|---|---|
| GET | `/api/v1/agent/accounts` | List accessible accounts |
| GET | `/api/v1/agent/accounts/{id}/balance` | Retrieve permitted balance |
| GET | `/api/v1/agent/transactions` | Retrieve permitted transactions |
| GET | `/api/v1/agent/beneficiaries` | Retrieve accessible beneficiaries |
| POST | `/api/v1/agent/transfers` | Prepare a transfer |
| GET | `/api/v1/agent/transfers` | List agent-initiated transfers |
| GET | `/api/v1/agent/transfers/{id}` | Retrieve transfer status |

## 13.4 Customer-Agent Authorization APIs

| Method | Endpoint | Description |
|---|---|---|
| GET | `/api/v1/customer/agents` | List connected agents |
| POST | `/api/v1/customer/agent-grants` | Grant agent permissions |
| GET | `/api/v1/customer/agent-grants` | List authorization grants |
| DELETE | `/api/v1/customer/agent-grants/{id}` | Revoke authorization |
| GET | `/api/v1/customer/agent-activity` | Retrieve agent activity |

## 13.5 Approval APIs

| Method | Endpoint | Description |
|---|---|---|
| GET | `/api/v1/customer/approvals` | List pending approvals |
| GET | `/api/v1/customer/approvals/{id}` | Retrieve approval details |
| POST | `/api/v1/customer/approvals/{id}/approve` | Approve transaction |
| POST | `/api/v1/customer/approvals/{id}/reject` | Reject transaction |

These are illustrative API contracts. Final request and response schemas should be defined during implementation.

All protected endpoints must enforce ownership, authentication and authorization on the backend.

---

# 14. Application Interfaces

Nickel should have three major interfaces.

## 14.1 Public Website

The public website should contain:

- Homepage.
- Product overview.
- Features.
- Security information.
- Agentic banking explanation.
- Sign-in.
- Registration.

The homepage should communicate that Nickel supports both conventional banking interactions and AI-agent access.

## 14.2 Customer Banking Dashboard

The customer dashboard should provide:

### Overview
- Total balance.
- Account summary.
- Recent transactions.
- Spending summary.
- Pending approvals.
- Connected agents.

### Accounts
- Account list.
- Account details.
- Balances.
- Account activity.

### Transactions
- Transaction history.
- Filters.
- Transaction details.

### Transfers
- New transfer.
- Beneficiaries.
- Transfer history.

### Connected Agents
- Agent identities.
- Permissions.
- Agent connection status.
- Last activity.

### Approvals
- Pending agent requests.
- Transfer details.
- Approve and reject actions.

### Agent Activity
- Agent operations.
- Account access history.
- Transfer requests.
- Permission changes.

### Settings
- Profile.
- Security.
- Notification preferences.

## 14.3 Administrative Dashboard

Nickel should have an internal administration interface.

Administrators should be able to:

- View registered customers.
- Inspect account records.
- Monitor transaction activity.
- Review agent connections.
- Inspect agent authentication results.
- Investigate failed transfers.
- Suspend accounts where necessary.
- Review platform-level audit events.

Administrative privileges must be separate from normal customer permissions.

---

# 15. Technical Architecture

## 15.1 Frontend

Recommended stack:

- React.
- TypeScript.
- Vite.
- Tailwind CSS.
- shadcn/ui.
- React Router.
- TanStack Query.
- Recharts or an equivalent charting library.

The frontend should be responsive and optimized for desktop and mobile browsers.

## 15.2 Backend

Recommended stack:

- Python.
- FastAPI.
- Pydantic.
- SQLAlchemy.
- Alembic.

Organize the backend into modules:

- Authentication.
- Customers.
- Accounts.
- Ledger.
- Transactions.
- Beneficiaries.
- Transfers.
- Agent authentication.
- Descript integration.
- Agent authorization.
- Transaction approvals.
- Agent activity.
- Audit logs.
- Administration.

Financial business logic must remain in the backend.

## 15.3 Database

Use PostgreSQL, hosted through Supabase or another PostgreSQL provider.

Nickel must maintain its own database independently of Descript.

Initial database entities:

- users
- customer_profiles
- bank_accounts
- account_owners
- account_balances
- ledger_accounts
- ledger_transactions
- ledger_entries
- transactions
- beneficiaries
- transfers
- transfer_approvals
- agent_connections
- agent_authorization_grants
- agent_activity_logs
- authentication_events
- audit_logs
- platform_settings

Use foreign keys, appropriate indexes, unique constraints and transactional database operations.

## 15.4 Financial Ledger

Nickel must implement a proper double-entry ledger, even though the initial application uses simulated funds.

Every completed financial transfer must create balanced ledger entries.

For example:

A customer transfers ₦10,000 from Account A to Account B.

- Debit Account A: ₦10,000.
- Credit Account B: ₦10,000.

Total debits must equal total credits for every completed ledger transaction.

Balances should be derived from or reconciled against the ledger.

Do not implement the banking system by simply updating a balance field without recording corresponding ledger entries.

All ledger operations must be atomic.

---

# 16. Descript Integration Architecture

Descript should be isolated behind a dedicated integration service.

Recommended module:

`app/integrations/descript/`

Responsibilities:

- Platform credential management.
- Agent authentication requests.
- Authentication verification.
- Agent identity retrieval.
- Authentication result handling.
- Descript error handling.

The integration should use the official Descript SDK or API when available.

If the SDK or backend is not ready, create a mock provider behind the same interface for development.

Mock authentication must be clearly marked and must never be mistaken for actual Descript verification.

Nickel should not duplicate agent key registration, residence management, inbox delivery or cryptographic challenge infrastructure.

---

# 17. Security Requirements

Nickel handles financial data and financial operations. Security must be a core implementation requirement.

1. Use secure customer authentication.
2. Enforce customer account ownership.
3. Enforce authorization on every protected endpoint.
4. Never trust frontend authorization checks alone.
5. Verify agents through Descript.
6. Store platform credentials only on the backend.
7. Never store agent private keys.
8. Enforce customer-approved agent permissions.
9. Require approval for agent-initiated transfers in the MVP.
10. Bind approvals to exact transfer details.
11. Prevent duplicate transfers through idempotency controls.
12. Use database transactions for ledger operations.
13. Validate account balances and transaction limits.
14. Maintain immutable financial ledger records.
15. Protect against replay attacks.
16. Rate-limit sensitive endpoints.
17. Record security-relevant events.
18. Do not expose sensitive customer information unnecessarily.
19. Prevent unauthorized cross-customer access.
20. Fail closed when Descript authentication or verification cannot be completed.

Never store raw passwords, private keys, payment credentials or authentication secrets in logs.

---

# 18. Non-Functional Requirements

## Performance
- Account balances should load quickly.
- Transaction history should support pagination.
- Financial APIs should return structured responses.
- Database queries should be indexed.

## Reliability
- Ledger transactions must be atomic.
- Duplicate requests must not cause duplicate transfers.
- Failed transfers must not leave inconsistent balances.
- Approval requests must expire.
- Authentication failures must fail closed.

## Maintainability
- Separate business logic from API routes.
- Use typed request and response models.
- Maintain database migrations.
- Write automated tests.
- Document APIs using OpenAPI.
- Keep the Descript adapter isolated.

## Observability
- Structured logs.
- Transaction references.
- Request correlation IDs.
- Authentication logs.
- Ledger audit records.
- Error tracking.

---

# 19. MVP Scope

The initial release should prioritize the core banking and agent authentication experience.

## Included

### Customer
- Registration and login.
- Account dashboard.
- Simulated bank accounts.
- Account balances.
- Transaction history.
- Internal transfers.
- Beneficiary management.
- Connected agents.
- Agent permissions.
- Agent activity.
- Transfer approvals.

### AI Agent
- Descript authentication.
- Account discovery.
- Balance retrieval.
- Transaction history retrieval.
- Beneficiary retrieval.
- Transfer preparation.
- Transfer status retrieval.

### Financial System
- Simulated funds.
- Double-entry ledger.
- Internal account transfers.
- Transaction validation.
- Approval workflow.
- Transaction history.
- Audit records.

### Administration
- Customer management.
- Account inspection.
- Transaction monitoring.
- Agent activity monitoring.

## Excluded from MVP

- Real bank integrations.
- Real deposits and withdrawals.
- Real-money transfers.
- Open banking connectivity.
- Card issuance.
- Credit facilities.
- Loans.
- Cryptocurrency.
- Foreign exchange trading.
- Automated autonomous transfers.
- Complex fraud detection.
- Regulatory banking infrastructure.

These can be explored separately if Nickel becomes a real financial product.

---

# 20. Important User Journeys

## Journey A: Customer Opens an Account

1. Customer visits Nickel.
2. Customer creates an account.
3. Customer verifies their email.
4. Nickel creates a simulated bank account.
5. Customer opens the banking dashboard.
6. Customer views their account details and balance.

## Journey B: Customer Makes a Transfer

1. Customer signs in.
2. Customer selects Transfers.
3. Customer selects a source account.
4. Customer selects a beneficiary.
5. Customer enters the amount.
6. Nickel validates the transaction.
7. Customer reviews and confirms.
8. Nickel executes the transfer through the ledger.
9. Nickel updates the transaction history.
10. Customer receives confirmation.

## Journey C: Agent Connects to Nickel

1. A customer has an AI agent registered with Descript.
2. The agent requests access to Nickel.
3. Nickel initiates Descript authentication.
4. Descript authenticates the agent.
5. Nickel identifies the agent through its Descript Agent ID.
6. The customer receives an authorization request.
7. The customer reviews the identity and requested permissions.
8. The customer approves selected permissions.
9. Nickel creates an authorization grant.
10. The agent can access only the permitted resources.

## Journey D: Agent Checks an Account Balance

1. An authenticated agent requests account access.
2. Nickel validates its authorization grant.
3. Nickel checks the `balances:read` permission.
4. Nickel retrieves the permitted account balance.
5. Nickel returns the result to the agent.
6. Nickel records the access event.

## Journey E: Agent Initiates a Transfer

1. An authorized agent requests a transfer.
2. Nickel validates the agent identity.
3. Nickel checks the customer's authorization grant.
4. Nickel validates the source account and beneficiary.
5. Nickel validates the amount and available balance.
6. Nickel creates a pending transfer.
7. Nickel creates a customer approval request.
8. The customer reviews the exact transfer details.
9. The customer approves the transfer.
10. Nickel executes the ledger transaction.
11. Nickel records the transfer.
12. The agent retrieves the transaction status.
13. The customer can inspect the operation in Agent Activity.

## Journey F: Customer Revokes Agent Access

1. Customer opens Connected Agents.
2. Customer selects an agent.
3. Customer reviews permissions.
4. Customer revokes access.
5. Nickel invalidates the authorization grant.
6. Subsequent agent requests are rejected.
7. Nickel records the revocation.

## Journey G: Agent Opens Its Own Account

1. The user asks Nickie to open an agent-owned Nickel account.
2. Nickie identifies itself using its registered Descript Agent ID.
3. Nickel creates a one-time account-opening challenge for that identity.
4. Nickie signs the exact challenge locally with its Descript private key.
5. Nickel verifies the proof through Descript and creates a zero-balance agent account.
6. Nickie reports the account details returned by Nickel.

---

# 21. Acceptance Criteria

Nickel v0.1.0 is complete when:

- Customers can register and sign in.
- Customers can access their simulated bank accounts.
- Account balances and transaction histories are displayed.
- Customers can transfer simulated funds.
- Transfers use a double-entry ledger.
- The ledger remains balanced.
- An agent with a valid Descript identity can authenticate with Nickel.
- A Descript-verified agent can open one account associated with its own identity.
- Agent-owned accounts remain isolated from human customer accounts.
- An unauthenticated agent cannot access protected resources.
- An authenticated but unauthorized agent cannot access customer accounts.
- Customers can grant granular permissions to agents.
- Agents can retrieve balances when authorized.
- Agents can retrieve transaction histories when authorized.
- Agents can prepare transfers when authorized.
- Agent-initiated transfers require customer approval.
- Approved transfers execute exactly once.
- Rejected and expired transfers cannot execute.
- Customers can revoke agent access.
- Agent activity is attributable to Descript identities.
- Customer financial records are isolated.
- API documentation and automated tests are available.

---

# 22. Development Priorities

## Phase 1 — Foundation
- Project structure.
- Database schema.
- Customer authentication.
- Customer profiles.
- Simulated bank account creation.

## Phase 2 — Banking Core
- Account dashboard.
- Transaction history.
- Beneficiaries.
- Internal transfers.
- Double-entry ledger.
- Transaction validation.

## Phase 3 — Descript Integration
- Register Nickel as a platform.
- Configure credentials.
- Integrate authentication.
- Verify agent identities.
- Associate agents with local records.

## Phase 4 — Agent Permissions
- Agent connection requests.
- Customer authorization.
- Granular permission scopes.
- Permission enforcement.
- Revocation.

## Phase 5 — Agent Financial Operations
- Account APIs.
- Balance APIs.
- Transaction APIs.
- Transfer preparation.
- Customer approval workflow.
- Agent activity tracking.

## Phase 6 — Testing and Release
- Unit tests.
- API tests.
- Ledger integrity tests.
- Authorization tests.
- Descript integration tests.
- End-to-end customer journeys.
- End-to-end agent journeys.
- Deployment.
- Documentation.

---

# 23. Product Positioning Within Descript

Nickel is the financial services demonstration application in the Descript ecosystem.

The three core demonstration applications are:

| Application | Domain | Descript use case |
|---|---|---|
| Nickel | Finance | Agent authentication for financial account access and transfers |
| ShopDesk | Commerce | Agent authentication for shopping and purchases |
| DeployDesk | Developer infrastructure | Agent authentication for deployment and infrastructure operations |

Each application maintains its own database, customers, business logic, permissions and dashboard.

The same Descript agent identity can authenticate with all three platforms, while each platform independently determines what that agent is allowed to do.

This demonstrates Descript's central proposition:

**One persistent agent identity. Multiple platforms. Independent authentication and authorization.**

---

# 24. Final Product Definition

Nickel is a digital banking platform that demonstrates how AI agents can securely interact with financial services.

Customers can manage simulated accounts, inspect transactions and transfer funds. They can connect AI agents, grant granular permissions and review agent activity.

AI agents authenticate through Descript before accessing protected resources. Nickel independently enforces customer permissions, transaction approval policies and financial safeguards.

The first release should focus on simulated banking, a proper double-entry ledger, Descript authentication and customer-approved agent transfers.

**Nickel: Banking for the agentic era.**