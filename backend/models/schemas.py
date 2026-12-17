"""Pydantic v2 request/response schemas + ORM->dict serializers.

SYNC RULE: every model here has a hand-written TS interface in
frontend/src/lib/types.ts. Change one, change the other in the same edit.
Serializers build plain JSON-safe dicts (Decimal -> float, aware datetimes pass
through as ISO strings).
"""

from datetime import date, datetime
from typing import Literal

from pydantic import BaseModel, Field

from models_db import (
    ComplaintRemoval,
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
    StoredFile,
    User,
    Verification,
)

PROJECT_STATUSES = ["proposed", "approved", "in_progress", "delayed", "completed", "cancelled"]
COMPLAINT_STATUSES = ["submitted", "under_review", "assigned", "in_progress", "resolved", "rejected"]
COMPLAINT_CATEGORIES = [
    "Road/Pothole",
    "Drainage",
    "Garbage/Waste Management",
    "Streetlight",
    "Water Supply",
    "Public Property Damage",
    "Other",
]
PRIORITIES = ["low", "medium", "high", "critical"]


# ---------- users / auth ----------
class MeOut(BaseModel):
    user_id: str
    email: str | None = None
    full_name: str | None = None
    role: str
    department_id: str | None = None
    department_name: str | None = None
    env: str | None = None


class ProfileIn(BaseModel):
    full_name: str = Field(min_length=1, max_length=160)


class UserRoleIn(BaseModel):
    role: str | None = None
    department_id: str | None = None


def user_out(u: User) -> dict:
    return {
        "user_id": u.user_id,
        "email": u.email,
        "full_name": u.full_name,
        "role": u.role,
        "department_id": u.department_id,
        "department_name": u.department.name if u.department else None,
        "env": u.env,
        "created_at": u.created_at,
    }


# ---------- departments ----------
class DepartmentIn(BaseModel):
    name: str = Field(min_length=2, max_length=160)
    code: str = Field(min_length=2, max_length=24)
    description: str | None = None
    head_official: str | None = None
    email: str | None = None
    phone: str | None = None


def department_out(d: Department, project_count: int = 0, open_complaints: int = 0, total_budget: float = 0) -> dict:
    return {
        "id": d.id, "name": d.name, "code": d.code, "description": d.description,
        "head_official": d.head_official, "email": d.email, "phone": d.phone,
        "created_at": d.created_at,
        "project_count": project_count, "open_complaints": open_complaints,
        "total_budget": total_budget,
    }


# ---------- contractors ----------
class ContractorIn(BaseModel):
    name: str = Field(min_length=2, max_length=200)
    registration_no: str | None = None
    contact_person: str | None = None
    email: str | None = None
    phone: str | None = None
    address: str | None = None
    rating: float | None = Field(default=None, ge=0, le=5)


def contractor_out(c: Contractor, project_count: int = 0, total_value: float = 0) -> dict:
    return {
        "id": c.id, "name": c.name, "registration_no": c.registration_no,
        "contact_person": c.contact_person, "email": c.email, "phone": c.phone,
        "address": c.address, "rating": c.rating, "blacklisted": c.blacklisted,
        "created_at": c.created_at, "project_count": project_count, "total_value": total_value,
    }


# ---------- projects ----------
class ProjectIn(BaseModel):
    name: str = Field(min_length=3, max_length=240)
    description: str | None = None
    category: str | None = Field(default=None, max_length=60)
    location_name: str = Field(min_length=2, max_length=240)
    latitude: float = Field(ge=-90, le=90)
    longitude: float = Field(ge=-180, le=180)
    department_id: str | None = None
    contractor_id: str | None = None
    sanctioned_budget: float = Field(default=0, ge=0)
    start_date: date | None = None
    expected_end_date: date | None = None
    status: str = "proposed"
    progress: int = Field(default=0, ge=0, le=100)


class ProjectPatch(BaseModel):
    name: str | None = Field(default=None, min_length=3, max_length=240)
    description: str | None = None
    category: str | None = None
    location_name: str | None = None
    latitude: float | None = Field(default=None, ge=-90, le=90)
    longitude: float | None = Field(default=None, ge=-180, le=180)
    department_id: str | None = None
    contractor_id: str | None = None
    sanctioned_budget: float | None = Field(default=None, ge=0)
    revised_budget: float | None = Field(default=None, ge=0)
    reported_expenditure: float | None = Field(default=None, ge=0)
    start_date: date | None = None
    expected_end_date: date | None = None
    actual_end_date: date | None = None
    status: str | None = None
    progress: int | None = Field(default=None, ge=0, le=100)


class ProjectUpdateIn(BaseModel):
    update_text: str = Field(min_length=3, max_length=2000)
    progress: int | None = Field(default=None, ge=0, le=100)
    update_type: Literal["note", "milestone", "delay"] = "note"


class BudgetIn(BaseModel):
    budget_type: Literal["sanctioned", "revised", "expenditure"]
    amount: float = Field(gt=0)
    notes: str | None = None
    source_document_url: str | None = None


def _money(v) -> float:
    return float(v) if v is not None else 0.0


def project_out(p: Project) -> dict:
    budget = float(p.revised_budget) if p.revised_budget else float(p.sanctioned_budget or 0)
    return {
        "id": p.id, "name": p.name, "description": p.description, "category": p.category,
        "location_name": p.location_name, "latitude": p.latitude, "longitude": p.longitude,
        "department_id": p.department_id,
        "department_name": p.department.name if p.department else None,
        "department_code": p.department.code if p.department else None,
        "contractor_id": p.contractor_id,
        "contractor_name": p.contractor.name if p.contractor else None,
        "sanctioned_budget": _money(p.sanctioned_budget),
        "revised_budget": _money(p.revised_budget) if p.revised_budget is not None else None,
        "reported_expenditure": _money(p.reported_expenditure),
        "start_date": p.start_date, "expected_end_date": p.expected_end_date,
        "actual_end_date": p.actual_end_date, "progress": p.progress, "status": p.status,
        "created_at": p.created_at,
        "active_budget": budget,
        "remaining_budget": max(0.0, budget - float(p.reported_expenditure or 0)),
        "utilization": round(float(p.reported_expenditure or 0) / budget * 100, 1) if budget > 0 else 0.0,
    }


def project_budget_out(b: ProjectBudget) -> dict:
    return {
        "id": b.id, "project_id": b.project_id, "budget_type": b.budget_type,
        "amount": _money(b.amount), "notes": b.notes,
        "source_document_url": b.source_document_url,
        "recorded_at": b.recorded_at,
    }


def project_update_out(u: ProjectUpdate) -> dict:
    return {
        "id": u.id, "project_id": u.project_id, "update_text": u.update_text,
        "progress": u.progress, "update_type": u.update_type, "created_at": u.created_at,
    }


def image_url_of(img: ProjectImage | ComplaintImage) -> str | None:
    if getattr(img, "image_url", None):
        return img.image_url
    if img.file_id:
        return f"https://civictrack-jbbg.onrender.com/api/files/{img.file_id}"
    return None


def project_image_out(i: ProjectImage) -> dict:
    return {
        "id": i.id, "project_id": i.project_id, "url": image_url_of(i),
        "phase": i.phase, "caption": i.caption, "created_at": i.created_at,
    }


# ---------- complaints ----------
class ComplaintIn(BaseModel):
    title: str = Field(min_length=5, max_length=240)
    description: str = Field(min_length=10, max_length=4000)
    category: str
    location_name: str = Field(min_length=2, max_length=240)
    latitude: float = Field(ge=-90, le=90)
    longitude: float = Field(ge=-180, le=180)
    ward: str | None = Field(default=None, max_length=60)
    project_id: str | None = None


class ComplaintRemoveIn(BaseModel):
    """Admin removal of a complaint - a reason is mandatory and kept in the audit log."""
    reason: str = Field(min_length=5, max_length=500)


class ComplaintSelfPatch(BaseModel):
    """What a citizen may edit on their OWN complaint while it is still fresh."""
    title: str | None = Field(default=None, min_length=5, max_length=240)
    description: str | None = Field(default=None, min_length=10, max_length=4000)
    category: str | None = None
    location_name: str | None = None
    latitude: float | None = Field(default=None, ge=-90, le=90)
    longitude: float | None = Field(default=None, ge=-180, le=180)
    ward: str | None = None
    priority: str | None = None  # admin-only override of the AI suggestion (enforced in the route)


class ComplaintStatusIn(BaseModel):
    status: str
    note: str | None = None
    resolution_note: str | None = Field(default=None, max_length=2000)


class AssignIn(BaseModel):
    department_id: str
    official_id: str | None = None
    note: str | None = None


class VerifyIn(BaseModel):
    verdict: Literal["verified", "not_resolved"]
    feedback: str | None = Field(default=None, max_length=2000)


class CommentIn(BaseModel):
    comment: str = Field(min_length=1, max_length=2000)


def complaint_out(c: Complaint) -> dict:
    return {
        "id": c.id, "complaint_code": c.complaint_code, "title": c.title,
        "description": c.description, "category": c.category, "priority": c.priority,
        "priority_source": c.priority_source, "status": c.status,
        "location_name": c.location_name, "latitude": c.latitude, "longitude": c.longitude,
        "ward": c.ward, "user_id": c.user_id, "project_id": c.project_id,
        "department_id": c.department_id,
        "department_name": c.department.name if c.department else None,
        "official_id": c.official_id, "resolution_note": c.resolution_note,
        "resolved_at": c.resolved_at, "ai_category": c.ai_category,
        "ai_confidence": c.ai_confidence, "created_at": c.created_at, "updated_at": c.updated_at,
    }


def complaint_image_out(i: ComplaintImage) -> dict:
    return {
        "id": i.id, "complaint_id": i.complaint_id, "url": image_url_of(i),
        "image_type": i.image_type, "created_at": i.created_at,
    }


def status_history_out(h: StatusHistory) -> dict:
    return {
        "id": h.id, "complaint_id": h.complaint_id, "old_status": h.old_status,
        "new_status": h.new_status, "changed_by": h.changed_by, "note": h.note,
        "created_at": h.created_at,
    }


def comment_out(c: Comment) -> dict:
    return {
        "id": c.id, "complaint_id": c.complaint_id, "user_id": c.user_id,
        "author_name": c.author_name, "author_role": c.author_role,
        "comment": c.comment, "created_at": c.created_at,
    }


def verification_out(v: Verification) -> dict:
    return {
        "id": v.id, "complaint_id": v.complaint_id, "user_id": v.user_id,
        "verdict": v.verdict, "feedback": v.feedback, "created_at": v.created_at,
    }


def assignment_out(a: Assignment) -> dict:
    return {
        "id": a.id, "complaint_id": a.complaint_id, "department_id": a.department_id,
        "official_id": a.official_id, "note": a.note, "created_at": a.created_at,
    }


# ---------- files ----------
def file_out(f: StoredFile) -> dict:
    return {
        "id": f.id, "filename": f.filename, "content_type": f.content_type,
        "size": f.size, "url": f"https://civictrack-jbbg.onrender.com/api/files/{f.id}", "created_at": f.created_at,
    }


# ---------- AI ----------
class ClassifyIn(BaseModel):
    text: str = Field(min_length=3, max_length=4000)


# ---------- misc ----------
class StatusOut(BaseModel):
    status: str
    time: datetime


def complaint_removal_out(r: ComplaintRemoval) -> dict:
    return {
        "id": r.id, "complaint_id": r.complaint_id, "complaint_code": r.complaint_code,
        "title": r.title, "category": r.category, "ward": r.ward,
        "status_at_removal": r.status_at_removal, "reason": r.reason,
        "removed_by_name": r.removed_by_name, "created_at": r.created_at,
    }
