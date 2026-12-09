"use client";

import React, { useEffect, useState } from "react";
import { parseFetchJson } from "../../lib/parseFetchJson";

type M5Run = {
  jobId: string;
  status: string;
  topic: string;
  domainId: string | null;
  conceptId: string | null;
  stages: Record<string, { stageId: string; status: string; durationMs: number | null; attempts: number }>;
  research: {
    version: number;
    plan: { subtopics: string[]; researchQuestions: string[]; importantConcepts: string[] };
    sources: Array<{ sourceId: string; title: string; consulted: boolean }>;
    claims: Array<{ claimId: string; text: string; verificationStatus: string; evidenceStrength: string }>;
    contradictions: Array<{ reason: string }>;
  } | null;
  knowledgeGaps: {
    blockingGapCount: number;
    decision: string;
    decisionRationale: string;
    gaps: Array<{ gapId: string; severity: string; description: string; blocksProduction: boolean }>;
  } | null;
  explanation: {
    primaryStrategy: string;
    secondaryStrategies: string[];
    preservesScientificMeaning: boolean;
    steps: Array<{ stepNumber: number; title: string; epistemicStatus: string }>;
    commonMisconceptions: string[];
  } | null;
  productionPlan: {
    planId: string;
    narrativeStrategy: string;
    visualStrategy: string;
    animationMethod: string;
    targetDurationSec: number;
    decisions: Array<{ decisionId: string; selectedOption: string; reasoning: string }>;
  } | null;
  agentRun: {
    executionMode: string;
    selfApprovalViolations: number;
    receipts: Array<{ role: string; executionMode: string; realHostSubagent: boolean; status: string }>;
  } | null;
  independentQa: {
    overallAutomatedVerdict: string;
    hasHardBlocker: boolean;
    humanReviewStatus: string;
    dimensionVerdicts: Record<string, string>;
    checks: Array<{ checkId: string; dimension: string; status: string; hardBlocker: boolean; evidence: string }>;
  } | null;
  finalVideo: {
    mp4Path: string;
    sha256: string;
    width: number;
    height: number;
    fps: number;
    durationSec: number;
    sizeBytes: number;
  } | null;
  resourceTelemetry: {
    cpuWallTimeMs: number;
    gpuUsed: boolean;
    peakMemoryMb: number;
    renderDurationMs: number;
    paidProviderCalls: number;
  };
};

type M5Status = {
  version: string;
  profile: string;
  paidApisAllowed: boolean;
  intelligence: {
    samplesAnalyzed: number;
    audienceAnalyticsConnected: boolean;
    qcPassRate: number | null;
    avgRenderDurationMs: number | null;
    failurePatterns: Array<{ category: string; count: number; detail: string }>;
    provenConfigurations: Array<{ domainId: string; conceptId: string; visualMethod: string; successCount: number }>;
  };
  strategies: Array<{ versionId: string; lane: string; name: string; active: boolean }>;
  experiments: Array<{ experimentId: string; promotionDecision: string; rationale: string }>;
  memoryCount: number;
  knownFailurePatterns: Array<{ failure: string; occurrences: number }>;
  auditIntegrity: { ok: boolean; entriesChecked: number };
};

export default function M5AutonomousPage() {
  const [status, setStatus] = useState<M5Status | null>(null);
  const [jobs, setJobs] = useState<M5Run[]>([]);
  const [selected, setSelected] = useState<M5Run | null>(null);
  const [topic, setTopic] = useState("Why does the derivative represent an instantaneous rate of change?");
  const [runMediaRender, setRunMediaRender] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function refresh() {
    try {
      const [sRes, jRes] = await Promise.all([fetch("/api/m5/status"), fetch("/api/m5/jobs")]);
      const sData = await parseFetchJson<M5Status>(sRes);
      const jData = await parseFetchJson<{ jobs: M5Run[] }>(jRes);
      if (sData.ok && sData.data) setStatus(sData.data);
      if (jData.ok && jData.data) {
        setJobs(jData.data.jobs);
        if (!selected && jData.data.jobs.length > 0) setSelected(jData.data.jobs[0]!);
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  }

  useEffect(() => {
    void refresh();
  }, []);

  async function handleRun(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/m5/jobs", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ topic, runMediaRender }),
      });
      const parsed = await parseFetchJson<M5Run & { error?: string }>(res);
      if (!parsed.data) throw new Error(parsed.error || "Failed to execute M5 autonomous run");
      setSelected(parsed.data);
      await refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="mx-auto max-w-6xl space-y-6 p-6 text-slate-100">
      <header className="rounded-xl border border-slate-700 bg-slate-900/80 p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h1 className="text-2xl font-bold text-cyan-300">M5 — Autonomous Educational Video Intelligence</h1>
            <p className="text-sm text-slate-300">
              Evidence-backed research, knowledge-gap gating, 10-agent execution receipts, independent 6-dimension QA,
              historical production intelligence &amp; versioned experiment memory (FREE / LOCAL-FIRST).
            </p>
          </div>
          {status && (
            <div className="rounded-lg border border-slate-700 bg-slate-800 px-3 py-2 text-xs">
              <div>Profile: <strong>{status.profile}</strong> (Paid APIs: {String(status.paidApisAllowed)})</div>
              <div>Audit Chain: <strong>{status.auditIntegrity.ok ? "VALID" : "BROKEN"}</strong> ({status.auditIntegrity.entriesChecked} entries)</div>
              <div>Audience Analytics Connected: <strong>{String(status.intelligence.audienceAnalyticsConnected)}</strong></div>
            </div>
          )}
        </div>
      </header>

      <section className="rounded-xl border border-slate-700 bg-slate-900/80 p-5">
        <h2 className="mb-3 text-lg font-semibold text-white">Launch Autonomous M5 Workflow</h2>
        <form onSubmit={handleRun} className="flex flex-wrap items-center gap-3">
          <input
            type="text"
            value={topic}
            onChange={(e) => setTopic(e.target.value)}
            placeholder="Enter educational topic..."
            className="min-w-[320px] flex-1 rounded-lg border border-slate-600 bg-slate-950 px-3 py-2 text-sm text-white"
            required
          />
          <label className="flex items-center gap-2 text-xs text-slate-300">
            <input type="checkbox" checked={runMediaRender} onChange={(e) => setRunMediaRender(e.target.checked)} />
            Render full MP4 (CPU local)
          </label>
          <button
            type="submit"
            disabled={busy}
            className="rounded-lg bg-cyan-500 px-4 py-2 text-sm font-semibold text-slate-950 hover:bg-cyan-400 disabled:opacity-50"
          >
            {busy ? "Running…" : "Run M5"}
          </button>
        </form>
        {error && <p className="mt-2 text-sm text-rose-400">{error}</p>}
      </section>

      <div className="grid gap-6 lg:grid-cols-3">
        <section className="rounded-xl border border-slate-700 bg-slate-900/80 p-4">
          <h2 className="mb-3 text-base font-semibold text-cyan-200">Autonomous Runs ({jobs.length})</h2>
          <div className="space-y-2">
            {jobs.map((j) => (
              <button
                key={j.jobId}
                onClick={() => setSelected(j)}
                className={`w-full rounded-lg border p-3 text-left text-xs ${
                  selected?.jobId === j.jobId
                    ? "border-cyan-400 bg-cyan-950/40"
                    : "border-slate-700 bg-slate-950/60 hover:border-slate-500"
                }`}
              >
                <div className="font-semibold text-white">{j.topic}</div>
                <div className="mt-1 flex justify-between text-slate-400">
                  <span>{j.jobId}</span>
                  <span className="font-mono">{j.status}</span>
                </div>
              </button>
            ))}
            {jobs.length === 0 && <p className="text-xs text-slate-400">No M5 runs persisted yet.</p>}
          </div>
        </section>

        <section className="space-y-4 lg:col-span-2">
          {selected ? (
            <>
              <div className="rounded-xl border border-slate-700 bg-slate-900/80 p-4">
                <h3 className="text-base font-semibold text-cyan-200">1. Autonomous Research &amp; Evidence Coverage</h3>
                {selected.research ? (
                  <div className="mt-2 space-y-2 text-xs text-slate-300">
                    <div>Sources consulted: <strong>{selected.research.sources.filter((s) => s.consulted).length}</strong> / {selected.research.sources.length} | Contradictions: <strong>{selected.research.contradictions.length}</strong></div>
                    <ul className="list-disc space-y-1 pl-5">
                      {selected.research.claims.map((c) => (
                        <li key={c.claimId}>
                          <span className="font-mono text-cyan-300">[{c.verificationStatus}]</span> {c.text}
                        </li>
                      ))}
                    </ul>
                  </div>
                ) : <p className="text-xs text-slate-400">Not available.</p>}
              </div>

              <div className="rounded-xl border border-slate-700 bg-slate-900/80 p-4">
                <h3 className="text-base font-semibold text-cyan-200">2. Knowledge Gap Report</h3>
                {selected.knowledgeGaps ? (
                  <div className="mt-2 space-y-1 text-xs text-slate-300">
                    <div>Decision: <strong className="text-amber-300">{selected.knowledgeGaps.decision}</strong> | Blocking gaps: <strong>{selected.knowledgeGaps.blockingGapCount}</strong></div>
                    <p>{selected.knowledgeGaps.decisionRationale}</p>
                    {selected.knowledgeGaps.gaps.map((g) => (
                      <div key={g.gapId} className="rounded border border-slate-700 bg-slate-950 p-2">
                        [{g.severity}] {g.description} (blocks={String(g.blocksProduction)})
                      </div>
                    ))}
                  </div>
                ) : <p className="text-xs text-slate-400">Not available.</p>}
              </div>

              <div className="grid gap-4 md:grid-cols-2">
                <div className="rounded-xl border border-slate-700 bg-slate-900/80 p-4">
                  <h3 className="text-base font-semibold text-cyan-200">3. Explanation Plan</h3>
                  {selected.explanation ? (
                    <div className="mt-2 space-y-1 text-xs text-slate-300">
                      <div>Primary Strategy: <strong>{selected.explanation.primaryStrategy}</strong></div>
                      <div>Preserves Scientific Meaning: <strong>{String(selected.explanation.preservesScientificMeaning)}</strong></div>
                      <ul className="list-decimal pl-5">
                        {selected.explanation.steps.map((s) => (
                          <li key={s.stepNumber}>{s.title} <span className="text-slate-400">({s.epistemicStatus})</span></li>
                        ))}
                      </ul>
                    </div>
                  ) : <p className="text-xs text-slate-400">Not available.</p>}
                </div>

                <div className="rounded-xl border border-slate-700 bg-slate-900/80 p-4">
                  <h3 className="text-base font-semibold text-cyan-200">4. Production Plan</h3>
                  {selected.productionPlan ? (
                    <div className="mt-2 space-y-1 text-xs text-slate-300">
                      <div>Narrative: <strong>{selected.productionPlan.narrativeStrategy}</strong></div>
                      <div>Visual: <strong>{selected.productionPlan.visualStrategy}</strong></div>
                      <div>Animation: <strong>{selected.productionPlan.animationMethod}</strong></div>
                      <div>Duration: <strong>{Number.isFinite(selected.productionPlan.targetDurationSec) ? `${selected.productionPlan.targetDurationSec}s` : "—"}</strong></div>
                    </div>
                  ) : <p className="text-xs text-slate-400">Not available.</p>}
                </div>
              </div>

              <div className="rounded-xl border border-slate-700 bg-slate-900/80 p-4">
                <h3 className="text-base font-semibold text-cyan-200">5. Agent Execution Status (10 Roles)</h3>
                {selected.agentRun ? (
                  <div className="mt-2 text-xs text-slate-300">
                    <div>Mode: <strong>{selected.agentRun.executionMode}</strong> | Self-approval violations: <strong>{selected.agentRun.selfApprovalViolations}</strong></div>
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      {selected.agentRun.receipts.map((r) => (
                        <span key={r.role} className="rounded border border-slate-700 bg-slate-950 px-2 py-1 font-mono">
                          {r.role}: {r.status} (host={String(r.realHostSubagent)})
                        </span>
                      ))}
                    </div>
                  </div>
                ) : <p className="text-xs text-slate-400">Not available.</p>}
              </div>

              <div className="rounded-xl border border-slate-700 bg-slate-900/80 p-4">
                <h3 className="text-base font-semibold text-cyan-200">6. Independent QA</h3>
                {selected.independentQa ? (
                  <div className="mt-2 space-y-2 text-xs text-slate-300">
                    <div>
                      Automated Verdict: <strong className="text-emerald-300">{selected.independentQa.overallAutomatedVerdict}</strong> |
                      Hard Blocker: <strong>{String(selected.independentQa.hasHardBlocker)}</strong> |
                      Human Review: <strong className="text-amber-300">{selected.independentQa.humanReviewStatus}</strong>
                    </div>
                    <ul className="space-y-1">
                      {selected.independentQa.checks.map((c) => (
                        <li key={c.checkId} className="rounded border border-slate-800 bg-slate-950 px-2 py-1">
                          <strong>[{c.dimension} · {c.status}]</strong> {c.evidence}
                        </li>
                      ))}
                    </ul>
                  </div>
                ) : <p className="text-xs text-slate-400">Not available.</p>}
              </div>

              <div className="rounded-xl border border-slate-700 bg-slate-900/80 p-4">
                <h3 className="text-base font-semibold text-cyan-200">7. Final Video Artifact</h3>
                {selected.finalVideo ? (
                  <div className="mt-2 space-y-2 text-xs text-slate-300">
                    <div>
                      {selected.finalVideo.width}×{selected.finalVideo.height} @ {selected.finalVideo.fps}fps |{" "}
                      {Number.isFinite(selected.finalVideo.durationSec) ? `${selected.finalVideo.durationSec}s` : "—"} |{" "}
                      SHA256: <span className="font-mono">{selected.finalVideo.sha256.slice(0, 16)}…</span>
                    </div>
                    <video controls className="max-h-[420px] rounded-lg border border-slate-700 bg-black" src={`/api/m5/jobs/${encodeURIComponent(selected.jobId)}/video`} />
                  </div>
                ) : (
                  <p className="mt-1 text-xs text-slate-400">No rendered MP4 for this run (dry-plan or blocked).</p>
                )}
              </div>
            </>
          ) : (
            <div className="rounded-xl border border-slate-700 bg-slate-900/80 p-6 text-sm text-slate-400">
              Select an M5 job on the left or run a new autonomous workflow above.
            </div>
          )}

          {status && (
            <div className="grid gap-4 md:grid-cols-2">
              <div className="rounded-xl border border-slate-700 bg-slate-900/80 p-4 text-xs text-slate-300">
                <h3 className="mb-2 text-base font-semibold text-cyan-200">8. Strategy Comparison &amp; Optimization</h3>
                {status.strategies.map((s) => (
                  <div key={s.versionId} className="mb-1 flex justify-between border-b border-slate-800 pb-1">
                    <span>{s.name} ({s.lane})</span>
                    <span className="font-mono">{s.active ? "ACTIVE" : "INACTIVE"}</span>
                  </div>
                ))}
                <div className="mt-2 text-slate-400">Controlled experiments logged: {status.experiments.length}</div>
              </div>

              <div className="rounded-xl border border-slate-700 bg-slate-900/80 p-4 text-xs text-slate-300">
                <h3 className="mb-2 text-base font-semibold text-cyan-200">9. Experiment Memory &amp; Production Intelligence</h3>
                <div>Historical jobs analyzed: <strong>{status.intelligence.samplesAnalyzed}</strong></div>
                <div>QC pass rate: <strong>{status.intelligence.qcPassRate != null ? `${Math.round(status.intelligence.qcPassRate * 100)}%` : "NOT_VERIFIED"}</strong></div>
                <div>Versioned memory records: <strong>{status.memoryCount}</strong></div>
                <div>Known failure patterns: <strong>{status.knownFailurePatterns.length}</strong></div>
              </div>
            </div>
          )}
        </section>
      </div>
    </main>
  );
}
