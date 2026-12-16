"""Idempotent demo-data seed for CivicTrack (Chandigarh, India).

ALL DATA IS FICTIONAL DEMO DATA - not official government information.
Project names, budgets, contractors and complaints are invented for
demonstration; coordinates are real Chandigarh sector locations so the map is
meaningful. Photos are Unsplash stock images clearly captioned as placeholders.

Run:  cd /app/backend && python seed.py           (skips if already seeded)
      cd /app/backend && python seed.py --reset   (wipes demo rows, reseeds)
"""

import asyncio
import random
import sys
import uuid
from datetime import date, datetime, timedelta, timezone

from sqlalchemy import delete, func, select

from database import AsyncSessionLocal
from models_db import (
    Assignment,
    Comment,
    Complaint,
    ComplaintImage,
    Contractor,
    Department,
    Project,
    ProjectBudget,
    ProjectImage,
    ProjectUpdate,
    StatusHistory,
    User,
    Verification,
)

random.seed(42)
TODAY = date.today()
NOW = datetime.now(timezone.utc)
DEMO_CITIZEN = "demo_citizen_seed"  # submitter id for seeded complaints (not a login)

IMG = {
    "road": "https://images.unsplash.com/photo-1724648179736-fef1ae010d6b?w=1200&q=80",
    "flyover": "https://images.unsplash.com/photo-1708358131361-93680cf7b4cf?w=1200&q=80",
    "expressway": "https://images.unsplash.com/photo-1708358131308-c2dad0046a73?w=1200&q=80",
    "city": "https://images.unsplash.com/photo-1590166068416-fd25b2442774?w=1200&q=80",
    "pothole": "https://images.unsplash.com/photo-1515162816999-a0c47dc192f7?w=900&q=80",
    "garbage": "https://images.unsplash.com/photo-1605600659908-0ef719419d41?w=900&q=80",
    "drain": "https://images.unsplash.com/photo-1597655601841-214a4cfe8b2c?w=900&q=80",
    "streetlight": "https://images.unsplash.com/photo-1551009175-15bdf9dcb580?w=900&q=80",
}

DEPARTMENTS = [
    ("MC-ROAD", "Roads & Bridges Wing", "Construction and maintenance of city roads, flyovers and footpaths.", "Er. R. K. Sharma"),
    ("MC-SAN", "Sanitation Department", "Solid waste collection, street sweeping and waste processing.", "Dr. Meera Gill"),
    ("MC-WATER", "Water Supply & Sewerage", "Drinking water distribution, storm water drainage and sewer network.", "Er. Harpreet Singh"),
    ("MC-ELEC", "Electrical (Street Lighting)", "Street lighting, park lighting and public electrical assets.", "Er. Anil Verma"),
    ("PWD", "Public Works Department", "Public buildings, community centres and civic property.", "Er. Sunita Rao"),
    ("MC-HORT", "Horticulture Wing", "Parks, green belts, roadside plantation and tree care.", "Sh. Gurdeep Bains"),
]

CONTRACTORS = [
    ("Shivalik Infra Projects Pvt Ltd", "CHD/INF/2019/0412", "Rajiv Malhotra", 4.3),
    ("Tricity Roadways & Co.", "CHD/RD/2017/0098", "Amandeep Kaur", 3.8),
    ("Sukhna Hydro Engineering", "CHD/WTR/2020/0221", "Vikram Chauhan", 4.1),
    ("Northern Lumen Electricals", "CHD/ELC/2018/0157", "Neha Bhatia", 3.5),
    ("Rock Garden Builders LLP", "CHD/BLD/2021/0333", "Sandeep Arora", 2.9),
    ("GreenBelt Landscapes", "CHD/HRT/2022/0045", "Pooja Sethi", 4.6),
]

# name, dept, contractor idx, location, lat, lon, category, sanctioned(₹), revised, spent, start_offset_days, duration_days, progress, status
PROJECTS = [
    ("Madhya Marg Road Resurfacing (Sector 7-26 stretch)", "MC-ROAD", 1, "Madhya Marg, Sector 7", 30.7333, 76.7900, "Roads", 42_000_000, None, 31_500_000, -210, 300, 72, "in_progress"),
    ("Tribune Chowk Flyover Approach Works", "MC-ROAD", 0, "Tribune Chowk, Sector 29", 30.7046, 76.8013, "Flyover", 1_850_000_000, 2_340_000_000, 1_420_000_000, -620, 720, 41, "delayed"),
    ("Sector 17 Plaza Pedestrian Upgrade", "PWD", 4, "Sector 17 Plaza", 30.7398, 76.7827, "Public Space", 68_000_000, None, 66_000_000, -400, 365, 96, "in_progress"),
    ("Sukhna Lake Promenade Drainage Upgrade", "MC-WATER", 2, "Sukhna Lake, Sector 1", 30.7421, 76.8188, "Drainage", 95_000_000, None, 22_000_000, -120, 420, 24, "in_progress"),
    ("LED Streetlight Retrofit - Southern Sectors", "MC-ELEC", 3, "Sector 44, Chandigarh", 30.7120, 76.7600, "Streetlights", 120_000_000, None, 120_000_000, -540, 365, 100, "completed"),
    ("Dhanas Water Treatment Plant Augmentation", "MC-WATER", 2, "Dhanas, Chandigarh", 30.7680, 76.7480, "Water Supply", 310_000_000, 365_000_000, 290_000_000, -500, 540, 58, "delayed"),
    ("Sector 22 Market Parking & Footpath Redesign", "MC-ROAD", 1, "Sector 22 Market", 30.7330, 76.7735, "Roads", 54_000_000, None, 0, 30, 270, 0, "approved"),
    ("Rock Garden Heritage Walkway Restoration", "PWD", 4, "Rock Garden, Sector 1", 30.7525, 76.8072, "Heritage", 28_000_000, None, 0, 90, 240, 0, "proposed"),
    ("Industrial Area Phase-I Storm Water Drain", "MC-WATER", 2, "Industrial Area Phase I", 30.7046, 76.7966, "Drainage", 140_000_000, None, 61_000_000, -260, 360, 38, "in_progress"),
    ("Sector 35 Community Centre Renovation", "PWD", 4, "Sector 35, Chandigarh", 30.7230, 76.7600, "Public Buildings", 36_000_000, None, 35_200_000, -330, 300, 64, "delayed"),
    ("Leisure Valley Green Belt Rejuvenation", "MC-HORT", 5, "Leisure Valley, Sector 10", 30.7520, 76.7880, "Parks", 18_000_000, None, 9_100_000, -150, 300, 55, "in_progress"),
    ("Manimajra Ring Road Widening", "MC-ROAD", 0, "Manimajra, Chandigarh", 30.7180, 76.8360, "Roads", 260_000_000, None, 4_000_000, -60, 600, 3, "cancelled"),
]

# title, description, category, location, lat, lon, ward, status, project idx or None, days_ago
COMPLAINTS = [
    ("Deep pothole near Sector 7 market crossing", "Huge pothole on the main road near the bus stop, two wheelers are skidding every evening.", "Road/Pothole", "Madhya Marg, Sector 7", 30.7341, 76.7912, "Ward 6", "in_progress", 0, 12),
    ("Second pothole on the same Madhya Marg stretch", "Road surface caved in after the rain, deep crater in the middle of the road near Sector 7.", "Road/Pothole", "Madhya Marg, Sector 7-8", 30.7352, 76.7925, "Ward 6", "assigned", 0, 8),
    ("Uneven tar patch after digging", "Road digging left unfilled for weeks, uneven tar patch near the school gate on Madhya Marg.", "Road/Pothole", "Sector 8 school gate", 30.7329, 76.7896, "Ward 6", "submitted", 0, 3),
    ("Broken road divider at Sector 26", "Broken road divider and missing reflectors - accident risk at night.", "Road/Pothole", "Sector 26 Grain Market", 30.7238, 76.8051, "Ward 11", "resolved", None, 40),
    ("Garbage not collected near Sector 22 market", "Garbage has not been collected for five days near the market, stray cattle spreading trash.", "Garbage/Waste Management", "Sector 22 Market", 30.7335, 76.7742, "Ward 14", "under_review", None, 6),
    ("Overflowing dustbins at Sector 22-B", "Overflowing dustbin, waste scattered on the road, stinking garbage heap in the colony lane.", "Garbage/Waste Management", "Sector 22-B lane", 30.7342, 76.7751, "Ward 14", "assigned", None, 5),
    ("Construction debris dumped on roadside", "Construction debris dumped on the roadside near Sector 22 crossing, nobody is lifting the malba.", "Garbage/Waste Management", "Sector 22/23 crossing", 30.7326, 76.7731, "Ward 14", "submitted", None, 2),
    ("Waterlogging at Industrial Area Phase I", "Choked drain, waterlogging every time it rains, water enters shops in the industrial area.", "Drainage", "Industrial Area Phase I", 30.7052, 76.7975, "Ward 21", "in_progress", 8, 15),
    ("Sewer overflow near Sector 29 houses", "Blocked sewer line, raw sewage overflow on the street, health hazard for children.", "Drainage", "Sector 29-A", 30.7060, 76.8004, "Ward 20", "assigned", None, 4),
    ("Open storm drain near Sukhna path", "Storm water drain cover broken, open drain unattended near the lake promenade.", "Drainage", "Sukhna Lake promenade", 30.7418, 76.8176, "Ward 1", "submitted", 3, 1),
    ("Streetlights dead on Sector 44 inner road", "Streetlight not working for a week, entire stretch is dark at night, women feel unsafe.", "Streetlight", "Sector 44-C", 30.7126, 76.7612, "Ward 28", "resolved", 4, 30),
    ("Flickering streetlight with sparking cable", "Street light flickering continuously, cable sparking near the pole outside house 1203.", "Streetlight", "Sector 35-B", 30.7224, 76.7588, "Ward 26", "in_progress", None, 9),
    ("Park lights off at Leisure Valley", "Lights are off in the park after dusk, walkers feel unsafe on the jogging track.", "Streetlight", "Leisure Valley, Sector 10", 30.7514, 76.7871, "Ward 3", "under_review", 10, 7),
    ("No water supply for three days in Sector 38", "No water supply for three days in our area, tankers not arriving.", "Water Supply", "Sector 38 West", 30.7400, 76.7410, "Ward 32", "assigned", 5, 3),
    ("Pipeline burst on Dakshin Marg", "Water pipeline burst, main leakage wasting thousands of litres near Sector 33.", "Water Supply", "Dakshin Marg, Sector 33", 30.7165, 76.7710, "Ward 24", "resolved", None, 22),
    ("Muddy tap water in Manimajra", "Turbid muddy water coming from the tap, not fit for drinking, families falling ill.", "Water Supply", "Manimajra Housing Complex", 30.7185, 76.8345, "Ward 35", "in_progress", None, 10),
    ("Broken bus queue shelter at Sector 17", "Bus queue shelter glass panel shattered, seats damaged and sharp edges exposed.", "Public Property Damage", "Sector 17 ISBT road", 30.7402, 76.7820, "Ward 9", "resolved", 2, 35),
    ("Damaged boundary wall of govt school", "Boundary wall of the government school damaged, risk of collapse onto the footpath.", "Public Property Damage", "Sector 35 Govt Model School", 30.7236, 76.7607, "Ward 26", "under_review", 9, 11),
    ("Vandalised benches at Rock Garden entry", "Vandalised notice board and broken benches at the Rock Garden entry plaza.", "Public Property Damage", "Rock Garden, Sector 1", 30.7520, 76.8060, "Ward 1", "rejected", 7, 45),
    ("Stray dog menace in Sector 15", "Stray dog menace in our sector, several bite cases reported this month.", "Other", "Sector 15-C", 30.7480, 76.7680, "Ward 10", "submitted", None, 2),
    ("Encroachment blocking footpath", "Encroachment on the footpath by vendors blocking pedestrian movement near Sector 19 market.", "Other", "Sector 19 Sadar Bazaar", 30.7290, 76.7908, "Ward 12", "under_review", None, 14),
    ("Pothole cluster at Tribune Chowk approach", "Entire stretch is full of potholes near the flyover works, vehicles are getting damaged daily.", "Road/Pothole", "Tribune Chowk approach", 30.7050, 76.8020, "Ward 20", "assigned", 1, 6),
    ("Garbage heap behind Sector 22 Kiran cinema", "Plastic bags and litter heap behind the cinema, dustbin not emptied for days.", "Garbage/Waste Management", "Sector 22 Kiran cinema", 30.7338, 76.7738, "Ward 14", "in_progress", None, 9),
]


async def seed(reset: bool = False) -> None:
    async with AsyncSessionLocal() as db:
        existing = await db.scalar(select(func.count()).select_from(Project))
        if existing and not reset:
            print(f"Already seeded ({existing} projects). Use --reset to reseed.")
            return
        if reset:
            for model in (Verification, Comment, StatusHistory, Assignment, ComplaintImage, Complaint,
                          ProjectImage, ProjectUpdate, ProjectBudget, Project):
                await db.execute(delete(model))
            await db.execute(delete(User).where(User.user_id.like("demo_%")))
            # Departments/contractors are kept if real users reference them.
            await db.execute(delete(Contractor))
            await db.commit()

        dept_by_code: dict[str, Department] = {}
        for code, name, desc, head in DEPARTMENTS:
            d = await db.scalar(select(Department).where(Department.code == code))
            if d is None:
                d = Department(id=str(uuid.uuid4()), code=code, name=name, description=desc, head_official=head,
                               email=f"{code.lower().replace('-', '.')}@demo.civictrack.in", phone="+91-172-27400" + str(len(dept_by_code)))
                db.add(d)
            dept_by_code[code] = d

        contractors: list[Contractor] = []
        for name, reg, person, rating in CONTRACTORS:
            c = Contractor(id=str(uuid.uuid4()), name=name, registration_no=reg, contact_person=person,
                           email=f"contact@{name.split()[0].lower()}.demo", phone="+91-98140-" + str(10000 + len(contractors) * 1111),
                           address="Chandigarh (demo address)", rating=rating)
            db.add(c)
            contractors.append(c)
        await db.flush()

        projects: list[Project] = []
        photo_cycle = [IMG["road"], IMG["flyover"], IMG["expressway"], IMG["city"]]
        for i, (name, dcode, cidx, loc, lat, lon, cat, sanc, rev, spent, start_off, dur, prog, status) in enumerate(PROJECTS):
            start = TODAY + timedelta(days=start_off)
            expected = start + timedelta(days=dur)
            p = Project(
                id=str(uuid.uuid4()), name=name,
                description=f"[DEMO DATA] {name}. Fictional project used to demonstrate CivicTrack transparency features.",
                category=cat, location_name=loc, latitude=lat, longitude=lon,
                department_id=dept_by_code[dcode].id, contractor_id=contractors[cidx].id,
                sanctioned_budget=sanc, revised_budget=rev, reported_expenditure=spent,
                start_date=start, expected_end_date=expected,
                actual_end_date=(TODAY - timedelta(days=20)) if status == "completed" else None,
                progress=prog, status=status, created_by="demo_seed",
                created_at=NOW - timedelta(days=max(0, -start_off) + 30),
            )
            db.add(p)
            projects.append(p)
        await db.flush()

        for i, p in enumerate(projects):
            created = p.created_at
            db.add(ProjectBudget(project_id=p.id, budget_type="sanctioned", amount=p.sanctioned_budget,
                                 notes="Sanctioned by Finance Committee (demo record)",
                                 source_document_url="https://example.org/demo/sanction-order.pdf",
                                 recorded_by="demo_seed", recorded_at=created))
            if p.revised_budget:
                db.add(ProjectBudget(project_id=p.id, budget_type="revised", amount=p.revised_budget,
                                     notes="Cost revision after design change (demo record)",
                                     source_document_url="https://example.org/demo/revision-note.pdf",
                                     recorded_by="demo_seed", recorded_at=created + timedelta(days=120)))
            spent = float(p.reported_expenditure or 0)
            if spent > 0:
                # Spread reported expenditure over up to 4 monthly instalments (cumulative values).
                steps = 4
                for k in range(1, steps + 1):
                    db.add(ProjectBudget(project_id=p.id, budget_type="expenditure", amount=round(spent * k / steps, 2),
                                         notes=f"Reported expenditure - running bill #{k} (demo record, not audited)",
                                         recorded_by="demo_seed",
                                         recorded_at=min(NOW, created + timedelta(days=45 * k))))
            if p.status not in ("proposed", "approved", "cancelled"):
                milestones = [
                    (max(5, p.progress // 4), "Site handed over to contractor; mobilisation complete.", "milestone"),
                    (max(10, p.progress // 2), "Phase-1 works underway as per approved drawings.", "note"),
                    (p.progress, "Latest site inspection - progress verified by department engineer.", "milestone"),
                ]
                if p.status == "delayed":
                    milestones.insert(2, (p.progress, "Work slowed due to utility shifting and material shortage.", "delay"))
                for k, (prog, text, utype) in enumerate(milestones):
                    db.add(ProjectUpdate(project_id=p.id, update_text=text, progress=prog, update_type=utype,
                                         created_by="demo_seed", created_at=created + timedelta(days=30 * (k + 1))))
            db.add(ProjectImage(project_id=p.id, image_url=photo_cycle[i % 4], phase="before",
                                caption="Placeholder stock photo (demo) - site before work"))
            if p.progress > 0:
                db.add(ProjectImage(project_id=p.id, image_url=photo_cycle[(i + 1) % 4], phase="during",
                                    caption="Placeholder stock photo (demo) - work in progress"))
            if p.status == "completed":
                db.add(ProjectImage(project_id=p.id, image_url=photo_cycle[(i + 2) % 4], phase="after",
                                    caption="Placeholder stock photo (demo) - completed"))

        cat_dept = {"Road/Pothole": "MC-ROAD", "Drainage": "MC-WATER", "Garbage/Waste Management": "MC-SAN",
                    "Streetlight": "MC-ELEC", "Water Supply": "MC-WATER", "Public Property Damage": "PWD", "Other": "PWD"}
        cat_img = {"Road/Pothole": "pothole", "Garbage/Waste Management": "garbage", "Drainage": "drain", "Streetlight": "streetlight"}
        prio = {"Drainage": "high", "Water Supply": "high", "Other": "low"}
        flow = ["submitted", "under_review", "assigned", "in_progress", "resolved"]

        for n, (title, desc, cat, loc, lat, lon, ward, status, pidx, days_ago) in enumerate(COMPLAINTS):
            created = NOW - timedelta(days=days_ago, hours=random.randint(1, 20))
            dept = dept_by_code[cat_dept[cat]] if status not in ("submitted", "under_review", "rejected") else None
            critical = any(k in desc.lower() for k in ("sewage", "sparking", "collapse", "falling ill"))
            c = Complaint(
                id=str(uuid.uuid4()), complaint_code=f"CT-{created.year}-{1000 + n:04d}",
                title=title, description=desc, category=cat,
                priority="critical" if critical else prio.get(cat, "medium"), priority_source="ai",
                status=status, location_name=loc, latitude=lat, longitude=lon, ward=ward,
                user_id=DEMO_CITIZEN, department_id=dept.id if dept else None,
                project_id=projects[pidx].id if pidx is not None else None,
                resolution_note="Repair completed and site inspected by the department (demo)." if status == "resolved" else None,
                resolved_at=created + timedelta(days=max(1, days_ago // 2)) if status == "resolved" else None,
                ai_category=cat, ai_confidence=round(random.uniform(0.42, 0.91), 2),
                created_at=created, updated_at=created,
            )
            db.add(c)
            await db.flush()
            path = ["submitted", "under_review", "rejected"] if status == "rejected" else flow[: flow.index(status) + 1]
            prev = None
            for k, s in enumerate(path):
                db.add(StatusHistory(complaint_id=c.id, old_status=prev, new_status=s, changed_by="demo_seed",
                                     note={"submitted": "Complaint submitted", "under_review": "Under review by admin",
                                           "assigned": f"Assigned to {dept.name if dept else 'department'}",
                                           "in_progress": "Field team dispatched", "resolved": "Marked resolved by department",
                                           "rejected": "Duplicate of an existing complaint (demo)"}[s],
                                     created_at=created + timedelta(hours=6 * k)))
                prev = s
            if dept:
                db.add(Assignment(complaint_id=c.id, department_id=dept.id, assigned_by="demo_seed",
                                  note="Auto-routed by category (demo)", created_at=created + timedelta(hours=12)))
            if cat in cat_img:
                db.add(ComplaintImage(complaint_id=c.id, image_url=IMG[cat_img[cat]], image_type="evidence",
                                      uploaded_by=DEMO_CITIZEN, created_at=created))
            if status == "resolved":
                db.add(ComplaintImage(complaint_id=c.id, image_url=IMG["road"], image_type="resolution",
                                      uploaded_by="demo_seed", created_at=c.resolved_at))
            if status in ("in_progress", "assigned"):
                db.add(Comment(complaint_id=c.id, user_id="demo_seed", author_name=f"{dept.name if dept else 'Department'} desk",
                               author_role="official", comment="Inspection scheduled; team will visit within 48 hours. (demo)",
                               created_at=created + timedelta(days=1)))

        await db.commit()
        print(f"Seeded {len(DEPARTMENTS)} departments, {len(CONTRACTORS)} contractors, "
              f"{len(PROJECTS)} projects, {len(COMPLAINTS)} complaints (Chandigarh demo data).")


if __name__ == "__main__":
    asyncio.run(seed(reset="--reset" in sys.argv))
