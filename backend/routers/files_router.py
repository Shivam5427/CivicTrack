"""Image uploads: multipart POST stores the bytes on disk (backend/uploads) with a
metadata row; GET /api/files/{id} serves them publicly (complaint evidence and
project photos render on public pages)."""

import uuid
from pathlib import Path

from fastapi import APIRouter, Depends, HTTPException, UploadFile
from fastapi.responses import FileResponse
from sqlalchemy.ext.asyncio import AsyncSession

from database import get_db
from deps import require_role
from models_db import StoredFile
from models.schemas import file_out

router = APIRouter(prefix="/files", tags=["files"])

UPLOAD_DIR = Path(__file__).resolve().parent.parent / "uploads"
MAX_BYTES = 6 * 1024 * 1024  # 6 MB
ALLOWED_TYPES = {"image/jpeg", "image/png", "image/webp", "image/heic", "image/heif"}

_EXT = {"image/jpeg": "jpg", "image/png": "png", "image/webp": "webp", "image/heic": "heic", "image/heif": "heif"}


@router.post("")
async def upload_file(
    file: UploadFile,
    member: object = Depends(require_role("admin", "official", "citizen")),
    db: AsyncSession = Depends(get_db),
) -> dict:
    if file.content_type not in ALLOWED_TYPES:
        raise HTTPException(status_code=415, detail="Only JPEG, PNG, WebP or HEIC images are allowed")
    data = await file.read()
    if len(data) > MAX_BYTES:
        raise HTTPException(status_code=413, detail="Image must be 6 MB or smaller")
    if not data:
        raise HTTPException(status_code=422, detail="Empty file")

    file_id = str(uuid.uuid4())
    UPLOAD_DIR.mkdir(parents=True, exist_ok=True)
    path = UPLOAD_DIR / f"{file_id}.{_EXT[file.content_type]}"
    path.write_bytes(data)

    row = StoredFile(
        id=file_id,
        filename=file.filename or f"{file_id}.{_EXT[file.content_type]}",
        content_type=file.content_type,
        size=len(data),
        path=str(path),
        uploaded_by=getattr(member, "user_id", None),
    )
    db.add(row)
    await db.commit()
    return file_out(row)


@router.get("/{file_id}")
async def get_file(file_id: str, db: AsyncSession = Depends(get_db)):
    row = await db.get(StoredFile, file_id)
    if row is None:
        raise HTTPException(status_code=404, detail="File not found")
    path = Path(row.path)
    if not path.exists():
        raise HTTPException(status_code=404, detail="File content missing")
    return FileResponse(
        path,
        media_type=row.content_type,
        filename=row.filename,
        content_disposition_type="inline",
    )
