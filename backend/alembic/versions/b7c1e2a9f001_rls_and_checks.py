"""Row Level Security + data-integrity CHECK constraints.

Why RLS here: Supabase exposes every table in `public` through its auto-generated
REST API (PostgREST) to anyone holding the project's anon key. CivicTrack never
uses that API - all access goes through the FastAPI backend, which connects as
the table owner and enforces role/ownership rules in code. Enabling RLS with no
policies for the `anon` / `authenticated` roles therefore closes the public REST
surface entirely (deny-by-default), while the owner connection is unaffected.

Revision ID: b7c1e2a9f001
Revises: 40d79796fd50
"""

from alembic import op

revision = "b7c1e2a9f001"
down_revision = "40d79796fd50"
branch_labels = None
depends_on = None

TABLES = [
    "departments", "contractors", "users", "projects", "project_budgets",
    "project_updates", "project_images", "complaints", "complaint_images",
    "assignments", "status_history", "comments", "verifications", "files",
]

CHECKS = [
    ("users", "ck_users_role", "role IN ('admin','official','citizen')"),
    ("users", "ck_users_official_has_department", "role <> 'official' OR department_id IS NOT NULL"),
    ("projects", "ck_projects_status",
     "status IN ('proposed','approved','in_progress','delayed','completed','cancelled')"),
    ("projects", "ck_projects_progress", "progress BETWEEN 0 AND 100"),
    ("projects", "ck_projects_money",
     "sanctioned_budget >= 0 AND reported_expenditure >= 0 AND (revised_budget IS NULL OR revised_budget >= 0)"),
    ("projects", "ck_projects_coords", "latitude BETWEEN -90 AND 90 AND longitude BETWEEN -180 AND 180"),
    ("projects", "ck_projects_dates",
     "start_date IS NULL OR expected_end_date IS NULL OR expected_end_date > start_date"),
    ("project_budgets", "ck_budgets_type", "budget_type IN ('sanctioned','revised','expenditure')"),
    ("project_budgets", "ck_budgets_amount", "amount > 0"),
    ("project_updates", "ck_updates_type", "update_type IN ('note','milestone','delay')"),
    ("project_images", "ck_project_images_phase", "phase IN ('before','during','after')"),
    ("complaints", "ck_complaints_status",
     "status IN ('submitted','under_review','assigned','in_progress','resolved','rejected')"),
    ("complaints", "ck_complaints_priority", "priority IN ('low','medium','high','critical')"),
    ("complaints", "ck_complaints_category",
     "category IN ('Road/Pothole','Drainage','Garbage/Waste Management','Streetlight',"
     "'Water Supply','Public Property Damage','Other')"),
    ("complaints", "ck_complaints_coords", "latitude BETWEEN -90 AND 90 AND longitude BETWEEN -180 AND 180"),
    ("complaint_images", "ck_complaint_images_type", "image_type IN ('evidence','resolution')"),
    ("verifications", "ck_verifications_verdict", "verdict IN ('verified','not_resolved')"),
]


def upgrade() -> None:
    for table, name, expr in CHECKS:
        op.create_check_constraint(name, table, expr)
    for t in TABLES:
        op.execute(f'ALTER TABLE public."{t}" ENABLE ROW LEVEL SECURITY')
        # Belt and braces: the public REST roles get no table privileges at all.
        op.execute(f'REVOKE ALL ON public."{t}" FROM anon, authenticated')
    op.execute("REVOKE ALL ON public.alembic_version FROM anon, authenticated")
    op.execute("ALTER TABLE public.alembic_version ENABLE ROW LEVEL SECURITY")


def downgrade() -> None:
    op.execute("ALTER TABLE public.alembic_version DISABLE ROW LEVEL SECURITY")
    for t in TABLES:
        op.execute(f'ALTER TABLE public."{t}" DISABLE ROW LEVEL SECURITY')
    for table, name, _ in reversed(CHECKS):
        op.drop_constraint(name, table, type_="check")
