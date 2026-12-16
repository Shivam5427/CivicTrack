"""AI endpoints: explainable complaint classification + city-wide alert generation.

Alerts are computed live from current data (transparent, reproducible) and never
accuse anyone of wrongdoing - they flag patterns for human review."""

from datetime import datetime, timezone

from fastapi import APIRouter, Depends
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from ai_engine import MODEL_INFO, classify_complaint, generate_alerts
from database import get_db
from deps import require_role
from models.schemas import ClassifyIn
from models_db import Complaint, Project

router = APIRouter(prefix="/ai", tags=["ai"])


@router.post("/classify")
async def classify(body: ClassifyIn, member: object = Depends(require_role("admin", "official", "citizen"))) -> dict:
    return classify_complaint(body.text)


@router.get("/alerts")
async def alerts(db: AsyncSession = Depends(get_db)) -> dict:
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
        {
            "id": c.id, "category": c.category, "status": c.status,
            "latitude": c.latitude, "longitude": c.longitude,
            "location_name": c.location_name, "created_at": c.created_at,
        }
        for c in complaints
    ]
    alerts = generate_alerts(pdicts, cdicts)
    return {"alerts": alerts, "generated_at": datetime.now(timezone.utc), "model_info": MODEL_INFO}


@router.get("/model-info")
async def model_info() -> dict:
    return MODEL_INFO
