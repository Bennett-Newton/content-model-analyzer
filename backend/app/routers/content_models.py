from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from ..database import get_db
from ..models import ContentModel, Project
from ..schemas import (
    ContentModelCreate,
    ContentModelDetail,
    ContentModelOut,
    ContentModelUpdate,
)

router = APIRouter(tags=["content-models"])


def _project_or_404(db: Session, project_id: int) -> Project:
    project = db.get(Project, project_id)
    if project is None:
        raise HTTPException(status_code=404, detail="Project not found")
    return project


def _cm_or_404(db: Session, content_model_id: int) -> ContentModel:
    cm = db.get(ContentModel, content_model_id)
    if cm is None:
        raise HTTPException(status_code=404, detail="Content model not found")
    return cm


@router.get("/api/projects/{project_id}/content-models", response_model=list[ContentModelOut])
def list_content_models(project_id: int, db: Session = Depends(get_db)):
    _project_or_404(db, project_id)
    return (
        db.query(ContentModel)
        .filter(ContentModel.project_id == project_id)
        .order_by(ContentModel.created_at.asc())
        .all()
    )


@router.post(
    "/api/projects/{project_id}/content-models",
    response_model=ContentModelOut,
    status_code=201,
)
def create_content_model(
    project_id: int, payload: ContentModelCreate, db: Session = Depends(get_db)
):
    _project_or_404(db, project_id)
    cm = ContentModel(project_id=project_id, **payload.model_dump())
    db.add(cm)
    db.commit()
    db.refresh(cm)
    return cm


@router.get("/api/content-models/{content_model_id}", response_model=ContentModelDetail)
def get_content_model(content_model_id: int, db: Session = Depends(get_db)):
    return _cm_or_404(db, content_model_id)


@router.patch("/api/content-models/{content_model_id}", response_model=ContentModelOut)
def update_content_model(
    content_model_id: int, payload: ContentModelUpdate, db: Session = Depends(get_db)
):
    cm = _cm_or_404(db, content_model_id)
    for key, value in payload.model_dump(exclude_unset=True).items():
        setattr(cm, key, value)
    db.commit()
    db.refresh(cm)
    return cm


@router.delete("/api/content-models/{content_model_id}", status_code=204)
def delete_content_model(content_model_id: int, db: Session = Depends(get_db)):
    cm = _cm_or_404(db, content_model_id)
    db.delete(cm)
    db.commit()
