from datetime import datetime

from pydantic import BaseModel, ConfigDict, Field


# ---------- Screenshot ----------
class ScreenshotOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    component_id: int
    role: str
    filename: str
    media_type: str
    label: str
    created_at: datetime


# ---------- Visibility rule ----------
class VisibilityRuleCreate(BaseModel):
    action: str = "show"  # "show" | "hide"
    target_field: str = Field(min_length=1, max_length=200)
    condition_field: str = ""
    operator: str = "equals"  # equals|notEquals|in|notIn|isEmpty|isNotEmpty
    value: str = ""


class VisibilityRuleUpdate(BaseModel):
    action: str | None = None
    target_field: str | None = None
    condition_field: str | None = None
    operator: str | None = None
    value: str | None = None


class VisibilityRuleOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    component_id: int
    action: str
    target_field: str
    condition_field: str
    operator: str
    value: str
    created_at: datetime


# ---------- Frontend component ----------
class ComponentCreate(BaseModel):
    name: str = Field(min_length=1, max_length=200)
    description: str = ""


class ComponentUpdate(BaseModel):
    name: str | None = None
    description: str | None = None


class ComponentOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    content_model_id: int
    name: str
    description: str
    created_at: datetime


class ComponentDetail(ComponentOut):
    screenshots: list[ScreenshotOut] = []
    rules: list[VisibilityRuleOut] = []


# ---------- Analysis ----------
class AnalysisCreate(BaseModel):
    jira_key: str = ""
    custom_prompt: str = ""
    cms: str | None = None  # override project default
    # Optional subset of component ids to analyze; omit to use all components.
    component_ids: list[int] | None = None


class AnalysisSummary(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    status: str
    jira_key: str
    created_at: datetime


class AnalysisOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    content_model_id: int
    status: str
    jira_key: str
    custom_prompt: str
    jira_context: str
    screenshot_ids: list[int]
    result: dict | None
    narrative: str
    error: str
    created_at: datetime


# ---------- Content model ----------
class ContentModelCreate(BaseModel):
    name: str = Field(min_length=1, max_length=200)
    description: str = ""


class ContentModelUpdate(BaseModel):
    name: str | None = None
    description: str | None = None


class ContentModelOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    project_id: int
    name: str
    description: str
    created_at: datetime


class ContentModelDetail(ContentModelOut):
    components: list[ComponentDetail] = []
    analyses: list[AnalysisSummary] = []


# ---------- Project ----------
class ProjectCreate(BaseModel):
    name: str = Field(min_length=1, max_length=200)
    description: str = ""
    architecture_notes: str = ""
    default_cms: str = "both"  # "contentful" | "contentstack" | "both"


class ProjectUpdate(BaseModel):
    name: str | None = None
    description: str | None = None
    architecture_notes: str | None = None
    default_cms: str | None = None


class ProjectOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    name: str
    description: str
    architecture_notes: str
    default_cms: str
    created_at: datetime


class ProjectDetail(ProjectOut):
    content_models: list[ContentModelOut] = []


# ---------- Misc ----------
class HealthOut(BaseModel):
    status: str
    anthropic_configured: bool
    jira_configured: bool
