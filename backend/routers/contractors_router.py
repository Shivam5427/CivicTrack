"""Contractors directory. Public read, admin-only writes."""

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from database import get_db
from deps import require_role
from models_db import Contractor, Project
from models.schemas import ContractorIn, contractor_out

router = APIRouter(prefix="/contractors", tags=["contractors"])


async def _contractor_stats(db: AsyncSession, c: Contractor) -> dict:
    project_count = await db.scalar(select(func.count()).select_from(Project).where(Project.contractor_id == c.id))
    total_value = await db.scalar(
        select(func.coalesce(func.sum(func.coalesce(Project.revised_budget, Project.sanctioned_budget)), 0))
        .select_from(Project).where(Project.contractor_id == c.id)
    )
    return {"project_count": int(project_count or 0), "total_value": float(total_value or 0)}


@router.get("")
async def list_contractors(db: AsyncSession = Depends(get_db)) -> list[dict]:
    rows = (await db.execute(select(Contractor).order_by(Contractor.name))).scalars().all()
    agg = (await db.execute(
        select(Project.contractor_id, func.count(),
               func.coalesce(func.sum(func.coalesce(Project.revised_budget, Project.sanctioned_budget)), 0))
        .group_by(Project.contractor_id)
    )).all()
    stats = {cid: {"project_count": int(n), "total_value": float(v or 0)} for cid, n, v in agg}
    return [contractor_out(c, **stats.get(c.id, {"project_count": 0, "total_value": 0.0})) for c in rows]


@router.get("/{contractor_id}")
async def get_contractor(contractor_id: str, db: AsyncSession = Depends(get_db)) -> dict:
    c = await db.get(Contractor, contractor_id)
    if c is None:
        raise HTTPException(status_code=404, detail="Contractor not found")
    return contractor_out(c, **await _contractor_stats(db, c))


@router.post("")
async def create_contractor(
    body: ContractorIn,
    admin: object = Depends(require_role("admin")),
    db: AsyncSession = Depends(get_db),
) -> dict:
    exists = await db.scalar(select(Contractor).where(Contractor.name == body.name))
    if exists:
        raise HTTPException(status_code=409, detail="Contractor already exists")
    c = Contractor(**body.model_dump())
    db.add(c)
    await db.commit()
    return contractor_out(c)


@router.patch("/{contractor_id}")
async def update_contractor(
    contractor_id: str,
    body: ContractorIn,
    admin: object = Depends(require_role("admin")),
    db: AsyncSession = Depends(get_db),
) -> dict:
    c = await db.get(Contractor, contractor_id)
    if c is None:
        raise HTTPException(status_code=404, detail="Contractor not found")
    for k, v in body.model_dump(exclude_unset=True).items():
        setattr(c, k, v)
    await db.commit()
    return contractor_out(c, **await _contractor_stats(db, c))
