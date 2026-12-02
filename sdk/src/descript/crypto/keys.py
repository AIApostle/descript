from __future__ import annotations

import base64
import binascii
import contextlib
import hashlib
import os
from pathlib import Path

from cryptography.hazmat.primitives import serialization
from cryptography.hazmat.primitives.asymmetric.ed25519 import (
    Ed25519PrivateKey,
    Ed25519PublicKey,
)

from ..exceptions import CryptographicError


def decode_base64_flexible(data: str) -> bytes:
    """Decode standard or URL-safe base64 strings, tolerating omitted padding."""
    cleaned = data.strip()
    padding = "=" * (-len(cleaned) % 4)
    if "-" in cleaned or "_" in cleaned:
        return base64.urlsafe_b64decode(cleaned + padding)
    return base64.b64decode(cleaned + padding, validate=True)


def parse_public_key_bytes(key_str: str) -> bytes:
    """Parse base64, hex, SPKI PEM, or OpenSSH Ed25519 public key into 32 raw bytes."""
    raw = (key_str or "").strip()
    if not raw:
        raise CryptographicError("Public key cannot be empty")

    if "-----BEGIN" in raw:
        try:
            pub = serialization.load_pem_public_key(raw.encode("utf-8"))
        except Exception as exc:
            raise CryptographicError("Malformed PEM public key") from exc
        if not isinstance(pub, Ed25519PublicKey):
            raise CryptographicError("Only Ed25519 public keys are supported")
        return pub.public_bytes(serialization.Encoding.Raw, serialization.PublicFormat.Raw)

    if raw.startswith("ssh-ed25519 "):
        try:
            pub = serialization.load_ssh_public_key(raw.encode("utf-8"))
        except Exception as exc:
            raise CryptographicError("Malformed OpenSSH Ed25519 public key") from exc
        if not isinstance(pub, Ed25519PublicKey):
            raise CryptographicError("Only Ed25519 public keys are supported")
        return pub.public_bytes(serialization.Encoding.Raw, serialization.PublicFormat.Raw)

    if raw.lower().startswith("ed25519/"):
        raw = raw.split("/", 1)[1].strip()

    if len(raw) == 64:
        try:
            candidate = bytes.fromhex(raw)
            Ed25519PublicKey.from_public_bytes(candidate)
            return candidate
        except ValueError:
            pass

    try:
        decoded = decode_base64_flexible(raw)
    except (binascii.Error, ValueError) as exc:
        raise CryptographicError("Public key format not recognized") from exc

    if len(decoded) == 32:
        try:
            Ed25519PublicKey.from_public_bytes(decoded)
            return decoded
        except Exception as exc:
            raise CryptographicError("Invalid Ed25519 public key bytes") from exc

    try:
        pub = serialization.load_der_public_key(decoded)
        if not isinstance(pub, Ed25519PublicKey):
            raise CryptographicError("Only Ed25519 public keys are supported")
        return pub.public_bytes(serialization.Encoding.Raw, serialization.PublicFormat.Raw)
    except CryptographicError:
        raise
    except Exception as exc:
        raise CryptographicError(f"Unsupported Ed25519 public key length: {len(decoded)} bytes") from exc


def format_fingerprint(fingerprint_hex: str) -> str:
    """Format a 64-char SHA-256 hex fingerprint into readable 8-character blocks."""
    return " ".join(fingerprint_hex[i : i + 8] for i in range(0, len(fingerprint_hex), 8))


def compute_fingerprint(public_key: str | bytes) -> str:
    """Compute SHA-256 hex fingerprint of raw Ed25519 public key bytes."""
    raw = public_key if isinstance(public_key, bytes) else parse_public_key_bytes(public_key)
    return hashlib.sha256(raw).hexdigest()


class KeyPair:
    """Controller-held Ed25519 keypair for signing agent challenges and payloads.

    Private key material stays strictly local and is redacted from string representations.
    """

    def __init__(self, private_key: Ed25519PrivateKey) -> None:
        self._private_key = private_key
        self._public_key = private_key.public_key()

    def __repr__(self) -> str:
        return (
            f"KeyPair(algorithm='ed25519', fingerprint='{self.fingerprint[:16]}...', "
            "private_key='***REDACTED***')"
        )

    def __str__(self) -> str:
        return self.__repr__()

    @classmethod
    def generate(cls) -> KeyPair:
        """Generate a new cryptographically random Ed25519 keypair in memory."""
        return cls(Ed25519PrivateKey.generate())

    @classmethod
    def from_pem(cls, pem_data: str | bytes) -> KeyPair:
        """Load an Ed25519 keypair from unencrypted PKCS#8 PEM bytes or string."""
        raw = pem_data.encode("utf-8") if isinstance(pem_data, str) else pem_data
        try:
            key = serialization.load_pem_private_key(raw, password=None)
        except Exception as exc:
            raise CryptographicError("Failed to parse PEM Ed25519 private key") from exc
        if not isinstance(key, Ed25519PrivateKey):
            raise CryptographicError("Only Ed25519 private keys are supported")
        return cls(key)

    @classmethod
    def from_base64(cls, key_b64: str) -> KeyPair:
        """Load an Ed25519 keypair from base64 (32-byte seed, 64-byte NaCl key, or PKCS#8 DER)."""
        try:
            raw = decode_base64_flexible(key_b64)
        except (binascii.Error, ValueError) as exc:
            raise CryptographicError("Invalid base64 private key") from exc
        if len(raw) == 64:
            # Support 64-byte NaCl-style secret keys (32-byte seed + 32-byte pub)
            raw = raw[:32]
        if len(raw) == 32:
            return cls(Ed25519PrivateKey.from_private_bytes(raw))
        try:
            key = serialization.load_der_private_key(raw, password=None)
        except Exception as exc:
            raise CryptographicError("Unsupported Ed25519 private key format") from exc
        if not isinstance(key, Ed25519PrivateKey):
            raise CryptographicError("Only Ed25519 private keys are supported")
        return cls(key)

    @classmethod
    def from_bytes(cls, raw_bytes: bytes) -> KeyPair:
        """Load an Ed25519 keypair from 32-byte seed or 64-byte NaCl secret bytes."""
        if len(raw_bytes) == 64:
            raw_bytes = raw_bytes[:32]
        if len(raw_bytes) != 32:
            raise CryptographicError(f"Expected 32-byte or 64-byte private key, got {len(raw_bytes)} bytes")
        return cls(Ed25519PrivateKey.from_private_bytes(raw_bytes))

    @classmethod
    def from_string(cls, secret_str: str) -> KeyPair:
        """Parse an Ed25519 private key from either PEM or base64 format."""
        cleaned = (secret_str or "").strip()
        if not cleaned:
            raise CryptographicError("Private key string cannot be empty")
        if "-----BEGIN" in cleaned:
            return cls.from_pem(cleaned)
        return cls.from_base64(cleaned)

    @classmethod
    def from_file(cls, path: str | os.PathLike[str]) -> KeyPair:
        """Load an Ed25519 private key from an explicit filesystem path."""
        content = Path(path).read_text(encoding="utf-8")
        return cls.from_string(content)

    @classmethod
    def from_env(cls, env_var: str = "DESCRIPT_AGENT_PRIVATE_KEY") -> KeyPair:
        """Load an Ed25519 private key from an explicit environment variable."""
        value = os.getenv(env_var)
        if not value or not value.strip():
            raise CryptographicError(f"Environment variable '{env_var}' is not set or empty")
        return cls.from_string(value)

    @property
    def public_key(self) -> str:
        """Canonical base64-encoded Ed25519 public key suitable for registration."""
        return self.public_key_b64

    @property
    def public_key_bytes(self) -> bytes:
        return self._public_key.public_bytes(serialization.Encoding.Raw, serialization.PublicFormat.Raw)

    @property
    def public_key_b64(self) -> str:
        return base64.b64encode(self.public_key_bytes).decode("ascii")

    @property
    def public_key_pem(self) -> str:
        return self._public_key.public_bytes(
            serialization.Encoding.PEM,
            serialization.PublicFormat.SubjectPublicKeyInfo,
        ).decode("ascii")

    @property
    def public_key_openssh(self) -> str:
        return self._public_key.public_bytes(
            serialization.Encoding.OpenSSH,
            serialization.PublicFormat.OpenSSH,
        ).decode("ascii")

    @property
    def fingerprint(self) -> str:
        return hashlib.sha256(self.public_key_bytes).hexdigest()

    @property
    def formatted_fingerprint(self) -> str:
        return format_fingerprint(self.fingerprint)

    def export_private_key_bytes(self) -> bytes:
        """Explicitly export the raw 32-byte Ed25519 private seed."""
        return self._private_key.private_bytes(
            serialization.Encoding.Raw,
            serialization.PrivateFormat.Raw,
            serialization.NoEncryption(),
        )

    def export_private_key_base64(self) -> str:
        """Explicitly export the base64-encoded 32-byte Ed25519 private seed."""
        return base64.b64encode(self.export_private_key_bytes()).decode("ascii")

    def export_private_key_pem(self) -> str:
        """Explicitly export the unencrypted PKCS#8 PEM Ed25519 private key."""
        return self._private_key.private_bytes(
            serialization.Encoding.PEM,
            serialization.PrivateFormat.PKCS8,
            serialization.NoEncryption(),
        ).decode("ascii")

    # Backwards-compatible properties kept explicit in __repr__ redaction
    @property
    def private_key_bytes(self) -> bytes:
        return self.export_private_key_bytes()

    @property
    def private_key_b64(self) -> str:
        return self.export_private_key_base64()

    @property
    def private_key_pem(self) -> str:
        return self.export_private_key_pem()

    def sign_bytes(self, payload: str | bytes) -> bytes:
        """Sign raw bytes or UTF-8 text using Ed25519."""
        data = payload.encode("utf-8") if isinstance(payload, str) else payload
        return self._private_key.sign(data)

    def sign(self, payload: str | bytes, *, encoding: str = "base64") -> str:
        """Sign payload and return base64 or hex signature string."""
        sig = self.sign_bytes(payload)
        if encoding == "hex":
            return sig.hex()
        if encoding == "base64":
            return base64.b64encode(sig).decode("ascii")
        raise CryptographicError("Signature encoding must be 'base64' or 'hex'")

    def save_pem(self, path: str | os.PathLike[str]) -> Path:
        """Explicitly write PKCS#8 PEM private key to ``path`` with ``0600`` permissions."""
        target = Path(path)
        target.write_text(self.export_private_key_pem(), encoding="utf-8")
        with contextlib.suppress(OSError):
            os.chmod(target, 0o600)
        return target


def generate_keypair() -> KeyPair:
    """Generate a new local Ed25519 KeyPair for an AI agent."""
    return KeyPair.generate()
