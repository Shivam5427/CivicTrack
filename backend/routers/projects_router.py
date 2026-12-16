"""Infrastructure projects: public read, admin writes; progress updates and
photos also by officials of the owning department. Budget changes always append
to the project_budgets ledger (history is never overwritten)."""

import uuid
from datetime import date

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import func, or_, select
from sqlalchemy.ext.asyncio import AsyncSession

from database import get_db
from deps import is_official_for_department, require_role
from models_db import (
    Complaint,
    Contractor,
    Department,
    Project,
    ProjectBudget,
    ProjectImage,
    ProjectUpdate,
    StoredFile,
    User,
)
from models.schemas import (
    BudgetIn,
    PROJECT_STATUSES,
    ProjectIn,
    ProjectPatch,
    ProjectUpdateIn,
    project_budget_out,
    project_image_out,
    project_out,
    project_update_out,
)
from datetime import datetime

router = APIRouter(prefix="/projects", tags=["projects"])


async def _load(db: AsyncSession, project_id: str) -> Project:
    p = await db.get(Project, project_id)
    if p is None:
        raise HTTPException(status_code=404, detail="Project not found")
    return p


def _apply_filters(stmt, status: str | None, department_id: str | None, contractor_id: str | None, category: str | None, q: str | None):
    if status:
        stmt = stmt.where(Project.status == status)
    if department_id:
        stmt = stmt.where(Project.department_id == department_id)
    if contractor_id:
        stmt = stmt.where(Project.contractor_id == contractor_id)
    if category:
        stmt = stmt.where(Project.category == category)
    if q:
        like = f"%{q}%"
        stmt = stmt.where(or_(Project.name.ilike(like), Project.location_name.ilike(like)))
    return stmt


@router.get("")
async def list_projects(
    status: str | None = None,
    department_id: str | None = None,
    contractor_id: str | None = None,
    category: str | None = None,
    q: str | None = None,
    page: int = 1,
    page_size: int = 12,
    db: AsyncSession = Depends(get_db),
) -> dict:
    page, page_size = max(1, page), min(48, max(1, page_size))
    base = _apply_filters(select(Project), status, department_id, contractor_id, category, q)
    total = await db.scalar(select(func.count()).select_from(base.subquery()))
    rows = (
        await db.execute(base.order_by(Project.created_at.desc()).offset((page - 1) * page_size).limit(page_size))
    ).scalars().all()
    return {
        "items": [project_out(p) for p in rows],
        "total": int(total or 0),
        "page": page,
        "page_size": page_size,
    }


@router.get("/{project_id}")
async def get_project(project_id: str, db: AsyncSession = Depends(get_db)) -> dict:
    p = await _load(db, project_id)
    updates = (
        await db.execute(select(ProjectUpdate).where(ProjectUpdate.project_id == p.id).order_by(ProjectUpdate.created_at.desc()))
    ).scalars().all()
    budgets = (
        await db.execute(select(ProjectBudget).where(ProjectBudget.project_id == p.id).order_by(ProjectBudget.recorded_at.desc()))
    ).scalars().all()
    images = (
        await db.execute(select(ProjectImage).where(ProjectImage.project_id == p.id).order_by(ProjectImage.created_at.asc()))
    ).scalars().all()
    linked = (
        await db.execute(select(Complaint).where(Complaint.project_id == p.id).order_by(Complaint.created_at.desc()).limit(10))
    ).scalars().all()
    out = project_out(p)
    out["updates"] = [project_update_out(u) for u in updates]
    out["budgets"] = [project_budget_out(b) for b in budgets]
    out["images"] = [project_image_out(i) for i in images]
    out["linked_complaints"] = [
        {"id": c.id, "complaint_code": c.complaint_code, "title": c.title, "status": c.status, "category": c.category}
        for c in linked
    ]
    return out


async def _validate_refs(db: AsyncSession, department_id: str | None, contractor_id: str | None) -> None:
    if department_id and await db.get(Department, department_id) is None:
        raise HTTPException(status_code=404, detail="Department not found")
    if contractor_id and await db.get(Contractor, contractor_id) is None:
        raise HTTPException(status_code=404, detail="Contractor not found")


@router.post("")
async def create_project(
    body: ProjectIn,
    admin: User = Depends(require_role("admin")),
    db: AsyncSession = Depends(get_db),
) -> dict:
    if body.status not in PROJECT_STATUSES:
        raise HTTPException(status_code=422, detail=f"Status must be one of {PROJECT_STATUSES}")
    await _validate_refs(db, body.department_id, body.contractor_id)
    if body.start_date and body.expected_end_date and body.expected_end_date <= body.start_date:
        raise HTTPException(status_code=422, detail="Expected completion must be after the start date")
    p = Project(id=str(uuid.uuid4()), **body.model_dump(), created_by=admin.user_id)
    db.add(p)
    if body.sanctioned_budget > 0:
        db.add(ProjectBudget(project_id=p.id, budget_type="sanctioned", amount=body.sanctioned_budget,
                             notes="Sanctioned at project creation", recorded_by=admin.user_id))
    await db.commit()
    await db.refresh(p, ["department", "contractor"])
    return project_out(p)


@router.patch("/{project_id}")
async def update_project(
    project_id: str,
    body: ProjectPatch,
    admin: User = Depends(require_role("admin")),
    db: AsyncSession = Depends(get_db),
) -> dict:
    p = await _load(db, project_id)
    if body.status is not None and body.status not in PROJECT_STATUSES:
        raise HTTPException(status_code=422, detail=f"Status must be one of {PROJECT_STATUSES}")
    data = body.model_dump(exclude_unset=True)
    await _validate_refs(db, data.get("department_id"), data.get("contractor_id"))

    # Budget fields changed here still land in the ledger so history is preserved.
    for field, btype in (("revised_budget", "revised"), ("reported_expenditure", "expenditure")):
        if field in data and data[field] is not None:
            current = float(getattr(p, field) or 0)
            if float(data[field]) != current:
                db.add(ProjectBudget(project_id=p.id, budget_type=btype, amount=data[field],
                                     notes="Updated via project edit", recorded_by=admin.user_id))
    if data.get("status") == "completed" and p.status != "completed":
        data["actual_end_date"] = data.get("actual_end_date") or date.today()

    for k, v in data.items():
        setattr(p, k, v)
    await db.commit()
    await db.refresh(p, ["department", "contractor"])
    return project_out(p)


@router.post("/{project_id}/updates")
async def add_update(
    project_id: str,
    body: ProjectUpdateIn,
    member: User = Depends(require_role("admin", "official")),
    db: AsyncSession = Depends(get_db),
) -> dict:
    p = await _load(db, project_id)
    if not is_official_for_department(member, p) and member.role != "admin":
        raise HTTPException(status_code=403, detail="Only the owning department or an admin can post updates")
    u = ProjectUpdate(project_id=p.id, update_text=body.update_text, progress=body.progress,
                      update_type=body.update_type, created_by=member.user_id)
    if body.progress is not None:
        p.progress = body.progress
        if body.update_type == "milestone" and body.progress == 100 and p.status == "in_progress":
            p.status = "completed"
            p.actual_end_date = date.today()
    db.add(u)
    await db.commit()
    return project_update_out(u)


@router.post("/{project_id}/budgets")
async def add_budget(
    project_id: str,
    body: BudgetIn,
    admin: User = Depends(require_role("admin")),
    db: AsyncSession = Depends(get_db),
) -> dict:
    """Administrator-entered budget records (sanctioned / revised / reported
    expenditure). Reported figures are NOT independently audited - the UI says so."""
    p = await _load(db, project_id)
    row = ProjectBudget(project_id=p.id, budget_type=body.budget_type, amount=body.amount,
                        notes=body.notes, source_document_url=body.source_document_url,
                        recorded_by=admin.user_id)
    db.add(row)
    if body.budget_type == "sanctioned":
        p.sanctioned_budget = body.amount
    elif body.budget_type == "revised":
        p.revised_budget = body.amount
    else:
        p.reported_expenditure = body.amount
    await db.commit()
    return project_budget_out(row)


@router.post("/{project_id}/images")
async def add_project_image(
    project_id: str,
    file_id: str,
    phase: str = "during",
    caption: str | None = None,
    member: User = Depends(require_role("admin", "official")),
    db: AsyncSession = Depends(get_db),
) -> dict:
    p = await _load(db, project_id)
    if not is_official_for_department(member, p) and member.role != "admin":
        raise HTTPException(status_code=403, detail="Only the owning department or an admin can upload photos")
    if phase not in ("before", "during", "after"):
        raise HTTPException(status_code=422, detail="Phase must be before, during or after")
    f = await db.get(StoredFile, file_id)
    if f is None:
        raise HTTPException(status_code=404, detail="Upload the image first (POST /api/files)")
    img = ProjectImage(project_id=p.id, file_id=file_id, phase=phase, caption=caption, uploaded_by=member.user_id)
    db.add(img)
    await db.commit()
    return project_image_out(img)
