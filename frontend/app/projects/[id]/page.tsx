"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useCallback, useEffect, useState } from "react";

import { api, ContentModel, ProjectDetail } from "@/lib/api";

export default function ProjectPage() {
  const params = useParams();
  const projectId = Number(params.id);

  const [project, setProject] = useState<ProjectDetail | null>(null);
  const [models, setModels] = useState<ContentModel[]>([]);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);

  // create-model form
  const [showForm, setShowForm] = useState(false);
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [creating, setCreating] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const p = await api.getProject(projectId);
      setProject(p);
      setModels(p.content_models);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setLoading(false);
    }
  }, [projectId]);

  useEffect(() => {
    if (!Number.isNaN(projectId)) load();
  }, [projectId, load]);

  async function createModel(e: React.FormEvent) {
    e.preventDefault();
    if (!name.trim()) return;
    setCreating(true);
    setError("");
    try {
      const created = await api.createContentModel(projectId, {
        name: name.trim(),
        description: description.trim(),
      });
      setModels((prev) => [...prev, created]);
      setName("");
      setDescription("");
      setShowForm(false);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setCreating(false);
    }
  }

  async function removeModel(id: number) {
    if (!confirm("Delete this content model and all its components & analyses?"))
      return;
    await api.deleteContentModel(id);
    setModels((prev) => prev.filter((m) => m.id !== id));
  }

  if (loading) return <p className="text-sm text-slate-400">Loading…</p>;
  if (!project)
    return (
      <p className="text-sm text-red-600">
        {error || "Project not found."}{" "}
        <Link href="/" className="underline">
          Back
        </Link>
      </p>
    );

  return (
    <div className="space-y-6">
      <div>
        <Link href="/" className="text-sm text-indigo-600 hover:underline">
          ← All projects
        </Link>
        <div className="mt-2 flex items-start justify-between">
          <div>
            <h1 className="text-2xl font-bold">{project.name}</h1>
            {project.description && (
              <p className="text-sm text-slate-500">{project.description}</p>
            )}
          </div>
          <button
            onClick={() => setShowForm((s) => !s)}
            className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700"
          >
            {showForm ? "Cancel" : "New content model"}
          </button>
        </div>
      </div>

      {error && (
        <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {error}
        </div>
      )}

      {showForm && (
        <form
          onSubmit={createModel}
          className="space-y-4 rounded-xl border border-slate-200 bg-white p-5"
        >
          <label className="block">
            <span className="mb-1 block text-sm font-medium text-slate-700">
              Content model name
            </span>
            <input
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Article, Hero, Product Card"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
              required
            />
          </label>
          <label className="block">
            <span className="mb-1 block text-sm font-medium text-slate-700">
              Description
            </span>
            <input
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="What this content model represents"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
            />
          </label>
          <button
            type="submit"
            disabled={creating}
            className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700 disabled:opacity-50"
          >
            {creating ? "Creating…" : "Create content model"}
          </button>
        </form>
      )}

      <div>
        <h2 className="mb-3 text-sm font-semibold uppercase tracking-wide text-slate-500">
          Content models
        </h2>
        {models.length === 0 ? (
          <p className="rounded-xl border border-dashed border-slate-300 p-6 text-center text-sm text-slate-400">
            No content models yet. Create one — then add the frontend components
            that render it.
          </p>
        ) : (
          <ul className="grid gap-4 sm:grid-cols-2">
            {models.map((m) => (
              <li
                key={m.id}
                className="group rounded-xl border border-slate-200 bg-white p-5 transition hover:border-indigo-300 hover:shadow-sm"
              >
                <div className="flex items-start justify-between">
                  <Link href={`/content-models/${m.id}`} className="block">
                    <h3 className="font-semibold group-hover:text-indigo-600">
                      {m.name}
                    </h3>
                    {m.description && (
                      <p className="mt-1 text-sm text-slate-500">
                        {m.description}
                      </p>
                    )}
                  </Link>
                  <button
                    onClick={() => removeModel(m.id)}
                    className="text-xs text-slate-300 hover:text-red-500"
                    title="Delete content model"
                  >
                    Delete
                  </button>
                </div>
                <div className="mt-3 text-xs text-slate-400">
                  {new Date(m.created_at).toLocaleDateString()}
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
