"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";

import ContentModelView from "@/components/ContentModelView";
import {
  Analysis,
  api,
  ContentModelDetail,
  FrontendComponent,
  RuleAction,
  RuleOperator,
  Screenshot,
  VisibilityRule,
} from "@/lib/api";

export default function ContentModelPage() {
  const params = useParams();
  const cmId = Number(params.id);

  const [cm, setCm] = useState<ContentModelDetail | null>(null);
  const [analyses, setAnalyses] = useState<Analysis[]>([]);
  const [selected, setSelected] = useState<Analysis | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);

  // new component
  const [newComp, setNewComp] = useState("");
  const [newCompDesc, setNewCompDesc] = useState("");

  // analysis form
  const [jiraKey, setJiraKey] = useState("");
  const [customPrompt, setCustomPrompt] = useState("");
  const [cms, setCms] = useState("both");
  const [running, setRunning] = useState(false);

  // Refresh the components/screenshots/rules tree. The analyses list is managed
  // separately (it carries full results, not the summaries in `detail`).
  const reload = useCallback(async () => {
    const detail = await api.getContentModel(cmId);
    setCm(detail);
  }, [cmId]);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const detail = await api.getContentModel(cmId);
      setCm(detail);
      const hist = await api.listAnalyses(cmId);
      setAnalyses(hist);
      const done = hist.find((a) => a.status === "completed" && a.result);
      if (done) setSelected(done);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setLoading(false);
    }
  }, [cmId]);

  useEffect(() => {
    if (!Number.isNaN(cmId)) load();
  }, [cmId, load]);

  const wrap = useCallback(
    async (fn: () => Promise<void>) => {
      setError("");
      try {
        await fn();
        await reload();
      } catch (e) {
        setError((e as Error).message);
      }
    },
    [reload]
  );

  async function addComponent(e: React.FormEvent) {
    e.preventDefault();
    if (!newComp.trim()) return;
    await wrap(async () => {
      await api.createComponent(cmId, {
        name: newComp.trim(),
        description: newCompDesc.trim(),
      });
      setNewComp("");
      setNewCompDesc("");
    });
  }

  async function run() {
    setRunning(true);
    setError("");
    try {
      const a = await api.runAnalysis(cmId, {
        jira_key: jiraKey.trim() || undefined,
        custom_prompt: customPrompt.trim() || undefined,
        cms: cms || undefined,
      });
      setSelected(a);
      setAnalyses(await api.listAnalyses(cmId));
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setRunning(false);
    }
  }

  if (loading) return <p className="text-sm text-slate-400">Loading…</p>;
  if (!cm)
    return (
      <p className="text-sm text-red-600">
        {error || "Content model not found."}{" "}
        <Link href="/" className="underline">
          Back
        </Link>
      </p>
    );

  const canRun = cm.components.length > 0;

  return (
    <div className="space-y-6">
      <div>
        <Link
          href={`/projects/${cm.project_id}`}
          className="text-sm text-indigo-600 hover:underline"
        >
          ← Back to project
        </Link>
        <h1 className="mt-2 text-2xl font-bold">{cm.name}</h1>
        {cm.description && (
          <p className="text-sm text-slate-500">{cm.description}</p>
        )}
        <p className="mt-1 text-xs text-slate-400">
          One content model · one field set · rendered by{" "}
          {cm.components.length} frontend component
          {cm.components.length === 1 ? "" : "s"}.
        </p>
      </div>

      {error && (
        <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {error}
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-[420px_1fr]">
        {/* ---------- Left: inputs ---------- */}
        <div className="space-y-5">
          <Card title="Frontend components">
            <p className="mb-3 text-xs text-slate-500">
              Add each frontend component that renders this content model. Every
              component needs at least one master screenshot; variants and
              visibility rules describe how it differs.
            </p>

            <div className="space-y-4">
              {cm.components.map((comp) => (
                <ComponentCard
                  key={comp.id}
                  comp={comp}
                  setError={setError}
                  reload={reload}
                />
              ))}
            </div>

            {cm.components.length === 0 && (
              <p className="mb-3 rounded-lg border border-dashed border-amber-300 bg-amber-50 px-3 py-2 text-xs text-amber-700">
                At least one frontend component is required before you can run an
                analysis.
              </p>
            )}

            <form onSubmit={addComponent} className="mt-4 space-y-2">
              <input
                value={newComp}
                onChange={(e) => setNewComp(e.target.value)}
                placeholder="Component name (e.g. Hero, Card grid)"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
              />
              <input
                value={newCompDesc}
                onChange={(e) => setNewCompDesc(e.target.value)}
                placeholder="Description (optional)"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
              />
              <button
                type="submit"
                className="w-full rounded-lg border border-dashed border-slate-300 px-3 py-2 text-sm text-slate-500 hover:border-indigo-400 hover:text-indigo-600"
              >
                + Add frontend component
              </button>
            </form>
          </Card>

          <Card title="Analysis inputs">
            <label className="mb-3 block">
              <span className="mb-1 block text-sm font-medium text-slate-700">
                JIRA ticket key
              </span>
              <input
                value={jiraKey}
                onChange={(e) => setJiraKey(e.target.value)}
                placeholder="e.g. ACME-123"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
              />
            </label>

            <label className="mb-3 block">
              <span className="mb-1 block text-sm font-medium text-slate-700">
                Custom prompt
              </span>
              <textarea
                value={customPrompt}
                onChange={(e) => setCustomPrompt(e.target.value)}
                placeholder="Any extra instructions for this analysis…"
                className="h-24 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
              />
            </label>

            <label className="mb-4 block">
              <span className="mb-1 block text-sm font-medium text-slate-700">
                CMS target
              </span>
              <select
                value={cms}
                onChange={(e) => setCms(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
              >
                <option value="both">Both</option>
                <option value="contentful">Contentful</option>
                <option value="contentstack">Contentstack</option>
              </select>
            </label>

            <button
              onClick={run}
              disabled={running || !canRun}
              className="w-full rounded-lg bg-indigo-600 px-4 py-2.5 text-sm font-medium text-white hover:bg-indigo-700 disabled:opacity-50"
            >
              {running
                ? "Analyzing…"
                : canRun
                  ? "Run analysis"
                  : "Add a component first"}
            </button>
          </Card>

          {analyses.length > 0 && (
            <Card title="History">
              <ul className="space-y-1">
                {analyses.map((a) => (
                  <li key={a.id}>
                    <button
                      onClick={() => setSelected(a)}
                      className={`flex w-full items-center justify-between rounded-lg px-3 py-2 text-left text-sm hover:bg-slate-50 ${
                        selected?.id === a.id ? "bg-slate-100" : ""
                      }`}
                    >
                      <span>
                        #{a.id}{" "}
                        {a.jira_key && (
                          <span className="font-mono text-xs text-slate-400">
                            {a.jira_key}
                          </span>
                        )}
                      </span>
                      <StatusPill status={a.status} />
                    </button>
                  </li>
                ))}
              </ul>
            </Card>
          )}
        </div>

        {/* ---------- Right: results ---------- */}
        <div>
          {running ? (
            <div className="grid h-64 place-items-center rounded-xl border border-dashed border-slate-300 text-sm text-slate-400">
              Running analysis… this can take up to a minute.
            </div>
          ) : selected ? (
            <ResultPanel analysis={selected} />
          ) : (
            <div className="grid h-64 place-items-center rounded-xl border border-dashed border-slate-300 text-center text-sm text-slate-400">
              Add components with screenshots, then run an analysis to see the
              proposed content model here.
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

// ---------- Component card ----------
function ComponentCard({
  comp,
  setError,
  reload,
}: {
  comp: FrontendComponent;
  setError: (s: string) => void;
  reload: () => Promise<void>;
}) {
  const master = comp.screenshots.find((s) => s.role === "master") || null;
  const variants = comp.screenshots.filter((s) => s.role === "variant");

  async function guarded(fn: () => Promise<void>) {
    setError("");
    try {
      await fn();
      await reload();
    } catch (e) {
      setError((e as Error).message);
    }
  }

  return (
    <div className="rounded-lg border border-slate-200 p-3">
      <div className="mb-2 flex items-start justify-between">
        <div>
          <div className="font-medium">{comp.name}</div>
          {comp.description && (
            <div className="text-xs text-slate-400">{comp.description}</div>
          )}
        </div>
        <button
          onClick={() =>
            guarded(async () => {
              await api.deleteComponent(comp.id);
            })
          }
          className="text-xs text-slate-300 hover:text-red-500"
        >
          Remove
        </button>
      </div>

      {/* Screenshots */}
      <div className="mb-2">
        <SlotLabel>Master</SlotLabel>
        {master ? (
          <ShotThumb
            shot={master}
            onDelete={() =>
              guarded(async () => {
                await api.deleteScreenshot(master.id);
              })
            }
          />
        ) : (
          <UploadButton
            label="Add master screenshot"
            onFile={(f) =>
              guarded(async () => {
                await api.uploadScreenshot(comp.id, f, "master", f.name);
              })
            }
          />
        )}
      </div>
      <div className="mb-2">
        <SlotLabel>Variants ({variants.length})</SlotLabel>
        <div className="space-y-2">
          {variants.map((v) => (
            <ShotThumb
              key={v.id}
              shot={v}
              onDelete={() =>
                guarded(async () => {
                  await api.deleteScreenshot(v.id);
                })
              }
            />
          ))}
          <UploadButton
            label="Add variant screenshot"
            onFile={(f) =>
              guarded(async () => {
                await api.uploadScreenshot(comp.id, f, "variant", f.name);
              })
            }
          />
        </div>
      </div>

      {/* Visibility rules */}
      <div>
        <SlotLabel>Visibility rules ({comp.rules.length})</SlotLabel>
        <ul className="mb-2 space-y-1">
          {comp.rules.map((r) => (
            <li
              key={r.id}
              className="flex items-center justify-between rounded bg-slate-50 px-2 py-1 text-xs"
            >
              <span className="font-mono text-slate-600">{ruleText(r)}</span>
              <button
                onClick={() =>
                  guarded(async () => {
                    await api.deleteRule(r.id);
                  })
                }
                className="text-slate-300 hover:text-red-500"
              >
                ✕
              </button>
            </li>
          ))}
        </ul>
        <RuleForm componentId={comp.id} onSaved={reload} setError={setError} />
      </div>
    </div>
  );
}

const OPERATORS: RuleOperator[] = [
  "equals",
  "notEquals",
  "in",
  "notIn",
  "isEmpty",
  "isNotEmpty",
];

function needsValue(op: RuleOperator) {
  return op !== "isEmpty" && op !== "isNotEmpty";
}

function ruleText(r: VisibilityRule) {
  const base = `${r.action} \`${r.target_field}\``;
  if (!r.condition_field) return base;
  if (!needsValue(r.operator)) {
    return `${base} when \`${r.condition_field}\` ${r.operator}`;
  }
  return `${base} when \`${r.condition_field}\` ${r.operator} "${r.value}"`;
}

function RuleForm({
  componentId,
  onSaved,
  setError,
}: {
  componentId: number;
  onSaved: () => Promise<void>;
  setError: (s: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const [action, setAction] = useState<RuleAction>("show");
  const [target, setTarget] = useState("");
  const [condField, setCondField] = useState("");
  const [operator, setOperator] = useState<RuleOperator>("equals");
  const [value, setValue] = useState("");

  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (!target.trim()) return;
    setError("");
    try {
      await api.createRule(componentId, {
        action,
        target_field: target.trim(),
        condition_field: condField.trim(),
        operator,
        value: needsValue(operator) ? value.trim() : "",
      });
      setTarget("");
      setCondField("");
      setValue("");
      setOperator("equals");
      setAction("show");
      setOpen(false);
      await onSaved();
    } catch (err) {
      setError((err as Error).message);
    }
  }

  if (!open) {
    return (
      <button
        onClick={() => setOpen(true)}
        className="w-full rounded-lg border border-dashed border-slate-300 px-3 py-1.5 text-xs text-slate-500 hover:border-indigo-400 hover:text-indigo-600"
      >
        + Add visibility rule
      </button>
    );
  }

  return (
    <form onSubmit={save} className="space-y-2 rounded-lg bg-slate-50 p-2">
      <div className="flex gap-2">
        <select
          value={action}
          onChange={(e) => setAction(e.target.value as RuleAction)}
          className="rounded border border-slate-300 px-2 py-1 text-xs"
        >
          <option value="show">show</option>
          <option value="hide">hide</option>
        </select>
        <input
          value={target}
          onChange={(e) => setTarget(e.target.value)}
          placeholder="target field (e.g. ctaButton)"
          className="flex-1 rounded border border-slate-300 px-2 py-1 text-xs"
        />
      </div>
      <div className="flex gap-2">
        <span className="py-1 text-xs text-slate-400">when</span>
        <input
          value={condField}
          onChange={(e) => setCondField(e.target.value)}
          placeholder="condition field (e.g. layout)"
          className="flex-1 rounded border border-slate-300 px-2 py-1 text-xs"
        />
      </div>
      <div className="flex gap-2">
        <select
          value={operator}
          onChange={(e) => setOperator(e.target.value as RuleOperator)}
          className="rounded border border-slate-300 px-2 py-1 text-xs"
        >
          {OPERATORS.map((o) => (
            <option key={o} value={o}>
              {o}
            </option>
          ))}
        </select>
        {needsValue(operator) && (
          <input
            value={value}
            onChange={(e) => setValue(e.target.value)}
            placeholder="value (e.g. featured)"
            className="flex-1 rounded border border-slate-300 px-2 py-1 text-xs"
          />
        )}
      </div>
      <div className="flex gap-2">
        <button
          type="submit"
          className="rounded bg-indigo-600 px-3 py-1 text-xs font-medium text-white hover:bg-indigo-700"
        >
          Save rule
        </button>
        <button
          type="button"
          onClick={() => setOpen(false)}
          className="rounded px-3 py-1 text-xs text-slate-500 hover:text-slate-700"
        >
          Cancel
        </button>
      </div>
    </form>
  );
}

// ---------- Results ----------
function ResultPanel({ analysis }: { analysis: Analysis }) {
  const [tab, setTab] = useState<"model" | "jira" | "raw">("model");

  if (analysis.status === "failed") {
    return (
      <div className="rounded-xl border border-red-200 bg-red-50 p-5 text-sm text-red-700">
        <div className="font-semibold">Analysis failed</div>
        <p className="mt-1">{analysis.error}</p>
      </div>
    );
  }
  if (!analysis.result) {
    return (
      <div className="rounded-xl border border-slate-200 bg-white p-5 text-sm text-slate-500">
        This analysis has no result yet.
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-2 border-b border-slate-200">
        <Tab active={tab === "model"} onClick={() => setTab("model")}>
          Content model
        </Tab>
        {analysis.jira_context && (
          <Tab active={tab === "jira"} onClick={() => setTab("jira")}>
            JIRA context
          </Tab>
        )}
        <Tab active={tab === "raw"} onClick={() => setTab("raw")}>
          Raw JSON
        </Tab>
      </div>

      {tab === "model" && <ContentModelView model={analysis.result} />}
      {tab === "jira" && (
        <pre className="whitespace-pre-wrap rounded-xl border border-slate-200 bg-white p-5 text-sm text-slate-700">
          {analysis.jira_context}
        </pre>
      )}
      {tab === "raw" && (
        <pre className="overflow-x-auto rounded-xl border border-slate-200 bg-slate-900 p-5 text-xs text-slate-100">
          {JSON.stringify(analysis.result, null, 2)}
        </pre>
      )}
    </div>
  );
}

// ---------- Small UI helpers ----------
function Tab({
  active,
  onClick,
  children,
}: {
  active: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      onClick={onClick}
      className={`-mb-px border-b-2 px-3 py-2 text-sm ${
        active
          ? "border-indigo-600 font-medium text-indigo-600"
          : "border-transparent text-slate-500 hover:text-slate-700"
      }`}
    >
      {children}
    </button>
  );
}

function Card({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}) {
  return (
    <div className="rounded-xl border border-slate-200 bg-white p-5">
      <h3 className="mb-3 text-sm font-semibold uppercase tracking-wide text-slate-500">
        {title}
      </h3>
      {children}
    </div>
  );
}

function SlotLabel({ children }: { children: React.ReactNode }) {
  return (
    <div className="mb-1 text-xs font-medium uppercase tracking-wide text-slate-400">
      {children}
    </div>
  );
}

function ShotThumb({
  shot,
  onDelete,
}: {
  shot: Screenshot;
  onDelete: () => void;
}) {
  return (
    <div className="flex items-center gap-3 rounded-lg border border-slate-200 p-2">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={api.screenshotRawUrl(shot.id)}
        alt={shot.label}
        className="h-12 w-16 rounded object-cover"
      />
      <div className="min-w-0 flex-1">
        <div className="truncate text-sm">{shot.filename}</div>
        <div className="text-xs text-slate-400">{shot.role}</div>
      </div>
      <button
        onClick={onDelete}
        className="text-xs text-slate-300 hover:text-red-500"
      >
        Remove
      </button>
    </div>
  );
}

function UploadButton({
  label,
  onFile,
}: {
  label: string;
  onFile: (file: File) => void;
}) {
  const ref = useRef<HTMLInputElement>(null);
  return (
    <>
      <button
        onClick={() => ref.current?.click()}
        className="w-full rounded-lg border border-dashed border-slate-300 px-3 py-2 text-sm text-slate-500 hover:border-indigo-400 hover:text-indigo-600"
      >
        + {label}
      </button>
      <input
        ref={ref}
        type="file"
        accept="image/png,image/jpeg,image/gif,image/webp"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) onFile(f);
          e.target.value = "";
        }}
      />
    </>
  );
}

function StatusPill({ status }: { status: string }) {
  const map: Record<string, string> = {
    completed: "bg-emerald-50 text-emerald-700",
    failed: "bg-red-50 text-red-700",
    running: "bg-amber-50 text-amber-700",
    pending: "bg-slate-100 text-slate-500",
  };
  return (
    <span
      className={`rounded-full px-2 py-0.5 text-xs ${
        map[status] || "bg-slate-100 text-slate-500"
      }`}
    >
      {status}
    </span>
  );
}
