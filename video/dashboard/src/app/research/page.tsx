"use client";

import { useEffect, useState } from "react";
import { parseFetchJson } from "@/lib/parseFetchJson";

type ProviderInfo = {
  provider_id: string;
  name: string;
  source_category_default: string;
  supports_full_text: boolean;
  requires_paid_api: boolean;
  last_status: string;
  access_limitations: string[];
};

type SavedRunSummary = {
  research_run_id: string;
  research_plan_id: string;
  normalized_topic: string;
  primary_domain: string;
  completeness_status: string;
  m64_artifact_id: string | null;
  created_at: string;
};

type M72Run = {
  research_run_id: string;
  created_at: string;
  plan: {
    research_plan_id: string;
    topic_id: string;
    normalized_topic: string;
    research_objective: string;
    domain: string;
    subdomains: string[];
    execution_status: string;
    research_depth: string;
    research_questions: Array<{
      question_id: string;
      question_type: string;
      text: string;
      rationale: string;
      priority: string;
    }>;
  };
  tasks: Array<{
    task_id: string;
    question_id: string;
    objective: string;
    search_queries: string[];
    target_providers: string[];
    dependencies: string[];
    status: string;
    attempts: number;
    discovered_source_ids: string[];
    error_message: string | null;
  }>;
  task_dag: {
    m62_workflow_id: string;
    dag_valid: boolean;
    node_count: number;
    edge_count: number;
    validation_errors: string[];
  };
  sources: Array<{
    source_id: string;
    title: string;
    url: string | null;
    doi: string | null;
    authors: string[];
    publisher: string;
    publication_date: string | null;
    source_category: string;
    retrieval_status: string;
    provider: string;
    content_hash: string | null;
    duplicate_of_source_id: string | null;
    access_date: string;
    extracted: {
      inspected_scope: string;
      extraction_method: string;
      completeness_status: string;
      extraction_warnings: string[];
    } | null;
    user_annotations?: Array<{ note: string; actor: string; updated_at: string }>;
  }>;
  source_quality: Array<{
    source_id: string;
    overall_assessment: string;
    dimensions: Array<{ dimension: string; status: string; rationale: string }>;
    limitations: string[];
  }>;
  evidence: Array<{
    evidence_id: string;
    source_id: string;
    related_question_id: string;
    evidence_type: string;
    exact_quote_or_paraphrase: string;
    data_location: string;
    evidence_scope: string;
    is_independent_evidence: boolean;
    verification_status: string;
    content_hash: string | null;
    limitations: string[];
  }>;
  claims: Array<{
    claim_id: string;
    claim_text: string;
    claim_category: string;
    verification_status: string;
    independent_source_count: number;
    source_ids: string[];
    evidence_ids: string[];
    assumptions: string[];
    limitations: string[];
    m65_claim_id?: string | null;
  }>;
  syntheses: Array<{
    question_id: string;
    question_text: string;
    answer_status: string;
    distinct_independent_sources: number;
    duplicated_or_derived_sources_excluded: number;
    synthesized_summary: string;
    synthesis_origin: string;
    uncertainties: string[];
    evidence_gaps: string[];
  }>;
  contradictions: Array<{
    contradiction_id: string;
    category: string;
    claim_a_id: string;
    claim_a_text: string;
    claim_b_id: string;
    claim_b_text: string;
    difference_description: string;
    possible_explanation: string;
    resolution_status: string;
  }>;
  completeness: {
    overall_status: string;
    questions_total: number;
    questions_answered: string[];
    questions_partially_answered: string[];
    questions_unanswered: string[];
    missing_primary_sources: boolean;
    missing_quantitative_data: boolean;
    knowledge_gaps: Array<{
      gap_id: string;
      severity: string;
      description: string;
      recommended_action: string;
    }>;
    citation_validation: {
      valid: boolean;
      fabricated_or_dangling_refs: string[];
      unretrieved_source_citations: string[];
    };
  };
  document: {
    document_id: string;
    research_objective: string;
    executive_summary: {
      text: string;
      epistemic_notice: string;
      retrieved_fact_vs_synthesis_boundary: string;
    };
    key_findings: Array<{
      finding_id: string;
      statement: string;
      verification_status: string;
      citations: Array<{ source_id: string; evidence_id: string; location: string; url_or_doi: string | null }>;
    }>;
    uncertainties: string[];
    limitations: string[];
    open_questions: string[];
    recommended_next_research: string[];
  };
  persistence: {
    m64_artifact_id: string | null;
    m64_content_hash: string | null;
    m65_source_ids: string[];
    m65_evidence_ids: string[];
    m65_claim_ids: string[];
    m68_trace_id: string | null;
  };
};

type TabKey =
  | "plan"
  | "sources"
  | "evidence"
  | "claims"
  | "contradictions"
  | "gaps"
  | "synthesis"
  | "provenance";

export default function ResearchLibraryPage() {
  const [providers, setProviders] = useState<ProviderInfo[]>([]);
  const [savedRuns, setSavedRuns] = useState<SavedRunSummary[]>([]);
  const [topic, setTopic] = useState("Fourier Series and Signal Reconstruction");
  const [depth, setDepth] = useState<"STANDARD" | "DEEP" | "OVERVIEW">("STANDARD");
  const [offline, setOffline] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [run, setRun] = useState<M72Run | null>(null);
  const [activeTab, setActiveTab] = useState<TabKey>("plan");
  const [annotatingId, setAnnotatingId] = useState<string | null>(null);
  const [annotationNote, setAnnotationNote] = useState("");
  const [annotateMsg, setAnnotateMsg] = useState<string | null>(null);

  const loadMeta = async () => {
    try {
      const [provRes, runsRes] = await Promise.all([
        fetch("/api/v1/research/providers", { cache: "no-store" }),
        fetch("/api/v1/research/runs?limit=15", { cache: "no-store" }),
      ]);
      const provJson = await parseFetchJson<{ data?: { providers?: ProviderInfo[] } }>(provRes);
      if (provJson.ok && provJson.data?.data?.providers) {
        setProviders(provJson.data.data.providers);
      }
      const runsJson = await parseFetchJson<{ data?: { runs?: SavedRunSummary[] } }>(runsRes);
      if (runsJson.ok && runsJson.data?.data?.runs) {
        setSavedRuns(runsJson.data.data.runs);
      }
    } catch {
      /* non-fatal on initial load */
    }
  };

  useEffect(() => {
    void loadMeta();
  }, []);

  const executeRun = async () => {
    setBusy(true);
    setError(null);
    setAnnotateMsg(null);
    try {
      const res = await fetch("/api/v1/research/runs", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Idempotency-Key": `ui-m72-${Date.now()}`,
        },
        body: JSON.stringify({
          topic,
          research_depth: depth,
          offline,
          persist: true,
        }),
      });
      const { ok, status, data } = await parseFetchJson<{
        data?: { run?: M72Run };
        error?: { message?: string } | string;
      }>(res);
      if (!ok || !data?.data?.run) {
        const msg =
          typeof data?.error === "string"
            ? data.error
            : data?.error?.message || `HTTP ${status}`;
        throw new Error(msg);
      }
      setRun(data.data.run);
      setActiveTab("plan");
      await loadMeta();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  const inspectSavedRun = async (runId: string) => {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(`/api/v1/research/runs/${encodeURIComponent(runId)}`, {
        cache: "no-store",
      });
      const { ok, status, data } = await parseFetchJson<{ data?: { run?: M72Run } }>(res);
      if (!ok || !data?.data?.run) throw new Error(`Failed to load run (${status})`);
      setRun(data.data.run);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  const submitAnnotation = async (sourceId: string) => {
    if (!run || !annotationNote.trim()) return;
    setAnnotateMsg(null);
    try {
      const res = await fetch(
        `/api/v1/research/runs/${encodeURIComponent(run.research_run_id)}/sources/${encodeURIComponent(sourceId)}/annotate`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ note: annotationNote.trim() }),
        }
      );
      const { ok, status, data } = await parseFetchJson<{ data?: { run?: M72Run } }>(res);
      if (!ok || !data?.data?.run) throw new Error(`Annotation failed (${status})`);
      setRun(data.data.run);
      setAnnotationNote("");
      setAnnotatingId(null);
      setAnnotateMsg("Metadata annotation saved. Immutable retrieved evidence & content hash untouched.");
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  };

  return (
    <div className="space-y-6" data-testid="m72-research-dashboard">
      <header className="space-y-2">
        <p className="text-xs uppercase tracking-[0.2em] text-emerald-400/80">
          M7.2 Deep Research Intelligence Engine
        </p>
        <h1 className="text-3xl font-semibold text-white">Universal Research Intelligence</h1>
        <p className="text-gray-400 max-w-3xl text-sm">
          Evidence-backed research across scientific &amp; general domains: M7.1 topic understanding
          → ResearchPlan → M6.2 Task DAG → Multi-provider retrieval → Provenance-linked evidence
          &amp; claims → Contradiction detection → 17-section Synthesis. Retrieved facts are
          strictly separated from synthesized summaries; immutable source evidence is never
          rewritten.
        </p>
      </header>

      {error && (
        <div className="rounded-lg border border-red-800 bg-red-950/40 px-4 py-3 text-red-200 text-sm">
          {error}
        </div>
      )}
      {annotateMsg && (
        <div className="rounded-lg border border-emerald-800 bg-emerald-950/40 px-4 py-3 text-emerald-200 text-sm">
          {annotateMsg}
        </div>
      )}

      {/* Provider capability inventory */}
      {providers.length > 0 && (
        <section className="rounded-xl border border-gray-700 bg-gray-800/40 p-4 space-y-2">
          <h2 className="text-xs uppercase tracking-wider text-gray-400">
            Free &amp; Local Research Providers ({providers.length})
          </h2>
          <div className="flex flex-wrap gap-2 text-xs">
            {providers.map((p) => (
              <span
                key={p.provider_id}
                title={p.access_limitations.join(" | ")}
                className="rounded px-2.5 py-1 border border-emerald-800/70 bg-gray-900/70 text-emerald-300"
              >
                {p.name} · {p.supports_full_text ? "full-text capable" : "metadata/abstract"} ·{" "}
                {p.requires_paid_api ? "paid" : "$0"}
              </span>
            ))}
          </div>
        </section>
      )}

      {/* Launch form */}
      <section className="rounded-xl border border-gray-700 bg-gray-800/40 p-4 space-y-3">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          <div className="md:col-span-2">
            <label className="block text-xs text-gray-400 mb-1">Research Topic</label>
            <input
              type="text"
              className="w-full rounded-lg bg-gray-900 border border-gray-600 px-3 py-2 text-white text-sm"
              value={topic}
              onChange={(e) => setTopic(e.target.value)}
              placeholder="e.g., Spacetime Curvature and General Relativity"
            />
          </div>
          <div>
            <label className="block text-xs text-gray-400 mb-1">Research Depth</label>
            <select
              className="w-full rounded-lg bg-gray-900 border border-gray-600 px-3 py-2 text-white text-sm"
              value={depth}
              onChange={(e) => setDepth(e.target.value as any)}
            >
              <option value="OVERVIEW">OVERVIEW (3 questions)</option>
              <option value="STANDARD">STANDARD (5 questions)</option>
              <option value="DEEP">DEEP (7 questions)</option>
            </select>
          </div>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <label className="flex items-center gap-2 text-xs text-gray-400">
            <input
              type="checkbox"
              checked={offline}
              onChange={(e) => setOffline(e.target.checked)}
            />
            Offline mode (skip remote public scholarly APIs; local documents only)
          </label>
          <button
            type="button"
            disabled={busy || !topic.trim()}
            onClick={executeRun}
            className="rounded-lg bg-emerald-700 hover:bg-emerald-600 disabled:opacity-50 px-4 py-2 text-white text-sm font-medium"
          >
            {busy ? "Running M7.2 Deep Research…" : "Run Deep Research"}
          </button>
        </div>
      </section>

      {/* Persisted runs history */}
      {savedRuns.length > 0 && (
        <section className="rounded-xl border border-gray-700 bg-gray-900/40 p-4 space-y-2">
          <h2 className="text-xs uppercase tracking-wider text-gray-400">
            Persisted Research Runs ({savedRuns.length})
          </h2>
          <div className="flex flex-wrap gap-2">
            {savedRuns.map((s) => (
              <button
                key={s.research_run_id}
                type="button"
                onClick={() => inspectSavedRun(s.research_run_id)}
                className="text-left rounded-lg border border-gray-700 hover:border-emerald-600 bg-gray-800/60 px-3 py-1.5 text-xs text-gray-200"
              >
                <div className="font-medium text-white">{s.normalized_topic}</div>
                <div className="text-gray-400">
                  {s.primary_domain} · {s.completeness_status}
                </div>
              </button>
            ))}
          </div>
        </section>
      )}

      {/* Active M7.2 Research Run Explorer */}
      {run && (
        <div className="space-y-4">
          <div className="rounded-xl border border-emerald-800/50 bg-emerald-950/20 p-4 flex flex-wrap items-center justify-between gap-3">
            <div>
              <div className="text-lg font-semibold text-white">{run.plan.normalized_topic}</div>
              <div className="text-xs text-gray-400">
                Run: {run.research_run_id} · Plan: {run.plan.research_plan_id} · Domain:{" "}
                {run.plan.domain} · M6.2 DAG Valid: {String(run.task_dag.dag_valid)}
              </div>
            </div>
            <div className="flex flex-wrap gap-2 text-xs">
              <span className="rounded px-2.5 py-1 bg-cyan-950 border border-cyan-700 text-cyan-200">
                Completeness: {run.completeness.overall_status}
              </span>
              <span className="rounded px-2.5 py-1 bg-gray-800 border border-gray-600 text-gray-200">
                Sources: {run.sources.length} · Evidence: {run.evidence.length} · Claims:{" "}
                {run.claims.length}
              </span>
              <span
                className={`rounded px-2.5 py-1 border ${
                  run.completeness.citation_validation.valid
                    ? "bg-emerald-950 border-emerald-700 text-emerald-200"
                    : "bg-red-950 border-red-700 text-red-200"
                }`}
              >
                Citations: {run.completeness.citation_validation.valid ? "VALID" : "FAILED"}
              </span>
            </div>
          </div>

          {/* Navigation tabs */}
          <div className="flex flex-wrap gap-1.5 border-b border-gray-800 pb-2 text-xs">
            {(
              [
                ["plan", `Plan & Task DAG (${run.tasks.length})`],
                ["sources", `Sources & Quality (${run.sources.length})`],
                ["evidence", `Evidence Explorer (${run.evidence.length})`],
                ["claims", `Claim Explorer (${run.claims.length})`],
                ["contradictions", `Contradictions (${run.contradictions.length})`],
                ["gaps", `Gaps & Completeness (${run.completeness.knowledge_gaps.length})`],
                ["synthesis", "17-Section Synthesis"],
                ["provenance", "Provenance Chain (M6.4/M6.5)"],
              ] as Array<[TabKey, string]>
            ).map(([k, label]) => (
              <button
                key={k}
                type="button"
                onClick={() => setActiveTab(k)}
                className={`rounded-md px-3 py-1.5 font-medium ${
                  activeTab === k
                    ? "bg-emerald-700 text-white"
                    : "bg-gray-800 text-gray-300 hover:bg-gray-700"
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          {activeTab === "plan" && (
            <div className="space-y-4">
              <section className="rounded-xl border border-gray-700 p-4 space-y-2">
                <h2 className="text-white font-medium">Research Questions ({run.plan.research_questions.length})</h2>
                <p className="text-xs text-gray-400">{run.plan.research_objective}</p>
                <ul className="space-y-2 text-sm">
                  {run.plan.research_questions.map((q) => (
                    <li key={q.question_id} className="border-t border-gray-800 pt-2">
                      <span className="text-emerald-400 text-xs font-mono">
                        [{q.question_id}] {q.question_type}
                      </span>
                      <div className="text-gray-200">{q.text}</div>
                      <div className="text-xs text-gray-500">Rationale: {q.rationale}</div>
                    </li>
                  ))}
                </ul>
              </section>
              <section className="rounded-xl border border-gray-700 p-4 space-y-2">
                <h2 className="text-white font-medium">
                  M6.2 Research Task DAG ({run.task_dag.m62_workflow_id})
                </h2>
                <div className="text-xs text-gray-400">
                  Nodes: {run.task_dag.node_count} · Edges: {run.task_dag.edge_count} · Valid:{" "}
                  {String(run.task_dag.dag_valid)}
                </div>
                <div className="space-y-2">
                  {run.tasks.map((t) => (
                    <div
                      key={t.task_id}
                      className="rounded-lg border border-gray-800 bg-gray-900/50 p-3 text-xs space-y-1"
                    >
                      <div className="flex items-center justify-between">
                        <span className="font-mono text-cyan-300">
                          {t.task_id} → {t.question_id}
                        </span>
                        <span className="rounded px-2 py-0.5 bg-gray-800 text-gray-200">
                          {t.status} (attempts: {t.attempts})
                        </span>
                      </div>
                      <div className="text-gray-300">{t.objective}</div>
                      <div className="text-gray-500">
                        Providers: {t.target_providers.join(", ")} · Deps:{" "}
                        {t.dependencies.join(", ") || "none"} · Discovered:{" "}
                        {t.discovered_source_ids.length}
                      </div>
                    </div>
                  ))}
                </div>
              </section>
            </div>
          )}

          {activeTab === "sources" && (
            <section className="rounded-xl border border-gray-700 p-4 space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-white font-medium">Source Register &amp; 12-Dimension Quality</h2>
                <span className="text-xs text-amber-300/80">
                  Immutable source evidence cannot be rewritten; annotations are append-only metadata.
                </span>
              </div>
              {run.sources.map((s) => {
                const qual = run.source_quality.find((q) => q.source_id === s.source_id);
                return (
                  <div key={s.source_id} className="border-t border-gray-800 pt-3 text-sm space-y-1">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-white font-medium">{s.title}</span>
                      <div className="flex flex-wrap gap-1.5 text-xs">
                        <span className="rounded px-2 py-0.5 bg-gray-800 text-cyan-300">
                          {s.source_category}
                        </span>
                        <span className="rounded px-2 py-0.5 bg-gray-800 text-emerald-300">
                          {s.retrieval_status}
                        </span>
                        {qual && (
                          <span className="rounded px-2 py-0.5 bg-gray-800 text-amber-300">
                            {qual.overall_assessment}
                          </span>
                        )}
                      </div>
                    </div>
                    <div className="text-xs text-gray-400">
                      ID: {s.source_id} · Provider: {s.provider} · Scope:{" "}
                      {s.extracted?.inspected_scope ?? "NONE"} · Date:{" "}
                      {s.publication_date ?? "unknown"} · Accessed: {s.access_date}
                      {s.duplicate_of_source_id
                        ? ` · DUPLICATE OF ${s.duplicate_of_source_id}`
                        : ""}
                    </div>
                    {(s.doi || s.url) && (
                      <div className="text-xs text-emerald-400/80 break-all">
                        {s.doi ? `DOI: ${s.doi}` : s.url}
                      </div>
                    )}
                    {qual && qual.limitations.length > 0 && (
                      <div className="text-xs text-amber-300/80">
                        Limitations: {qual.limitations.join(" · ")}
                      </div>
                    )}
                    {s.user_annotations && s.user_annotations.length > 0 && (
                      <div className="text-xs text-cyan-200 bg-cyan-950/30 rounded p-2">
                        Annotations:{" "}
                        {s.user_annotations.map((a, idx) => (
                          <div key={idx}>
                            • {a.note} ({a.actor}, {a.updated_at})
                          </div>
                        ))}
                      </div>
                    )}
                    <div className="pt-1">
                      {annotatingId === s.source_id ? (
                        <div className="flex gap-2">
                          <input
                            type="text"
                            className="flex-1 rounded bg-gray-900 border border-gray-600 px-2 py-1 text-xs text-white"
                            value={annotationNote}
                            onChange={(e) => setAnnotationNote(e.target.value)}
                            placeholder="Append metadata review note (does not alter immutable evidence)"
                          />
                          <button
                            type="button"
                            onClick={() => submitAnnotation(s.source_id)}
                            className="rounded bg-emerald-700 px-2.5 py-1 text-xs text-white"
                          >
                            Save Note
                          </button>
                          <button
                            type="button"
                            onClick={() => setAnnotatingId(null)}
                            className="rounded bg-gray-700 px-2.5 py-1 text-xs text-gray-200"
                          >
                            Cancel
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => {
                            setAnnotatingId(s.source_id);
                            setAnnotationNote("");
                          }}
                          className="text-xs text-cyan-400 hover:underline"
                        >
                          + Annotate source metadata
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </section>
          )}

          {activeTab === "evidence" && (
            <section className="rounded-xl border border-gray-700 p-4 space-y-3">
              <h2 className="text-white font-medium">
                Evidence Explorer — Verbatim Retrieved Passages ({run.evidence.length})
              </h2>
              {run.evidence.map((e) => (
                <div key={e.evidence_id} className="border-t border-gray-800 pt-3 text-sm space-y-1">
                  <div className="flex flex-wrap gap-2 text-xs">
                    <span className="font-mono text-cyan-300">{e.evidence_id}</span>
                    <span className="text-emerald-300">{e.evidence_type}</span>
                    <span className="text-gray-400">Scope: {e.evidence_scope}</span>
                    <span className="text-gray-400">Status: {e.verification_status}</span>
                    {!e.is_independent_evidence && (
                      <span className="text-amber-300">NON-INDEPENDENT EVIDENCE</span>
                    )}
                  </div>
                  <blockquote className="border-l-2 border-emerald-700 pl-3 text-gray-200 text-xs">
                    “{e.exact_quote_or_paraphrase}”
                  </blockquote>
                  <div className="text-xs text-gray-500">
                    Source: {e.source_id} · Location: {e.data_location} · Hash:{" "}
                    {e.content_hash?.slice(0, 16) ?? "n/a"}
                  </div>
                </div>
              ))}
            </section>
          )}

          {activeTab === "claims" && (
            <section className="rounded-xl border border-gray-700 p-4 space-y-3">
              <h2 className="text-white font-medium">Claim Explorer ({run.claims.length})</h2>
              {run.claims.map((c) => (
                <div key={c.claim_id} className="border-t border-gray-800 pt-3 text-sm space-y-1">
                  <div className="flex flex-wrap gap-2 text-xs">
                    <span className="font-mono text-cyan-300">{c.claim_id}</span>
                    <span className="text-emerald-400">{c.verification_status}</span>
                    <span className="text-gray-400">{c.claim_category}</span>
                    <span className="text-gray-500">
                      Independent sources: {c.independent_source_count}
                    </span>
                  </div>
                  <div className="text-gray-200 text-xs">{c.claim_text}</div>
                  <div className="text-xs text-gray-500">
                    Sources: {c.source_ids.join(", ")} · Evidence: {c.evidence_ids.join(", ")}
                    {c.m65_claim_id ? ` · M6.5: ${c.m65_claim_id}` : ""}
                  </div>
                </div>
              ))}
            </section>
          )}

          {activeTab === "contradictions" && (
            <section className="rounded-xl border border-amber-900/50 bg-amber-950/10 p-4 space-y-3">
              <h2 className="text-amber-200 font-medium">
                Contradiction &amp; Divergence Detection ({run.contradictions.length})
              </h2>
              {run.contradictions.length === 0 ? (
                <p className="text-xs text-gray-400">
                  No cross-source contradictions detected among retrieved claims.
                </p>
              ) : (
                run.contradictions.map((c) => (
                  <div key={c.contradiction_id} className="border-t border-amber-900/40 pt-3 text-xs space-y-1">
                    <div className="text-amber-300 font-medium">
                      [{c.category}] {c.resolution_status}
                    </div>
                    <div className="text-gray-200">{c.difference_description}</div>
                    <div className="text-gray-400">Claim A ({c.claim_a_id}): {c.claim_a_text}</div>
                    <div className="text-gray-400">Claim B ({c.claim_b_id}): {c.claim_b_text}</div>
                    <div className="text-amber-200/80">Possible explanation: {c.possible_explanation}</div>
                  </div>
                ))
              )}
            </section>
          )}

          {activeTab === "gaps" && (
            <section className="rounded-xl border border-gray-700 p-4 space-y-3">
              <h2 className="text-white font-medium">
                Knowledge Gaps &amp; Research Completeness ({run.completeness.overall_status})
              </h2>
              <div className="text-xs text-gray-300">
                Answered: {run.completeness.questions_answered.length} /{" "}
                {run.completeness.questions_total} · Partially answered:{" "}
                {run.completeness.questions_partially_answered.length} · Unanswered:{" "}
                {run.completeness.questions_unanswered.length} · Missing primary sources:{" "}
                {String(run.completeness.missing_primary_sources)}
              </div>
              <ul className="space-y-2 text-xs">
                {run.completeness.knowledge_gaps.map((g) => (
                  <li key={g.gap_id} className="border-t border-gray-800 pt-2">
                    <span className="text-amber-300 font-mono">[{g.severity}]</span>{" "}
                    <span className="text-gray-200">{g.description}</span>
                    <div className="text-gray-400">Recommended: {g.recommended_action}</div>
                  </li>
                ))}
              </ul>
            </section>
          )}

          {activeTab === "synthesis" && (
            <section className="rounded-xl border border-gray-700 p-4 space-y-4">
              <div>
                <h2 className="text-white font-medium">
                  17-Section Research Synthesis Document ({run.document.document_id})
                </h2>
                <p className="text-xs text-cyan-300/90 mt-1">
                  {run.document.executive_summary.retrieved_fact_vs_synthesis_boundary}
                </p>
                <p className="text-xs text-amber-300/80 mt-0.5">
                  {run.document.executive_summary.epistemic_notice}
                </p>
              </div>
              <div className="rounded-lg bg-gray-900/60 p-3 text-xs text-gray-200">
                <div className="text-gray-400 uppercase mb-1">Synthesized Executive Summary</div>
                {run.document.executive_summary.text}
              </div>
              <div className="space-y-2">
                <h3 className="text-sm text-emerald-300 font-medium">
                  Key Findings (Verbatim Retrieved Claims + Provenance Citations)
                </h3>
                {run.document.key_findings.map((f) => (
                  <div key={f.finding_id} className="border-t border-gray-800 pt-2 text-xs">
                    <div className="text-gray-200">{f.statement}</div>
                    <div className="text-gray-500">
                      Status: {f.verification_status} · Citations:{" "}
                      {f.citations.map((ci) => `${ci.source_id}@${ci.location}`).join(", ")}
                    </div>
                  </div>
                ))}
              </div>
              {run.document.recommended_next_research.length > 0 && (
                <div className="space-y-1 text-xs">
                  <h3 className="text-sm text-cyan-300 font-medium">Recommended Next Research</h3>
                  <ul className="list-disc pl-5 text-gray-300">
                    {run.document.recommended_next_research.map((r, i) => (
                      <li key={i}>{r}</li>
                    ))}
                  </ul>
                </div>
              )}
            </section>
          )}

          {activeTab === "provenance" && (
            <section className="rounded-xl border border-gray-700 p-4 space-y-2 text-xs">
              <h2 className="text-white font-medium text-sm">
                End-to-End Provenance Chain (M6.4 Artifact + M6.5 Traceability + M6.8 Trace)
              </h2>
              <div className="text-gray-300">
                M6.4 Artifact ID: <span className="font-mono text-emerald-300">{run.persistence.m64_artifact_id ?? "not persisted"}</span>
              </div>
              <div className="text-gray-300">
                M6.4 SHA256 Hash: <span className="font-mono text-cyan-300">{run.persistence.m64_content_hash ?? "n/a"}</span>
              </div>
              <div className="text-gray-300">
                M6.8 Telemetry Trace ID: <span className="font-mono text-cyan-300">{run.persistence.m68_trace_id ?? "n/a"}</span>
              </div>
              <div className="text-gray-400">
                M6.5 Registered Sources ({run.persistence.m65_source_ids.length}):{" "}
                {run.persistence.m65_source_ids.slice(0, 8).join(", ") || "none"}
              </div>
              <div className="text-gray-400">
                M6.5 Registered Evidence ({run.persistence.m65_evidence_ids.length}):{" "}
                {run.persistence.m65_evidence_ids.slice(0, 8).join(", ") || "none"}
              </div>
              <div className="text-gray-400">
                M6.5 Registered Claims ({run.persistence.m65_claim_ids.length}):{" "}
                {run.persistence.m65_claim_ids.slice(0, 8).join(", ") || "none"}
              </div>
            </section>
          )}
        </div>
      )}
    </div>
  );
}
