from __future__ import annotations

from datetime import UTC, datetime
from typing import Any, Literal

from ..crypto.signing import PrivateKeyInput, coerce_signer
from ..models.authentication import AuthenticationProof, Challenge
from .challenge import (
    PROTOCOL_VERSION_V2,
    build_canonical_challenge_payload,
    validate_challenge_for_signing,
)

SigningProtocol = Literal["auto", "v1-nonce", "descript-auth-v2"]


def sign_challenge(
    challenge: Challenge | dict[str, Any],
    private_key: PrivateKeyInput,
    *,
    expected_audience: str | None = None,
    agent_id: str | None = None,
    require_audience: bool = False,
    protocol: SigningProtocol = "auto",
    now: datetime | None = None,
) -> AuthenticationProof:
    """Validate an authentication challenge and sign it locally with the agent's Ed25519 key.

    Private keys are never transmitted to Descript.
    """
    validated = validate_challenge_for_signing(
        challenge,
        expected_audience=expected_audience,
        agent_id=agent_id,
        require_audience=require_audience,
        now=now,
    )

    resolved_protocol: Literal["v1-nonce", "descript-auth-v2"]
    if protocol == "auto":
        resolved_protocol = (
            "descript-auth-v2" if validated.protocolVersion == PROTOCOL_VERSION_V2 else "v1-nonce"
        )
    else:
        resolved_protocol = protocol

    if resolved_protocol == PROTOCOL_VERSION_V2:
        canonical_payload = build_canonical_challenge_payload(validated)
    else:
        canonical_payload = validated.nonce

    signer = coerce_signer(private_key)
    signature = signer.sign(canonical_payload, encoding="base64")
    signed_at = now if now is not None else datetime.now(UTC)

    return AuthenticationProof(
        protocolVersion=resolved_protocol,
        challengeId=validated.challengeId,
        agentId=validated.agentId,
        nonce=validated.nonce,
        audience=validated.audience,
        requestId=validated.requestId or validated.challengeId,
        platformId=validated.platformId,
        expiresAt=validated.expiresAt,
        signedAt=signed_at,
        canonicalPayload=canonical_payload,
        signature=signature,
        signerFingerprint=signer.fingerprint,
    )
