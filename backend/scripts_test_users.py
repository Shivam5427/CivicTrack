"""Create/refresh Clerk dev-instance test users + short-lived session tokens for API smoke tests.

Writes tokens to /tmp/ct_tokens.json (never printed). Roles are set directly in the
app's users table (that is the source of truth for roles). Preview/dev only.
"""

import asyncio
import json
import os
import urllib.error
import urllib.request

from dotenv import load_dotenv
from sqlalchemy import select

load_dotenv("/app/backend/.env")
SK = os.environ["CLERK_SECRET_KEY"]

USERS = {
    "citizen": ("ct.citizen+clerk_test@example.com", "Riya Citizen (test)", None),
    "citizen2": ("ct.citizen2+clerk_test@example.com", "Arjun Citizen (test)", None),
    "official": ("ct.official+clerk_test@example.com", "Meera Official (test)", "MC-SAN"),
    "admin": ("ct.admin+clerk_test@example.com", "Admin Tester (test)", None),
}
PASSWORD = "CivicTrack-Test-2026!"


def bapi(method: str, path: str, body: dict | None = None):
    req = urllib.request.Request(
        "https://api.clerk.com/v1" + path,
        data=json.dumps(body).encode() if body is not None else None,
        method=method,
        headers={"Authorization": "Bearer " + SK, "Content-Type": "application/json", "User-Agent": "civictrack-test"},
    )
    return json.load(urllib.request.urlopen(req))


def ensure_user(email: str, name: str) -> str:
    found = bapi("GET", f"/users?email_address={urllib.request.quote(email)}")
    if found:
        return found[0]["id"]
    first, _, last = name.partition(" ")
    u = bapi("POST", "/users", {"email_address": [email], "password": PASSWORD, "skip_password_checks": True,
                                "first_name": first, "last_name": last})
    return u["id"]


async def set_roles(ids: dict[str, str]) -> None:
    from database import AsyncSessionLocal
    from models_db import Department, User

    async with AsyncSessionLocal() as db:
        for key, uid in ids.items():
            email, name, dept_code = USERS[key]
            role = "admin" if key == "admin" else "official" if key == "official" else "citizen"
            dept_id = None
            if dept_code:
                dept_id = (await db.execute(select(Department.id).where(Department.code == dept_code))).scalar_one()
            u = (await db.execute(select(User).where(User.user_id == uid))).scalar_one_or_none()
            if u is None:
                u = User(user_id=uid, email=email, full_name=name, env="preview")
                db.add(u)
            u.role, u.department_id, u.full_name, u.env = role, dept_id, name, "preview"
        await db.commit()


def main() -> None:
    ids = {k: ensure_user(v[0], v[1]) for k, v in USERS.items()}
    asyncio.run(set_roles(ids))
    tokens = {}
    for k, uid in ids.items():
        s = bapi("POST", "/sessions", {"user_id": uid})
        tokens[k] = bapi("POST", f"/sessions/{s['id']}/tokens", {"expires_in_seconds": 3600})["jwt"]
    tokens["ids"] = ids
    with open("/tmp/ct_tokens.json", "w") as f:
        json.dump(tokens, f)
    print("test users ready:", {k: v for k, v in ids.items()})


if __name__ == "__main__":
    main()
