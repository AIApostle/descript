from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from ..database import get_db
from ..models import ByteNetwork, ResidenceReservation
from ..rate_limit import rate_limit
from ..schemas import ByteNetworkOut, ResidenceAvailabilityOut
from ..services.residences import (
    ResidenceValidationError,
    format_agent_address,
    normalize_residence,
)

router = APIRouter(prefix="/networks", tags=["Byte Networks & Residences"])


def _serialize_network(net: ByteNetwork) -> ByteNetworkOut:
    return ByteNetworkOut(
        slug=net.slug,
        name=net.name,
        residenceDomain=net.residence_domain,
        description=net.description,
        issuer=net.issuer,
        policySummary=net.policy_summary,
        isPublic=net.is_public,
    )


async def _check_residence_availability(
    slug: str,
    raw_name: str,
    db: AsyncSession,
) -> ResidenceAvailabilityOut:
    net = (await db.execute(select(ByteNetwork).where(ByteNetwork.slug == slug))).scalar_one_or_none()
    if net is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail={"error": "NETWORK_NOT_FOUND", "message": f"Byte Network '{slug}' not found"},
        )

    try:
        normalized = normalize_residence(raw_name)
    except ResidenceValidationError as exc:
        return ResidenceAvailabilityOut(
            network=slug,
            residence=raw_name,
            normalizedResidence=None,
            address=None,
            status="invalid",
            reason=exc.message,
        )

    existing = (
        await db.execute(
            select(ResidenceReservation).where(
                ResidenceReservation.network_slug == slug,
                ResidenceReservation.normalized_residence == normalized,
            )
        )
    ).scalar_one_or_none()

    address = format_agent_address(normalized, net.residence_domain)
    if existing is not None:
        return ResidenceAvailabilityOut(
            network=slug,
            residence=raw_name,
            normalizedResidence=normalized,
            address=address,
            status="taken",
            reason="This permanent Residence is already reserved in this Network",
        )

    return ResidenceAvailabilityOut(
        network=slug,
        residence=raw_name,
        normalizedResidence=normalized,
        address=address,
        status="available",
        reason=None,
    )


@router.get("", response_model=list[ByteNetworkOut])
async def list_networks(db: AsyncSession = Depends(get_db)) -> list[ByteNetworkOut]:
    rows = (await db.execute(select(ByteNetwork).order_by(ByteNetwork.created_at.asc()))).scalars().all()
    return [_serialize_network(net) for net in rows]


@router.get("/{slug}", response_model=ByteNetworkOut)
async def get_network(slug: str, db: AsyncSession = Depends(get_db)) -> ByteNetworkOut:
    net = (await db.execute(select(ByteNetwork).where(ByteNetwork.slug == slug))).scalar_one_or_none()
    if net is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail={"error": "NETWORK_NOT_FOUND", "message": f"Byte Network '{slug}' not found"},
        )
    return _serialize_network(net)


@router.get(
    "/{slug}/residences/availability",
    response_model=ResidenceAvailabilityOut,
    dependencies=[Depends(rate_limit("residence_check", max_requests=180, window_seconds=60))],
)
async def check_residence_availability_query(
    slug: str,
    name: str = Query(..., min_length=1, max_length=128),
    db: AsyncSession = Depends(get_db),
) -> ResidenceAvailabilityOut:
    return await _check_residence_availability(slug, name, db)


@router.get(
    "/{slug}/residences/{residence}",
    response_model=ResidenceAvailabilityOut,
    dependencies=[Depends(rate_limit("residence_check", max_requests=180, window_seconds=60))],
)
async def check_residence_availability_path(
    slug: str,
    residence: str,
    db: AsyncSession = Depends(get_db),
) -> ResidenceAvailabilityOut:
    return await _check_residence_availability(slug, residence, db)
