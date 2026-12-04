# ShopDesk — Product Requirements Document (PRD)

**Product:** ShopDesk  
**Category:** Agent-enabled commerce platform  
**Version:** 0.1.0  
**Status:** Initial Product Specification  
**Ecosystem:** Descript  
**License:** Apache License 2.0  
**Application type:** Independent web application

---

# 1. Product Overview

## 1.1 What is ShopDesk?

ShopDesk is an e-commerce platform designed to demonstrate how AI agents can interact with online stores and perform shopping activities on behalf of customers.

Traditional e-commerce platforms are designed primarily for human users navigating websites, browsing products, adding items to carts and completing purchases.

ShopDesk introduces another type of customer interaction: AI agents.

An AI agent should be able to discover products, inspect product information, manage shopping carts, initiate orders and track purchases through ShopDesk's APIs.

However, these agents must be identifiable, authenticated and authorized before they can interact with customer accounts or perform sensitive operations.

ShopDesk integrates with Descript to authenticate AI agents using their registered Descript identities.

ShopDesk maintains its own customers, stores, products, carts, orders, payments, permissions and transaction records. Descript provides the agent identity and authentication infrastructure.

## 1.2 Elevator Pitch

**Commerce infrastructure where AI agents can discover, shop and transact securely on behalf of people.**

## 1.3 Vision

Build a commerce platform that supports both human-driven and agent-driven shopping experiences.

ShopDesk should demonstrate that AI agents can become legitimate participants in digital commerce without compromising customer control, security or accountability.

## 1.4 Core Proposition

ShopDesk allows:

- Customers to shop through a conventional web interface.
- AI agents to discover and interact with products programmatically.
- Customers to authorize agents to perform specific shopping activities.
- Agents to authenticate through Descript.
- Merchants to manage products, orders and inventory.
- ShopDesk to enforce permissions and maintain accountability for agent activities.

---

# 2. Product Objectives

The primary objective is to build a functional e-commerce application that demonstrates Descript's agent authentication capabilities in a commercial environment.

### Primary objectives

1. Demonstrate how an AI agent obtains a Descript identity and authenticates with an independent platform.
2. Allow authenticated agents to interact with a customer's ShopDesk account.
3. Allow agents to discover products and perform shopping operations through APIs.
4. Establish customer-controlled permissions for agent activities.
5. Demonstrate secure order creation and payment authorization.
6. Maintain a clear audit trail identifying which agent performed each operation.
7. Provide a functional merchant dashboard and customer shopping interface.

### Success criteria

- A customer can create an account and shop normally.
- A merchant can create a store and manage its products.
- An AI agent can discover ShopDesk and authenticate through Descript.
- A customer can authorize an agent to act on their behalf.
- An authorized agent can search products, manage a cart and initiate an order.
- ShopDesk can enforce the agent's granted permissions.
- A purchase cannot be completed without the required customer authorization.
- All agent activities can be traced to the authenticated Descript identity.

---

# 3. Target Users

## 3.1 Customers

People who use ShopDesk to discover products, shop and make purchases.

Customers can:
- Create accounts.
- Browse stores and products.
- Add products to carts.
- Place orders.
- Make payments.
- Track purchases.
- Connect and authorize AI agents.
- Review agent activities.
- Revoke agent permissions.

## 3.2 Merchants

Businesses that use ShopDesk to sell products.

Merchants can:
- Register their businesses.
- Create online stores.
- Manage product catalogs.
- Upload product images.
- Manage inventory.
- Receive and process orders.
- Track sales.
- Manage customers.
- View order and payment history.

## 3.3 AI Agent Developers

Developers building AI agents that interact with ShopDesk.

They can:
- Register their agents with Descript.
- Give agents Descript identities.
- Integrate with ShopDesk's agent APIs.
- Authenticate agents through Descript.
- Build shopping experiences around ShopDesk's API.

## 3.4 AI Agents

AI agents are programmatic users that interact with ShopDesk on behalf of customers.

Agents can:
- Discover available stores.
- Search product catalogs.
- Inspect product information.
- Check product availability.
- Create and update shopping carts.
- Initiate orders.
- Retrieve order information.
- Track purchases.

Their capabilities depend on the permissions granted by the customer and enforced by ShopDesk.

---

# 4. Application Architecture and Boundaries

ShopDesk is an independent application within the Descript ecosystem.

It must not depend on Nickel, DeployDesk or another demonstration application.

Each application maintains its own database, authentication, users, business logic and interface.

## 4.1 Descript's responsibilities

Descript provides:

- Agent registration and identity.
- Agent residence and network information.
- Agent public key registration.
- Agent authentication challenges.
- Agent inbox infrastructure.
- Cryptographic challenge verification.
- Platform registration and credentials.
- Authentication activity and identity verification.

## 4.2 ShopDesk's responsibilities

ShopDesk provides:

- Customer accounts.
- Merchant accounts.
- Store management.
- Product catalogs.
- Inventory.
- Shopping carts.
- Customer-agent authorization.
- Orders.
- Payment processing.
- Order fulfillment.
- Customer support.
- Platform audit logs.

## 4.3 Important architectural principle

Descript answers:

**Who is this agent, and has it successfully authenticated?**

ShopDesk answers:

**What is this agent allowed to do on this customer's behalf?**

Descript does not authorize purchases, approve payment amounts or manage ShopDesk customer accounts.

ShopDesk must implement its own authorization and consent system.

---

# 5. Core Features

## 5.1 Customer Application

The customer application provides the conventional human shopping experience.

### Customer registration and authentication

Customers should be able to:

- Register with email and password.
- Sign in and sign out.
- Verify their email.
- Reset their passwords.
- Manage their profiles.
- Manage delivery addresses.
- View their shopping history.

### Customer dashboard

The dashboard should contain:

- Overview.
- Browse stores.
- Product discovery.
- Shopping cart.
- Orders.
- Payments.
- Connected AI agents.
- Agent permissions.
- Account settings.

### Shopping experience

Customers should be able to:

- Browse stores.
- Search products.
- Filter products by category and price.
- View product details.
- View product images.
- Check availability.
- Add products to their cart.
- Update quantities.
- Remove products.
- Proceed to checkout.
- Select a delivery address.
- Review order totals.
- Authorize payment.
- View order confirmation.

---

## 5.2 Merchant Application

Merchants need a dedicated dashboard to manage their businesses.

### Merchant registration

Merchants should be able to:

- Create a merchant account.
- Register a business.
- Create a store.
- Configure store details.
- Upload a store logo and cover image.
- Configure store contact information.
- Manage store availability.

### Merchant dashboard

The dashboard should contain:

- Overview.
- Store management.
- Products.
- Categories.
- Inventory.
- Orders.
- Customers.
- Payments.
- Sales analytics.
- Settings.

### Product management

Merchants should be able to:

- Create products.
- Edit products.
- Delete or archive products.
- Upload multiple product images.
- Set product names and descriptions.
- Configure product prices.
- Assign categories.
- Set stock quantities.
- Mark products as available or unavailable.
- Configure product variants where supported.

Each product should have a unique identifier.

### Inventory management

ShopDesk should maintain inventory records.

The platform must:
- Track available stock.
- Reduce available inventory when an order is successfully confirmed according to the chosen reservation policy.
- Prevent overselling.
- Restore inventory when an eligible order is cancelled.
- Record inventory adjustments.

### Order management

Merchants should be able to:

- View incoming orders.
- View order details.
- Confirm orders.
- Process orders.
- Mark orders as shipped.
- Mark orders as delivered.
- Cancel eligible orders.
- View customer delivery information.

---

# 6. AI Agent Commerce

This is the most important feature for demonstrating Descript.

ShopDesk must expose a structured API that AI agents can use without requiring them to navigate the human-facing interface.

## 6.1 Agent Discovery

Agents should be able to discover stores and products through ShopDesk's public or appropriately accessible APIs.

Example operations:

- List available stores.
- Search stores.
- Browse categories.
- Search products.
- Retrieve product details.
- Check inventory availability.
- Retrieve pricing information.

Public catalog discovery should not require customer authentication.

Access to private customer information must require authenticated identity and appropriate authorization.

## 6.2 Agent Authentication Through Descript

ShopDesk must integrate with the Descript authentication infrastructure.

An agent must possess a registered Descript identity before it can authenticate as a recognized AI agent.

### Authentication flow

1. An agent requests access to ShopDesk.
2. The agent presents its Descript address or immutable Agent ID.
3. ShopDesk creates an authentication request through Descript.
4. Descript generates a unique, short-lived challenge.
5. Descript delivers the challenge to the agent's programmatic inbox.
6. The agent retrieves the challenge.
7. The agent signs the challenge using its registered private key.
8. The agent returns the signed proof to ShopDesk.
9. ShopDesk submits the proof to Descript using its platform credentials.
10. Descript verifies the agent's signature, identity, challenge expiry, audience and one-time-use status.
11. Descript returns the authentication result.
12. ShopDesk associates the authenticated Descript Agent ID with the relevant local agent record and continues the authorization process.

ShopDesk must not receive or store an agent's private signing key.

### Authentication requirements

- Authentication challenges must be unpredictable.
- Challenges must expire.
- Challenges must be bound to ShopDesk as the intended audience.
- Challenges must only be usable once.
- Revoked or suspended agent identities must be rejected.
- Authentication results must be associated with the correct Descript Agent ID.
- Platform credentials must remain on the backend.

---

# 7. Customer-Agent Authorization

Authentication alone does not give an agent access to a customer's ShopDesk account.

ShopDesk must implement a customer-controlled authorization mechanism.

## 7.1 Connecting an Agent

A customer should be able to connect an AI agent to their ShopDesk account.

The process:

1. The agent requests permission to access a customer's ShopDesk account.
2. ShopDesk authenticates the agent through Descript.
3. ShopDesk presents an authorization request to the customer.
4. The customer reviews the agent's identity and requested permissions.
5. The customer approves or rejects the request.
6. ShopDesk creates a local authorization grant if approved.
7. The agent receives access according to the granted permissions.

The authorization grant must reference the immutable Descript Agent ID.

## 7.2 Permission Scopes

ShopDesk should support granular permissions.

Initial scopes:

| Scope | Permission |
|---|---|
| `catalog:read` | Browse products and stores |
| `cart:read` | View the customer's cart |
| `cart:write` | Add, update and remove cart items |
| `orders:read` | View customer orders |
| `orders:create` | Initiate new orders |
| `orders:cancel` | Request cancellation of eligible orders |
| `profile:read` | Access permitted customer profile information |
| `address:read` | Access approved delivery addresses |
| `checkout:initiate` | Prepare checkout sessions |

Payment authorization should be separate from agent authentication and general shopping permissions.

### Permission rules

- Customers must explicitly approve permissions.
- Agents must only access granted scopes.
- Customers can revoke permissions at any time.
- Revocation must take effect immediately for subsequent requests.
- Expired grants must not be accepted.
- Agents must not be able to expand their own permissions.
- ShopDesk must log permission changes.

---

# 8. Shopping Cart and Order Management for Agents

## 8.1 Agent Shopping Cart

Authenticated and authorized agents should be able to manage customer shopping carts.

Supported operations:

- Retrieve the customer's active cart.
- Add a product.
- Update product quantity.
- Remove products.
- Retrieve cart totals.
- Check product availability.
- Validate product prices.

ShopDesk must perform server-side validation for all cart operations.

An agent must not be able to submit arbitrary prices or override inventory quantities.

## 8.2 Order Creation

Agents should be able to initiate orders.

Order creation should include:

- Customer ID.
- Agent ID.
- Store ID.
- Product IDs.
- Product quantities.
- Validated prices.
- Delivery address.
- Shipping information.
- Order subtotal.
- Applicable delivery charges.
- Taxes where applicable.
- Total amount.
- Order status.

ShopDesk must calculate the final order amount on its backend.

The agent must never be trusted to supply the final payable amount.

## 8.3 Order Approval

Order creation and purchase approval are separate operations.

For the initial version:

1. The agent prepares an order.
2. ShopDesk validates products, inventory and pricing.
3. ShopDesk creates a pending checkout.
4. The customer reviews the order.
5. The customer explicitly approves payment.
6. ShopDesk processes the payment.
7. ShopDesk confirms the order after successful payment verification.

Customers should be able to inspect exactly what they are purchasing before approval.

An agent cannot approve its own payment authorization.

Future versions may support customer-configured spending limits and automatic purchase policies.

---

# 9. Payment System

ShopDesk should support a payment abstraction that allows payment providers to be integrated independently.

### Initial implementation

Use a simulated payment provider or payment sandbox for the first release.

The initial application should demonstrate:

- Checkout creation.
- Payment initiation.
- Payment success.
- Payment failure.
- Payment verification.
- Order confirmation.
- Payment history.

### Payment requirements

- Never store raw card information.
- Never trust a payment success message from the browser.
- Verify payment results on the backend using the payment provider.
- Use signed webhooks where supported.
- Handle duplicate webhook deliveries safely.
- Maintain payment references.
- Ensure order confirmation is idempotent.
- Never allow an agent to bypass customer payment approval.

Real payment integrations can be added later.

---

# 10. Agent Activity and Accountability

Every operation performed by an AI agent should be traceable.

ShopDesk must record:

- Descript Agent ID.
- Descript agent address.
- Local customer ID.
- Authorization grant ID.
- Requested operation.
- Resource affected.
- Timestamp.
- Operation result.
- Request ID.
- Relevant authentication reference.
- Whether customer approval was required and obtained.

### Customer activity interface

Customers should have an Agent Activity section showing:

- Connected agents.
- Agent identity information.
- Permissions granted.
- Last activity.
- Shopping operations.
- Orders initiated by agents.
- Failed requests.
- Permission changes.

Customers should be able to disconnect an agent and revoke its authorization.

### Merchant visibility

Merchants should be able to identify orders initiated through agent-assisted shopping.

The merchant order record should distinguish:

- Human-initiated order.
- Agent-initiated order.

Where applicable, the order should include the relevant agent identity for accountability, without unnecessarily exposing private customer information.

---

# 11. API Requirements

ShopDesk must provide a documented API for agent interactions.

The API should be versioned.

Initial version:

`/api/v1/`

## 11.1 Public Store and Catalog APIs

Example endpoints:

| Method | Endpoint | Description |
|---|---|---|
| GET | `/api/v1/stores` | List stores |
| GET | `/api/v1/stores/{store_id}` | Retrieve store |
| GET | `/api/v1/products` | Search products |
| GET | `/api/v1/products/{product_id}` | Retrieve product |
| GET | `/api/v1/categories` | List categories |
| GET | `/api/v1/products/{product_id}/availability` | Check availability |

## 11.2 Agent Authentication APIs

| Method | Endpoint | Description |
|---|---|---|
| POST | `/api/v1/agents/authenticate` | Start agent authentication |
| GET | `/api/v1/agents/me` | Retrieve authenticated agent context |
| GET | `/api/v1/agents/me/permissions` | Retrieve granted scopes |

Authentication must use the backend integration with Descript.

ShopDesk must not implement a competing agent identity system.

## 11.3 Agent Cart APIs

| Method | Endpoint | Description |
|---|---|---|
| GET | `/api/v1/agent/cart` | Retrieve active cart |
| POST | `/api/v1/agent/cart/items` | Add cart item |
| PATCH | `/api/v1/agent/cart/items/{item_id}` | Update quantity |
| DELETE | `/api/v1/agent/cart/items/{item_id}` | Remove item |

## 11.4 Agent Order APIs

| Method | Endpoint | Description |
|---|---|---|
| POST | `/api/v1/agent/orders` | Create pending order |
| GET | `/api/v1/agent/orders` | List accessible orders |
| GET | `/api/v1/agent/orders/{order_id}` | Retrieve order |
| POST | `/api/v1/agent/orders/{order_id}/cancel` | Request cancellation |
| POST | `/api/v1/agent/orders/{order_id}/checkout` | Initiate checkout |

## 11.5 Customer Authorization APIs

| Method | Endpoint | Description |
|---|---|---|
| GET | `/api/v1/customer/agents` | List connected agents |
| POST | `/api/v1/customer/agent-grants` | Create authorization grant |
| GET | `/api/v1/customer/agent-grants` | List grants |
| DELETE | `/api/v1/customer/agent-grants/{grant_id}` | Revoke grant |
| GET | `/api/v1/customer/agent-activity` | Retrieve agent activity |

These are illustrative API contracts. Final request and response schemas should be defined during implementation.

---

# 12. Application Interfaces

ShopDesk should have three major interfaces.

## 12.1 Public Storefront

The public storefront should provide:

- Homepage.
- Store discovery.
- Product discovery.
- Product details.
- Search.
- Categories.
- Cart.
- Checkout.
- Customer authentication.

The storefront should communicate that ShopDesk supports both traditional shopping and AI-assisted commerce.

## 12.2 Customer Dashboard

The customer dashboard should provide:

- Overview.
- Orders.
- Shopping cart.
- Payment history.
- Delivery addresses.
- Connected agents.
- Agent permissions.
- Agent activity.
- Profile settings.

The Connected Agents section is especially important because it demonstrates how humans maintain control over AI agents.

## 12.3 Merchant Dashboard

The merchant dashboard should provide:

- Business overview.
- Store configuration.
- Product management.
- Inventory.
- Categories.
- Orders.
- Customers.
- Sales analytics.
- Payment records.
- Settings.

The interface should be modern, clean and suitable for a commercial e-commerce application.

---

# 13. Technical Architecture

## 13.1 Frontend

Recommended stack:

- React.
- TypeScript.
- Vite.
- Tailwind CSS.
- shadcn/ui.
- React Router.
- TanStack Query.
- A suitable charting library for analytics.

The frontend should be responsive and support desktop and mobile browsers.

## 13.2 Backend

Recommended stack:

- Python.
- FastAPI.
- Pydantic.
- SQLAlchemy.
- Alembic.

The backend should contain separate modules for:

- Authentication.
- Customers.
- Merchants.
- Stores.
- Products.
- Inventory.
- Shopping carts.
- Customer-agent grants.
- Descript integration.
- Orders.
- Checkout.
- Payments.
- Activity logs.

## 13.3 Database

Use PostgreSQL, hosted through Supabase or another PostgreSQL provider.

ShopDesk must own its database independently of Descript.

Initial database entities:

- users
- customer_profiles
- merchant_profiles
- stores
- store_members
- categories
- products
- product_images
- product_variants
- inventory
- inventory_movements
- carts
- cart_items
- agent_connections
- agent_authorization_grants
- orders
- order_items
- checkout_sessions
- payments
- payment_events
- shipments
- agent_activity_logs
- audit_logs

Use appropriate foreign keys, unique constraints and indexes.

## 13.4 Descript Integration

ShopDesk should integrate with Descript using the official Descript SDK or documented API.

Integration requirements:

- Register ShopDesk as a platform in Descript.
- Configure platform credentials.
- Store credentials securely on the backend.
- Authenticate agents through Descript.
- Verify authentication results.
- Associate authenticated agents with local ShopDesk records.
- Preserve Descript Agent IDs as external immutable identity references.
- Log authentication and verification events.

Do not duplicate Descript's identity registration, key management or challenge infrastructure inside ShopDesk.

If the Descript SDK or backend is not yet available, implement a clearly isolated integration adapter and a mock authentication provider for development. Do not represent mock authentication as real Descript verification.

---

# 14. Security Requirements

Security is fundamental because ShopDesk supports financial and customer operations.

Requirements:

1. Use secure customer authentication.
2. Enforce authorization on every protected backend endpoint.
3. Never trust frontend permission checks alone.
4. Keep platform credentials server-side.
5. Never store agent private signing keys.
6. Verify agent authentication through Descript.
7. Enforce customer-agent permission scopes.
8. Validate product prices and inventory server-side.
9. Require customer approval for purchases in the MVP.
10. Use idempotency keys for order and payment operations.
11. Protect against replay attacks.
12. Rate-limit sensitive endpoints.
13. Log security-relevant events.
14. Prevent one customer from accessing another customer's information.
15. Prevent merchants from accessing unrelated stores.
16. Revoke agent grants immediately when requested.
17. Avoid logging passwords, private keys, payment credentials or other secrets.

Use secure session management and HTTPS in production.

---

# 15. Non-Functional Requirements

### Performance

- Product discovery should be responsive.
- API responses should be paginated where appropriate.
- Product images should be optimized.
- Database queries should be indexed appropriately.

### Reliability

- Order creation must be transactional.
- Inventory updates must prevent overselling.
- Payment webhooks must be idempotent.
- Failed payments must not result in confirmed paid orders.
- Agent authentication failures must fail closed.

### Maintainability

- Separate business logic from API routes.
- Keep Descript integration isolated behind a service or adapter.
- Use typed request and response models.
- Provide database migrations.
- Maintain automated tests.
- Document the API with OpenAPI.

### Observability

- Structured application logs.
- Authentication event logs.
- Payment event logs.
- Error tracking.
- Request correlation IDs.

---

# 16. MVP Scope

The first release should focus on demonstrating the core commerce and agent authentication experience.

## Included in MVP

**Customer**
- Registration and login.
- Product browsing.
- Shopping cart.
- Checkout.
- Order history.
- Connected agents.
- Agent permission management.
- Agent activity.

**Merchant**
- Registration.
- Store creation.
- Product management.
- Inventory management.
- Order management.

**AI Agent**
- Descript authentication.
- Product discovery.
- Product details and availability.
- Cart operations.
- Order initiation.
- Order status retrieval.

**Descript**
- Platform integration.
- Agent authentication.
- Agent identity verification.
- Authentication activity.

**Payments**
- Simulated payment or provider sandbox.
- Payment verification flow.
- Order confirmation.

## Excluded from MVP

- Multiple payment providers.
- International shipping integrations.
- Complex logistics management.
- Automated refunds.
- Subscriptions.
- Loyalty programs.
- Multi-vendor marketplace settlement.
- AI-powered product recommendations.
- Autonomous spending without customer approval.
- Agent-to-agent commerce.
- Cryptocurrency payments.
- Advanced merchant analytics.

These features can be considered after the core product works.

---

# 17. Important User Journeys

## Journey A: Human Shopping

1. Customer visits ShopDesk.
2. Customer registers or signs in.
3. Customer browses stores.
4. Customer searches for a product.
5. Customer adds the product to their cart.
6. Customer proceeds to checkout.
7. Customer confirms delivery information.
8. Customer approves payment.
9. ShopDesk verifies payment.
10. ShopDesk creates a confirmed order.
11. Customer receives an order confirmation.

## Journey B: Agent-Assisted Shopping

1. A customer has an AI agent with a registered Descript identity.
2. The agent discovers ShopDesk's API.
3. The agent requests access to the customer's ShopDesk account.
4. ShopDesk authenticates the agent through Descript.
5. The customer reviews the agent's identity.
6. The customer grants specific permissions.
7. The agent searches available products.
8. The agent checks product prices and availability.
9. The agent adds selected products to the customer's cart.
10. The agent prepares an order.
11. ShopDesk validates the order.
12. The customer reviews and approves checkout.
13. ShopDesk processes payment.
14. ShopDesk confirms the order.
15. The transaction is recorded against the customer and authenticated agent.

## Journey C: Agent Permission Revocation

1. Customer opens Connected Agents.
2. Customer selects an agent.
3. Customer reviews its permissions and recent activities.
4. Customer revokes access.
5. ShopDesk invalidates the local authorization grant.
6. Subsequent requests from that agent are rejected.
7. ShopDesk records the revocation event.

## Journey D: Merchant Receives Agent-Initiated Order

1. A customer-authorized agent creates a pending order.
2. The customer approves and pays.
3. ShopDesk confirms the order.
4. The merchant sees the order in the merchant dashboard.
5. The order indicates that it was initiated through an AI agent.
6. The merchant processes the order normally.

---

# 18. Acceptance Criteria

ShopDesk v0.1.0 is considered functionally complete when:

- A customer can register and shop.
- A merchant can register and create a store.
- Merchants can create and manage products.
- Product inventory is maintained correctly.
- Customers can complete a checkout using the payment sandbox or simulated provider.
- An agent with a valid Descript identity can authenticate with ShopDesk.
- An unauthenticated agent cannot access protected customer resources.
- An authenticated but unauthorized agent cannot access customer resources.
- A customer can grant an agent specific permissions.
- An agent can only perform operations within those permissions.
- An agent can search products and manage an authorized cart.
- An agent can initiate an order.
- Customer approval is required before payment.
- ShopDesk records the agent identity associated with agent-initiated operations.
- Customers can revoke agent permissions.
- Revoked agents cannot continue using the revoked authorization.
- Merchant and customer data are isolated correctly.
- API documentation and automated tests are available.

---

# 19. Product Positioning Within Descript

ShopDesk is one of the independent applications demonstrating Descript's use.

The three core demonstration applications are:

| Application | Domain | Descript use case |
|---|---|---|
| ShopDesk | Commerce | Agent authentication for shopping and purchases |
| Nickel | Finance | Agent authentication for banking operations |
| DeployDesk | Developer infrastructure | Agent authentication for deployment and infrastructure operations |

Each application independently integrates with Descript.

An agent should be able to use the same Descript identity across these applications, while each application independently controls its users, permissions, data and operations.

This demonstrates the central proposition of Descript:

**One persistent agent identity. Multiple platforms. Independent authentication and authorization.**

---

# 20. Development Priorities

Recommended implementation order:

**Phase 1 — Platform foundation**
- Project structure.
- Database schema.
- Customer authentication.
- Merchant authentication.
- Store creation.
- Product catalog.

**Phase 2 — Commerce**
- Product discovery.
- Shopping carts.
- Inventory management.
- Orders.
- Checkout.
- Payment sandbox.

**Phase 3 — Descript integration**
- Platform registration.
- Descript credentials.
- Agent authentication.
- Agent identity association.
- Authentication event logging.

**Phase 4 — Agent permissions**
- Customer-agent connection.
- Permission grants.
- Permission enforcement.
- Permission revocation.
- Agent activity dashboard.

**Phase 5 — Agent commerce**
- Agent catalog APIs.
- Cart APIs.
- Order APIs.
- Checkout initiation.
- End-to-end agent shopping demonstration.

**Phase 6 — Testing and release**
- Security tests.
- API tests.
- Integration tests.
- End-to-end customer shopping tests.
- End-to-end agent shopping tests.
- Deployment.
- Documentation.

---

# 21. Final Product Definition

ShopDesk is an independent e-commerce platform where humans and AI agents can participate in digital commerce.

Humans can browse and purchase products through a conventional storefront. AI agents can interact with the platform programmatically, provided they authenticate through Descript and receive the necessary permissions from customers.

Merchants manage their stores, inventory and orders through ShopDesk.

Descript supplies the agent identity and authentication infrastructure. ShopDesk retains responsibility for commerce, customer consent, authorization and transactions.

The initial product should prioritize a complete and demonstrable shopping experience over an unnecessarily broad marketplace feature set.

**ShopDesk: Commerce for humans and AI agents.**