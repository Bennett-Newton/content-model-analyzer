from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from ..database import get_db
from ..models import Analysis, ContentModel
from ..schemas import AnalysisCreate, AnalysisOut
from ..services import claude_service, jira_service
from ..services.claude_service import ClaudeError
from ..services.jira_service import JiraError

router = APIRouter(tags=["analyses"])


def _cm_or_404(db: Session, content_model_id: int) -> ContentModel:
    cm = db.get(ContentModel, content_model_id)
    if cm is None:
        raise HTTPException(status_code=404, detail="Content model not found")
    return cm


def _existing_content_types(db: Session, content_model_id: int) -> list[dict]:
    """Collect content types from this content model's completed analyses so a
    new run stays consistent with its established architecture."""
    prior = (
        db.query(Analysis)
        .filter(
            Analysis.content_model_id == content_model_id,
            Analysis.status == "completed",
            Analysis.result.isnot(None),
        )
        .order_by(Analysis.created_at.asc())
        .all()
    )
    by_id: dict[str, dict] = {}
    for a in prior:
        for ct in (a.result or {}).get("contentTypes", []):
            cid = ct.get("id")
            if not cid:
                continue
            by_id[cid] = {
                "id": cid,
                "name": ct.get("name"),
                "kind": ct.get("kind"),
                "fields": [
                    {
                        "id": f.get("id"),
                        "name": f.get("name"),
                        "type": f.get("type"),
                        "required": f.get("required"),
                        "reference": f.get("reference"),
                        "options": f.get("options"),
                    }
                    for f in ct.get("fields", [])
                ],
            }
    return list(by_id.values())


@router.get(
    "/api/content-models/{content_model_id}/analyses",
    response_model=list[AnalysisOut],
)
def list_analyses(content_model_id: int, db: Session = Depends(get_db)):
    _cm_or_404(db, content_model_id)
    return (
        db.query(Analysis)
        .filter(Analysis.content_model_id == content_model_id)
        .order_by(Analysis.created_at.desc())
        .all()
    )


@router.get("/api/analyses/{analysis_id}", response_model=AnalysisOut)
def get_analysis(analysis_id: int, db: Session = Depends(get_db)):
    analysis = db.get(Analysis, analysis_id)
    if analysis is None:
        raise HTTPException(status_code=404, detail="Analysis not found")
    return analysis


@router.post(
    "/api/content-models/{content_model_id}/analyses",
    response_model=AnalysisOut,
    status_code=201,
)
def run_analysis(
    content_model_id: int, payload: AnalysisCreate, db: Session = Depends(get_db)
):
    cm = _cm_or_404(db, content_model_id)
    project = cm.project

    # A content model must have at least one frontend component to analyze.
    components = list(cm.components)
    if payload.component_ids:
        wanted = set(payload.component_ids)
        components = [c for c in components if c.id in wanted]
    if not components:
        raise HTTPException(
            status_code=400,
            detail="This content model has no frontend components to analyze. "
            "Add at least one component with a screenshot first.",
        )

    # Gather every screenshot across the selected components.
    shot_ids = [s.id for c in components for s in c.screenshots]
    if not shot_ids and not payload.jira_key and not payload.custom_prompt:
        raise HTTPException(
            status_code=400,
            detail="Provide at least a screenshot, a JIRA key, or a custom prompt.",
        )

    target_cms = payload.cms or project.default_cms or "both"

    analysis = Analysis(
        content_model_id=content_model_id,
        status="running",
        jira_key=payload.jira_key or "",
        custom_prompt=payload.custom_prompt or "",
        screenshot_ids=shot_ids,
    )
    db.add(analysis)
    db.commit()
    db.refresh(analysis)

    # 1. Live JIRA fetch (if a key was given).
    jira_context = ""
    if payload.jira_key:
        try:
            jira_context = jira_service.fetch_ticket(payload.jira_key.strip())
        except JiraError as exc:
            analysis.status = "failed"
            analysis.error = f"JIRA error: {exc}"
            db.commit()
            db.refresh(analysis)
            raise HTTPException(status_code=502, detail=str(exc))
    analysis.jira_context = jira_context

    # 2. Claude analysis — components carry their own screenshots + visibility rules.
    component_payload = [
        {
            "name": c.name,
            "description": c.description,
            "rules": [
                {
                    "action": r.action,
                    "target_field": r.target_field,
                    "condition_field": r.condition_field,
                    "operator": r.operator,
                    "value": r.value,
                }
                for r in c.rules
            ],
            "screenshots": [
                {
                    "path": s.stored_path,
                    "media_type": s.media_type,
                    "role": s.role,
                    "label": s.label,
                }
                for s in c.screenshots
            ],
        }
        for c in components
    ]

    try:
        result, raw = claude_service.analyze(
            project_name=project.name,
            project_description=project.description,
            architecture_notes=project.architecture_notes,
            content_model_name=cm.name,
            content_model_description=cm.description,
            target_cms=target_cms,
            existing_content_types=_existing_content_types(db, content_model_id),
            jira_context=jira_context,
            custom_prompt=payload.custom_prompt or "",
            components=component_payload,
        )
    except ClaudeError as exc:
        analysis.status = "failed"
        analysis.error = str(exc)
        db.commit()
        db.refresh(analysis)
        raise HTTPException(status_code=502, detail=str(exc))

    analysis.result = result
    analysis.narrative = raw
    analysis.status = "completed"
    db.commit()
    db.refresh(analysis)
    return analysis


@router.delete("/api/analyses/{analysis_id}", status_code=204)
def delete_analysis(analysis_id: int, db: Session = Depends(get_db)):
    analysis = db.get(Analysis, analysis_id)
    if analysis is None:
        raise HTTPException(status_code=404, detail="Analysis not found")
    db.delete(analysis)
    db.commit()
