"use client";

import Link from "next/link";
import { useEffect, useState } from "react";

import { api, Health, Project } from "@/lib/api";

export default function HomePage() {
  const [projects, setProjects] = useState<Project[]>([]);
  const [health, setHealth] = useState<Health | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [showForm, setShowForm] = useState(false);

  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [notes, setNotes] = useState("");
  const [cms, setCms] = useState("both");
  const [creating, setCreating] = useState(false);

  async function load() {
    setLoading(true);
    setError("");
    try {
      const [p, h] = await Promise.all([
        api.listProjects(),
        api.health().catch(() => null),
      ]);
      setProjects(p);
      setHealth(h);
    } catch (e) {
      setError(
        (e as Error).message +
          " — is the backend running on " +
          (process.env.NEXT_PUBLIC_API_BASE || "http://localhost:8000") +
          "?"
      );
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load();
  }, []);

  async function createProject(e: React.FormEvent) {
    e.preventDefault();
    if (!name.trim()) return;
    setCreating(true);
    try {
      const created = await api.createProject({
        name: name.trim(),
        description,
        architecture_notes: notes,
        default_cms: cms,
      });
      setProjects((prev) => [created, ...prev]);
      setName("");
      setDescription("");
      setNotes("");
      setShowForm(false);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setCreating(false);
    }
  }

  async function remove(id: number) {
    if (!confirm("Delete this project and all its analyses?")) return;
    await api.deleteProject(id);
    setProjects((prev) => prev.filter((p) => p.id !== id));
  }

  return (
    <div className="space-y-6">
      <div className="flex items-start justify-between">
        <div>
          <h1 className="text-2xl font-bold">Projects</h1>
          <p className="mt-1 text-sm text-slate-500">
            Each project keeps a consistent content-model architecture across
            every analysis you run in it.
          </p>
        </div>
        <button
          onClick={() => setShowForm((s) => !s)}
          className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700"
        >
          {showForm ? "Cancel" : "New project"}
        </button>
      </div>

      {health && (
        <div className="flex gap-2 text-xs">
          <Badge ok={health.anthropic_configured} label="Anthropic" />
          <Badge ok={health.jira_configured} label="JIRA" />
        </div>
      )}

      {error && (
        <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {error}
        </div>
      )}

      {showForm && (
        <form
          onSubmit={createProject}
          className="space-y-4 rounded-xl border border-slate-200 bg-white p-5"
        >
          <Field label="Project name">
            <input
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Acme Marketing Site"
              className="input"
              required
            />
          </Field>
          <Field label="Description">
            <input
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Component library for the Acme redesign"
              className="input"
            />
          </Field>
          <Field label="Architecture notes (applied to every analysis)">
            <textarea
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Naming conventions, existing shared types, target-CMS specifics…"
              className="input h-24"
            />
          </Field>
          <Field label="Default CMS target">
            <select
              value={cms}
              onChange={(e) => setCms(e.target.value)}
              className="input"
            >
              <option value="both">Both</option>
              <option value="contentful">Contentful</option>
              <option value="contentstack">Contentstack</option>
            </select>
          </Field>
          <button
            type="submit"
            disabled={creating}
            className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700 disabled:opacity-50"
          >
            {creating ? "Creating…" : "Create project"}
          </button>
        </form>
      )}

      {loading ? (
        <p className="text-sm text-slate-400">Loading…</p>
      ) : projects.length === 0 ? (
        <p className="text-sm text-slate-400">
          No projects yet. Create one to get started.
        </p>
      ) : (
        <ul className="grid gap-4 sm:grid-cols-2">
          {projects.map((p) => (
            <li
              key={p.id}
              className="group rounded-xl border border-slate-200 bg-white p-5 transition hover:border-indigo-300 hover:shadow-sm"
            >
              <div className="flex items-start justify-between">
                <Link href={`/projects/${p.id}`} className="block">
                  <h3 className="font-semibold group-hover:text-indigo-600">
                    {p.name}
                  </h3>
                  {p.description && (
                    <p className="mt-1 text-sm text-slate-500">
                      {p.description}
                    </p>
                  )}
                </Link>
                <button
                  onClick={() => remove(p.id)}
                  className="text-xs text-slate-300 hover:text-red-500"
                  title="Delete project"
                >
                  Delete
                </button>
              </div>
              <div className="mt-3 flex items-center gap-2 text-xs text-slate-400">
                <span className="rounded bg-slate-100 px-2 py-0.5 uppercase tracking-wide">
                  {p.default_cms}
                </span>
                <span>{new Date(p.created_at).toLocaleDateString()}</span>
              </div>
            </li>
          ))}
        </ul>
      )}

      <style jsx global>{`
        .input {
          width: 100%;
          border-radius: 0.5rem;
          border: 1px solid rgb(203 213 225);
          padding: 0.5rem 0.75rem;
          font-size: 0.875rem;
          outline: none;
        }
        .input:focus {
          border-color: rgb(99 102 241);
          box-shadow: 0 0 0 3px rgb(99 102 241 / 0.15);
        }
      `}</style>
    </div>
  );
}

function Field({
  label,
  children,
}: {
  label: string;
  children: React.ReactNode;
}) {
  return (
    <label className="block">
      <span className="mb-1 block text-sm font-medium text-slate-700">
        {label}
      </span>
      {children}
    </label>
  );
}

function Badge({ ok, label }: { ok: boolean; label: string }) {
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 ${
        ok ? "bg-emerald-50 text-emerald-700" : "bg-amber-50 text-amber-700"
      }`}
    >
      <span
        className={`h-1.5 w-1.5 rounded-full ${
          ok ? "bg-emerald-500" : "bg-amber-500"
        }`}
      />
      {label} {ok ? "connected" : "not configured"}
    </span>
  );
}
