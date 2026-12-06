"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  confidenceRows,
  evidencePreview,
  extractDurationSubtitleIntegrity,
  extractTimelineCoverage,
  formatConfidence,
  formatOptionalMetric,
  lifecycleHonesty,
  moduleStatusTone,
  type AnalysisEvidenceJob,
  type EvidenceModule,
} from "../../lib/analysisEvidence";
import { parseFetchJson } from "@/lib/parseFetchJson";

type ScoreBlock = {
  technical: number | null;
  editorial: number | null;
  fact: number | null;
  heuristicRetention: number | null;
  realPerformance: number | null;
  disclaimer?: string;
};

type ModuleRow = EvidenceModule & {
  analyzerVersion?: string;
  rubricVersion?: string;
  analyzedAt?: string;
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
    jobMetrics?: Array<{
      jobId?: string;
      requestedDurationSec?: number;
      voiceDurationSec?: number;
      ffprobeDurationSec?: number;
      subtitleEndSec?: number;
      renderTimelineSec?: number;
      firstDivergenceStage?: string;
    }>;
  };
  experiments?: Array<{
    id: string;
    name: string;
    significance: string;
    significanceNote: string;
    variants: Array<{ id: string; label: string }>;
  }>;
  mp4?: AnalysisEvidenceJob["mp4"];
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
    qualityStatus?: string;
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

function toneClass(
  tone: "pass" | "fail" | "failed" | "partial" | "unknown" | "completed" | "other"
): string {
  if (tone === "pass" || tone === "completed") return "bg-emerald-900 text-emerald-200";
  if (tone === "fail" || tone === "failed") return "bg-red-900 text-red-200";
  if (tone === "partial") return "bg-amber-900 text-amber-100";
  return "bg-gray-700 text-gray-200";
}

function integrityToneClass(label: string): string {
  if (label === "OK") return "bg-emerald-900 text-emerald-200";
  if (label === "FAIL") return "bg-red-900 text-red-200";
  if (label === "WARN") return "bg-amber-900 text-amber-100";
  return "bg-gray-700 text-gray-200";
}

function coverageToneClass(label: string): string {
  if (label === "ok") return "bg-emerald-900 text-emerald-200";
  if (label === "low") return "bg-amber-900 text-amber-100";
  if (label === "none") return "bg-red-900 text-red-200";
  return "bg-gray-700 text-gray-200";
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
      const res = await fetch("/api/analysis/status", { cache: "no-store" });
      const { ok, status, data } = await parseFetchJson<StatusPayload & { error?: string }>(res);
      if (!ok) throw new Error(data?.error || `HTTP ${status}`);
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

  const loadHistoryJob = async (id: string) => {
    setBusy(true);
    setError(null);
    setProgress(`Loading ${id}…`);
    try {
      const res = await fetch(`/api/analysis/jobs/${encodeURIComponent(id)}`, {
        cache: "no-store",
      });
      const { ok, status, data } = await parseFetchJson<{
        job?: AnalysisJob;
        error?: string;
      } & AnalysisJob>(res);
      if (!ok) throw new Error(data?.error || `HTTP ${status}`);
      const loaded = (data.job ?? data) as AnalysisJob;
      setJob(loaded);
      setSelectedModule(null);
      setProgress(
        `Loaded job ${loaded.status} · quality ${loaded.qualityStatus || "?"} · (COMPLETED ≠ PASS)`
      );
    } catch (e) {
      setJob(null);
      setSelectedModule(null);
      setError(e instanceof Error ? e.message : String(e));
      setProgress("");
    } finally {
      setBusy(false);
    }
  };

  const life = useMemo(() => (job ? lifecycleHonesty(job) : null), [job]);
  const integrity = useMemo(() => (job ? extractDurationSubtitleIntegrity(job) : null), [job]);
  const coverage = useMemo(() => (job ? extractTimelineCoverage(job) : null), [job]);
  const confRows = useMemo(() => (job ? confidenceRows(job) : []), [job]);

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
      const { ok, status, data } = await parseFetchJson<{
        job?: AnalysisJob;
        qualityStatus?: string;
        error?: string;
      }>(res);
      if (!ok) throw new Error(data?.error || `HTTP ${status}`);
      if (!data?.job) throw new Error("Analysis response missing job");
      setJob(data.job as AnalysisJob);
      setSelectedModule(null);
      const qs = data.job?.qualityStatus || data.qualityStatus || "?";
      setProgress(
        `Job ${data.job?.status} · quality ${qs} · cacheHit=${data.job?.cache?.hit ?? false} · (COMPLETED ≠ PASS)`
      );
      await loadStatus();
    } catch (e) {
      setJob(null);
      setSelectedModule(null);
      setError(e instanceof Error ? e.message : String(e));
      setProgress("");
    } finally {
      setBusy(false);
    }
  };

  const importCsv = async () => {
    setBusy(true);
    setError(null);
    setProgress("");
    try {
      const res = await fetch("/api/analysis/performance/import", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ csvText }),
      });
      const { ok, status, data } = await parseFetchJson<{
        metrics?: { status?: string; source?: string };
        error?: string;
      }>(res);
      if (!ok) throw new Error(data?.error || `HTTP ${status}`);
      setProgress(`Imported metrics: ${data.metrics?.status} (${data.metrics?.source})`);
    } catch (e) {
      setProgress("");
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
          Evidence-first: duration/subtitle integrity · PARTIAL vs COMPLETED · timeline coverage ·
          confidence. Separate TECHNICAL · EDITORIAL · FACT · HEURISTIC · REAL PERFORMANCE — never one
          misleading number. No fake retention charts.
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
          Job <code>completed</code> ≠ quality <code>PASS</code> / module <code>COMPLETED</code>. Green
          is never used for job-only completion.
        </p>
      </section>

      <section className="bg-gray-800 rounded-xl p-4 border border-gray-700 space-y-3">
        <h2 className="text-lg font-semibold">Performance CSV import</h2>
        <p className="text-xs text-gray-400">
          Real user-entered metrics only. Set demo=true to label DEMO. Platform APIs remain NOT_CONNECTED.
          E2E job-metrics CSV (ffprobe / voice / subtitle_end) is REAL_METRIC — not a chart.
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

      {job && life && integrity && coverage && (
        <section className="space-y-4">
          <div className="flex flex-wrap items-center gap-3">
            <h2 className="text-lg font-semibold">Result {job.id}</h2>
            <span className="text-xs px-2 py-1 rounded bg-gray-700" title="Job lifecycle only">
              job:{life.jobStatus}
            </span>
            <span
              className={`text-xs px-2 py-1 rounded ${toneClass(life.qualityTone)}`}
              title="Quality from modules — independent of job lifecycle"
            >
              quality:{life.qualityStatus}
            </span>
            {job.cache && (
              <span className="text-xs px-2 py-1 rounded bg-gray-700">
                cache:{job.cache.hit ? "HIT" : "MISS"}
                {job.cache.forced ? " · forced" : ""}
              </span>
            )}
            {job.demo && <span className="text-xs px-2 py-1 rounded bg-amber-900 text-amber-100">DEMO</span>}
          </div>
          <div className="text-sm text-amber-100/90 border border-amber-900/60 rounded-lg px-3 py-2 bg-amber-950/30">
            {life.note}
          </div>
          {job.error && <div className="text-sm text-red-300">{job.error}</div>}

          {/* Evidence panels — text/metrics only, no fake charts */}
          <div className="grid md:grid-cols-3 gap-3">
            <div className="bg-gray-900 border border-gray-700 rounded-lg p-4 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <h3 className="font-semibold text-sm">Duration / subtitle integrity</h3>
                <span className={`text-[10px] px-2 py-0.5 rounded ${integrityToneClass(integrity.integrityLabel)}`}>
                  {integrity.integrityLabel}
                </span>
              </div>
              <p className="text-sm text-gray-200">{integrity.headline}</p>
              <dl className="grid grid-cols-2 gap-x-2 gap-y-1 text-xs text-gray-400">
                <dt>mediaDurationSec</dt>
                <dd className="font-mono text-gray-200">{formatOptionalMetric(integrity.mediaDurationSec)}</dd>
                <dt>lastCueEnd</dt>
                <dd className="font-mono text-gray-200">{formatOptionalMetric(integrity.lastCueEnd)}</dd>
                <dt>voiceEnd</dt>
                <dd className="font-mono text-gray-200">{formatOptionalMetric(integrity.voiceEndSec)}</dd>
                <dt>maxOverrunSec</dt>
                <dd className="font-mono text-gray-200">{formatOptionalMetric(integrity.maxOverrunSec)}</dd>
                <dt>module</dt>
                <dd className="font-mono text-gray-200">{integrity.sourceModuleStatus ?? "—"}</dd>
              </dl>
              <ul className="text-[11px] text-gray-500 space-y-0.5">
                <li>cue_past_media: {integrity.cuePastMedia ? "yes" : "no"}</li>
                <li>words_past_media: {integrity.wordsPastMedia ? "yes" : "no"}</li>
                <li>subtitle_audio_end_mismatch: {integrity.subtitleAudioEndMismatch ? "yes" : "no"}</li>
              </ul>
              {integrity.details.length > 0 && (
                <div className="text-[11px] text-gray-500 break-all">{integrity.details.join(" · ")}</div>
              )}
            </div>

            <div className="bg-gray-900 border border-gray-700 rounded-lg p-4 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <h3 className="font-semibold text-sm">Timeline coverage</h3>
                <span className={`text-[10px] px-2 py-0.5 rounded ${coverageToneClass(coverage.coverageLabel)}`}>
                  {coverage.coverageLabel.toUpperCase()}
                </span>
              </div>
              <p className="text-sm text-gray-200">{coverage.headline}</p>
              <dl className="grid grid-cols-2 gap-x-2 gap-y-1 text-xs text-gray-400">
                <dt>samples</dt>
                <dd className="font-mono text-gray-200">{formatOptionalMetric(coverage.sampleCount)}</dd>
                <dt>insufficient</dt>
                <dd className="font-mono text-gray-200">{coverage.insufficientCoverage ? "yes" : "no"}</dd>
              </dl>
              {coverage.stamps.length > 0 ? (
                <div className="text-[11px] font-mono text-gray-400 break-all">
                  stamps:{" "}
                  {coverage.stamps
                    .filter((t) => typeof t === "number" && Number.isFinite(t))
                    .map((t) => t.toFixed(2))
                    .join(", ")}
                </div>
              ) : (
                <div className="text-[11px] text-gray-500">No stamp list — not inventing a coverage chart.</div>
              )}
              <div className="text-[11px] text-gray-500">{coverage.details.join(" · ")}</div>
            </div>

            <div className="bg-gray-900 border border-gray-700 rounded-lg p-4 space-y-2">
              <h3 className="font-semibold text-sm">Confidence (numeric)</h3>
              <p className="text-xs text-gray-400">
                Provenance confidence per module — plain % text, not a fake gauge.
              </p>
              <ul className="space-y-1 max-h-48 overflow-y-auto text-xs">
                {confRows.map((r) => (
                  <li key={r.module} className="flex justify-between gap-2 border-b border-gray-800 py-1">
                    <span>
                      <span className="font-medium text-gray-200">{r.module}</span>{" "}
                      <span className={`text-[10px] px-1 rounded ${toneClass(moduleStatusTone(r.calibratedStatus))}`}>
                        {r.calibratedStatus}
                      </span>
                    </span>
                    <span className="font-mono text-gray-300">{formatConfidence(r.confidence)}</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>

          {job.performance?.jobMetrics && job.performance.jobMetrics.length > 0 && (
            <div className="bg-gray-900 border border-gray-700 rounded-lg p-4 text-sm space-y-2">
              <h3 className="font-semibold">E2E job metrics (REAL_METRIC rows)</h3>
              <p className="text-xs text-gray-500">From imported CSV — not scraped, not charted.</p>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="text-gray-400 border-b border-gray-800">
                      <th className="py-1">job</th>
                      <th>requested</th>
                      <th>voice</th>
                      <th>ffprobe</th>
                      <th>subtitle_end</th>
                      <th>render</th>
                      <th>first_divergence</th>
                    </tr>
                  </thead>
                  <tbody>
                    {job.performance.jobMetrics.map((row, i) => (
                      <tr key={`${row.jobId || i}`} className="border-b border-gray-900 font-mono">
                        <td className="py-1">{row.jobId || "—"}</td>
                        <td>{formatOptionalMetric(row.requestedDurationSec)}</td>
                        <td>{formatOptionalMetric(row.voiceDurationSec)}</td>
                        <td>{formatOptionalMetric(row.ffprobeDurationSec)}</td>
                        <td>{formatOptionalMetric(row.subtitleEndSec)}</td>
                        <td>{formatOptionalMetric(row.renderTimelineSec)}</td>
                        <td>{row.firstDivergenceStage ?? "—"}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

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
                  {typeof val === "number" && Number.isFinite(val) ? (
                    val
                  ) : (
                    <span className="text-amber-300 text-base">
                      {label === "REAL PERFORMANCE" ? job.performance.status : "—"}
                    </span>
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
                  <th>Calibrated</th>
                  <th>Score</th>
                  <th>Conf</th>
                  <th>Evidence</th>
                </tr>
              </thead>
              <tbody>
                {job.modules.map((m) => {
                  const cal = (m.calibratedStatus || m.status || "").toUpperCase();
                  return (
                    <tr
                      key={m.module}
                      className="border-b border-gray-800 align-top cursor-pointer hover:bg-gray-800/60"
                      onClick={() => setSelectedModule(m.module)}
                    >
                      <td className="py-2 font-medium">{m.module}</td>
                      <td>
                        {scoreLabel(m.kind || "")}
                        {m.kind === "HEURISTIC" ? (
                          <span className="ml-1 text-[10px] px-1 rounded bg-amber-900/80 text-amber-100">
                            ≠ watch time
                          </span>
                        ) : null}
                      </td>
                      <td>
                        <span className={`text-[10px] px-1.5 py-0.5 rounded ${toneClass(moduleStatusTone(cal))}`}>
                          {cal || "—"}
                        </span>
                      </td>
                      <td>
                        {typeof m.score === "number" && Number.isFinite(m.score) ? m.score : "—"}
                      </td>
                      <td className="font-mono text-xs">{formatConfidence(m.provenance?.confidence)}</td>
                      <td className="text-xs text-gray-400 max-w-xs">{evidencePreview(m, 3)}</td>
                    </tr>
                  );
                })}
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
                const cal = (m.calibratedStatus || m.status || "").toUpperCase();
                return (
                  <>
                    <div className="flex flex-wrap gap-2 items-center">
                      <span className={`text-[10px] px-1.5 py-0.5 rounded ${toneClass(moduleStatusTone(cal))}`}>
                        {cal}
                      </span>
                      <span className="text-xs text-gray-400">
                        score:{" "}
                        {typeof m.score === "number" && Number.isFinite(m.score) ? m.score : "—"} ·
                        conf {formatConfidence(m.provenance?.confidence)}
                      </span>
                    </div>
                    <div className="text-xs text-gray-500">
                      analyzer: {m.analyzerVersion} · rubric: {m.rubricVersion} · analyzedAt:{" "}
                      {m.analyzedAt || "—"}
                    </div>
                    <div>warnings: {(m.warnings || []).join(" · ") || "—"}</div>
                    <div>limitations: {(m.limitations || []).join(" · ") || "—"}</div>
                    {(m.findings || []).some((f) => /cue_past_media_duration/.test(f)) && (
                      <div className="text-amber-200 border border-amber-800 rounded p-2">
                        Timeline integrity FAIL: subtitle cue(s) past media duration —{" "}
                        <code>cue_past_media_duration</code>
                      </div>
                    )}
                    {(m.findings || []).some((f) => /words_past_media_duration/.test(f)) && (
                      <div className="text-amber-100 border border-amber-900/70 rounded p-2 text-xs">
                        Voice/words past media (cue may already be clipped):{" "}
                        <code>words_past_media_duration</code>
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
                              {b.id}:{" "}
                              {typeof b.score === "number" && Number.isFinite(b.score) ? b.score : "—"}{" "}
                              <span className="text-gray-500">conf {formatConfidence(b.confidence)}</span>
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
                      <span className="text-xs font-mono text-gray-500">conf {formatConfidence(r.confidence)}</span>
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
            {status!.history.map((h) => {
              const q = (h.qualityStatus || "UNKNOWN").toUpperCase();
              return (
                <li key={h.id}>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void loadHistoryJob(h.id)}
                    className="w-full text-left bg-gray-800 border border-gray-700 rounded-lg px-3 py-2 flex flex-wrap gap-3 hover:bg-gray-800/80 hover:border-gray-500 disabled:opacity-50"
                    title="Mở evidence panel cho job này"
                  >
                    <span className="font-mono text-xs">{h.id}</span>
                    <span>{h.mode}</span>
                    <span className="text-xs px-1.5 py-0.5 rounded bg-gray-700">job:{h.status}</span>
                    <span
                      className={`text-xs px-1.5 py-0.5 rounded ${toneClass(
                        q === "PASS" || q === "COMPLETED"
                          ? "pass"
                          : q === "FAIL" || q === "FAILED"
                            ? "fail"
                            : q === "PARTIAL" || q === "INSUFFICIENT_EVIDENCE" || q === "NOT_CONNECTED"
                              ? "partial"
                              : "unknown"
                      )}`}
                    >
                      quality:{q}
                    </span>
                    <span className="text-gray-400">{h.topic || h.videoJobId || "—"}</span>
                    <span className="text-amber-200/80 text-xs">{h.performanceStatus}</span>
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </div>
  );
}
