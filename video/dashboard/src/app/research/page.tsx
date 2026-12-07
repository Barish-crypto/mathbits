"use client";

import { useEffect, useState } from "react";
import { parseFetchJson } from "@/lib/parseFetchJson";

type ResearchStatus = {
  milestone: string;
  engineVersion: string;
  adapters: Record<string, { implemented: boolean; paid?: boolean; note?: string }>;
  features: Record<string, boolean>;
};

type ResearchJob = {
  jobId: string;
  query: string;
  status: string;
  progress: Array<{ stage: string; detail: string; at: string }>;
  plan: {
    subject: string;
    intent: string;
    domainId: string;
    establishment: string;
    subquestions: string[];
    relatedKnowledgeObjectIds: string[];
  };
  sources: Array<{
    sourceId: string;
    title: string;
    adapterId: string;
    inspectedScope: string;
    retrievedAt: string;
    doi?: string;
    isbn?: string;
    canonicalUrl?: string;
    isPreprint?: boolean;
    abstract?: string;
    limitations?: string[];
  }>;
  claims: Array<{
    claimId: string;
    normalizedClaim: string;
    claimType: string;
    sourceId: string;
    verificationStatus: string;
    qualifiers: string[];
    sourceLocation?: string;
  }>;
  verifications: Array<{
    claimId: string;
    status: string;
    independentCorroboration: boolean;
    notes: string[];
  }>;
  contradictions: Array<{ contradictionId: string; summary: string; unresolved: boolean }>;
  report: {
    sections: Array<{ key: string; title: string; body: string; origin: string }>;
    citations: Array<{
      sourceId: string;
      label: string;
      urlOrIdentifier?: string;
      retrievedAt: string;
      inspectedScope: string;
    }>;
    honesty: { offlineFallback: boolean; liveAdaptersUsed: string[]; fabricatedCitations: false };
  } | null;
  teacherContext?: {
    insufficientEvidence: boolean;
    levels: { beginner: string; intermediate: string; advanced: string; expert: string };
    limitations: string[];
  };
};

export default function ResearchLibraryPage() {
  const [status, setStatus] = useState<ResearchStatus | null>(null);
  const [query, setQuery] = useState("Gradient Descent hoạt động như thế nào?");
  const [offline, setOffline] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [job, setJob] = useState<ResearchJob | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch("/api/research/status", { cache: "no-store" });
        const { ok, status: http, data } = await parseFetchJson<ResearchStatus & { error?: string }>(
          res
        );
        if (!ok) throw new Error(data?.error || `HTTP ${http}`);
        if (!cancelled) setStatus(data as ResearchStatus);
      } catch (e) {
        if (!cancelled) setError(e instanceof Error ? e.message : String(e));
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const run = async () => {
    setBusy(true);
    setError(null);
    setJob(null);
    try {
      const res = await fetch("/api/research/run", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ query, preferLocalOnly: offline, persist: true }),
      });
      const { ok, status: http, data } = await parseFetchJson<{
        job?: ResearchJob;
        error?: string;
        message?: string;
      }>(res);
      if (!ok) throw new Error(data?.message || data?.error || `HTTP ${http}`);
      setJob(data.job || null);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-8">
      <header className="space-y-2">
        <p className="text-xs uppercase tracking-[0.2em] text-emerald-400/80">M30.2 Research Intelligence</p>
        <h1 className="text-3xl font-semibold text-white">Research Library</h1>
        <p className="text-gray-400 max-w-3xl">
          Provenance-aware research: plan → sources → claims → verification → contradictions →
          report. Not a Google wrapper. Citations are inspectable; full-text is never pretended.
        </p>
      </header>

      {error && (
        <div className="rounded-lg border border-red-800 bg-red-950/40 px-4 py-3 text-red-200 text-sm">
          {error}
        </div>
      )}

      {status && (
        <section className="rounded-xl border border-gray-700 bg-gray-800/50 p-4 text-sm text-gray-300 space-y-2">
          <div>
            {status.milestone} · {status.engineVersion}
          </div>
          <div className="flex flex-wrap gap-2 text-xs">
            {Object.entries(status.adapters).map(([id, a]) => (
              <span
                key={id}
                className={`rounded px-2 py-1 border ${
                  a.implemented
                    ? "border-emerald-800 text-emerald-300"
                    : "border-gray-700 text-gray-500"
                }`}
              >
                {id}
                {a.implemented ? "" : " (not implemented)"}
              </span>
            ))}
          </div>
        </section>
      )}

      <section className="rounded-xl border border-gray-700 bg-gray-800/40 p-4 space-y-3">
        <textarea
          className="w-full min-h-[80px] rounded-lg bg-gray-900 border border-gray-600 px-3 py-2 text-white"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
        <label className="flex items-center gap-2 text-sm text-gray-400">
          <input
            type="checkbox"
            checked={offline}
            onChange={(e) => setOffline(e.target.checked)}
          />
          Prefer local corpus only (offline / $0 guaranteed path)
        </label>
        <button
          type="button"
          disabled={busy}
          onClick={run}
          className="rounded-lg bg-emerald-700 hover:bg-emerald-600 disabled:opacity-50 px-4 py-2 text-white text-sm font-medium"
        >
          {busy ? "Researching…" : "Run research job"}
        </button>
      </section>

      {job && (
        <div className="space-y-6">
          <section className="rounded-xl border border-gray-700 p-4 space-y-2">
            <h2 className="text-white font-medium">
              Progress · status={job.status} · {job.jobId}
            </h2>
            <ol className="text-xs font-mono text-gray-400 space-y-1">
              {job.progress.map((p, i) => (
                <li key={`${p.at}-${i}`}>
                  [{p.stage}] {p.detail}
                </li>
              ))}
            </ol>
          </section>

          <section className="rounded-xl border border-gray-700 p-4 space-y-2">
            <h2 className="text-white font-medium">Research plan</h2>
            <p className="text-sm text-gray-300">
              {job.plan.subject} · {job.plan.intent} · {job.plan.domainId} ·{" "}
              {job.plan.establishment}
            </p>
            <ul className="text-sm text-gray-400 list-disc pl-5">
              {job.plan.subquestions.map((q) => (
                <li key={q}>{q}</li>
              ))}
            </ul>
            <p className="text-xs text-cyan-400/90">
              Knowledge objects: {job.plan.relatedKnowledgeObjectIds.join(", ") || "none"}
            </p>
          </section>

          <section className="rounded-xl border border-gray-700 p-4 space-y-3">
            <h2 className="text-white font-medium">Sources ({job.sources.length})</h2>
            {job.sources.map((s) => (
              <div key={s.sourceId} className="border-t border-gray-800 pt-3 text-sm">
                <div className="text-white">{s.title}</div>
                <div className="text-xs text-gray-500">
                  {s.adapterId} · scope={s.inspectedScope} · retrieved {s.retrievedAt}
                  {s.isPreprint ? " · PREPRINT" : ""}
                </div>
                {(s.doi || s.isbn || s.canonicalUrl) && (
                  <div className="text-xs text-emerald-400/80 break-all">
                    {s.doi ? `doi:${s.doi}` : s.isbn ? `isbn:${s.isbn}` : s.canonicalUrl}
                  </div>
                )}
                {s.abstract && <p className="text-xs text-gray-400 mt-1 line-clamp-4">{s.abstract}</p>}
                {s.limitations?.length ? (
                  <p className="text-xs text-amber-300/80 mt-1">{s.limitations.join(" · ")}</p>
                ) : null}
              </div>
            ))}
          </section>

          <section className="rounded-xl border border-gray-700 p-4 space-y-2">
            <h2 className="text-white font-medium">Claims & verification</h2>
            <ul className="space-y-2 text-sm">
              {job.claims.map((c) => {
                const v = job.verifications.find((x) => x.claimId === c.claimId);
                return (
                  <li key={c.claimId} className="border-t border-gray-800 pt-2">
                    <span className="text-emerald-400 text-xs">{v?.status || c.verificationStatus}</span>{" "}
                    <span className="text-gray-500 text-xs">({c.claimType})</span>
                    <div className="text-gray-300">{c.normalizedClaim}</div>
                    <div className="text-xs text-gray-600">
                      source={c.sourceId}
                      {c.sourceLocation ? ` @ ${c.sourceLocation}` : ""}
                      {c.qualifiers.length ? ` · qualifiers: ${c.qualifiers.join(", ")}` : ""}
                    </div>
                  </li>
                );
              })}
            </ul>
          </section>

          {job.contradictions.length > 0 && (
            <section className="rounded-xl border border-amber-900/50 bg-amber-950/20 p-4 space-y-2">
              <h2 className="text-amber-200 font-medium">Contradictions / uncertainty</h2>
              {job.contradictions.map((c) => (
                <p key={c.contradictionId} className="text-sm text-amber-100/90">
                  {c.summary} {c.unresolved ? "(unresolved)" : ""}
                </p>
              ))}
            </section>
          )}

          {job.report && (
            <section className="rounded-xl border border-gray-700 p-4 space-y-4">
              <h2 className="text-white font-medium">Research report</h2>
              <p className="text-xs text-gray-500">
                offlineFallback={String(job.report.honesty.offlineFallback)} · liveAdapters=
                {job.report.honesty.liveAdaptersUsed.join(",") || "none"} · fabricatedCitations=
                false
              </p>
              {job.report.sections.map((sec) => (
                <div key={sec.key}>
                  <h3 className="text-sm text-cyan-300">
                    {sec.title}{" "}
                    <span className="text-gray-600">({sec.origin})</span>
                  </h3>
                  <pre className="whitespace-pre-wrap text-xs text-gray-300 mt-1 font-sans">
                    {sec.body}
                  </pre>
                </div>
              ))}
            </section>
          )}

          {job.teacherContext && (
            <section className="rounded-xl border border-gray-700 p-4 space-y-2">
              <h2 className="text-white font-medium">AI Teacher context</h2>
              <p className="text-xs text-amber-300/80">
                insufficientEvidence={String(job.teacherContext.insufficientEvidence)}
              </p>
              <p className="text-sm text-gray-300">{job.teacherContext.levels.beginner}</p>
              <p className="text-xs text-gray-500">
                Learning link: Research → Knowledge Object (
                {job.plan.relatedKnowledgeObjectIds[0] || "—"}) → Model/Algorithm → Teacher → Lesson
              </p>
            </section>
          )}
        </div>
      )}
    </div>
  );
}
