from __future__ import annotations

from datetime import UTC, datetime
from typing import Any, Literal

from ..exceptions import ExpiredChallengeError, InvalidChallengeError
from ..models.authentication import Challenge

PROTOCOL_VERSION_V1_NONCE: Literal["v1-nonce"] = "v1-nonce"
PROTOCOL_VERSION_V2: Literal["descript-auth-v2"] = "descript-auth-v2"
PROTOCOL_VERSION_V2_1: Literal["descript-auth-v2.1"] = "descript-auth-v2.1"


def _as_utc(dt: datetime) -> datetime:
    return dt if dt.tzinfo is not None else dt.replace(tzinfo=UTC)


def _iso_utc_z(dt: datetime) -> str:
    return _as_utc(dt).astimezone(UTC).replace(microsecond=0).isoformat().replace("+00:00", "Z")


def coerce_challenge(challenge: Challenge | dict[str, Any]) -> Challenge:
    """Parse and validate a ``Challenge`` object or mapping."""
    if isinstance(challenge, Challenge):
        parsed = challenge
    elif isinstance(challenge, dict):
        try:
            parsed = Challenge.model_validate(challenge)
        except Exception as exc:
            raise InvalidChallengeError(
                "Malformed challenge payload: missing or invalid required fields",
                code="MALFORMED_CHALLENGE",
            ) from exc
    else:
        raise InvalidChallengeError(
            "Challenge must be a Challenge instance or dictionary",
            code="MALFORMED_CHALLENGE",
        )

    if not parsed.challengeId.strip() or not parsed.agentId.strip() or not parsed.nonce.strip():
        raise InvalidChallengeError(
            "Challenge is missing required non-empty challengeId, agentId, or nonce",
            code="MALFORMED_CHALLENGE",
        )
    return parsed


def build_canonical_challenge_payload(
    challenge: Challenge,
    *,
    protocol: str | None = None,
) -> str:
    """Build the versioned, domain-separated canonical challenge payload.

    The v2.1 protocol additionally signs the purpose, context hash, and issue time. Legacy v2
    challenges retain their original canonical representation while they remain valid.
    """
    effective_protocol = protocol or challenge.protocolVersion or PROTOCOL_VERSION_V2
    if effective_protocol == PROTOCOL_VERSION_V2_1:
        lines = [
            PROTOCOL_VERSION_V2_1,
            f"challenge_id={challenge.challengeId.strip()}",
            f"request_id={(challenge.requestId or challenge.challengeId).strip()}",
            f"agent_id={challenge.agentId.strip()}",
            f"platform_id={(challenge.platformId or '').strip()}",
            f"audience={(challenge.audience or '').strip()}",
            f"purpose={(challenge.purpose or '').strip()}",
            f"context_hash={(challenge.contextHash or '').strip()}",
            f"issued_at={_iso_utc_z(challenge.issuedAt) if challenge.issuedAt else ''}",
            f"nonce={challenge.nonce.strip()}",
            f"expires_at={_iso_utc_z(challenge.expiresAt)}",
        ]
        return "\n".join(lines)

    lines = [
        PROTOCOL_VERSION_V2,
        f"challenge_id={challenge.challengeId.strip()}",
        f"request_id={(challenge.requestId or challenge.challengeId).strip()}",
        f"agent_id={challenge.agentId.strip()}",
        f"platform_id={(challenge.platformId or '').strip()}",
        f"audience={(challenge.audience or '').strip()}",
        f"nonce={challenge.nonce.strip()}",
        f"expires_at={_iso_utc_z(challenge.expiresAt)}",
    ]
    return "\n".join(lines)


def validate_challenge_for_signing(
    challenge: Challenge | dict[str, Any],
    *,
    expected_audience: str | None = None,
    agent_id: str | None = None,
    require_audience: bool = False,
    now: datetime | None = None,
) -> Challenge:
    """Validate challenge integrity, audience binding, target agent, and expiration before signing."""
    parsed = coerce_challenge(challenge)

    current_time = _as_utc(now) if now is not None else datetime.now(UTC)
    expires_at = _as_utc(parsed.expiresAt)
    if expires_at <= current_time:
        raise ExpiredChallengeError(
            f"Challenge '{parsed.challengeId}' expired at {_iso_utc_z(expires_at)}",
            code="CHALLENGE_EXPIRED",
        )

    if agent_id is not None and parsed.agentId != agent_id:
        raise InvalidChallengeError(
            f"Challenge target agent '{parsed.agentId}' does not match signing agent '{agent_id}'",
            code="AGENT_MISMATCH",
        )

    if require_audience and not (parsed.audience and parsed.audience.strip()):
        raise InvalidChallengeError(
            "Challenge is missing an explicit target audience",
            code="MISSING_AUDIENCE",
        )

    if expected_audience is not None:
        actual_aud = (parsed.audience or "").strip()
        if actual_aud != expected_audience.strip():
            raise InvalidChallengeError(
                f"Challenge audience '{actual_aud}' does not match expected audience '{expected_audience}'",
                code="AUDIENCE_MISMATCH",
            )

    return parsed
