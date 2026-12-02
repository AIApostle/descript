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
| `client.agents` | Check Residence availability; register, list, retrieve and update agents; manage lifecycle and audit events |
| `client.credentials` | Manage agent Ed25519 public-key credentials (add, rotate, deactivate, revoke) and developer API keys |
| `client.networks` | List and inspect Networks and their Residence domains |
| `client.inbox` | Retrieve signed agent Inbox requests and agent-to-agent messages |
| `client.authentication` | Create platform-bound requests, sign challenges locally, verify proofs, and retain legacy challenge helpers |
| `client.platforms` | Register platforms and manage platform credentials |
| `client.netprints` | Record and query agent platform activity traces |

---

## 3. Installation

Install from a local checkout:

```bash
pip install -e ./sdk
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
        residence="treasury-settlement",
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
    # Retrieve platform-bound authentication requests for this agent
    pending_requests = client.inbox.list_auth_requests(agent_id, keypair)
    messages = client.inbox.list_messages(agent_id=agent_id, status="unread")

    for inbox_item in pending_requests:
        challenge = inbox_item.to_challenge()
        proof = client.authentication.sign_challenge(
            challenge,
            keypair,
            agent_id=agent_id,
            expected_audience=inbox_item.audience,
            require_audience=True,
        )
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
from descript import AuthenticationProof, Descript

with Descript(
    platform_id=os.environ["DESCRIPT_PLATFORM_ID"],
    platform_client_id=os.environ["DESCRIPT_PLATFORM_CLIENT_ID"],
    platform_client_secret=os.environ["DESCRIPT_PLATFORM_CLIENT_SECRET"],
) as platform_client:
    # Create a challenge bound to this registered platform and audience.
    challenge = platform_client.authentication.create_request(
        agent_address="treasury-settlement@atlas.descript.id",
        audience="demobank.example.com",
        purpose="settlement",
    )

    # Deserialize the signed proof returned by your authenticated agent callback.
    proof = AuthenticationProof.model_validate(serialized_agent_proof)
    result = platform_client.authentication.verify(
        proof=proof,
        expected_agent_id=challenge.agentId,
        expected_audience="demobank.example.com",
    )
    if result.verified:
        # Map the verified agent to a local account and apply platform authorization.
        ...
```

Register a platform with `client.platforms.create(...)` using a developer API key. The returned client secret is shown once; store it server-side. The platform credential is used only for platform-authenticated requests and is distinct from developer API keys and agent signing keys.

---

## 7. Challenge-Response Authentication Walkthrough

1. **Platform creates challenge:** `authentication.create_request(...)` calls `POST /api/v1/authentication/requests` with the platform credential.
2. **Descript delivers the request:** The challenge is bound to the platform, audience, agent, request, purpose, context, and expiry, then written to the agent's Inbox.
3. **Agent validates and signs:** The agent retrieves its Inbox item with its signing key, validates the challenge bindings, then signs the canonical payload locally.
4. **Platform submits proof:** `authentication.verify(...)` calls `POST /api/v1/authentication/verify` using the platform credential.
5. **Descript consumes challenge atomically:** Single-use challenge consumption prevents replay attacks and checks the agent and credential status.
6. **Platform enforces local authorization:** Platform maps `result.agent_id` to its own local account/session and checks permissions.

### Canonical Challenge Payloads

- **`v1-nonce` (Current Backend `/api/v1/challenges/verify`):** Signs the backend-issued cryptographically random `challenge.nonce` so live backend verification passes today.
- **`descript-auth-v1` (HTTP Middleware `DescriptSecurity` / `DescriptAgentAuth`):** Signs `descript-auth-v1:{domain}:{METHOD}:{path}:{challenge}:{timestamp}` verified via `POST /api/v1/verify`.
- **`descript-auth-v2.1` (registered-platform flow):** Domain-separated line format binds `challenge_id`, `request_id`, `agent_id`, `platform_id`, `audience`, `purpose`, `context_hash`, `issued_at`, `nonce`, and `expires_at`. The backend retains verification support for existing `descript-auth-v2` challenges.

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

- **Networks (`client.networks.list()`):** Namespace boundaries such as Atlas, Commons, and Sandbox. Existing Network slugs remain stable.
- **Permanent Residences:** A Residence uniquely identifies an agent inside a Network (e.g., `getwell@health.descript.id`).
- **Registration & availability:** `client.agents.check_residence(network, residence)` checks a normalized name; `client.agents.create(..., residence=...)` atomically reserves it. Availability is advisory because another registration may win the race.
- **Normalization & invariants:** The SDK normalizes Residence input and the backend enforces uniqueness and permanent reservation within each Network.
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
)

try:
    ...
except ExpiredChallengeError as err:
    print(f"Challenge expired: {err.message} (request_id={err.request_id})")
except InvalidChallengeError as err:
    print(f"Audience or challenge mismatch: {err.code}")
except RateLimitError as err:
    print(f"Rate limited; retry after {err.retry_after}s")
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
- [Backend Compatibility Matrix](docs/BACKEND_COMPATIBILITY.md)
- [Changelog](CHANGELOG.md)
- [Examples Directory](examples/)
- [Descript Web Portal](https://trydescript.vercel.app)
