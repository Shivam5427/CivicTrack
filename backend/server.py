"""CivicTrack - AI-Powered Public Infrastructure Transparency & Grievance Management.

FastAPI entrypoint: every route hangs off `api_router` (prefix /api); the router
is included into the app LAST so nothing lands outside /api. Data lives in the
user's Supabase Postgres (see database.py); auth is managed by Clerk.
"""

import asyncio
import logging
import os
from contextlib import asynccontextmanager, suppress
from datetime import datetime, timezone
from pathlib import Path

from dotenv import load_dotenv
from fastapi import FastAPI, APIRouter
from pydantic import BaseModel
from starlette.middleware.cors import CORSMiddleware

ROOT_DIR = Path(__file__).parent
load_dotenv(ROOT_DIR / ".env")

from database import engine  # noqa: E402
from routers import (  # noqa: E402
    ai_router,
    chat_router,
    complaints_router,
    contractors_router,
    dashboard_router,
    departments_router,
    files_router,
    projects_router,
    users_router,
)

try:  # launched as `backend.server` (the default)
    from backend.clerk_auth import clerk_router
except ModuleNotFoundError:  # launched from inside backend/ as `server`
    from clerk_auth import clerk_router

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s - %(name)s - %(levelname)s - %(message)s",
)
logger = logging.getLogger(__name__)


async def _warm_ai() -> None:
    """Train the demo classifier off the event loop's critical path."""
    from ai_engine import get_classifier

    cl = get_classifier()
    logger.info("AI classifier warm (ready=%s, error=%s)", cl.ready, cl.error)


@asynccontextmanager
async def lifespan(app: FastAPI):
    task = asyncio.create_task(_warm_ai())
    yield
    task.cancel()
    with suppress(asyncio.CancelledError):
        await task
    await engine.dispose()


app = FastAPI(
    lifespan=lifespan,
    title="CivicTrack API",
    description="Public infrastructure transparency & grievance management",
    version="1.0.0",
)

api_router = APIRouter(prefix="/api")


class StatusOut(BaseModel):
    status: str
    time: datetime


@api_router.get("/")
async def root():
    return {"message": "CivicTrack API", "docs": "/docs"}


@api_router.get("/status", response_model=StatusOut)
async def status():
    return {"status": "ok", "time": datetime.now(timezone.utc)}


for _r in (
    users_router.router,
    departments_router.router,
    contractors_router.router,
    projects_router.router,
    complaints_router.router,
    ai_router.router,
    files_router.router,
    dashboard_router.router,
    chat_router.router,
):
    api_router.include_router(_r)

app.include_router(clerk_router)  # /api/clerk/config + /api/__clerk/*
# Keep LAST: a route registered after this call is never served.
app.include_router(api_router)

app.add_middleware(
    CORSMiddleware,
    allow_credentials=True,
    allow_origins=os.environ.get("CORS_ORIGINS", "*").split(","),
    allow_methods=["*"],
    allow_headers=["*"],
)
