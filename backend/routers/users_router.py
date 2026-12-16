"""User & role management. Roles are changed ONLY here, by an admin, never by the
user themself (no self-service role changes; grants are capped by rank)."""

import logging

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from database import get_db
from deps import ENV, RANK, ROLES, current_member, effective_role, require_role
from models_db import User
from models.schemas import ProfileIn, UserRoleIn, user_out

logger = logging.getLogger(__name__)
router = APIRouter(prefix="/users", tags=["users"])


@router.get("/me")
async def me(member: User = Depends(current_member)) -> dict:
    out = user_out(member)
    out["is_admin"] = effective_role(member.role) == "admin"
    return out


@router.patch("/me")
async def update_me(
    body: ProfileIn,
    member: User = Depends(current_member),
    db: AsyncSession = Depends(get_db),
) -> dict:
    # `member` comes from current_member's own session - reload it in this one so the write commits.
    me_row = (await db.execute(select(User).where(User.user_id == member.user_id))).scalar_one()
    me_row.full_name = body.full_name.strip()
    await db.commit()
    await db.refresh(me_row, ["department"])
    return user_out(me_row)


@router.get("")
async def list_users(
    admin: User = Depends(require_role("admin")),
    db: AsyncSession = Depends(get_db),
) -> dict:
    # Only this environment's people (a publish copies preview users into Live's DB).
    stmt = select(User).where(User.env.in_([ENV, None])).order_by(User.created_at.desc())
    people = (await db.execute(stmt)).scalars().all()
    return {"roles": ROLES, "users": [user_out(p) for p in people]}


@router.patch("/{user_id}")
async def update_user_role(
    user_id: str,
    body: UserRoleIn,
    admin: User = Depends(require_role("admin")),
    db: AsyncSession = Depends(get_db),
) -> dict:
    target = (await db.execute(select(User).where(User.user_id == user_id))).scalar_one_or_none()
    if target is None or (target.env is not None and target.env != ENV):
        raise HTTPException(status_code=404, detail="User not found")

    updates = {}
    if body.role is not None:
        if body.role not in ROLES:
            raise HTTPException(status_code=422, detail=f"Role must be one of {ROLES}")
        # An admin may only grant roles up to their own rank.
        if RANK[body.role] > RANK[effective_role(admin.role)]:
            logger.info("authz deny grant %s>%s by %s", body.role, admin.role, admin.user_id)
            raise HTTPException(status_code=403, detail="Not allowed")
        if effective_role(target.role) == "admin" and body.role != "admin":
            admins = await db.scalar(
                select(func.count()).select_from(User).where(User.role == "admin", User.env.in_([ENV, None]))
            )
            if (admins or 0) <= 1:
                raise HTTPException(status_code=409, detail="Keep at least one admin")
        updates["role"] = body.role

    if body.department_id is not None:
        from models_db import Department

        dept = await db.get(Department, body.department_id)
        if dept is None:
            raise HTTPException(status_code=404, detail="Department not found")
        updates["department_id"] = body.department_id

    if updates.get("role") == "official" and not updates.get("department_id", target.department_id):
        raise HTTPException(status_code=422, detail="Officials must be assigned to a department")

    for k, v in updates.items():
        setattr(target, k, v)
    await db.commit()
    await db.refresh(target, ["department"])
    logger.info("authz user updated user=%s by=%s %s", user_id, admin.user_id, updates.keys())
    return user_out(target)
