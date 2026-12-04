# Nickel

Nickel is an independent simulated banking application defined in [PRD.md](./PRD.md). It owns customer authentication, accounts, balances, its double-entry ledger, transfers, approvals, permissions, and audit records. Descript is used for agent identity and authentication; Nickel remains responsible for customer consent and financial authorization.

## Descript integration

Use this repository's Python SDK from the Nickel backend:

```bash
pip install -e ../../sdk
```

The SDK package is `descript-sdk` and imports as `descript`. Keep Nickel's Descript platform credentials on the backend, and place integration code behind a Nickel-owned adapter. Never store or request agent private keys. For local development without live credentials, any mock provider must be clearly isolated and labeled as mock.

Nickel is an independent application and must not share ShopDesk's application database or business logic.
