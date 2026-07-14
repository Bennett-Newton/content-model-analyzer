"use client";

import { ContentModelResult, ContentType, ModelField } from "@/lib/api";

const KIND_LABEL: Record<string, string> = {
  parent: "Parent",
  shared: "Shared / Referenced",
  group: "Embedded Group",
};

export default function ContentModelView({
  model,
}: {
  model: ContentModelResult;
}) {
  const parents = model.contentTypes.filter((c) => c.kind === "parent");
  const others = model.contentTypes.filter((c) => c.kind !== "parent");

  return (
    <div className="space-y-6">
      {model.summary && (
        <div className="rounded-xl border border-indigo-100 bg-indigo-50 p-4 text-sm text-indigo-900">
          <span className="font-semibold">What actually varies: </span>
          {model.summary}
          {model.targetCms && (
            <span className="ml-2 rounded bg-white/70 px-2 py-0.5 text-xs uppercase tracking-wide text-indigo-700">
              {model.targetCms}
            </span>
          )}
        </div>
      )}

      {[...parents, ...others].map((ct) => (
        <ContentTypeCard key={ct.id} ct={ct} />
      ))}

      {model.references && model.references.length > 0 && (
        <Section title="Reference map">
          <ul className="space-y-1 text-sm">
            {model.references.map((r, i) => (
              <li key={i} className="font-mono text-slate-600">
                {r.from}
                <span className="text-slate-400">
                  {" — "}
                  {r.via ? `${r.via} ` : ""}
                  {r.cardinality === "many" ? "⇉" : "→"}{" "}
                </span>
                {r.to}
              </li>
            ))}
          </ul>
        </Section>
      )}

      {model.frontendDropdowns && model.frontendDropdowns.length > 0 && (
        <Section title="Frontend Dropdown options">
          <div className="space-y-2">
            {model.frontendDropdowns.map((fd, i) => (
              <div key={i} className="text-sm">
                <span className="font-mono font-medium">{fd.contentType}</span>
                <span className="text-slate-400">: </span>
                {fd.options.map((o) => (
                  <span
                    key={o}
                    className="mr-1 inline-block rounded bg-slate-100 px-2 py-0.5 font-mono text-xs"
                  >
                    {o}
                  </span>
                ))}
              </div>
            ))}
          </div>
        </Section>
      )}

      {model.designSources && model.designSources.length > 0 && (
        <Section title="Design source reference">
          <div className="space-y-2 text-sm">
            {model.designSources.map((d, i) => (
              <div key={i} className="rounded-lg border border-slate-100 p-3">
                <div className="font-medium">{d.screenshot}</div>
                {d.notablePattern && (
                  <div className="text-slate-500">{d.notablePattern}</div>
                )}
                {d.fieldsExercised && d.fieldsExercised.length > 0 && (
                  <div className="mt-1 font-mono text-xs text-slate-400">
                    {d.fieldsExercised.join(", ")}
                  </div>
                )}
              </div>
            ))}
          </div>
        </Section>
      )}

      {model.notes && model.notes.length > 0 && (
        <Section title="Modeling notes">
          <ul className="list-disc space-y-1 pl-5 text-sm text-slate-600">
            {model.notes.map((n, i) => (
              <li key={i}>{n}</li>
            ))}
          </ul>
        </Section>
      )}

      {model.openQuestions && model.openQuestions.length > 0 && (
        <Section title="Open questions">
          <ul className="list-disc space-y-1 pl-5 text-sm text-amber-700">
            {model.openQuestions.map((q, i) => (
              <li key={i}>{q}</li>
            ))}
          </ul>
        </Section>
      )}
    </div>
  );
}

function ContentTypeCard({ ct }: { ct: ContentType }) {
  const accent = ct.accentColor || "#6366f1";
  return (
    <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
      <div
        className="flex items-center justify-between px-5 py-3"
        style={{ borderLeft: `4px solid ${accent}` }}
      >
        <div>
          <h3 className="font-semibold">
            {ct.name}{" "}
            <span className="font-mono text-xs font-normal text-slate-400">
              {ct.id}
            </span>
          </h3>
          {ct.purpose && (
            <p className="mt-0.5 text-sm text-slate-500">{ct.purpose}</p>
          )}
        </div>
        <div className="flex shrink-0 items-center gap-2">
          {ct.reusedFromProject && (
            <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-xs text-emerald-700">
              reused
            </span>
          )}
          <span className="rounded-full bg-slate-100 px-2 py-0.5 text-xs text-slate-600">
            {KIND_LABEL[ct.kind] || ct.kind}
          </span>
        </div>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-y border-slate-100 bg-slate-50 text-left text-xs uppercase tracking-wide text-slate-400">
              <th className="px-5 py-2 font-medium">Field</th>
              <th className="px-3 py-2 font-medium">Type</th>
              <th className="px-3 py-2 font-medium">Req</th>
              <th className="px-3 py-2 font-medium">Description</th>
            </tr>
          </thead>
          <tbody>
            {ct.fields.map((f) => (
              <FieldRow key={f.id} field={f} />
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function FieldRow({ field }: { field: ModelField }) {
  return (
    <tr className="border-b border-slate-50 align-top last:border-0">
      <td className="px-5 py-2">
        <span className="font-mono text-slate-800">{field.id}</span>
        <div className="text-xs text-slate-400">{field.name}</div>
      </td>
      <td className="px-3 py-2">
        <span className="whitespace-nowrap">{field.type}</span>
        {field.reference && field.reference.length > 0 && (
          <div className="mt-0.5 font-mono text-xs text-indigo-500">
            → {field.reference.join(", ")}
          </div>
        )}
        {field.options && field.options.length > 0 && (
          <div className="mt-0.5 text-xs text-slate-400">
            {field.options.join(" · ")}
          </div>
        )}
      </td>
      <td className="px-3 py-2">
        <span
          className={`rounded-full px-2 py-0.5 text-xs ${
            field.required
              ? "bg-rose-50 text-rose-600"
              : "bg-slate-100 text-slate-500"
          }`}
        >
          {field.required ? "required" : "optional"}
        </span>
      </td>
      <td className="px-3 py-2 text-slate-600">
        {field.description}
        {field.cmsNotes && (
          <div className="mt-0.5 text-xs italic text-slate-400">
            {field.cmsNotes}
          </div>
        )}
      </td>
    </tr>
  );
}

function Section({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}) {
  return (
    <div className="rounded-xl border border-slate-200 bg-white p-5">
      <h4 className="mb-3 text-sm font-semibold uppercase tracking-wide text-slate-500">
        {title}
      </h4>
      {children}
    </div>
  );
}
