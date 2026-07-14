import os
import uuid

from fastapi import (
    APIRouter,
    Depends,
    File,
    Form,
    HTTPException,
    UploadFile,
)
from fastapi.responses import FileResponse
from sqlalchemy.orm import Session

from ..config import get_settings
from ..database import get_db
from ..models import FrontendComponent, Screenshot
from ..schemas import ScreenshotOut

router = APIRouter(tags=["screenshots"])

_ALLOWED = {"image/png", "image/jpeg", "image/gif", "image/webp"}


def _component_or_404(db: Session, component_id: int) -> FrontendComponent:
    comp = db.get(FrontendComponent, component_id)
    if comp is None:
        raise HTTPException(status_code=404, detail="Frontend component not found")
    return comp


@router.get(
    "/api/components/{component_id}/screenshots",
    response_model=list[ScreenshotOut],
)
def list_screenshots(component_id: int, db: Session = Depends(get_db)):
    _component_or_404(db, component_id)
    return (
        db.query(Screenshot)
        .filter(Screenshot.component_id == component_id)
        .order_by(Screenshot.created_at.asc())
        .all()
    )


@router.post(
    "/api/components/{component_id}/screenshots",
    response_model=ScreenshotOut,
    status_code=201,
)
def upload_screenshot(
    component_id: int,
    role: str = Form("variant"),
    label: str = Form(""),
    file: UploadFile = File(...),
    db: Session = Depends(get_db),
):
    _component_or_404(db, component_id)

    if role not in {"master", "variant"}:
        raise HTTPException(status_code=400, detail="role must be 'master' or 'variant'")
    if file.content_type not in _ALLOWED:
        raise HTTPException(
            status_code=400,
            detail=f"Unsupported image type '{file.content_type}'. "
            "Allowed: png, jpeg, gif, webp.",
        )

    # Only one master per component — demote any existing master if a new one arrives.
    if role == "master":
        existing_master = (
            db.query(Screenshot)
            .filter(Screenshot.component_id == component_id, Screenshot.role == "master")
            .first()
        )
        if existing_master:
            existing_master.role = "variant"

    settings = get_settings()
    os.makedirs(settings.upload_dir, exist_ok=True)
    ext = os.path.splitext(file.filename or "")[1] or ".png"
    stored_name = f"{uuid.uuid4().hex}{ext}"
    stored_path = os.path.join(settings.upload_dir, stored_name)

    with open(stored_path, "wb") as out:
        out.write(file.file.read())

    shot = Screenshot(
        component_id=component_id,
        role=role,
        filename=file.filename or stored_name,
        stored_path=stored_path,
        media_type=file.content_type,
        label=label,
    )
    db.add(shot)
    db.commit()
    db.refresh(shot)
    return shot


@router.get("/api/screenshots/{screenshot_id}/raw")
def get_raw(screenshot_id: int, db: Session = Depends(get_db)):
    shot = db.get(Screenshot, screenshot_id)
    if shot is None:
        raise HTTPException(status_code=404, detail="Screenshot not found")
    if not os.path.exists(shot.stored_path):
        raise HTTPException(status_code=404, detail="File missing on disk")
    return FileResponse(shot.stored_path, media_type=shot.media_type)


@router.delete("/api/screenshots/{screenshot_id}", status_code=204)
def delete_screenshot(screenshot_id: int, db: Session = Depends(get_db)):
    shot = db.get(Screenshot, screenshot_id)
    if shot is None:
        raise HTTPException(status_code=404, detail="Screenshot not found")
    if os.path.exists(shot.stored_path):
        try:
            os.remove(shot.stored_path)
        except OSError:
            pass
    db.delete(shot)
    db.commit()
