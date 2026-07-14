from datetime import datetime, timezone

from sqlalchemy import (
    JSON,
    DateTime,
    ForeignKey,
    Integer,
    String,
    Text,
)
from sqlalchemy.orm import Mapped, mapped_column, relationship

from .database import Base


def _now() -> datetime:
    return datetime.now(timezone.utc)


class Project(Base):
    """Top-level workspace. A project holds one or more content models so the
    architecture stays consistent across everything analyzed within it."""

    __tablename__ = "projects"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    name: Mapped[str] = mapped_column(String(200), nullable=False)
    description: Mapped[str] = mapped_column(Text, default="")
    # Free-text architecture context applied to every analysis in this project
    # (e.g. naming conventions, target CMS notes).
    architecture_notes: Mapped[str] = mapped_column(Text, default="")
    default_cms: Mapped[str] = mapped_column(String(50), default="both")
    created_at: Mapped[datetime] = mapped_column(DateTime, default=_now)

    content_models: Mapped[list["ContentModel"]] = relationship(
        back_populates="project",
        cascade="all, delete-orphan",
        order_by="ContentModel.created_at",
    )


class ContentModel(Base):
    """A single content model (one field set). It is rendered by one or more
    frontend components that differ only via visibility / show-hide rules."""

    __tablename__ = "content_models"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    project_id: Mapped[int] = mapped_column(
        ForeignKey("projects.id", ondelete="CASCADE"), index=True
    )
    name: Mapped[str] = mapped_column(String(200), nullable=False)
    description: Mapped[str] = mapped_column(Text, default="")
    created_at: Mapped[datetime] = mapped_column(DateTime, default=_now)

    project: Mapped["Project"] = relationship(back_populates="content_models")
    components: Mapped[list["FrontendComponent"]] = relationship(
        back_populates="content_model",
        cascade="all, delete-orphan",
        order_by="FrontendComponent.created_at",
    )
    analyses: Mapped[list["Analysis"]] = relationship(
        back_populates="content_model", cascade="all, delete-orphan"
    )


class FrontendComponent(Base):
    """A frontend component that renders the parent content model. Owns its own
    screenshots (one master + variants) and its structured visibility rules."""

    __tablename__ = "frontend_components"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    content_model_id: Mapped[int] = mapped_column(
        ForeignKey("content_models.id", ondelete="CASCADE"), index=True
    )
    name: Mapped[str] = mapped_column(String(200), nullable=False)
    description: Mapped[str] = mapped_column(Text, default="")
    created_at: Mapped[datetime] = mapped_column(DateTime, default=_now)

    content_model: Mapped["ContentModel"] = relationship(back_populates="components")
    screenshots: Mapped[list["Screenshot"]] = relationship(
        back_populates="component",
        cascade="all, delete-orphan",
        order_by="Screenshot.created_at",
    )
    rules: Mapped[list["VisibilityRule"]] = relationship(
        back_populates="component",
        cascade="all, delete-orphan",
        order_by="VisibilityRule.created_at",
    )


class Screenshot(Base):
    __tablename__ = "screenshots"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    component_id: Mapped[int] = mapped_column(
        ForeignKey("frontend_components.id", ondelete="CASCADE"), index=True
    )
    # "master" or "variant" — scoped per component (one master per component).
    role: Mapped[str] = mapped_column(String(20), default="variant")
    filename: Mapped[str] = mapped_column(String(300))
    stored_path: Mapped[str] = mapped_column(String(500))
    media_type: Mapped[str] = mapped_column(String(100), default="image/png")
    label: Mapped[str] = mapped_column(String(200), default="")
    created_at: Mapped[datetime] = mapped_column(DateTime, default=_now)

    component: Mapped["FrontendComponent"] = relationship(back_populates="screenshots")


class VisibilityRule(Base):
    """A structured show/hide rule on a frontend component:

        {action} {target_field} WHEN {condition_field} {operator} {value}

    e.g. show `ctaButton` WHEN `layout` equals "featured".
    """

    __tablename__ = "visibility_rules"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    component_id: Mapped[int] = mapped_column(
        ForeignKey("frontend_components.id", ondelete="CASCADE"), index=True
    )
    # "show" or "hide"
    action: Mapped[str] = mapped_column(String(10), default="show")
    # Field toggled by the rule.
    target_field: Mapped[str] = mapped_column(String(200), default="")
    # Condition: {condition_field} {operator} {value}
    condition_field: Mapped[str] = mapped_column(String(200), default="")
    # "equals" | "notEquals" | "in" | "notIn" | "isEmpty" | "isNotEmpty"
    operator: Mapped[str] = mapped_column(String(20), default="equals")
    # Comparison value (unused for isEmpty / isNotEmpty).
    value: Mapped[str] = mapped_column(String(300), default="")
    created_at: Mapped[datetime] = mapped_column(DateTime, default=_now)

    component: Mapped["FrontendComponent"] = relationship(back_populates="rules")


class Analysis(Base):
    __tablename__ = "analyses"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    content_model_id: Mapped[int] = mapped_column(
        ForeignKey("content_models.id", ondelete="CASCADE"), index=True
    )
    status: Mapped[str] = mapped_column(String(20), default="pending")
    jira_key: Mapped[str] = mapped_column(String(50), default="")
    custom_prompt: Mapped[str] = mapped_column(Text, default="")
    # Snapshot of the JIRA ticket text used for this run
    jira_context: Mapped[str] = mapped_column(Text, default="")
    # IDs of the screenshots fed into this run
    screenshot_ids: Mapped[list] = mapped_column(JSON, default=list)
    # Structured content model returned by Claude
    result: Mapped[dict | None] = mapped_column(JSON, nullable=True)
    # Raw markdown / narrative Claude produced alongside the JSON
    narrative: Mapped[str] = mapped_column(Text, default="")
    error: Mapped[str] = mapped_column(Text, default="")
    created_at: Mapped[datetime] = mapped_column(DateTime, default=_now)

    content_model: Mapped["ContentModel"] = relationship(back_populates="analyses")
