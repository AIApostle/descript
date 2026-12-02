# Descript Python SDK Architecture (`descript-sdk`)

## 1. Design Goals

`descript-sdk` (`import descript`) provides a single, unified Python SDK for **both integration roles**:

1. **Agent-side / Controller Integration**
   - Hold and manage Ed25519 signing keys locally (`KeyPair`, `Signer`, `CallbackSigner`).
   - Retrieve platform-bound authentication requests and Inbox messages (`client.inbox`).
   - Validate challenge expiration, target agent, platform, and audience before signing (`sign_challenge`).
   - Never transmit private keys to Descript or platforms.
2. **Platform-side / Relying Party Integration**
   - Register a platform and manage its server-side credentials (`client.platforms`).
   - Initiate short-lived, platform-bound challenges (`client.authentication.create_request`).
   - Submit signed proofs to Descript for verification (`client.authentication.verify`).
   - Verify HTTP agent requests (`DescriptSecurity`, `DescriptAgentAuth`) and OTP / `dat_` session tokens.
   - Maintain strict separation between **authentication** (verified by Descript) and **authorization / sessions** (owned by the platform).

Both synchronous (`Descript`) and asynchronous (`AsyncDescript`) clients mirror identical resource topologies and typed Pydantic v2 models.

---

## 2. Package Structure

```text
src/descript/
├── __init__.py               # Curated public exports
├── py.typed                  # PEP 561 type marker
├── config.py                 # DescriptConfig, environment validation, URL resolution
├── exceptions.py             # DescriptError hierarchy & secret redaction helpers
├── client.py                 # Descript & AsyncDescript entrypoints (+ legacy aliases)
├── cli.py                    # `descript` CLI (`health`, `keygen`, `lookup`, `verify-bytecript`)
├── transport/
│   └── http.py               # HTTPX SyncTransport / AsyncTransport (pooling, timeouts, retries, request IDs)
├── crypto/
│   ├── keys.py               # KeyPair, generate_keypair(), PEM/base64/env/file loading
│   ├── signing.py            # Signer protocol, LocalKeyPairSigner, CallbackSigner
│   └── verification.py       # Offline Ed25519 & Bytecript signature verification
├── models/
│   ├── agent.py              # Agent, Bytecript, AuditEvent
│   ├── auth.py               # User, AuthSession
│   ├── authentication.py     # Challenge, AuthenticationProof, VerificationResult, OTP models
│   ├── credentials.py        # Credential, ApiKey, PlatformCredential
│   ├── inbox.py              # InboxMessage, PendingAuthRequest
│   ├── network.py            # ByteNetwork, HealthStatus, Netprint
│   ├── platform.py           # Platform
│   └── residence.py          # normalize_residence(), format_agent_address(), ResidenceAvailability
├── authentication/
│   ├── challenge.py          # Validation & canonical domain-separated payload formatting
│   ├── proof.py              # sign_challenge() returning typed AuthenticationProof
│   ├── verification.py       # Pre-submit validation & local signature checks
│   └── client.py             # SyncAuthenticationResource & AsyncAuthenticationResource
├── inbox/
│   ├── models.py             # Re-exports InboxMessage, PendingAuthRequest
│   └── client.py             # SyncInboxResource & AsyncInboxResource
├── agents.py                 # SyncAgentsResource & AsyncAgentsResource (enforces immutable residence/network)
├── auth.py                   # SyncAuthResource & AsyncAuthResource
├── credentials.py            # SyncCredentialsResource & AsyncCredentialsResource
├── netprints.py              # SyncNetprintsResource & AsyncNetprintsResource
├── networks.py               # SyncNetworksResource & AsyncNetworksResource
├── platforms.py              # SyncPlatformsResource & AsyncPlatformsResource
├── security.py               # DescriptSecurity HTTP endpoint guard
├── agent_auth.py             # DescriptAgentAuth (httpx.Auth 401 handler)
└── a2a.py                    # DescriptA2A mutual peer handshake
```

---

## 3. Credential Separation

1. **Developer API Key (`api_key`, `dsc_live_...`):** Authenticates developer control-plane calls (`agents`, `credentials`, `api_keys`, `platforms`).
2. **Platform Credentials (`platform_id`, `platform_client_id`, `platform_client_secret`):** Identifies a relying platform backend on server-to-server challenge/verify requests. Never used in browser frontends or shared with agents.
3. **Agent Identity Keypair (`KeyPair` / `Signer`, Ed25519):** Held exclusively by the agent runtime or its controller. Signs challenges and messages; only public keys are sent to Descript.

---

## 4. Transport Reliability & Security Guarantees

- **Explicit Environments:** Defaults to `production` (`https://descript-ffch.onrender.com`). `DescriptConfig` raises `ValidationError` if `environment="production"` is paired with `localhost` or plain `http://`.
- **Idempotent-Only Retries:** Transient `429`/`502`/`503`/`504`/network errors retry only on `GET`/`HEAD`/`OPTIONS` or calls carrying an explicit `Idempotency-Key`. Un-keyed `POST`/`PATCH`/`DELETE` operations fail immediately without duplicating side effects.
- **Secret Redaction:** Exception details, `DescriptConfig.__repr__`, and `KeyPair.__repr__` mask secrets, tokens, and private keys.
- **Pre-Signing Challenge Guards:** `sign_challenge()` rejects expired challenges, wrong agent IDs, malformed structures, and audience mismatches *before* touching the private key.
- **Platform-Bound v2.1 Requests:** The platform credential scopes request creation and verification. The Inbox exposes validated platform and audience context to the agent runtime.
