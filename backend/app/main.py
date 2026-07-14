from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from .config import get_settings
from .database import Base, engine
from .routers import (
    analysis,
    components,
    content_models,
    projects,
    rules,
    screenshots,
)
from .schemas import HealthOut

settings = get_settings()

# Create tables on startup (simple SQLite; swap for Alembic in production).
Base.metadata.create_all(bind=engine)

app = FastAPI(
    title="Content Model Analyzer API",
    version="1.0.0",
    description="Screenshots + JIRA + prompt -> CMS-agnostic content model.",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origin_list,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(projects.router)
app.include_router(content_models.router)
app.include_router(components.router)
app.include_router(screenshots.router)
app.include_router(rules.router)
app.include_router(analysis.router)


@app.get("/api/health", response_model=HealthOut, tags=["meta"])
def health():
    return HealthOut(
        status="ok",
        anthropic_configured=settings.anthropic_configured,
        jira_configured=settings.jira_configured,
    )
