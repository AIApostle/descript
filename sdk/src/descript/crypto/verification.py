from __future__ import annotations

import binascii
import json
from typing import Any

from cryptography.exceptions import InvalidSignature
from cryptography.hazmat.primitives.asymmetric.ed25519 import Ed25519PublicKey

from ..exceptions import CryptographicError
from .keys import decode_base64_flexible, parse_public_key_bytes


def decode_signature(signature: str | bytes) -> bytes:
    """Decode a 64-byte Ed25519 signature from bytes, hex, or base64/base64url."""
    if isinstance(signature, bytes):
        if len(signature) != 64:
            raise CryptographicError(f"Signature must be 64 bytes, got {len(signature)}")
        return signature
    cleaned = signature.strip()
    if len(cleaned) == 128:
        try:
            return bytes.fromhex(cleaned)
        except ValueError:
            pass
    try:
        raw = decode_base64_flexible(cleaned)
    except (binascii.Error, ValueError) as exc:
        raise CryptographicError("Signature must be valid hex or base64") from exc
    if len(raw) != 64:
        raise CryptographicError(f"Signature must be 64 bytes, got {len(raw)}")
    return raw


def verify_signature(public_key: str | bytes, message: str | bytes, signature: str | bytes) -> bool:
    """Verify an Ed25519 signature offline using ``cryptography``."""
    try:
        raw_pub = public_key if isinstance(public_key, bytes) else parse_public_key_bytes(public_key)
        msg_bytes = message.encode("utf-8") if isinstance(message, str) else message
        sig_bytes = decode_signature(signature)
        Ed25519PublicKey.from_public_bytes(raw_pub).verify(sig_bytes, msg_bytes)
        return True
    except (CryptographicError, InvalidSignature, ValueError):
        return False


def verify_bytecript_signature(
    bytecript: Any,
    issuer_public_key: str | None = None,
) -> bool:
    """Verify the Descript issuer's Ed25519 signature on a Bytecript document offline."""
    if hasattr(bytecript, "model_dump"):
        doc: dict[str, Any] = bytecript.model_dump(mode="json")
    else:
        doc = dict(bytecript)

    sig = doc.get("signature")
    pub_key = issuer_public_key or doc.get("issuerPublicKey")
    if not isinstance(sig, str) or not isinstance(pub_key, str):
        return False

    payload = {k: v for k, v in doc.items() if k not in ("signature", "issuerPublicKey")}
    canonical = json.dumps(payload, sort_keys=True, separators=(",", ":"), ensure_ascii=False).encode("utf-8")
    return verify_signature(pub_key, canonical, sig)
