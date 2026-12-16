"""Role-aware dashboard aggregate + public transparency stats."""

from fastapi import APIRouter, Depends
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from ai_engine import generate_alerts
from database import get_db
from deps import current_member, effective_role
from models_db import Complaint, Contractor, Department, Project, ProjectBudget, User
from models.schemas import complaint_out, project_out

router = APIRouter(tags=["dashboard"])


async def _alerts(db: AsyncSession, limit: int = 8) -> list[dict]:
    projects = (await db.execute(select(Project))).scalars().all()
    complaints = (await db.execute(select(Complaint))).scalars().all()
    pdicts = [
        {
            "id": p.id, "name": p.name, "status": p.status, "progress": p.progress,
            "start_date": p.start_date, "expected_end_date": p.expected_end_date,
            "sanctioned_budget": float(p.sanctioned_budget or 0),
            "revised_budget": float(p.revised_budget) if p.revised_budget is not None else None,
            "reported_expenditure": float(p.reported_expenditure or 0),
        }
        for p in projects
    ]
    cdicts = [
        {"id": c.id, "category": c.category, "status": c.status, "latitude": c.latitude,
         "longitude": c.longitude, "location_name": c.location_name, "created_at": c.created_at}
        for c in complaints
    ]
    return generate_alerts(pdicts, cdicts)[:limit]


@router.get("/dashboard")
async def dashboard(member: object = Depends(current_member), db: AsyncSession = Depends(get_db)) -> dict:
    role = effective_role(member.role)

    if role == "citizen":
        mine = select(Complaint).where(Complaint.user_id == member.user_id)
        by_status = dict((await db.execute(select(Complaint.status, func.count()).where(Complaint.user_id == member.user_id).group_by(Complaint.status))).all())
        recent = (await db.execute(mine.order_by(Complaint.created_at.desc()).limit(8))).scalars().all()
        recent_projects = (await db.execute(select(Project).order_by(Project.created_at.desc()).limit(4))).scalars().all()
        return {
            "role": role,
            "kpis": {
                "my_total": sum(by_status.values()),
                "my_open": sum(v for k, v in by_status.items() if k not in ("resolved", "rejected")),
                "my_resolved": by_status.get("resolved", 0),
                "my_verified": 0,
            },
            "complaints_by_status": by_status,
            "my_complaints": [complaint_out(c) for c in recent],
            "recent_projects": [project_out(p) for p in recent_projects],
        }

    dept_id = getattr(member, "department_id", None)
    if role == "official" and dept_id:
        dept_complaints = select(Complaint).where(Complaint.department_id == dept_id)
        by_status = dict((await db.execute(
            select(Complaint.status, func.count()).where(Complaint.department_id == dept_id).group_by(Complaint.status)
        )).all())
        recent = (await db.execute(dept_complaints.order_by(Complaint.created_at.desc()).limit(10))).scalars().all()
        dept_projects = (await db.execute(
            select(Project).where(Project.department_id == dept_id).order_by(Project.created_at.desc()).limit(6)
        )).scalars().all()
        dept = await db.get(Department, dept_id)
        return {
            "role": role,
            "department": {"id": dept_id, "name": dept.name if dept else None, "code": dept.code if dept else None},
            "kpis": {
                "assigned_total": sum(by_status.values()),
                "open": sum(v for k, v in by_status.items() if k not in ("resolved", "rejected")),
                "resolved": by_status.get("resolved", 0),
                "projects": len(dept_projects),
            },
            "complaints_by_status": by_status,
            "recent_complaints": [complaint_out(c) for c in recent],
            "recent_projects": [project_out(p) for p in dept_projects],
        }

    # Administrator: city-wide picture
    proj_by_status = dict((await db.execute(select(Project.status, func.count()).group_by(Project.status))).all())
    comp_by_status = dict((await db.execute(select(Complaint.status, func.count()).group_by(Complaint.status))).all())
    comp_by_cat = dict((await db.execute(select(Complaint.category, func.count()).group_by(Complaint.category))).all())
    sum_sanctioned = await db.scalar(select(func.coalesce(func.sum(Project.sanctioned_budget), 0)))
    sum_expenditure = await db.scalar(select(func.coalesce(func.sum(Project.reported_expenditure), 0)))
    budget_base = await db.scalar(select(func.coalesce(func.sum(func.coalesce(Project.revised_budget, Project.sanctioned_budget)), 0)))

    dept_budget_rows = (await db.execute(
        select(Department.name,
               func.coalesce(func.sum(func.coalesce(Project.revised_budget, Project.sanctioned_budget)), 0),
               func.coalesce(func.sum(Project.reported_expenditure), 0))
        .outerjoin(Project, Project.department_id == Department.id)
        .group_by(Department.name).order_by(Department.name)
    )).all()

    month = func.to_char(func.date_trunc("month", ProjectBudget.recorded_at), "YYYY-MM")
    monthly = (await db.execute(
        select(month.label("m"), func.coalesce(func.sum(ProjectBudget.amount), 0).label("amt"))
        .where(ProjectBudget.budget_type == "expenditure")
        .group_by("m").order_by("m")
    )).all()

    recent_complaints = (await db.execute(select(Complaint).order_by(Complaint.created_at.desc()).limit(8))).scalars().all()
    recent_projects = (await db.execute(select(Project).order_by(Project.created_at.desc()).limit(6))).scalars().all()
    users_count = await db.scalar(select(func.count()).select_from(User))

    sanctioned = float(sum_sanctioned or 0)
    expenditure = float(sum_expenditure or 0)
    current_budget = float(budget_base or 0)  # revised where present, else sanctioned - same basis as the Budget page
    return {
        "role": role,
        "kpis": {
            "projects_total": sum(proj_by_status.values()),
            "projects_active": proj_by_status.get("in_progress", 0) + proj_by_status.get("delayed", 0),
            "projects_delayed": proj_by_status.get("delayed", 0),
            "complaints_total": sum(comp_by_status.values()),
            "complaints_open": sum(v for k, v in comp_by_status.items() if k not in ("resolved", "rejected")),
            "complaints_resolved": comp_by_status.get("resolved", 0),
            "total_sanctioned": sanctioned,
            "total_expenditure": expenditure,
            "utilization_pct": round(expenditure / current_budget * 100, 1) if current_budget else 0.0,
            "users_count": int(users_count or 0),
        },
        "projects_by_status": proj_by_status,
        "complaints_by_status": comp_by_status,
        "complaints_by_category": comp_by_cat,
        "dept_budget": [{"name": r[0], "budget": float(r[1] or 0), "expenditure": float(r[2] or 0)} for r in dept_budget_rows],
        "monthly_expenditure": [{"month": r[0], "amount": float(r[1] or 0)} for r in monthly],
        "recent_complaints": [complaint_out(c) for c in recent_complaints],
        "recent_projects": [project_out(p) for p in recent_projects],
        "alerts": await _alerts(db),
    }


@router.get("/public-stats")
async def public_stats(db: AsyncSession = Depends(get_db)) -> dict:
    projects_total = await db.scalar(select(func.count()).select_from(Project))
    projects_completed = await db.scalar(select(func.count()).select_from(Project).where(Project.status == "completed"))
    complaints_total = await db.scalar(select(func.count()).select_from(Complaint))
    complaints_resolved = await db.scalar(select(func.count()).select_from(Complaint).where(Complaint.status == "resolved"))
    total_sanctioned = await db.scalar(select(func.coalesce(func.sum(Project.sanctioned_budget), 0)))
    departments_count = await db.scalar(select(func.count()).select_from(Department))
    contractors_count = await db.scalar(select(func.count()).select_from(Contractor))
    return {
        "projects_total": int(projects_total or 0),
        "projects_completed": int(projects_completed or 0),
        "complaints_total": int(complaints_total or 0),
        "complaints_resolved": int(complaints_resolved or 0),
        "total_sanctioned": float(total_sanctioned or 0),
        "departments_count": int(departments_count or 0),
        "contractors_count": int(contractors_count or 0),
    }


def _grade(score: float) -> str:
    return "A" if score >= 80 else "B" if score >= 65 else "C" if score >= 50 else "D" if score >= 35 else "E"


@router.get("/scorecards/wards")
async def ward_scorecards(db: AsyncSession = Depends(get_db)) -> dict:
    """Public ward performance ranking, computed from complaint outcomes only.

    score = 50% resolution rate + 30% speed (avg days to resolve, 0 days = full,
    30+ days = none) + 20% urgent backlog (share of complaints NOT open at high/critical).
    Rejected complaints are excluded. Wards with < 3 complaints are flagged 'limited data'.
    """
    rows = (await db.execute(select(Complaint).where(Complaint.ward.is_not(None), Complaint.status != "rejected"))).scalars().all()
    wards: dict[str, list[Complaint]] = {}
    for c in rows:
        wards.setdefault(c.ward, []).append(c)
    out = []
    for ward, items in wards.items():
        total = len(items)
        resolved = [c for c in items if c.status == "resolved"]
        days = [max(0.0, (c.resolved_at - c.created_at).total_seconds() / 86400) for c in resolved if c.resolved_at]
        avg_days = round(sum(days) / len(days), 1) if days else None
        open_urgent = sum(1 for c in items if c.status != "resolved" and c.priority in ("high", "critical"))
        res_rate = len(resolved) / total
        speed = max(0.0, 1 - avg_days / 30) if avg_days is not None else 0.0
        backlog = 1 - open_urgent / total
        score = round(100 * (0.5 * res_rate + 0.3 * speed + 0.2 * backlog), 1)
        cats: dict[str, int] = {}
        for c in items:
            cats[c.category] = cats.get(c.category, 0) + 1
        out.append({
            "ward": ward, "total": total, "resolved": len(resolved), "open": total - len(resolved),
            "open_urgent": open_urgent, "resolution_rate": round(100 * res_rate, 1),
            "avg_resolution_days": avg_days, "score": score, "grade": _grade(score),
            "top_category": max(cats, key=cats.get), "limited_data": total < 3,
        })
    out.sort(key=lambda w: (w["limited_data"], -w["score"], -w["total"]))
    for i, w in enumerate(out, start=1):
        w["rank"] = i
    return {
        "wards": out,
        "method": "Score = 50% resolution rate + 30% resolution speed (0 days best, 30+ days scores zero) + 20% urgent backlog (open high/critical complaints lower it). Rejected complaints excluded; wards with fewer than 3 complaints are shown as limited data and ranked last.",
    }
