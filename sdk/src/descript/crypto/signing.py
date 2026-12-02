from __future__ import annotations

import base64
from collections.abc import Callable
from typing import Protocol, runtime_checkable

from ..exceptions import CryptographicError
from .keys import KeyPair, compute_fingerprint, parse_public_key_bytes


@runtime_checkable
class Signer(Protocol):
    """Protocol allowing custom signers (KMS, HSM, Vault, remote enclaves) without raw key access."""

    @property
    def public_key(self) -> str:
        """Base64/PEM/OpenSSH Ed25519 public key associated with this signer."""
        ...

    @property
    def fingerprint(self) -> str:
        """SHA-256 hex fingerprint of the public key."""
        ...

    def sign(self, payload: str | bytes, *, encoding: str = "base64") -> str:
        """Sign ``payload`` with Ed25519 and return an encoded signature."""
        ...


class LocalKeyPairSigner:
    """Adapter wrapping a local ``KeyPair`` as a ``Signer``."""

    def __init__(self, keypair: KeyPair) -> None:
        self._keypair = keypair

    @property
    def public_key(self) -> str:
        return self._keypair.public_key

    @property
    def fingerprint(self) -> str:
        return self._keypair.fingerprint

    def sign(self, payload: str | bytes, *, encoding: str = "base64") -> str:
        return self._keypair.sign(payload, encoding=encoding)

    def __repr__(self) -> str:
        return f"LocalKeyPairSigner(fingerprint='{self.fingerprint[:16]}...')"


class CallbackSigner:
    """Signer delegating Ed25519 signing operations to a caller-supplied callback (e.g. KMS/Vault)."""

    def __init__(
        self,
        *,
        public_key: str,
        sign_fn: Callable[[bytes], bytes | str],
    ) -> None:
        raw_pub = parse_public_key_bytes(public_key)
        self._public_key_b64 = base64.b64encode(raw_pub).decode("ascii")
        self._fingerprint = compute_fingerprint(raw_pub)
        self._sign_fn = sign_fn

    @property
    def public_key(self) -> str:
        return self._public_key_b64

    @property
    def fingerprint(self) -> str:
        return self._fingerprint

    def sign(self, payload: str | bytes, *, encoding: str = "base64") -> str:
        data = payload.encode("utf-8") if isinstance(payload, str) else payload
        sig_out = self._sign_fn(data)
        if isinstance(sig_out, str):
            return sig_out
        if encoding == "hex":
            return sig_out.hex()
        if encoding == "base64":
            return base64.b64encode(sig_out).decode("ascii")
        raise CryptographicError("Signature encoding must be 'base64' or 'hex'")


PrivateKeyInput = KeyPair | Signer | str | bytes


def coerce_signer(private_key: PrivateKeyInput) -> Signer:
    """Normalize a ``KeyPair``, ``Signer``, PEM/base64 string, or raw bytes into a ``Signer``."""
    if isinstance(private_key, KeyPair):
        return LocalKeyPairSigner(private_key)
    if isinstance(private_key, Signer):
        return private_key
    if isinstance(private_key, bytes):
        if b"-----BEGIN" in private_key:
            return LocalKeyPairSigner(KeyPair.from_pem(private_key))
        return LocalKeyPairSigner(KeyPair.from_bytes(private_key))
    if isinstance(private_key, str):
        return LocalKeyPairSigner(KeyPair.from_string(private_key))
    raise CryptographicError("Unsupported private key or signer type")


def sign_payload(
    private_key: PrivateKeyInput,
    payload: str | bytes,
    *,
    encoding: str = "base64",
) -> str:
    """Sign ``payload`` using a KeyPair, Signer, or encoded private key."""
    signer = coerce_signer(private_key)
    return signer.sign(payload, encoding=encoding)
