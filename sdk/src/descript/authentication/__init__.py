from __future__ import annotations

from .challenge import (
    PROTOCOL_VERSION_V1_NONCE,
    PROTOCOL_VERSION_V2,
    PROTOCOL_VERSION_V2_1,
    build_canonical_challenge_payload,
    coerce_challenge,
    validate_challenge_for_signing,
)
from .client import AsyncAuthenticationResource, SyncAuthenticationResource
from .proof import SigningProtocol, sign_challenge
from .verification import (
    coerce_proof,
    validate_proof_before_submit,
    verify_proof_signature_locally,
)

__all__ = [
    "PROTOCOL_VERSION_V1_NONCE",
    "PROTOCOL_VERSION_V2",
    "PROTOCOL_VERSION_V2_1",
    "AsyncAuthenticationResource",
    "SigningProtocol",
    "SyncAuthenticationResource",
    "build_canonical_challenge_payload",
    "coerce_challenge",
    "coerce_proof",
    "sign_challenge",
    "validate_challenge_for_signing",
    "validate_proof_before_submit",
    "verify_proof_signature_locally",
]
