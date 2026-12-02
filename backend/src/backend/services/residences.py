from __future__ import annotations

import re
import unicodedata

from fastapi import HTTPException, status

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


class ResidenceValidationError(ValueError):
    def __init__(self, code: str, message: str) -> None:
        super().__init__(message)
        self.code = code
        self.message = message


def normalize_residence(value: str) -> str:
    """Apply canonical NFKC + whitespace trim + case-folding and validate DNS-safe characters."""
    if not isinstance(value, str):
        raise ResidenceValidationError("INVALID_RESIDENCE", "Residence must be a string")

    normalized = unicodedata.normalize("NFKC", value).strip().casefold()
    if len(normalized) < 3 or len(normalized) > 63:
        raise ResidenceValidationError(
            "INVALID_RESIDENCE",
            "Residence must be between 3 and 63 characters after normalization",
        )
    if "--" in normalized:
        raise ResidenceValidationError(
            "INVALID_RESIDENCE",
            "Residence cannot contain consecutive hyphens ('--')",
        )
    if not _RESIDENCE_PATTERN.fullmatch(normalized):
        raise ResidenceValidationError(
            "INVALID_RESIDENCE",
            "Residence may contain only lowercase letters, numbers, and single internal hyphens",
        )
    if normalized in RESERVED_RESIDENCES:
        raise ResidenceValidationError(
            "RESERVED_RESIDENCE",
            f"Residence '{normalized}' is reserved and cannot be registered",
        )
    return normalized


def normalize_residence_or_400(value: str) -> str:
    try:
        return normalize_residence(value)
    except ResidenceValidationError as exc:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail={"error": exc.code, "message": exc.message},
        ) from exc


def format_agent_address(normalized_residence: str, residence_domain: str) -> str:
    domain = unicodedata.normalize("NFKC", residence_domain).strip().casefold().lstrip("@")
    if "." not in domain:
        domain = f"{domain}.descript.id"
    return f"{normalized_residence}@{domain}"


def parse_agent_address(address: str) -> tuple[str, str]:
    cleaned = unicodedata.normalize("NFKC", address or "").strip().casefold()
    if cleaned.count("@") != 1:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail={
                "error": "INVALID_AGENT_ADDRESS",
                "message": "Agent address must be formatted as '<residence>@<network-domain>'",
            },
        )
    res_part, domain_part = cleaned.split("@", 1)
    norm_res = normalize_residence_or_400(res_part)
    if not domain_part:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail={"error": "INVALID_AGENT_ADDRESS", "message": "Agent address domain cannot be empty"},
        )
    return norm_res, domain_part
