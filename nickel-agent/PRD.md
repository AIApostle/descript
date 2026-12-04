# Nickie Product Requirements Document

**Product:** Nickie
**Category:** Independent financial AI agent
**Version:** 0.1.0
**Application type:** Independent web application
**Agent identity:** Descript
**Orchestration:** Strands Agents SDK
**Model provider:** Google Gemini

## 1. Product definition

Nickie is an independent AI financial agent. It has its own chat application, server-side agent runtime, conversation state, Descript identity, and model configuration. Nickel is the bank Nickie uses for simulated financial accounts and services. Nickel is not Nickie's parent application.

Nickie can hold its own simulated bank account, identified by its immutable Descript Agent ID. This is separate from accessing a human customer's account, which always requires a customer-created Nickel grant.

## 2. Users and primary journey

The primary user asks Nickie for financial help through a conversational interface. Nickie uses Gemini through Strands to understand the request and call only registered financial tools.

### Agent-owned account journey

1. The user asks Nickie to open its own Nickel account.
2. Strands selects the account-opening tool.
3. Nickie identifies itself with its registered Descript Agent ID.
4. Nickie requests a one-time challenge from Nickel and signs the exact challenge locally.
5. Nickel verifies the proof through Descript and opens or returns the account associated with that identity.
6. Nickie reports the actual account result from Nickel.

### Customer account journey

1. A customer grants Nickie's Descript Agent ID specific access in Nickel.
2. Nickie authenticates through Descript for the selected customer grant.
3. Nickie uses only the Nickel tools allowed by that grant.
4. Any prepared transfer remains pending until the customer approves it in Nickel.

## 3. Product requirements

- Provide a dedicated chat interface with separate conversations, saved locally in the browser.
- Keep the chat workspace simple, with registered apps and past conversations grouped in the sidebar.
- Show Nickel as the registered banking app and let users connect or disconnect it from the app list.
- Offer a model selector populated from Google's live Gemini Models API response for the configured backend key.
- List Gemini models available to that key that support `generateContent`; do not hardcode a static catalog.
- Run all Gemini requests and Strands orchestration on Nickie's backend.
- Keep Google and Descript credentials out of the frontend and model context.
- Persist Strands conversation state by chat thread and authenticated Nickel session, without sharing state across customers.
- Give Strands an account-opening tool that performs the Descript challenge and Nickel verification flow.
- Permit customer financial tools only when Nickie has a valid Nickel agent session.
- Never let Nickie execute or approve its own prepared transfer.
- Show clear loading, empty, configuration, and error states.

## 4. Security and account rules

- Nickel verifies Descript proofs server-side and binds account ownership to the verified Agent ID.
- A Descript ID alone is not proof; opening an account requires a fresh, single-use challenge.
- An agent-owned account starts at zero balance and is not a human customer account.
- One verified Descript Agent ID can own at most one agent account in Nickel.
- Opening an account is idempotent and returns the existing account on repeat requests.
- Human customer data remains inaccessible without a customer grant and authorized agent session.
- Transfers prepared by Nickie require customer approval through Nickel.

## 5. Acceptance criteria

- A user can start a new conversation and return to saved local conversations.
- The sidebar shows Nickel under registered apps and provides access to past conversations.
- Available Gemini models load from Google's API and can be selected in the chat.
- The selected model is passed to Strands for each conversation turn.
- A user can ask Nickie to open an agent-owned Nickel account and see the account returned by Nickel.
- Repeating the request does not create a second account.
- Account opening fails when Descript identity proof or Nickel platform verification fails.
- Customer account tools remain unavailable until a valid Nickel agent session exists.
- The UI clearly communicates when Google, Descript, or Nickel configuration is missing.
