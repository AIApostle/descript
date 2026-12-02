from __future__ import annotations

from datetime import UTC, datetime
from typing import Any

from ..crypto.verification import verify_signature
from ..exceptions import ExpiredChallengeError, InvalidChallengeError
from ..models.authentication import AuthenticationProof


def _as_utc(dt: datetime) -> datetime:
    return dt if dt.tzinfo is not None else dt.replace(tzinfo=UTC)


def coerce_proof(proof: AuthenticationProof | dict[str, Any]) -> AuthenticationProof:
    """Parse and validate a serialized ``AuthenticationProof`` before verification."""
    if isinstance(proof, AuthenticationProof):
        parsed = proof
    elif isinstance(proof, dict):
        try:
            parsed = AuthenticationProof.model_validate(proof)
        except Exception as exc:
            raise InvalidChallengeError(
                "Malformed authentication proof: missing or invalid required fields",
                code="MALFORMED_PROOF",
            ) from exc
    else:
        raise InvalidChallengeError(
            "Proof must be an AuthenticationProof instance or dictionary",
            code="MALFORMED_PROOF",
        )

    if not parsed.challengeId.strip() or not parsed.agentId.strip() or not parsed.signature.strip():
        raise InvalidChallengeError(
            "Authentication proof is missing challengeId, agentId, or signature",
            code="MALFORMED_PROOF",
        )
    return parsed


def validate_proof_before_submit(
    proof: AuthenticationProof | dict[str, Any],
    *,
    expected_audience: str | None = None,
    expected_agent_id: str | None = None,
    now: datetime | None = None,
) -> AuthenticationProof:
    """Validate proof expiration and audience/agent bindings locally before contacting Descript."""
    parsed = coerce_proof(proof)

    current_time = _as_utc(now) if now is not None else datetime.now(UTC)
    if _as_utc(parsed.expiresAt) <= current_time:
        raise ExpiredChallengeError(
            f"Authentication proof for challenge '{parsed.challengeId}' has expired",
            code="CHALLENGE_EXPIRED",
        )

    if expected_agent_id is not None and parsed.agentId != expected_agent_id:
        raise InvalidChallengeError(
            f"Proof agent '{parsed.agentId}' does not match expected '{expected_agent_id}'",
            code="AGENT_MISMATCH",
        )

    if expected_audience is not None and (parsed.audience or "").strip() != expected_audience.strip():
        raise InvalidChallengeError(
            f"Proof audience '{parsed.audience}' does not match expected '{expected_audience}'",
            code="AUDIENCE_MISMATCH",
        )

    return parsed


def verify_proof_signature_locally(
    proof: AuthenticationProof | dict[str, Any], public_key: str | bytes
) -> bool:
    """Verify the Ed25519 signature inside an ``AuthenticationProof`` against a public key locally."""
    parsed = coerce_proof(proof)
    return verify_signature(public_key, parsed.canonicalPayload, parsed.signature)
