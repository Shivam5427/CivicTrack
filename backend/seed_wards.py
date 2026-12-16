"""Top-up demo complaints so Ward Scorecards have enough volume per ward (fictional, Chandigarh).

Idempotent: codes start with CT-W and are skipped if already present.
Run: cd /app/backend && python seed_wards.py
"""

import asyncio
import random
import uuid
from datetime import datetime, timedelta, timezone

from dotenv import load_dotenv

load_dotenv()

from sqlalchemy import select  # noqa: E402

from database import AsyncSessionLocal  # noqa: E402
from models_db import Assignment, Complaint, Department, StatusHistory  # noqa: E402

DEMO_CITIZEN = "demo_citizen_seed"
CAT_DEPT = {"Road/Pothole": "MC-ROAD", "Drainage": "MC-WATER", "Garbage/Waste Management": "MC-SAN",
            "Streetlight": "MC-ELEC", "Water Supply": "MC-WATER", "Public Property Damage": "PWD"}
FLOW = ["submitted", "under_review", "assigned", "in_progress", "resolved"]

# ward, sector label, lat, lon, [(category, title, status, priority, days_ago, days_to_resolve)]
WARDS = [
    ("Ward 1", "Sector 5", 30.7470, 76.7980, [
        ("Streetlight", "Two poles dark on inner road", "resolved", "medium", 30, 3),
        ("Garbage/Waste Management", "Bin not emptied near park gate", "resolved", "medium", 22, 2),
        ("Road/Pothole", "Small pothole near house 112", "resolved", "low", 14, 4),
    ]),
    ("Ward 3", "Sector 10", 30.7520, 76.7890, [
        ("Drainage", "Road gully blocked with leaves", "resolved", "high", 40, 5),
        ("Water Supply", "Low water pressure in mornings", "resolved", "high", 25, 6),
        ("Streetlight", "Park light timer faulty", "in_progress", "low", 6, None),
    ]),
    ("Ward 9", "Sector 17", 30.7400, 76.7800, [
        ("Public Property Damage", "Broken bench in plaza", "resolved", "low", 35, 9),
        ("Garbage/Waste Management", "Litter after weekend market", "resolved", "medium", 18, 3),
    ]),
    ("Ward 10", "Sector 18", 30.7330, 76.7930, [
        ("Road/Pothole", "Patchwork failing near school", "resolved", "medium", 45, 18),
        ("Drainage", "Waterlogging at market corner", "in_progress", "high", 12, None),
        ("Streetlight", "Light out at bus stop", "assigned", "medium", 5, None),
    ]),
    ("Ward 11", "Sector 26", 30.7240, 76.8060, [
        ("Garbage/Waste Management", "Mandi waste pile not lifted", "resolved", "medium", 28, 7),
        ("Road/Pothole", "Cracked road near grain market gate", "resolved", "medium", 20, 8),
    ]),
    ("Ward 12", "Sector 27", 30.7180, 76.7950, [
        ("Water Supply", "Leaking pipeline on service lane", "resolved", "high", 50, 21),
        ("Road/Pothole", "Sunken manhole cover", "in_progress", "high", 16, None),
        ("Streetlight", "Flickering lights on main road", "under_review", "medium", 3, None),
    ]),
    ("Ward 20", "Sector 29", 30.7070, 76.8010, [
        ("Garbage/Waste Management", "Door-to-door collection skipped", "resolved", "medium", 33, 4),
        ("Streetlight", "Dark stretch near community hall", "resolved", "medium", 19, 5),
    ]),
    ("Ward 21", "Industrial Area Ph I", 30.7050, 76.7970, [
        ("Road/Pothole", "Heavy vehicle ruts on road", "assigned", "high", 21, None),
        ("Public Property Damage", "Damaged footpath tiles", "submitted", "low", 2, None),
    ]),
    ("Ward 24", "Sector 32", 30.7120, 76.7720, [
        ("Drainage", "Drain cover missing near hospital", "resolved", "critical", 15, 1),
        ("Garbage/Waste Management", "Overflowing bin by clinic", "resolved", "medium", 9, 2),
    ]),
    ("Ward 26", "Sector 35", 30.7230, 76.7590, [
        ("Road/Pothole", "Uneven speed breaker", "resolved", "low", 38, 12),
        ("Water Supply", "Contaminated tap water complaint", "in_progress", "critical", 7, None),
    ]),
    ("Ward 28", "Sector 44", 30.7130, 76.7610, [
        ("Garbage/Waste Management", "Garden waste dumped on verge", "resolved", "low", 27, 6),
        ("Road/Pothole", "Edge erosion on inner road", "resolved", "medium", 17, 7),
    ]),
    ("Ward 32", "Sector 38 West", 30.7400, 76.7420, [
        ("Streetlight", "Whole block dark after storm", "resolved", "high", 24, 2),
        ("Drainage", "Slow drain near apartments", "assigned", "medium", 8, None),
    ]),
    ("Ward 35", "Sector 48", 30.6960, 76.7560, [
        ("Road/Pothole", "Deep pothole on dividing road", "in_progress", "high", 26, None),
        ("Garbage/Waste Management", "Garbage point overflowing", "assigned", "medium", 11, None),
    ]),
]


async def main() -> None:
    random.seed(7)
    now = datetime.now(timezone.utc)
    async with AsyncSessionLocal() as db:
        depts = {d.code: d for d in (await db.execute(select(Department))).scalars().all()}
        existing = set((await db.execute(select(Complaint.complaint_code).where(Complaint.complaint_code.like("CT-W%")))).scalars().all())
        added = 0
        for wi, (ward, sector, lat, lon, items) in enumerate(WARDS):
            for ii, (cat, title, status, prio, days_ago, ttr) in enumerate(items):
                code = f"CT-W{wi:02d}-{ii:02d}"
                if code in existing:
                    continue
                created = now - timedelta(days=days_ago, hours=random.randint(1, 12))
                dept = depts.get(CAT_DEPT[cat]) if status not in ("submitted", "under_review") else None
                c = Complaint(
                    id=str(uuid.uuid4()), complaint_code=code, title=title,
                    description=f"{title} in {sector}, Chandigarh. Reported by residents (demo record).",
                    category=cat, priority=prio, priority_source="ai", status=status,
                    location_name=f"{sector}, Chandigarh", latitude=lat + random.uniform(-0.003, 0.003),
                    longitude=lon + random.uniform(-0.003, 0.003), ward=ward, user_id=DEMO_CITIZEN,
                    department_id=dept.id if dept else None,
                    resolution_note="Work completed and verified on site (demo)." if status == "resolved" else None,
                    resolved_at=created + timedelta(days=ttr) if status == "resolved" else None,
                    ai_category=cat, ai_confidence=round(random.uniform(0.5, 0.9), 2),
                    created_at=created, updated_at=created,
                )
                db.add(c)
                await db.flush()
                prev = None
                for k, s in enumerate(FLOW[: FLOW.index(status) + 1]):
                    at = c.resolved_at if s == "resolved" else created + timedelta(hours=6 * k)
                    db.add(StatusHistory(complaint_id=c.id, old_status=prev, new_status=s, changed_by="demo_seed",
                                         note=f"{s.replace('_', ' ').capitalize()} (demo)", created_at=at))
                    prev = s
                if dept:
                    db.add(Assignment(complaint_id=c.id, department_id=dept.id, assigned_by="demo_seed",
                                      note="Auto-routed by category (demo)", created_at=created + timedelta(hours=12)))
                added += 1
        await db.commit()
        print(f"added {added} ward demo complaints")


if __name__ == "__main__":
    asyncio.run(main())
