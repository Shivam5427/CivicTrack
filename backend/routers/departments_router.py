"""Departments directory. Public read (transparency), admin-only writes."""

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from database import get_db
from deps import require_role
from models_db import Complaint, Department, Project, User
from models.schemas import DepartmentIn, department_out

router = APIRouter(prefix="/departments", tags=["departments"])


OPEN_STATUSES = ["submitted", "under_review", "assigned", "in_progress"]


async def _all_department_stats(db: AsyncSession) -> dict[str, dict]:
    """Grouped aggregates - 2 queries total, regardless of department count."""
    budget_expr = func.coalesce(func.sum(func.coalesce(Project.revised_budget, Project.sanctioned_budget)), 0)
    proj = (await db.execute(
        select(Project.department_id, func.count(), budget_expr).group_by(Project.department_id)
    )).all()
    comp = (await db.execute(
        select(Complaint.department_id, func.count())
        .where(Complaint.status.in_(OPEN_STATUSES)).group_by(Complaint.department_id)
    )).all()
    stats: dict[str, dict] = {}
    for dept_id, n, budget in proj:
        stats.setdefault(dept_id, {})["project_count"] = int(n)
        stats[dept_id]["total_budget"] = float(budget or 0)
    for dept_id, n in comp:
        stats.setdefault(dept_id, {})["open_complaints"] = int(n)
    return stats


def _stats_for(stats: dict[str, dict], dept_id: str) -> dict:
    s = stats.get(dept_id, {})
    return {"project_count": s.get("project_count", 0), "open_complaints": s.get("open_complaints", 0),
            "total_budget": s.get("total_budget", 0.0)}


async def _department_stats(db: AsyncSession, dept: Department) -> dict:
    return _stats_for(await _all_department_stats(db), dept.id)


@router.get("")
async def list_departments(db: AsyncSession = Depends(get_db)) -> list[dict]:
    depts = (await db.execute(select(Department).order_by(Department.name))).scalars().all()
    stats = await _all_department_stats(db)
    return [department_out(d, **_stats_for(stats, d.id)) for d in depts]


@router.get("/{dept_id}")
async def get_department(dept_id: str, db: AsyncSession = Depends(get_db)) -> dict:
    d = await db.get(Department, dept_id)
    if d is None:
        raise HTTPException(status_code=404, detail="Department not found")
    stats = await _department_stats(db, d)
    officials = (
        await db.execute(select(User).where(User.department_id == d.id, User.role == "official"))
    ).scalars().all()
    out = department_out(d, **stats)
    out["officials"] = [{"user_id": o.user_id, "full_name": o.full_name, "email": o.email} for o in officials]
    return out


@router.post("")
async def create_department(
    body: DepartmentIn,
    admin: object = Depends(require_role("admin")),
    db: AsyncSession = Depends(get_db),
) -> dict:
    exists = await db.scalar(select(Department).where((Department.code == body.code) | (Department.name == body.name)))
    if exists:
        raise HTTPException(status_code=409, detail="Department name or code already exists")
    d = Department(**body.model_dump())
    db.add(d)
    await db.commit()
    return department_out(d)


@router.patch("/{dept_id}")
async def update_department(
    dept_id: str,
    body: DepartmentIn,
    admin: object = Depends(require_role("admin")),
    db: AsyncSession = Depends(get_db),
) -> dict:
    d = await db.get(Department, dept_id)
    if d is None:
        raise HTTPException(status_code=404, detail="Department not found")
    data = body.model_dump(exclude_unset=True)
    for k, v in data.items():
        setattr(d, k, v)
    await db.commit()
    return department_out(d, **await _department_stats(db, d))


@router.delete("/{dept_id}")
async def delete_department(
    dept_id: str,
    admin: object = Depends(require_role("admin")),
    db: AsyncSession = Depends(get_db),
) -> dict:
    d = await db.get(Department, dept_id)
    if d is None:
        raise HTTPException(status_code=404, detail="Department not found")
    used_projects = await db.scalar(select(func.count()).select_from(Project).where(Project.department_id == dept_id))
    used_complaints = await db.scalar(select(func.count()).select_from(Complaint).where(Complaint.department_id == dept_id))
    if (used_projects or 0) > 0 or (used_complaints or 0) > 0:
        raise HTTPException(status_code=409, detail="Department is referenced by projects or complaints")
    await db.delete(d)
    await db.commit()
    return {"deleted": dept_id}
