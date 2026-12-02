from __future__ import annotations

import re
import unicodedata
from typing import Literal

from pydantic import BaseModel

from ..exceptions import ValidationError

_RESIDENCE_PATTERN = re.compile(r"^[a-z0-9](?:[a-z0-9-]{1,61}[a-z0-9])?$")

RESERVED_RESIDENCES = frozenset(
    {
        "admin",
        "administrator",
        "api",
        "auth",
        "descript",
        "help",
        "inbox",
        "issuer",
        "mail",
        "null",
        "platform",
        "platforms",
        "root",
        "security",
        "support",
        "system",
        "undefined",
        "verify",
        "www",
    }
)


def normalize_residence(value: str) -> str:
    """Normalize a permanent Agent Residence string using NFKC + case folding.

    Enforces DNS-safe single-label rules (3-63 lowercase alphanumeric characters or hyphens,
    cannot begin/end with a hyphen, cannot contain consecutive hyphens '--', and cannot be reserved).
    """
    if not isinstance(value, str):
        raise ValidationError("Residence must be a string", code="INVALID_RESIDENCE")

    normalized = unicodedata.normalize("NFKC", value).strip().casefold()
    if len(normalized) < 3 or len(normalized) > 63:
        raise ValidationError(
            "Residence must be between 3 and 63 characters after normalization",
            code="INVALID_RESIDENCE",
        )
    if "--" in normalized:
        raise ValidationError(
            "Residence cannot contain consecutive hyphens ('--')",
            code="INVALID_RESIDENCE",
        )
    if not _RESIDENCE_PATTERN.fullmatch(normalized):
        raise ValidationError(
            "Residence may contain only lowercase letters, numbers, and single internal hyphens",
            code="INVALID_RESIDENCE",
        )
    if normalized in RESERVED_RESIDENCES:
        raise ValidationError(
            f"Residence '{normalized}' is reserved and cannot be registered",
            code="RESERVED_RESIDENCE",
        )
    return normalized


def validate_residence(value: str) -> bool:
    """Return True if ``value`` passes client-side Residence syntax and reservation checks."""
    normalize_residence(value)
    return True


def format_agent_address(residence: str, residence_domain: str) -> str:
    """Format a canonical human-readable Descript address from residence and network domain."""
    norm_res = normalize_residence(residence)
    domain = unicodedata.normalize("NFKC", residence_domain).strip().lower().lstrip("@")
    if not domain or "." not in domain:
        raise ValidationError(
            f"Invalid network residence domain '{residence_domain}'",
            code="INVALID_NETWORK_DOMAIN",
        )
    return f"{norm_res}@{domain}"


def parse_agent_address(address: str) -> tuple[str, str]:
    """Parse ``residence@network.descript.id`` into ``(normalized_residence, domain)``."""
    cleaned = unicodedata.normalize("NFKC", address or "").strip().casefold()
    if cleaned.count("@") != 1:
        raise ValidationError(
            f"Invalid Descript agent address '{address}'. Expected '<residence>@<network-domain>'.",
            code="INVALID_AGENT_ADDRESS",
        )
    res_part, domain_part = cleaned.split("@", 1)
    norm_res = normalize_residence(res_part)
    if not domain_part or "." not in domain_part:
        raise ValidationError(
            f"Invalid domain in agent address '{address}'",
            code="INVALID_AGENT_ADDRESS",
        )
    return norm_res, domain_part


class ResidenceAvailability(BaseModel):
    """Advisory availability result for a Residence within a Network."""

    network: str
    residence: str
    normalizedResidence: str
    address: str | None = None
    status: Literal["available", "taken", "invalid", "unknown"]
    reason: str | None = None
