"use client";

import { useCallback, useEffect, useState } from "react";

type ScoreBlock = {
  technical: number | null;
  editorial: number | null;
  fact: number | null;
  heuristicRetention: number | null;
  realPerformance: number | null;
  disclaimer?: string;
};

type ModuleRow = {
  module: string;
  status: string;
  kind: string;
  score?: number | null;
  summary: string;
  findings: string[];
  evidence: string[];
  warnings?: string[];
  limitations?: string[];
  calibratedStatus?: string;
  analyzerVersion?: string;
  rubricVersion?: string;
  analyzedAt?: string;
  qualityPassed?: boolean | null;
  breakdown?: Array<{
    id: string;
    score: number | null;
    reason: string;
    evidence: string[];
    confidence: number;
  }>;
  provenance: {
    model: string;
    promptVersion: string;
    engineVersion: string;
    confidence: number;
    status: string;
    error?: string;
  };
};

type AnalysisJob = {
  id: string;
  status: string;
  qualityStatus?: string;
  mode: string;
  topic?: string;
  videoJobId?: string;
  demo?: boolean;
  error?: string;
  cache?: { key: string; hit: boolean; forced?: boolean };
  scores: ScoreBlock;
  modules: ModuleRow[];
  recommendations: Array<{
    kind: string;
    message: string;
    impact: string;
    evidence: string[];
    confidence: number;
    source: string;
  }>;
  performance: {
    status: string;
    source: string;
    note: string;
    views?: number;
    likes?: number;
  };
  experiments?: Array<{
    id: string;
    name: string;
    significance: string;
    significanceNote: string;
    variants: Array<{ id: string; label: string }>;
  }>;
  mp4?: {
    bytes?: number;
    durationSec?: number;
    gatePassed?: boolean;
    frameSamplePaths?: string[];
    frameFindings?: Array<{ timestamp: number; visualFinding: string; severity: string }>;
  };
};

type StatusPayload = {
  milestone: string;
  engineVersion: string;
  promptVersion: string;
  disclaimer: string;
  features: Record<string, unknown>;
  history: Array<{
    id: string;
    status: string;
    mode: string;
    topic?: string;
    videoJobId?: string;
    performanceStatus?: string;
    scores?: ScoreBlock;
  }>;
  liveVsMock: Record<string, string>;
};

const MODES = ["quick", "deep", "full", "content", "script", "visual", "audio", "performance"] as const;

function scoreLabel(kind: string): string {
  if (kind === "TECHNICAL") return "TECHNICAL";
  if (kind === "EDITORIAL") return "EDITORIAL";
  if (kind === "FACT") return "FACT";
  if (kind === "REAL_PERFORMANCE") return "REAL PERFORMANCE";
  if (kind === "HEURISTIC") return "HEURISTIC";
  return kind;
}

export default function AnalysisPage() {
  const [status, setStatus] = useState<StatusPayload | null>(null);
  const [job, setJob] = useState<AnalysisJob | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [mode, setMode] = useState<(typeof MODES)[number]>("full");
  const [videoJobId, setVideoJobId] = useState("");
  const [force, setForce] = useState(true);
  const [selectedModule, setSelectedModule] = useState<string | null>(null);
  const [csvText, setCsvText] = useState("views,likes,comments,shares,completion_rate,demo\n");

  const loadStatus = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/analysis/status");
      const data = await res.json();
      if (!res.ok) throw new Error(data?.error || `HTTP ${res.status}`);
      setStatus(data as StatusPayload);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
      setStatus(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadStatus();
  }, [loadStatus]);

  const runAnalysis = async () => {
    setBusy(true);
    setError(null);
    setProgress(`Starting ${mode} analysis…`);
    setJob(null);
    try {
      const body: Record<string, unknown> = { mode, forceReanalyze: force };
      if (videoJobId.trim()) body.videoJobId = videoJobId.trim();
      if (!videoJobId.trim()) {
        body.topic = "Analysis preview topic";
        body.script =
          "Bạn đang bỏ lỡ gì về chủ đề này? Đây là một mẹo ngắn có thể làm ngay. Ví dụ áp dụng hôm nay. Hãy lưu lại để thử.";
        body.language = "vi";
      }
      const res = await fetch("/api/analysis/run", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      setProgress("Waiting for modules…");
      const data = await res.json();
      if (!res.ok && !data?.job) throw new Error(data?.error || `HTTP ${res.status}`);
      setJob(data.job as AnalysisJob);
      setSelectedModule(null);
      setProgress(
        `Job ${data.job?.status} · quality ${data.job?.qualityStatus || data.qualityStatus || "?"} · cacheHit=${data.job?.cache?.hit ?? false}`
      );
      await loadStatus();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
      setProgress("");
    } finally {
      setBusy(false);
    }
  };

  const importCsv = async () => {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/analysis/performance/import", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ csvText }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data?.error || `HTTP ${res.status}`);
      setProgress(`Imported metrics: ${data.metrics?.status} (${data.metrics?.source})`);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  const emptyHistory = !status?.history?.length;

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-3xl font-bold">Analysis Intelligence</h1>
        <p className="text-gray-400 mt-2">
          TECHNICAL · EDITORIAL · FACT · HEURISTIC retention · REAL PERFORMANCE — never one misleading
          number. Missing platform metrics stay <span className="text-amber-300">NOT_CONNECTED</span>.
        </p>
      </div>

      {error && (
        <div className="bg-red-900/40 border border-red-700 rounded-lg p-3 text-sm flex items-start justify-between gap-4">
          <span>{error}</span>
          <button
            type="button"
            className="shrink-0 px-3 py-1 rounded bg-red-800 hover:bg-red-700 text-xs"
            onClick={() => void loadStatus()}
          >
            Retry
          </button>
        </div>
      )}

      {loading && !status ? (
        <div className="text-center py-12 text-gray-400">Loading analysis status…</div>
      ) : null}

      {status && (
        <section className="grid md:grid-cols-3 gap-4">
          <div className="bg-gray-800 rounded-xl p-4 border border-gray-700">
            <div className="text-sm text-gray-400">Engine</div>
            <div className="text-xl font-semibold mt-1">
              {status.milestone} · v{status.engineVersion}
            </div>
            <div className="text-xs text-gray-500 mt-2">prompt {status.promptVersion}</div>
          </div>
          <div className="bg-gray-800 rounded-xl p-4 border border-gray-700">
            <div className="text-sm text-gray-400">Live vs mock</div>
            <div className="text-sm mt-2 space-y-1">
              {Object.entries(status.liveVsMock || {}).map(([k, v]) => (
                <div key={k}>
                  <span className="text-gray-500">{k}:</span> {v}
                </div>
              ))}
            </div>
          </div>
          <div className="bg-gray-800 rounded-xl p-4 border border-gray-700">
            <div className="text-sm text-gray-400">History</div>
            <div className="text-2xl font-semibold mt-1">{status.history?.length ?? 0}</div>
            <div className="text-xs text-gray-500 mt-2">Append-only jobs · re-run safe</div>
          </div>
        </section>
      )}

      <section className="bg-gray-800 rounded-xl p-4 border border-gray-700 space-y-4">
        <h2 className="text-lg font-semibold">Run analysis</h2>
        <div className="flex flex-wrap gap-3 items-end">
          <label className="text-sm">
            <span className="text-gray-400 block mb-1">Mode</span>
            <select
              className="bg-gray-900 border border-gray-600 rounded px-3 py-2"
              value={mode}
              onChange={(e) => setMode(e.target.value as (typeof MODES)[number])}
            >
              {MODES.map((m) => (
                <option key={m} value={m}>
                  {m}
                </option>
              ))}
            </select>
          </label>
          <label className="text-sm flex-1 min-w-[220px]">
            <span className="text-gray-400 block mb-1">Free videoJobId (optional)</span>
            <input
              className="w-full bg-gray-900 border border-gray-600 rounded px-3 py-2 font-mono text-sm"
              placeholder="job-free-…"
              value={videoJobId}
              onChange={(e) => setVideoJobId(e.target.value)}
            />
          </label>
          <label className="text-sm flex items-center gap-2 pb-2">
            <input type="checkbox" checked={force} onChange={(e) => setForce(e.target.checked)} />
            Force re-analyze (bypass cache)
          </label>
          <button
            type="button"
            disabled={busy}
            onClick={() => void runAnalysis()}
            className="px-4 py-2 rounded-lg bg-emerald-700 hover:bg-emerald-600 disabled:opacity-50"
          >
            {busy ? "Running…" : force ? "Force re-analyze" : "Re-analyze"}
          </button>
        </div>
        {progress && <div className="text-sm text-amber-200">Progress: {progress}</div>}
        <p className="text-xs text-gray-500">
          Job completed does not mean quality pass. Green is not used for job-only completion.
        </p>
      </section>

      <section className="bg-gray-800 rounded-xl p-4 border border-gray-700 space-y-3">
        <h2 className="text-lg font-semibold">Performance CSV import</h2>
        <p className="text-xs text-gray-400">
          Real user-entered metrics only. Set demo=true to label DEMO. Platform APIs remain NOT_CONNECTED.
        </p>
        <textarea
          className="w-full h-24 bg-gray-900 border border-gray-600 rounded p-2 font-mono text-xs"
          value={csvText}
          onChange={(e) => setCsvText(e.target.value)}
        />
        <button
          type="button"
          disabled={busy}
          onClick={() => void importCsv()}
          className="px-3 py-2 rounded bg-gray-700 hover:bg-gray-600 text-sm"
        >
          Validate / import CSV
        </button>
      </section>

      {job && (
        <section className="space-y-4">
          <div className="flex flex-wrap items-center gap-3">
            <h2 className="text-lg font-semibold">Result {job.id}</h2>
            <span className="text-xs px-2 py-1 rounded bg-gray-700">job:{job.status}</span>
            <span
              className={`text-xs px-2 py-1 rounded ${
                job.qualityStatus === "PASS"
                  ? "bg-emerald-900 text-emerald-200"
                  : job.qualityStatus === "FAIL"
                    ? "bg-red-900 text-red-200"
                    : "bg-amber-900 text-amber-100"
              }`}
            >
              quality:{job.qualityStatus || "UNKNOWN"}
            </span>
            {job.cache && (
              <span className="text-xs px-2 py-1 rounded bg-gray-700">
                cache:{job.cache.hit ? "HIT" : "MISS"}
                {job.cache.forced ? " · forced" : ""}
              </span>
            )}
            {job.demo && <span className="text-xs px-2 py-1 rounded bg-amber-900 text-amber-100">DEMO</span>}
          </div>
          {job.error && <div className="text-sm text-red-300">{job.error}</div>}

          <div className="grid md:grid-cols-5 gap-3">
            {(
              [
                ["TECHNICAL", job.scores.technical],
                ["EDITORIAL", job.scores.editorial],
                ["FACT", job.scores.fact],
                ["HEURISTIC", job.scores.heuristicRetention],
                ["REAL PERFORMANCE", job.scores.realPerformance],
              ] as const
            ).map(([label, val]) => (
              <div key={label} className="bg-gray-800 border border-gray-700 rounded-lg p-3">
                <div className="text-xs text-gray-400">{label}</div>
                <div className="text-2xl font-semibold mt-1">
                  {val == null ? (
                    <span className="text-amber-300 text-base">
                      {label === "REAL PERFORMANCE" ? job.performance.status : "—"}
                    </span>
                  ) : (
                    val
                  )}
                </div>
              </div>
            ))}
          </div>
          <p className="text-xs text-gray-500">{job.scores.disclaimer || status?.disclaimer}</p>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-gray-700 text-gray-400">
                  <th className="py-2">Module</th>
                  <th>Kind</th>
                  <th>Status</th>
                  <th>Score</th>
                  <th>Evidence</th>
                  <th>Provenance</th>
                </tr>
              </thead>
              <tbody>
                {job.modules.map((m) => (
                  <tr
                    key={m.module}
                    className="border-b border-gray-800 align-top cursor-pointer hover:bg-gray-800/60"
                    onClick={() => setSelectedModule(m.module)}
                  >
                    <td className="py-2 font-medium">{m.module}</td>
                    <td>
                      {scoreLabel(m.kind)}
                      {m.kind === "HEURISTIC" ? (
                        <span className="ml-1 text-[10px] px-1 rounded bg-amber-900/80 text-amber-100">
                          ≠ watch time
                        </span>
                      ) : null}
                    </td>
                    <td>{m.calibratedStatus || m.status}</td>
                    <td>{m.score == null ? "null" : m.score}</td>
                    <td className="text-xs text-gray-400 max-w-xs">
                      {(m.findings || [])
                        .filter((f) => /cue_past_media|HEURISTIC|mediaDuration|lastCueEnd/.test(f))
                        .slice(0, 2)
                        .join(" · ") ||
                        (m.evidence || []).slice(0, 3).join(" · ") ||
                        "—"}
                    </td>
                    <td className="text-xs text-gray-500">
                      {m.analyzerVersion || m.provenance?.model} · conf {m.provenance?.confidence}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {selectedModule && job.modules.find((m) => m.module === selectedModule) && (
            <div className="bg-gray-900 border border-gray-700 rounded-lg p-4 text-sm space-y-2">
              <div className="flex justify-between">
                <h3 className="font-semibold">Evidence · {selectedModule}</h3>
                <button type="button" className="text-xs text-gray-400" onClick={() => setSelectedModule(null)}>
                  Close
                </button>
              </div>
              {(() => {
                const m = job.modules.find((x) => x.module === selectedModule)!;
                return (
                  <>
                    <div>status: {m.calibratedStatus || m.status}</div>
                    <div>score: {m.score == null ? "null" : m.score}</div>
                    <div>analyzer: {m.analyzerVersion} · rubric: {m.rubricVersion}</div>
                    <div>analyzedAt: {m.analyzedAt || "—"}</div>
                    <div>warnings: {(m.warnings || []).join(" · ") || "—"}</div>
                    <div>limitations: {(m.limitations || []).join(" · ") || "—"}</div>
                    {(m.findings || []).some((f) => /cue_past_media_duration/.test(f)) && (
                      <div className="text-amber-200 border border-amber-800 rounded p-2">
                        Timeline integrity: subtitle cue(s) past media duration — see{" "}
                        <code>cue_past_media_duration</code>
                      </div>
                    )}
                    {((m.findings || []).some((f) => /HEURISTIC/.test(f)) ||
                      (m.evidence || []).some((e) => e === "kind=HEURISTIC")) && (
                      <div className="text-xs text-amber-100/90">
                        Visual/retention flags marked HEURISTIC (not optical flow / not real AWT).
                      </div>
                    )}
                    <div className="text-gray-400">findings: {(m.findings || []).join(" · ")}</div>
                    <div className="text-gray-400">evidence: {(m.evidence || []).join(" · ")}</div>
                    {m.breakdown && m.breakdown.length > 0 && (
                      <ul className="space-y-1 mt-2">
                        {m.breakdown.map((b) => (
                          <li key={b.id} className="border border-gray-800 rounded p-2">
                            <div className="font-medium">
                              {b.id}: {b.score == null ? "null" : b.score}{" "}
                              <span className="text-gray-500">conf {b.confidence}</span>
                              {b.evidence?.includes("kind=HEURISTIC") ? (
                                <span className="ml-2 text-[10px] px-1 rounded bg-amber-900/80">HEURISTIC</span>
                              ) : null}
                            </div>
                            <div className="text-xs text-gray-400">{b.reason}</div>
                            <div className="text-xs text-gray-500">{b.evidence.join(" · ")}</div>
                          </li>
                        ))}
                      </ul>
                    )}
                  </>
                );
              })()}
            </div>
          )}

          <div>
            <h3 className="font-semibold mb-2">Recommendations (RECOMMEND-only)</h3>
            {job.recommendations.length === 0 ? (
              <div className="text-gray-400 text-sm">No evidence-backed recommendations.</div>
            ) : (
              <ul className="space-y-2">
                {job.recommendations.map((r, i) => (
                  <li key={i} className="bg-gray-800 border border-gray-700 rounded-lg p-3 text-sm">
                    <div className="flex gap-2 items-center mb-1">
                      <span className="text-xs bg-indigo-900 px-2 py-0.5 rounded">{r.kind}</span>
                      <span className="text-xs text-gray-400">{r.impact}</span>
                      <span className="text-xs text-gray-500">{r.source}</span>
                    </div>
                    <div>{r.message}</div>
                    <div className="text-xs text-gray-500 mt-1">evidence: {r.evidence.join(" · ")}</div>
                  </li>
                ))}
              </ul>
            )}
          </div>

          {job.experiments && job.experiments.length > 0 && (
            <div>
              <h3 className="font-semibold mb-2">Experiments</h3>
              {job.experiments.map((ex) => (
                <div key={ex.id} className="bg-gray-800 border border-gray-700 rounded-lg p-3 text-sm mb-2">
                  <div className="font-medium">
                    {ex.name} <span className="text-gray-500 font-mono text-xs">{ex.id}</span>
                  </div>
                  <div className="text-xs text-amber-200 mt-1">
                    significance: {ex.significance} — {ex.significanceNote}
                  </div>
                  <div className="text-xs text-gray-400 mt-1">
                    variants: {ex.variants.map((v) => `${v.label}(${v.id})`).join(", ")}
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      <section>
        <h2 className="text-lg font-semibold mb-3">History</h2>
        {emptyHistory ? (
          <div className="text-gray-400 text-sm py-6 border border-dashed border-gray-700 rounded-lg text-center">
            Empty — run an analysis to create the first job.
          </div>
        ) : (
          <ul className="space-y-2 text-sm">
            {status!.history.map((h) => (
              <li key={h.id} className="bg-gray-800 border border-gray-700 rounded-lg px-3 py-2 flex flex-wrap gap-3">
                <span className="font-mono text-xs">{h.id}</span>
                <span>{h.mode}</span>
                <span>{h.status}</span>
                <span className="text-gray-400">{h.topic || h.videoJobId || "—"}</span>
                <span className="text-amber-200/80 text-xs">{h.performanceStatus}</span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
