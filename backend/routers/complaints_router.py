"""Civic grievances: public read (transparency), role-aware writes.

- Citizens file complaints (priority/category AI-suggested server-side) and may
  edit only their OWN complaint while it is still 'submitted'; they verify (or
  reject) the resolution of their own complaint.
- Officials act only on complaints assigned to their department.
- Admins assign, override AI priority, and can move anything.
"""

import secrets
import uuid
from datetime import date, datetime, timezone

from fastapi import APIRouter, Depends, HTTPException, Request
from sqlalchemy import delete, func, or_, select
from sqlalchemy.ext.asyncio import AsyncSession

from ai_engine import classify_complaint
from clerk_auth import require_user
from database import get_db
from deps import current_member, is_official_for_department, require_role
from models_db import (
    Assignment,
    Comment,
    Complaint,
    ComplaintImage,
    Department,
    Project,
    StoredFile,
    ComplaintRemoval,
    User,
    Verification,
)
from models.schemas import (
    COMPLAINT_CATEGORIES,
    COMPLAINT_STATUSES,
    PRIORITIES,
    AssignIn,
    CommentIn,
    ComplaintIn,
    ComplaintRemoveIn,
    ComplaintSelfPatch,
    ComplaintStatusIn,
    VerifyIn,
    assignment_out,
    comment_out,
    complaint_image_out,
    complaint_out,
    complaint_removal_out,
    status_history_out,
    verification_out,
)
from models_db import StatusHistory

router = APIRouter(prefix="/complaints", tags=["complaints"])

# Officials move work forward; assignment is an admin decision, rejection is an admin call.
OFFICIAL_TRANSITIONS = {"assigned": ["in_progress"], "in_progress": ["resolved"]}


async def _load(db: AsyncSession, complaint_id: str) -> Complaint:
    c = await db.get(Complaint, complaint_id)
    if c is None:
        raise HTTPException(status_code=404, detail="Complaint not found")
    return c


def _new_code() -> str:
    return f"CT-{date.today().year}-{secrets.token_hex(3).upper()}"


async def optional_member(request: Request) -> User | None:
    """Public list endpoint: an anonymous visitor sees everything (transparency);
    signed-in callers additionally get 'mine' filtering."""
    try:
        user = require_user(request)
    except HTTPException:
        return None
    try:
        return await current_member(user=user)
    except HTTPException as exc:
        if exc.status_code in (401, 503):
            return None
        raise


@router.get("")
async def list_complaints(
    request: Request,
    status: str | None = None,
    category: str | None = None,
    priority: str | None = None,
    department_id: str | None = None,
    project_id: str | None = None,
    mine: int = 0,
    q: str | None = None,
    page: int = 1,
    page_size: int = 12,
    db: AsyncSession = Depends(get_db),
) -> dict:
    page, page_size = max(1, page), min(48, max(1, page_size))
    stmt = select(Complaint)
    if status:
        stmt = stmt.where(Complaint.status == status)
    if category:
        stmt = stmt.where(Complaint.category == category)
    if priority:
        stmt = stmt.where(Complaint.priority == priority)
    if department_id:
        stmt = stmt.where(Complaint.department_id == department_id)
    if project_id:
        stmt = stmt.where(Complaint.project_id == project_id)
    if q:
        like = f"%{q}%"
        stmt = stmt.where(or_(Complaint.title.ilike(like), Complaint.description.ilike(like), Complaint.complaint_code.ilike(like)))
    if mine:
        member = await optional_member(request)
        if member is None:
            raise HTTPException(status_code=401, detail="Sign in to see your complaints")
        stmt = stmt.where(Complaint.user_id == member.user_id)
    total = await db.scalar(select(func.count()).select_from(stmt.subquery()))
    rows = (
        await db.execute(stmt.order_by(Complaint.created_at.desc()).offset((page - 1) * page_size).limit(page_size))
    ).scalars().all()
    return {
        "items": [complaint_out(c) for c in rows],
        "total": int(total or 0),
        "page": page,
        "page_size": page_size,
    }


@router.get("/{complaint_id}")
async def get_complaint(complaint_id: str, db: AsyncSession = Depends(get_db)) -> dict:
    c = await _load(db, complaint_id)
    images = (
        await db.execute(select(ComplaintImage).where(ComplaintImage.complaint_id == c.id).order_by(ComplaintImage.created_at.asc()))
    ).scalars().all()
    history = (
        await db.execute(select(StatusHistory).where(StatusHistory.complaint_id == c.id).order_by(StatusHistory.created_at.asc()))
    ).scalars().all()
    comments = (
        await db.execute(select(Comment).where(Comment.complaint_id == c.id).order_by(Comment.created_at.asc()))
    ).scalars().all()
    verifications = (
        await db.execute(select(Verification).where(Verification.complaint_id == c.id))
    ).scalars().all()
    assignment = (
        await db.execute(select(Assignment).where(Assignment.complaint_id == c.id).order_by(Assignment.created_at.desc()))
    ).scalars().first()
    reporter = await db.scalar(select(User).where(User.user_id == c.user_id))
    official = await db.scalar(select(User).where(User.user_id == c.official_id)) if c.official_id else None

    out = complaint_out(c)
    out["reporter_name"] = (reporter.full_name if reporter else None) or "Anonymous citizen"
    out["assigned_official_name"] = official.full_name if official else None
    out["images"] = [complaint_image_out(i) for i in images]
    out["history"] = [status_history_out(h) for h in history]
    out["comments"] = [comment_out(cm) for cm in comments]
    out["verifications"] = [verification_out(v) for v in verifications]
    out["assignment"] = assignment_out(assignment) if assignment else None
    return out


@router.post("")
async def create_complaint(
    body: ComplaintIn,
    member: User = Depends(require_role("admin", "official", "citizen")),
    db: AsyncSession = Depends(get_db),
) -> dict:
    if body.category not in COMPLAINT_CATEGORIES:
        raise HTTPException(status_code=422, detail=f"Category must be one of {COMPLAINT_CATEGORIES}")
    if body.project_id and await db.get(Project, body.project_id) is None:
        raise HTTPException(status_code=404, detail="Linked project not found")

    # Server-side AI suggestion is the source of truth (the client previewed it via /api/ai/classify).
    suggestion = classify_complaint(f"{body.title}. {body.description}")
    c = Complaint(
        id=str(uuid.uuid4()),
        complaint_code=_new_code(),
        title=body.title.strip(),
        description=body.description.strip(),
        category=body.category,
        priority=suggestion["suggested_priority"],
        priority_source="ai",
        status="submitted",
        location_name=body.location_name.strip(),
        latitude=body.latitude,
        longitude=body.longitude,
        ward=body.ward,
        user_id=member.user_id,
        project_id=body.project_id,
        ai_category=suggestion["category"],
        ai_confidence=suggestion["confidence"],
    )
    db.add(c)
    db.add(StatusHistory(complaint_id=c.id, old_status=None, new_status="submitted",
                         changed_by=member.user_id, note="Complaint submitted"))
    await db.commit()
    out = complaint_out(c)
    out["ai_suggestion"] = suggestion
    return out


@router.patch("/{complaint_id}")
async def patch_complaint(
    complaint_id: str,
    body: ComplaintSelfPatch,
    member: User = Depends(require_role("admin", "official", "citizen")),
    db: AsyncSession = Depends(get_db),
) -> dict:
    c = await _load(db, complaint_id)
    data = body.model_dump(exclude_unset=True)

    if member.role == "admin":
        # Admin override of the AI priority suggestion; everything else flows via dedicated routes.
        allowed = {k: v for k, v in data.items() if k in ("priority",)}
        if "priority" in allowed:
            if allowed["priority"] not in PRIORITIES:
                raise HTTPException(status_code=422, detail=f"Priority must be one of {PRIORITIES}")
            c.priority = allowed["priority"]
            c.priority_source = "admin"
        await db.commit()
        return complaint_out(c)

    if c.user_id != member.user_id:
        # Other citizens' complaints are not yours to edit (existence is public, so 403, not 404).
        raise HTTPException(status_code=403, detail="You can only edit your own complaint")
    if c.status != "submitted":
        raise HTTPException(status_code=403, detail="This complaint has entered review - it can no longer be edited")
    if "priority" in data:
        raise HTTPException(status_code=403, detail="Only administrators can override priority")
    if data.get("category") and data["category"] not in COMPLAINT_CATEGORIES:
        raise HTTPException(status_code=422, detail=f"Category must be one of {COMPLAINT_CATEGORIES}")
    for k, v in data.items():
        setattr(c, k, v)
    await db.commit()
    return complaint_out(c)


@router.post("/{complaint_id}/assign")
async def assign_complaint(
    complaint_id: str,
    body: AssignIn,
    admin: User = Depends(require_role("admin")),
    db: AsyncSession = Depends(get_db),
) -> dict:
    c = await _load(db, complaint_id)
    dept = await db.get(Department, body.department_id)
    if dept is None:
        raise HTTPException(status_code=404, detail="Department not found")
    if body.official_id:
        official = await db.scalar(select(User).where(User.user_id == body.official_id))
        if official is None or official.department_id != body.department_id:
            raise HTTPException(status_code=422, detail="Official must belong to the assigned department")
    c.department_id = body.department_id
    c.official_id = body.official_id
    if c.status in ("submitted", "under_review"):
        old = c.status
        c.status = "assigned"
        db.add(StatusHistory(complaint_id=c.id, old_status=old, new_status="assigned",
                             changed_by=admin.user_id, note=f"Assigned to {dept.name}"))
    db.add(Assignment(complaint_id=c.id, department_id=body.department_id,
                      official_id=body.official_id, assigned_by=admin.user_id, note=body.note))
    await db.commit()
    await db.refresh(c, ["department"])
    return complaint_out(c)


@router.post("/{complaint_id}/status")
async def set_status(
    complaint_id: str,
    body: ComplaintStatusIn,
    member: User = Depends(require_role("admin", "official")),
    db: AsyncSession = Depends(get_db),
) -> dict:
    c = await _load(db, complaint_id)
    if body.status not in COMPLAINT_STATUSES:
        raise HTTPException(status_code=422, detail=f"Status must be one of {COMPLAINT_STATUSES}")
    if member.role != "admin":
        if not is_official_for_department(member, c):
            raise HTTPException(status_code=403, detail="Only complaints assigned to your department can be updated")
        if body.status not in OFFICIAL_TRANSITIONS.get(c.status, []):
            allowed = OFFICIAL_TRANSITIONS.get(c.status, [])
            raise HTTPException(status_code=403,
                                detail=f"From '{c.status}' you may only move to {allowed or 'nothing'}; ask the admin")
    if body.status == "resolved" and not (body.resolution_note or c.resolution_note):
        raise HTTPException(status_code=422, detail="A resolution note is required to resolve a complaint")

    old = c.status
    c.status = body.status
    if body.resolution_note:
        c.resolution_note = body.resolution_note
    if body.status == "resolved":
        c.resolved_at = datetime.now(timezone.utc)
    elif old == "resolved":
        c.resolved_at = None
    db.add(StatusHistory(complaint_id=c.id, old_status=old, new_status=body.status,
                         changed_by=member.user_id, note=body.note))
    await db.commit()
    return complaint_out(c)


@router.post("/{complaint_id}/verify")
async def verify_complaint(
    complaint_id: str,
    body: VerifyIn,
    member: User = Depends(require_role("admin", "official", "citizen")),
    db: AsyncSession = Depends(get_db),
) -> dict:
    c = await _load(db, complaint_id)
    if c.user_id != member.user_id:
        raise HTTPException(status_code=403, detail="Only the person who filed the complaint can verify the resolution")
    if c.status != "resolved":
        raise HTTPException(status_code=409, detail="Only resolved complaints can be verified")
    existing = await db.scalar(select(Verification).where(Verification.complaint_id == c.id, Verification.user_id == member.user_id))
    if existing:
        raise HTTPException(status_code=409, detail="You have already verified this complaint")

    db.add(Verification(complaint_id=c.id, user_id=member.user_id, verdict=body.verdict, feedback=body.feedback))
    if body.verdict == "not_resolved":
        old = c.status
        c.status = "in_progress"
        c.resolved_at = None
        db.add(StatusHistory(complaint_id=c.id, old_status=old, new_status="in_progress",
                             changed_by=member.user_id,
                             note=f"Reopened: citizen feedback - {body.feedback or 'not actually resolved'}"))
    await db.commit()
    return complaint_out(c)


@router.post("/{complaint_id}/comments")
async def add_comment(
    complaint_id: str,
    body: CommentIn,
    member: User = Depends(require_role("admin", "official", "citizen")),
    db: AsyncSession = Depends(get_db),
) -> dict:
    c = await _load(db, complaint_id)
    row = Comment(
        complaint_id=c.id,
        user_id=member.user_id,
        author_name=member.full_name or member.email,
        author_role=member.role,
        comment=body.comment.strip(),
    )
    db.add(row)
    await db.commit()
    return comment_out(row)


@router.post("/{complaint_id}/images")
async def add_complaint_image(
    complaint_id: str,
    file_id: str,
    image_type: str = "evidence",
    member: User = Depends(require_role("admin", "official", "citizen")),
    db: AsyncSession = Depends(get_db),
) -> dict:
    c = await _load(db, complaint_id)
    if image_type not in ("evidence", "resolution"):
        raise HTTPException(status_code=422, detail="image_type must be 'evidence' or 'resolution'")
    if image_type == "evidence" and c.user_id != member.user_id:
        raise HTTPException(status_code=403, detail="Only the submitter can attach evidence photos")
    if image_type == "resolution" and member.role != "admin" and not is_official_for_department(member, c):
        raise HTTPException(status_code=403, detail="Only the assigned department can attach resolution photos")
    f = await db.get(StoredFile, file_id)
    if f is None:
        raise HTTPException(status_code=404, detail="Upload the image first (POST /api/files)")
    row = ComplaintImage(complaint_id=c.id, file_id=file_id, image_type=image_type, uploaded_by=member.user_id)
    db.add(row)
    await db.commit()
    return complaint_image_out(row)


@router.delete("/{complaint_id}")
async def remove_complaint(
    complaint_id: str,
    body: ComplaintRemoveIn,
    member: User = Depends(require_role("admin")),
    db: AsyncSession = Depends(get_db),
) -> dict:
    """Admin-only permanent removal (spam, duplicates, abusive or test entries).
    The complaint and its child rows are deleted; an audit record with the reason is kept."""
    c = await _load(db, complaint_id)
    removal = ComplaintRemoval(
        complaint_id=c.id, complaint_code=c.complaint_code, title=c.title, category=c.category,
        ward=c.ward, status_at_removal=c.status, reason=body.reason.strip(),
        removed_by=member.user_id, removed_by_name=member.full_name or member.email,
    )
    db.add(removal)
    for model in (ComplaintImage, Assignment, StatusHistory, Comment, Verification):
        await db.execute(delete(model).where(model.complaint_id == c.id))
    await db.delete(c)
    await db.commit()
    return complaint_removal_out(removal)


@router.get("/removals/log")
async def removal_log(member: User = Depends(require_role("admin")), db: AsyncSession = Depends(get_db)) -> list[dict]:
    rows = (await db.execute(select(ComplaintRemoval).order_by(ComplaintRemoval.created_at.desc()).limit(100))).scalars().all()
    return [complaint_removal_out(r) for r in rows]
