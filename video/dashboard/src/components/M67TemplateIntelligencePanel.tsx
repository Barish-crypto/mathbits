"use client";

import React, { useEffect, useState } from "react";
import { parseFetchJson } from "../lib/parseFetchJson";

type M67Overview = {
  totalTemplates: number;
  domainCoverage: Array<{
    category: string;
    total: number;
    implemented: number;
    partial: number;
    experimental: number;
    unsupported: number;
    m42_domain_status: string;
  }>;
  templates: Array<{
    template_id: string;
    name: string;
    version: string;
    state: string;
    capability_status: "IMPLEMENTED" | "PARTIAL" | "EXPERIMENTAL" | "UNSUPPORTED";
    category: string;
    supported_domains: string[];
    supported_topics: string[];
    component_ids: string[];
    known_limitations: string[];
  }>;
  recentExecutions: Array<{
    execution_record_id: string;
    template_id: string;
    template_version: string;
    topic: string;
    status: string;
    scientific_qc_verdict: string;
    technical_qc_verdict: string;
  }>;
  recommendations: Array<{
    recommendation_id: string;
    affected_template_id: string;
    recommendation_type: string;
    summary: string;
    status: string;
  }>;
};

type PlanPreview = {
  selection: {
    detected_domain: string | null;
    detected_concept: string | null;
    match_tier: string;
    explanation: string;
    alternatives: Array<{ template_id: string; version: string; capability_status: string; match_tier: string; score: number }>;
  };
  plan: {
    plan_id: string;
    selected_template_id: string;
    selected_template_version: string;
    capability_status: string;
    executable: boolean;
    missing_capabilities: string[];
    adaptation_decisions: string[];
    adapted_parameters: {
      scene_count: number;
      narration_wpm: number;
      subtitle_density: string;
      visual_style: string;
    };
  };
};

export default function M67TemplateIntelligencePanel() {
  const [data, setData] = useState<M67Overview | null>(null);
  const [search, setSearch] = useState("");
  const [planTopic, setPlanTopic] = useState("Neural network backpropagation");
  const [planPreview, setPlanPreview] = useState<PlanPreview | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function refresh(q = search) {
    try {
      const qs = q.trim() ? `?q=${encodeURIComponent(q.trim())}` : "";
      const res = await fetch(`/api/m6/templates/v2/overview${qs}`);
      const parsed = await parseFetchJson<M67Overview>(res);
      if (!parsed.ok || !parsed.data) throw new Error(parsed.raw || "Failed to load M6.7 templates");
      setData(parsed.data);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    }
  }

  useEffect(() => {
    void refresh("");
  }, []);

  async function previewPlan(e: React.FormEvent) {
    e.preventDefault();
    if (!planTopic.trim()) return;
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/m6/templates/v2/plan", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ topic: planTopic.trim(), complexity: "intermediate", desired_duration_sec: 52 }),
      });
      const parsed = await parseFetchJson<PlanPreview>(res);
      if (!parsed.ok || !parsed.data) throw new Error(parsed.raw || "Plan preview failed");
      setPlanPreview(parsed.data);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  }

  const badgeTone = (cap: string) => {
    if (cap === "IMPLEMENTED") return "bg-emerald-900/70 text-emerald-200 border-emerald-700";
    if (cap === "PARTIAL") return "bg-sky-900/70 text-sky-200 border-sky-700";
    if (cap === "EXPERIMENTAL") return "bg-amber-900/70 text-amber-200 border-amber-700";
    return "bg-rose-950/80 text-rose-200 border-rose-700";
  };

  return (
    <section className="mt-8 rounded-2xl border border-violet-700/60 bg-slate-900/90 p-5 text-slate-100">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-violet-300">M6.7 Universal Production Template & Workflow Intelligence</h2>
          <p className="text-xs text-slate-400">
            68-template domain library with honest capability matrix (IMPLEMENTED / PARTIAL / EXPERIMENTAL / UNSUPPORTED), adaptive planning, and versioned execution.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search templates / domains..."
            className="rounded border border-slate-700 bg-slate-950 px-2 py-1 text-xs text-slate-100"
          />
          <button
            type="button"
            onClick={() => void refresh(search)}
            className="rounded border border-violet-600/60 bg-violet-950/60 px-3 py-1 text-xs font-semibold text-violet-200 hover:bg-violet-900/60"
          >
            Search
          </button>
        </div>
      </div>

      {error && <div className="mb-3 rounded border border-rose-700 bg-rose-950/60 p-2 text-xs text-rose-200">{error}</div>}

      <div className="grid gap-4 md:grid-cols-2">
        <div className="rounded-xl border border-slate-700 bg-slate-950/70 p-3 text-xs">
          <h3 className="mb-2 text-sm font-semibold text-violet-200">Domain Capability Matrix ({data?.totalTemplates ?? 0} templates)</h3>
          <div className="space-y-1.5">
            {(data?.domainCoverage ?? []).map((row) => (
              <div key={row.category} className="flex flex-wrap items-center justify-between gap-2 rounded bg-slate-900 px-2 py-1 font-mono text-[11px]">
                <span className="font-semibold text-slate-200">{row.category}</span>
                <span>
                  IMP:{row.implemented} · PART:{row.partial} · EXP:{row.experimental} · UNSUP:{row.unsupported}
                </span>
              </div>
            ))}
          </div>
        </div>

        <form onSubmit={previewPlan} className="rounded-xl border border-slate-700 bg-slate-950/70 p-3 text-xs">
          <h3 className="mb-2 text-sm font-semibold text-violet-200">Adaptive Production Plan Preview & Selection Explanation</h3>
          <div className="mb-2 flex gap-2">
            <input
              value={planTopic}
              onChange={(e) => setPlanTopic(e.target.value)}
              className="flex-1 rounded border border-slate-700 bg-slate-900 px-2 py-1 text-xs text-slate-100"
              placeholder="Enter educational topic..."
            />
            <button
              type="submit"
              disabled={busy}
              className="rounded bg-violet-600 px-3 py-1 font-semibold text-white hover:bg-violet-500 disabled:opacity-50"
            >
              Preview Plan
            </button>
          </div>
          {planPreview ? (
            <div className="space-y-1 rounded bg-slate-900/90 p-2 text-[11px] text-slate-300">
              <div>
                <strong>{planPreview.plan.selected_template_id}@{planPreview.plan.selected_template_version}</strong>{" "}
                <span className={`rounded border px-1.5 py-0.5 font-mono ${badgeTone(planPreview.plan.capability_status)}`}>
                  {planPreview.plan.capability_status}
                </span>{" "}
                · match={planPreview.selection.match_tier} · executable={String(planPreview.plan.executable)}
              </div>
              <div className="text-slate-400">{planPreview.selection.explanation}</div>
              <div>
                Visual: {planPreview.plan.adapted_parameters.visual_style} · scenes={planPreview.plan.adapted_parameters.scene_count} · {planPreview.plan.adapted_parameters.narration_wpm} WPM
              </div>
              {planPreview.plan.missing_capabilities.length > 0 && (
                <div className="text-rose-300">Missing capabilities: {planPreview.plan.missing_capabilities.join(", ")}</div>
              )}
            </div>
          ) : (
            <div className="text-slate-400">Run plan preview to inspect template selection explanation, alternatives, and capability gates.</div>
          )}
        </form>
      </div>

      <div className="mt-4 rounded-xl border border-slate-700 bg-slate-950/70 p-3 text-xs">
        <h3 className="mb-2 text-sm font-semibold text-violet-200">Template Registry Catalog ({data?.templates.length ?? 0} shown)</h3>
        <div className="max-h-56 space-y-1.5 overflow-auto">
          {(data?.templates ?? []).slice(0, 30).map((t) => (
            <div key={t.template_id} className="flex flex-wrap items-center justify-between gap-2 rounded bg-slate-900/90 px-2.5 py-1.5">
              <div>
                <span className="font-mono text-violet-300">{t.template_id}@{t.version}</span> — {t.name}{" "}
                <span className="text-slate-400">({t.category})</span>
              </div>
              <div className="flex items-center gap-1.5">
                <span className="rounded bg-slate-800 px-1.5 py-0.5 font-mono text-[10px]">{t.state}</span>
                <span className={`rounded border px-1.5 py-0.5 font-mono text-[10px] ${badgeTone(t.capability_status)}`}>
                  {t.capability_status}
                </span>
              </div>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
