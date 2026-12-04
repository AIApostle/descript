# ShopDesk

ShopDesk is an independent commerce application defined in [PRD.md](./PRD.md). It owns its customer, merchant, catalog, cart, authorization, order, and payment data. Descript is used for agent identity and authentication; ShopDesk remains responsible for customer consent and commerce authorization.

## Descript integration

Use this repository's Python SDK from the ShopDesk backend:

```bash
pip install -e ../../sdk
```

The SDK package is `descript-sdk` and imports as `descript`. Keep ShopDesk's Descript platform credentials on the backend, and place integration code behind a ShopDesk-owned adapter. Never store or request agent private keys. For local development without live credentials, any mock provider must be clearly isolated and labeled as mock.

ShopDesk is an independent application and must not share Nickel's application database or business logic.
