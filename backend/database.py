"""SQLAlchemy async engine for the Supabase Postgres database (transaction pooler).

The connection string comes from the platform-injected DATABASE_URL secret
(transaction pooler, port 6543). Per the Supabase playbook: statement_cache_size=0
is REQUIRED for the transaction pooler, and sessions are built with
expire_on_commit=False so no extra refresh queries run after commit.
"""

import os
from pathlib import Path
from urllib.parse import quote, unquote

from dotenv import load_dotenv
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker, create_async_engine
from sqlalchemy.orm import DeclarativeBase

load_dotenv(Path(__file__).parent / ".env")


def normalized_database_url() -> str:
    """Make the saved Supabase URL safe to parse.

    Supabase's template is `postgresql://postgres.<ref>:[YOUR-PASSWORD]@host:6543/postgres`.
    The pasted value can keep the `[ ]` placeholder brackets, and the password can contain
    `@`, which breaks URL parsing unless it is percent-encoded. So split on the LAST `@`,
    remove a wrapping pair of brackets, and URL-encode the password.
    """
    raw = os.environ.get("DATABASE_URL", "").strip()
    if not raw:
        raise RuntimeError(
            "DATABASE_URL is not set - add the Supabase transaction-pooler connection string"
        )
    scheme, sep, rest = raw.partition("://")
    if not sep:
        return raw
    userinfo, at, host = rest.rpartition("@")
    if not at:
        return raw
    user, colon, password = userinfo.partition(":")
    if colon:
        if password.startswith("[") and password.endswith("]"):
            password = password[1:-1]
        userinfo = f"{user}:{quote(unquote(password), safe='')}"
    return f"{scheme}://{userinfo}@{host}"


DATABASE_URL = normalized_database_url()
ASYNC_DATABASE_URL = DATABASE_URL.replace("postgresql://", "postgresql+asyncpg://")

engine = create_async_engine(
    ASYNC_DATABASE_URL,
    pool_size=10,
    max_overflow=5,
    pool_timeout=30,
    pool_recycle=1800,
    pool_pre_ping=False,
    echo=False,
    connect_args={
        "statement_cache_size": 0,  # CRITICAL: required for the transaction pooler
        "command_timeout": 30,
    },
)

AsyncSessionLocal = async_sessionmaker(
    bind=engine,
    class_=AsyncSession,
    expire_on_commit=False,
    autocommit=False,
    autoflush=False,
)


class Base(DeclarativeBase):
    pass


async def get_db():
    async with AsyncSessionLocal() as session:
        yield session
