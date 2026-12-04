---
inclusion: always
---

# Product boundaries

This repository contains three related but independently operated products:

- **Descript** provides agent identity and signed challenge authentication. It proves control of an agent identity; it does not grant application permissions.
- **Nickel** is a simulated bank for humans and agents. It owns customer accounts, the ledger, transfer approval, and consent-based permissions.
- **Nickie** is a separate financial agent built with Strands and Gemini. It uses its own Descript identity and calls Nickel through Nickel's API.

Keep the applications, backend processes, configuration, databases/schemas, and frontend deployments separate. The local Descript SDK is a shared integration library, not a shared application backend.

Human customer authentication and an agent's Descript identity are distinct. Nickie's own Nickel account is not a human customer's account. Access to a customer's account requires that customer's active, scoped Nickel grant. Nickie may prepare a transfer but must never approve or execute it.

Nickel is simulated. Never claim real-money functionality, invent banking terms or rewards, use real customer data for tests, or expose secrets in frontend code. Ask the user when a product decision or requested reward/prize has no defined eligibility, value, or behavior.
