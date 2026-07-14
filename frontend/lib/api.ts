// Typed client for the Content Model Analyzer backend.

export const API_BASE =
  process.env.NEXT_PUBLIC_API_BASE || "http://localhost:8000";

// ---------- Types ----------
export interface Project {
  id: number;
  name: string;
  description: string;
  architecture_notes: string;
  default_cms: string;
  created_at: string;
}

export interface ContentModel {
  id: number;
  project_id: number;
  name: string;
  description: string;
  created_at: string;
}

export interface Screenshot {
  id: number;
  component_id: number;
  role: "master" | "variant";
  filename: string;
  media_type: string;
  label: string;
  created_at: string;
}

export type RuleAction = "show" | "hide";
export type RuleOperator =
  | "equals"
  | "notEquals"
  | "in"
  | "notIn"
  | "isEmpty"
  | "isNotEmpty";

export interface VisibilityRule {
  id: number;
  component_id: number;
  action: RuleAction;
  target_field: string;
  condition_field: string;
  operator: RuleOperator;
  value: string;
  created_at: string;
}

export interface FrontendComponent {
  id: number;
  content_model_id: number;
  name: string;
  description: string;
  created_at: string;
  screenshots: Screenshot[];
  rules: VisibilityRule[];
}

export interface AnalysisSummary {
  id: number;
  status: string;
  jira_key: string;
  created_at: string;
}

export interface ProjectDetail extends Project {
  content_models: ContentModel[];
}

export interface ContentModelDetail extends ContentModel {
  components: FrontendComponent[];
  analyses: AnalysisSummary[];
}

export interface ModelField {
  id: string;
  name: string;
  type: string;
  required?: boolean;
  reference?: string[];
  options?: string[];
  cmsNotes?: string;
  description?: string;
}

export interface ContentType {
  id: string;
  name: string;
  kind: "parent" | "shared" | "group" | (string & {});
  purpose?: string;
  reusedFromProject?: boolean;
  accentColor?: string;
  fields: ModelField[];
}

// The structured content-model architecture Claude returns for an analysis.
// (Distinct from the `ContentModel` entity the user manages in the UI.)
export interface ContentModelResult {
  summary?: string;
  targetCms?: string;
  contentTypes: ContentType[];
  frontendDropdowns?: { contentType: string; options: string[] }[];
  references?: {
    from: string;
    to: string;
    cardinality?: string;
    via?: string;
  }[];
  designSources?: {
    screenshot: string;
    notablePattern?: string;
    fieldsExercised?: string[];
  }[];
  notes?: string[];
  openQuestions?: string[];
}

export interface Analysis {
  id: number;
  content_model_id: number;
  status: string;
  jira_key: string;
  custom_prompt: string;
  jira_context: string;
  screenshot_ids: number[];
  result: ContentModelResult | null;
  narrative: string;
  error: string;
  created_at: string;
}

export interface Health {
  status: string;
  anthropic_configured: boolean;
  jira_configured: boolean;
}

// ---------- Fetch helpers ----------
async function req<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${API_BASE}${path}`, {
    ...init,
    headers: {
      ...(init?.body && !(init.body instanceof FormData)
        ? { "Content-Type": "application/json" }
        : {}),
      ...(init?.headers || {}),
    },
  });
  if (!res.ok) {
    let detail = res.statusText;
    try {
      const body = await res.json();
      detail = body.detail || detail;
    } catch {
      /* ignore */
    }
    throw new Error(detail);
  }
  if (res.status === 204) return undefined as T;
  return res.json();
}

// ---------- API ----------
export const api = {
  health: () => req<Health>("/api/health"),

  // ----- Projects -----
  listProjects: () => req<Project[]>("/api/projects"),
  createProject: (body: {
    name: string;
    description?: string;
    architecture_notes?: string;
    default_cms?: string;
  }) => req<Project>("/api/projects", { method: "POST", body: JSON.stringify(body) }),
  getProject: (id: number) => req<ProjectDetail>(`/api/projects/${id}`),
  deleteProject: (id: number) =>
    req<void>(`/api/projects/${id}`, { method: "DELETE" }),

  // ----- Content models -----
  listContentModels: (pid: number) =>
    req<ContentModel[]>(`/api/projects/${pid}/content-models`),
  createContentModel: (
    pid: number,
    body: { name: string; description?: string }
  ) =>
    req<ContentModel>(`/api/projects/${pid}/content-models`, {
      method: "POST",
      body: JSON.stringify(body),
    }),
  getContentModel: (cmId: number) =>
    req<ContentModelDetail>(`/api/content-models/${cmId}`),
  deleteContentModel: (cmId: number) =>
    req<void>(`/api/content-models/${cmId}`, { method: "DELETE" }),

  // ----- Frontend components -----
  listComponents: (cmId: number) =>
    req<FrontendComponent[]>(`/api/content-models/${cmId}/components`),
  createComponent: (
    cmId: number,
    body: { name: string; description?: string }
  ) =>
    req<FrontendComponent>(`/api/content-models/${cmId}/components`, {
      method: "POST",
      body: JSON.stringify(body),
    }),
  deleteComponent: (compId: number) =>
    req<void>(`/api/components/${compId}`, { method: "DELETE" }),

  // ----- Screenshots (scoped to a component) -----
  uploadScreenshot: (
    compId: number,
    file: File,
    role: "master" | "variant",
    label: string
  ) => {
    const fd = new FormData();
    fd.append("file", file);
    fd.append("role", role);
    fd.append("label", label);
    return req<Screenshot>(`/api/components/${compId}/screenshots`, {
      method: "POST",
      body: fd,
    });
  },
  deleteScreenshot: (sid: number) =>
    req<void>(`/api/screenshots/${sid}`, { method: "DELETE" }),
  screenshotRawUrl: (sid: number) =>
    `${API_BASE}/api/screenshots/${sid}/raw`,

  // ----- Visibility rules -----
  createRule: (
    compId: number,
    body: {
      action: RuleAction;
      target_field: string;
      condition_field?: string;
      operator: RuleOperator;
      value?: string;
    }
  ) =>
    req<VisibilityRule>(`/api/components/${compId}/rules`, {
      method: "POST",
      body: JSON.stringify(body),
    }),
  deleteRule: (ruleId: number) =>
    req<void>(`/api/rules/${ruleId}`, { method: "DELETE" }),

  // ----- Analyses (scoped to a content model) -----
  listAnalyses: (cmId: number) =>
    req<Analysis[]>(`/api/content-models/${cmId}/analyses`),
  getAnalysis: (aid: number) => req<Analysis>(`/api/analyses/${aid}`),
  runAnalysis: (
    cmId: number,
    body: {
      jira_key?: string;
      custom_prompt?: string;
      cms?: string;
      component_ids?: number[];
    }
  ) =>
    req<Analysis>(`/api/content-models/${cmId}/analyses`, {
      method: "POST",
      body: JSON.stringify(body),
    }),
};
