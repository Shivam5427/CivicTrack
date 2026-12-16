"""Server-derived principal + role enforcement (RBAC + ownership).

The principal is built ONLY from the verified Clerk token plus the app's own
users table (re-read every request, never from the request body). One decision
shape everywhere: role check (Layer 1) + object/relationship check (Layer 3)
where records are reachable by a client-supplied id. Denials that leak existence
answer 404; plain forbidden actions answer 403.
"""

import logging
import os
from pathlib import Path
from typing import Literal

import requests
from dotenv import load_dotenv
from fastapi import Depends, HTTPException
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession
from starlette.concurrency import run_in_threadpool

from clerk_auth import require_user
from database import get_db
from models_db import Complaint, User

logger = logging.getLogger(__name__)

load_dotenv(Path(__file__).parent / ".env")

# The role list is code (ships on every publish); each person's role is data.
ROLES = ["admin", "official", "citizen"]
DEFAULT_ROLE = "citizen"
RANK = {r: len(ROLES) - i for i, r in enumerate(ROLES)}

# Which Clerk instance signed the person in (preview vs live databases are separate).
ENV = "live" if os.environ.get("CLERK_PUBLISHABLE_KEY", "").startswith("pk_live_") else "preview"

Role = Literal["admin", "official", "citizen"]


def effective_role(role: str | None) -> str:
    return role if role in ROLES else DEFAULT_ROLE


def admin_emails() -> set[str]:
    return {e.strip().lower() for e in os.environ.get("ADMIN_EMAIL", "").split(",") if e.strip()}


def _clerk_user_info(user_id: str) -> dict:
    """One Clerk lookup on first sign-in (never per request): email + verified flag."""
    r = requests.get(
        f"https://api.clerk.com/v1/users/{user_id}",
        timeout=10,
        headers={
            "Authorization": f"Bearer {os.environ['CLERK_SECRET_KEY']}",
            "User-Agent": "civictrack-app",
        },
    )
    r.raise_for_status()
    data = r.json()
    emails = data.get("email_addresses") or []
    primary = data.get("primary_email_address_id")
    email = next((e["email_address"] for e in emails if e["id"] == primary), None)
    if email is None and emails:
        email = emails[0]["email_address"]
    verified = any(
        (e.get("verification") or {}).get("status") == "verified"
        for e in emails
        if email and e["email_address"].lower() == email.lower()
    )
    return {
        "email": (email or "").lower() or None,
        "name": " ".join(filter(None, [data.get("first_name"), data.get("last_name")])).strip() or None,
        "verified": verified,
    }


async def current_member(user: dict = Depends(require_user)) -> User:
    """The signed-in app user with their role - created on first sign-in.

    The owner email in ADMIN_EMAIL becomes admin on first sign-in if Clerk says
    the address is verified; everyone else starts as the default role.
    """
    uid = user["user_id"]
    from database import AsyncSessionLocal

    async with AsyncSessionLocal() as db:
        member = (await db.execute(select(User).where(User.user_id == uid))).scalar_one_or_none()
        if member is None or not member.role:
            info = await run_in_threadpool(_clerk_user_info, uid)
            role = "admin" if (info["email"] in admin_emails() and info["verified"]) else DEFAULT_ROLE
            if member is None:
                member = User(
                    user_id=uid,
                    email=info["email"],
                    full_name=info["name"],
                    role=role,
                    env=ENV,
                )
                db.add(member)
            else:
                member.role = role
            await db.commit()
            await db.refresh(member)
        elif member.env != ENV:
            member.env = ENV
            await db.commit()
        return member


def require_role(*roles: str):
    """Layer-1 gate: role must be one of `roles` (deny-by-default)."""

    async def check(member: User = Depends(current_member)) -> User:
        if effective_role(member.role) not in roles:
            logger.info("authz deny role=%s user=%s needed=%s", member.role, member.user_id, roles)
            raise HTTPException(status_code=403, detail="Not allowed")
        return member

    return check


def is_official_for_department(member: User, complaint: Complaint) -> bool:
    """Layer-3 relationship check: official is scoped to their own department."""
    return (
        effective_role(member.role) == "official"
        and member.department_id is not None
        and complaint.department_id == member.department_id
    )


def citizen_owns(member: User, complaint: Complaint) -> bool:
    return complaint.user_id == member.user_id
