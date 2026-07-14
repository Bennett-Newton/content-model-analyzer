from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from ..database import get_db
from ..models import ContentModel, FrontendComponent
from ..schemas import ComponentCreate, ComponentDetail, ComponentOut, ComponentUpdate

router = APIRouter(tags=["components"])


def _cm_or_404(db: Session, content_model_id: int) -> ContentModel:
    cm = db.get(ContentModel, content_model_id)
    if cm is None:
        raise HTTPException(status_code=404, detail="Content model not found")
    return cm


def _component_or_404(db: Session, component_id: int) -> FrontendComponent:
    comp = db.get(FrontendComponent, component_id)
    if comp is None:
        raise HTTPException(status_code=404, detail="Frontend component not found")
    return comp


@router.get(
    "/api/content-models/{content_model_id}/components",
    response_model=list[ComponentDetail],
)
def list_components(content_model_id: int, db: Session = Depends(get_db)):
    _cm_or_404(db, content_model_id)
    return (
        db.query(FrontendComponent)
        .filter(FrontendComponent.content_model_id == content_model_id)
        .order_by(FrontendComponent.created_at.asc())
        .all()
    )


@router.post(
    "/api/content-models/{content_model_id}/components",
    response_model=ComponentDetail,
    status_code=201,
)
def create_component(
    content_model_id: int, payload: ComponentCreate, db: Session = Depends(get_db)
):
    _cm_or_404(db, content_model_id)
    comp = FrontendComponent(content_model_id=content_model_id, **payload.model_dump())
    db.add(comp)
    db.commit()
    db.refresh(comp)
    return comp


@router.patch("/api/components/{component_id}", response_model=ComponentOut)
def update_component(
    component_id: int, payload: ComponentUpdate, db: Session = Depends(get_db)
):
    comp = _component_or_404(db, component_id)
    for key, value in payload.model_dump(exclude_unset=True).items():
        setattr(comp, key, value)
    db.commit()
    db.refresh(comp)
    return comp


@router.delete("/api/components/{component_id}", status_code=204)
def delete_component(component_id: int, db: Session = Depends(get_db)):
    comp = _component_or_404(db, component_id)
    db.delete(comp)
    db.commit()
