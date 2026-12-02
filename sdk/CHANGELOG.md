# Changelog

All notable changes to `descript-sdk` will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [0.1.0] - 2026-12-02

### Added
- Reworked package distribution (`descript-sdk`) exposing `import descript` with `Descript` and `AsyncDescript` clients (preserving `DescriptClient` / `AsyncDescriptClient` aliases).
- Structured modular architecture covering `config`, `exceptions`, `transport`, `crypto`, `models`, `authentication`, `inbox`, `agents`, `credentials`, `networks`, `platforms`, and `netprints`.
- Local Ed25519 key generation (`generate_keypair`, `KeyPair`), custom `Signer` protocol (`LocalKeyPairSigner`, `CallbackSigner`), and secret-redacted `KeyPair` representations; private keys are never transmitted to Descript.
- Permanent Agent Residence normalization (`normalize_residence`, `format_agent_address`, `parse_agent_address`) and client-side enforcement preventing `agents.update(...)` from mutating immutable `byte_network` or `residence`.
- Challenge-response protocol helpers (`sign_challenge`, `validate_challenge_for_signing`, `validate_proof_before_submit`, `build_canonical_challenge_payload`) rejecting expired, malformed, and audience/agent-mismatched challenges before signing or submitting proofs.
- Hardened HTTPX transport layer with connection pooling, configurable timeouts, `X-Request-ID` propagation, `Idempotency-Key` header support, safe retries strictly limited to idempotent requests, explicit `production` vs `development` URL guards, and secret redaction.
- Comprehensive exception hierarchy (`DescriptError`, `APIError`, `NetworkError`, `DescriptTimeoutError`, `AuthenticationError`, `AuthorizationError`, `ValidationError`, `NotFoundError`, `ConflictError`, `RateLimitError`, `CryptographicError`, `InvalidChallengeError`, `ExpiredChallengeError`, `InvalidSignatureError`, `CredentialRevokedError`, `ResidenceUnavailableError`, `UnsupportedBackendOperationError`).
- Documentation suite (`README.md`, `docs/ARCHITECTURE.md`, `docs/BACKEND_COMPATIBILITY.md`), runnable `examples/`, and unit + optional backend integration tests.
