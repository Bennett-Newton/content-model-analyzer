from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from ..database import get_db
from ..models import FrontendComponent, VisibilityRule
from ..schemas import VisibilityRuleCreate, VisibilityRuleOut, VisibilityRuleUpdate

router = APIRouter(tags=["visibility-rules"])

_ACTIONS = {"show", "hide"}
_OPERATORS = {"equals", "notEquals", "in", "notIn", "isEmpty", "isNotEmpty"}


def _component_or_404(db: Session, component_id: int) -> FrontendComponent:
    comp = db.get(FrontendComponent, component_id)
    if comp is None:
        raise HTTPException(status_code=404, detail="Frontend component not found")
    return comp


def _rule_or_404(db: Session, rule_id: int) -> VisibilityRule:
    rule = db.get(VisibilityRule, rule_id)
    if rule is None:
        raise HTTPException(status_code=404, detail="Visibility rule not found")
    return rule


def _validate(action: str | None, operator: str | None) -> None:
    if action is not None and action not in _ACTIONS:
        raise HTTPException(status_code=400, detail="action must be 'show' or 'hide'")
    if operator is not None and operator not in _OPERATORS:
        raise HTTPException(
            status_code=400,
            detail=f"operator must be one of {sorted(_OPERATORS)}",
        )


@router.get(
    "/api/components/{component_id}/rules",
    response_model=list[VisibilityRuleOut],
)
def list_rules(component_id: int, db: Session = Depends(get_db)):
    _component_or_404(db, component_id)
    return (
        db.query(VisibilityRule)
        .filter(VisibilityRule.component_id == component_id)
        .order_by(VisibilityRule.created_at.asc())
        .all()
    )


@router.post(
    "/api/components/{component_id}/rules",
    response_model=VisibilityRuleOut,
    status_code=201,
)
def create_rule(
    component_id: int, payload: VisibilityRuleCreate, db: Session = Depends(get_db)
):
    _component_or_404(db, component_id)
    _validate(payload.action, payload.operator)
    rule = VisibilityRule(component_id=component_id, **payload.model_dump())
    db.add(rule)
    db.commit()
    db.refresh(rule)
    return rule


@router.patch("/api/rules/{rule_id}", response_model=VisibilityRuleOut)
def update_rule(
    rule_id: int, payload: VisibilityRuleUpdate, db: Session = Depends(get_db)
):
    rule = _rule_or_404(db, rule_id)
    _validate(payload.action, payload.operator)
    for key, value in payload.model_dump(exclude_unset=True).items():
        setattr(rule, key, value)
    db.commit()
    db.refresh(rule)
    return rule


@router.delete("/api/rules/{rule_id}", status_code=204)
def delete_rule(rule_id: int, db: Session = Depends(get_db)):
    rule = _rule_or_404(db, rule_id)
    db.delete(rule)
    db.commit()
