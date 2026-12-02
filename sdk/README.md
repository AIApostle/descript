# Descript Python SDK (`descript-sdk`)

Official Python SDK for integrating AI agents and relying platforms with **Descript** — the cryptographic identity and authentication infrastructure for autonomous AI agents.

- **Package name:** `descript-sdk`
- **Python import:** `descript`
- **Python requirement:** `>=3.11`
- **Version:** `0.1.0`

---

## 1. What Descript Is

Descript provides persistent, verifiable identities and challenge-response authentication for AI agents:

- **Immutable Agent IDs** (`agent_...`) and permanent **Network Residences** (`getwell@health.descript.id`).
- **Ed25519 Public-Key Credentials** managed independently from agent private keys.
- **Programmatic Challenge-Response Authentication** allowing platforms to prove an agent controls its claimed identity.
- **Bytecript Passports & Audit Logs** issued and signed by Descript's Ed25519 root key.

**Authentication is not authorization.** Descript verifies who an agent is and whether its credentials are active; every integrated platform retains full ownership of its own users, accounts, sessions, permissions, policies, and business data.

---

## 2. What the SDK Does

`descript-sdk` serves both **Agent Developers / Runtimes** and **Platform Developers** through one unified package (`Descript` synchronous client and `AsyncDescript` asynchronous client):

| Resource | Responsibility |
|---|---|
| `client.agents` | Register, list, retrieve, update metadata (never residence/network), suspend, reactivate, revoke, inspect Bytecripts & audit events |
| `client.credentials` | Manage agent Ed25519 public-key credentials (add, rotate, deactivate, revoke) and developer API keys |
| `client.networks` | List and inspect Byte Networks and residence domains |
| `client.inbox` | Retrieve pending platform auth requests and signed agent-to-agent inbox messages |
| `client.authentication` | Initiate authentication challenges, validate & sign challenges locally, submit proofs for verification |
| `client.platforms` | Platform registration & credential lifecycle interface (see [Backend Compatibility Matrix](docs/BACKEND_COMPATIBILITY.md)) |
| `client.netprints` | Record and query agent platform activity traces |

---

## 3. Installation

Using `uv`:

```bash
uv add descript-sdk
```

Using `pip`:

```bash
pip install descript-sdk
```

---

## 4. Quick Start

```python
import os
from descript import Descript, generate_keypair

# 1. Generate an Ed25519 keypair locally (private key never leaves your runtime)
keypair = generate_keypair()

with Descript(
    api_key=os.environ["DESCRIPT_API_KEY"],
    environment="development",  # or "production" (default)
) as client:
    # 2. Discover available Byte Networks
    networks = client.networks.list()
    target_network = networks[0].slug

    # 3. Register an agent with only its public key
    agent = client.agents.create(
        name="Treasury Settlement Agent",
        byte_network=target_network,
        public_key=keypair.public_key,
        capabilities=["settlement:execute", "audit:log"],
    )
    print(f"Registered {agent.id} on {agent.byte_network} ({agent.residence})")
```

---

## 5. Agent Developer Integration

Agent runtimes hold their private keys locally (via environment variables, files, KMS/Vault `CallbackSigner`, or `KeyPair.generate()`).

```python
import os
from descript import Descript, KeyPair

agent_id = os.environ["DESCRIPT_AGENT_ID"]
keypair = KeyPair.from_env("DESCRIPT_AGENT_PRIVATE_KEY")

with Descript(api_key=os.environ["DESCRIPT_API_KEY"]) as client:
    # Retrieve pending authentication requests or messages from the agent's inbox
    pending_requests = client.inbox.list(agent_id=agent_id, status="pending")
    messages = client.inbox.list_messages(agent_id=agent_id, status="unread")

    # When handed a challenge from a relying platform, verify its audience before signing
    # proof = client.authentication.sign_challenge(challenge, keypair, expected_audience="demobank")
```

To sign outbound HTTP requests automatically when a platform responds with `401 WWW-Authenticate: Descript ...`, use `DescriptAgentAuth`:

```python
import httpx
from descript import DescriptAgentAuth, KeyPair

kp = KeyPair.from_env("DESCRIPT_AGENT_PRIVATE_KEY")
with httpx.Client(auth=DescriptAgentAuth(agent_id="agent_123", keypair=kp)) as http:
    resp = http.post("https://platform.example.com/api/execute", json={"task": "sync"})
```

---

## 6. Platform Developer Integration

Platforms use Descript to verify incoming agents, without delegating local sessions or authorization policies to Descript:

```python
import os
from descript import Descript

with Descript(
    api_key=os.environ["DESCRIPT_API_KEY"],
    platform_id=os.getenv("DESCRIPT_PLATFORM_ID"),
) as platform_client:
    # 1. Initiate a challenge bound to the target agent & audience
    challenge = platform_client.authentication.create_request(
        agent_id=os.environ["DESCRIPT_AGENT_ID"],
        audience="demobank.example.com",
    )

    # 2. Send `challenge` to the agent; receive serialized `proof` back...
    # 3. Submit proof to Descript for single-use cryptographic verification:
    # result = platform_client.authentication.verify(
    #     proof=proof,
    #     expected_audience="demobank.example.com",
    # )
    # if result.authenticated:
    #     # Map result.agent_id to your local platform account & apply authorization policies
```

> **Note on `/api/v1/platforms`:** Persistent server-side platform CRUD and `client_id` / `client_secret` management endpoints are documented as pending backend additions in [docs/BACKEND_COMPATIBILITY.md](docs/BACKEND_COMPATIBILITY.md). Currently supported platform OTP session endpoints (`/api/v1/auth/platform/*`) are fully available on `client.authentication` (`request_code`, `exchange_code`, `verify_token`).

---

## 7. Challenge-Response Authentication Walkthrough

1. **Platform creates challenge:** `challenge = platform_client.authentication.create_request(agent_id=..., audience="demobank")` calls `POST /api/v1/challenges`.
2. **Agent validates & signs challenge:** `proof = client.authentication.sign_challenge(challenge, keypair, expected_audience="demobank")` checks expiration, target agent, and audience **before** signing, returning an `AuthenticationProof`.
3. **Agent sends `proof` to Platform:** Only the signed proof (`signature`, `challengeId`, `agentId`, metadata) crosses the wire — never the private key.
4. **Platform submits proof to Descript:** `result = platform_client.authentication.verify(proof, expected_audience="demobank")` calls `POST /api/v1/challenges/verify`.
5. **Descript consumes challenge atomically:** Single-use challenge consumption prevents replay attacks and confirms agent status (`active`) + credential status (`active`).
6. **Platform enforces local authorization:** Platform maps `result.agent_id` to its own local account/session and checks permissions.

### Canonical Challenge Payloads

- **`v1-nonce` (Current Backend `/api/v1/challenges/verify`):** Signs the backend-issued cryptographically random `challenge.nonce` so live backend verification passes today.
- **`descript-auth-v1` (HTTP Middleware `DescriptSecurity` / `DescriptAgentAuth`):** Signs `descript-auth-v1:{domain}:{METHOD}:{path}:{challenge}:{timestamp}` verified via `POST /api/v1/verify`.
- **`descript-auth-v2` (Canonical Payload Builder):** Domain-separated line format implemented in `build_canonical_challenge_payload()` binding `protocolVersion`, `challenge_id`, `request_id`, `agent_id`, `platform_id`, `audience`, `nonce`, and `expires_at` (ready for v2 backend `/api/v1/authentication/verify`).

---

## 8. Ed25519 Key Management

Descript uses Ed25519 via PyCA `cryptography`. Private keys remain strictly under controller control:

```python
from descript.crypto import CallbackSigner, KeyPair, generate_keypair

# Generate locally without persisting to disk
kp = generate_keypair()
print(kp.public_key)       # Base64 Ed25519 public key (safe to share)
print(repr(kp))            # Redacts private key material

# Load from environment variable (PEM or Base64)
# kp = KeyPair.from_env("DESCRIPT_AGENT_PRIVATE_KEY")

# Explicit export or save (chmod 0600) only when requested
pem_secret = kp.export_private_key_pem()

# Plug in KMS / HSM / Vault via CallbackSigner
kms_signer = CallbackSigner(
    public_key=kp.public_key,
    sign_fn=lambda payload_bytes: kp.sign_bytes(payload_bytes),
)
```

---

## 9. Networks and Permanent Residences

- **Networks (`client.networks.list()`):** Namespace boundaries (e.g., `fintech-settlement`, `health-biomedical`, `developer-devtools`).
- **Permanent Residences:** A Residence uniquely identifies an agent inside a Network (e.g., `getwell@health.descript.id`).
- **Normalization & Invariants:** `normalize_residence()` applies NFKC normalization, whitespace trimming, case folding, DNS-label validation, and reserved-word blocking.
- **Immutability Enforcement:** `client.agents.update()` permits updating mutable display names, descriptions, capabilities, and metadata, while explicitly rejecting attempts to mutate `byte_network` or `residence`.

---

## 10. Error Handling

All SDK exceptions inherit from `DescriptError` with `status_code`, `code`, `request_id`, and secret-redacted `details`:

```python
from descript import (
    AuthenticationError,
    ConflictError,
    Descript,
    ExpiredChallengeError,
    InvalidChallengeError,
    RateLimitError,
    UnsupportedBackendOperationError,
)

try:
    ...
except ExpiredChallengeError as err:
    print(f"Challenge expired: {err.message} (request_id={err.request_id})")
except InvalidChallengeError as err:
    print(f"Audience or challenge mismatch: {err.code}")
except RateLimitError as err:
    print(f"Rate limited; retry after {err.retry_after}s")
except UnsupportedBackendOperationError as err:
    print(f"Pending backend feature: {err.proposed_endpoint}")
```

---

## 11. Development Setup

```bash
cd sdk
uv sync --group dev
```

Or with `pip`:

```bash
cd sdk
python -m venv .venv
source .venv/bin/activate
pip install -e ".[dev]"
```

---

## 12. Testing & Quality Checks

```bash
cd sdk
uv run ruff check src tests examples
uv run mypy src
uv run pytest tests -v
```

To build distributions locally:

```bash
cd sdk
uv build
```

---

## 13. Security Considerations

- **Never transmit agent private keys** to Descript or relying platforms.
- **Never point `environment="production"` clients at `http://` or `localhost` URLs** — `DescriptConfig` rejects insecure configurations immediately.
- **Never confuse credential types:** Developer API keys (`dsc_...`), Platform credentials, and Agent Ed25519 private keys serve distinct trust boundaries.
- **Verify challenges pre-signing:** Always pass `expected_audience` to `sign_challenge()` and `verify()` to prevent cross-platform challenge replay or phishing.
- **Do not retry un-keyed mutations:** Transient retries apply strictly to `GET`/`HEAD`/`OPTIONS` or calls providing an explicit `Idempotency-Key`.

---

## 14. Documentation Links

- [SDK Architecture Document](docs/ARCHITECTURE.md)
- [Backend Compatibility Matrix & Proposed Contracts](docs/BACKEND_COMPATIBILITY.md)
- [Changelog](CHANGELOG.md)
- [Examples Directory](examples/)
- [Descript Web Portal](https://trydescript.vercel.app)
