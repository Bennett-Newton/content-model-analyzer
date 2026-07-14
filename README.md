# Content Model Analyzer

A full-stack web application that turns design screenshots + a JIRA ticket (BA analysis) + a custom prompt into a **CMS-agnostic content model architecture** for **Contentful** and **Contentstack**.

It is the web-app version of the `content-model-workflow` Claude Skill: the same Mandatory Content Model Standards and Multi-CMS Architecture rules are encoded into the backend's Claude system prompt, so analyses stay consistent with the skill.

---

## What it does

- **Projects** — you create a project. Every analysis inside a project shares the same architecture context, so new content models **reuse and extend** the content types already defined in that project instead of reinventing them. This is how "architecture must be consistent within a project" is enforced.
- **Screenshots** — upload one **master** screenshot (the canonical instance) and any number of **variant** screenshots. The analyzer diffs variants against the master to decide what becomes a Frontend Dropdown option vs. an optional field vs. a referenced content type.
- **JIRA (live)** — enter a ticket key (e.g. `ABC-123`). The backend fetches the ticket live from your JIRA instance and feeds the BA's analysis (summary, description, comments) into the model.
- **Custom prompt** — any extra instructions you type are passed through to the analysis.
- **Output** — a structured content model (content types, fields, references) rendered in the UI, plus the raw model JSON and a generated engineering diagram, following the skill's standards (Frontend Dropdown, `headline`/`subheading` naming, Image/Video as references, camelCase ids, etc.).

---

## Architecture

```
content-model-analyzer/
├── backend/            FastAPI + SQLite + Anthropic + JIRA
│   ├── app/
│   │   ├── main.py             app factory, CORS, router mounting
│   │   ├── config.py           env-driven settings
│   │   ├── database.py         SQLAlchemy engine/session
│   │   ├── models.py           Project, Screenshot, Analysis tables
│   │   ├── schemas.py          Pydantic request/response models
│   │   ├── routers/
│   │   │   ├── projects.py     CRUD for projects
│   │   │   ├── screenshots.py  upload / list / delete screenshots
│   │   │   └── analysis.py     run analysis, list results
│   │   └── services/
│   │       ├── prompt.py       the skill's standards as a system prompt
│   │       ├── jira_service.py live JIRA ticket fetch
│   │       └── claude_service.py  Anthropic multimodal analysis call
│   ├── requirements.txt
│   └── .env.example
└── frontend/           Next.js (App Router) + TypeScript + Tailwind
    ├── app/
    │   ├── page.tsx                    projects list + create
    │   └── projects/[id]/page.tsx      project workspace + results
    ├── lib/api.ts                      typed API client
    ├── package.json / tsconfig.json / next.config.js / tailwind config
    └── .env.local.example
```

Data flow for one analysis:

```
Frontend  ──►  POST /api/projects/{id}/analyses
                   │  (jiraKey, customPrompt, screenshot ids)
Backend   ──►  jira_service.fetch_ticket(jiraKey)      (live JIRA REST v3)
          ──►  load master + variant screenshots (base64)
          ──►  load prior content types in this project (consistency)
          ──►  claude_service.analyze(...)             (Anthropic multimodal)
          ◄──  structured content model JSON
Backend   ──►  persist Analysis, return to frontend
Frontend  ──►  render content types / fields / diagram
```

---

## Prerequisites

- **Python 3.10+**
- **Node.js 18+**
- An **Anthropic API key**
- A **JIRA** Cloud site + email + API token (for live ticket fetch)

---

## Setup

### 1. Backend

```bash
cd backend
python -m venv .venv
source .venv/bin/activate        # Windows: .venv\Scripts\activate
pip install -r requirements.txt
cp .env.example .env             # then fill in the values
uvicorn app.main:app --reload --port 8000
```

Fill `backend/.env`:

```
ANTHROPIC_API_KEY=sk-ant-...
ANTHROPIC_MODEL=claude-sonnet-4-5
JIRA_BASE_URL=https://your-domain.atlassian.net
JIRA_EMAIL=you@company.com
JIRA_API_TOKEN=...
CORS_ORIGINS=http://localhost:3000
```

API docs are then live at http://localhost:8000/docs

### 2. Frontend

```bash
cd frontend
npm install
cp .env.local.example .env.local   # NEXT_PUBLIC_API_BASE=http://localhost:8000
npm run dev
```

Open http://localhost:3000

---

## Run everything with Docker (recommended)

The full stack — **Postgres + backend + frontend** — runs with one command via
`docker-compose.yml`. In Docker the app uses PostgreSQL instead of SQLite.

### 1. Configure

```bash
cp .env.example .env
```

Edit `.env` and set at least `ANTHROPIC_API_KEY` (and the JIRA vars if you want
live ticket fetch). The Postgres credentials already have working defaults.

### 2. Build and start

```bash
docker compose up --build
```

This starts three containers:

| Service    | Port  | What it is                                      |
|------------|-------|-------------------------------------------------|
| `db`       | 5432  | PostgreSQL 16 (data persisted in the `pgdata` volume) |
| `backend`  | 8000  | FastAPI — waits for Postgres to be healthy first |
| `frontend` | 3000  | Next.js production server                         |

Then open:

- App: http://localhost:3000
- API docs: http://localhost:8000/docs

### 3. Everyday commands

```bash
docker compose up -d          # start in the background
docker compose logs -f backend
docker compose down           # stop (keeps data)
docker compose down -v        # stop and wipe the database + uploads volumes
```

### Notes on the Docker setup

- **Database**: Postgres via `DATABASE_URL=postgresql://…@db:5432/…` (injected by
  compose). Tables are auto-created on backend startup. Data lives in the `pgdata`
  named volume, so it survives restarts.
- **Uploads**: stored in the `uploads` named volume so screenshots persist.
- **`NEXT_PUBLIC_API_BASE`** is baked into the frontend at build time because the
  browser (not the container) calls the API — it must point at the host-exposed
  backend URL (`http://localhost:8000`), not the `backend` service name. If you
  change it, rebuild the frontend image (`docker compose build frontend`).
- Changing the Anthropic model or JIRA creds only needs a `docker compose up -d`
  (no rebuild) since they're runtime env vars.

---

## Notes

- SQLite (`backend/app.db`) and uploaded files (`backend/uploads/`) are created automatically. Both are safe to delete to reset.
- If you don't set JIRA credentials, you can still run analyses without a JIRA key — the ticket section is simply omitted.
- The model defaults to `claude-sonnet-4-5`; override with `ANTHROPIC_MODEL`.
- The skill's full standards live in `backend/app/services/prompt.py`. Editing that file changes how every analysis reasons — keep it in sync with the `content-model-workflow` skill.
