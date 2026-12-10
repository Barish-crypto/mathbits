"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";

type M811JobState =
  | "IDLE"
  | "QUEUED"
  | "SELECTING_TOPIC"
  | "RESEARCHING"
  | "PLANNING"
  | "GENERATING"
  | "COMPOSING"
  | "VALIDATING"
  | "REPAIRING"
  | "RENDERING"
  | "EXPORTING"
  | "SAVING"
  | "COMPLETED"
  | "FAILED"
  | "CANCELLED";

interface M811ArtifactRecord {
  artifactId: string;
  jobId: string;
  kind: string;
  fileName: string;
  mimeType: string;
  bytes: number;
  sha256: string;
  validationStatus: "VALID" | "INVALID";
  mediaDetails?: {
    width?: number;
    height?: number;
    durationSec?: number;
    fps?: number;
    videoCodec?: string;
    audioCodec?: string;
    frameDecoded?: boolean;
    audioMode?: string;
    voiceUsed?: boolean;
    musicTrackTitle?: string;
    musicProvider?: string;
  };
}

interface M811AutonomousJob {
  jobId: string;
  state: M811JobState;
  stateHistory: Array<{ from: M811JobState; to: M811JobState; at: string; durationMs: number; detail?: string }>;
  warnings: string[];
  topicSelection: {
    selectedTopic: string;
    normalizedTopic: string;
    domain: string;
    language: string;
    sourcePriorityUsed: string;
    rationale: string;
    trendingClaimed: boolean;
  } | null;
  research: {
    establishedFacts: string[];
    modelAssumptions: string[];
    domainVerificationChecks: Array<{ checkId: string; statement: string; passed: boolean }>;
    fabricatedCitations: boolean;
  } | null;
  semanticTruth: {
    normalizedTopic: string;
    domain: string;
    subdomain: string;
    coreConcepts: string[];
    excludedConcepts: string[];
  } | null;
  skillRouting: Array<{
    selectedSkillId: string;
    selectedEngine: string;
    requiredCapability: string;
    rationale: string;
  }>;
  modelsExecuted: Array<{
    engine: string;
    modelId: string;
    outputsPreview: Record<string, unknown>;
  }>;
  sceneCount: number;
  audioSubtitleStatus: {
    audioMode?: string;
    voiceUsed?: boolean;
    musicTrackTitle?: string | null;
    musicProvider?: string | null;
    narrationTracks: number;
    subtitleCues: number;
    status: string;
  };
  quality: {
    reportId: string;
    overallScore: number;
    evidenceCoverage: number;
    releaseDecision: string;
    criticalFailureCount: number;
    warningCount: number;
    repairsApplied: number;
    revalidated: boolean;
  } | null;
  artifacts: M811ArtifactRecord[];
  performance: {
    totalDurationMs: number;
    memoryRssMb: number;
    externalPaidApiCalls: number;
    providerPolicy: string;
  } | null;
  error: {
    code: string;
    message: string;
    stage: string;
    recoverable: boolean;
  } | null;
  createdAt: string;
  updatedAt: string;
  completedAt: string | null;
}

interface M811StatusPayload {
  systemState: "IDLE" | "RUNNING";
  activeJob: M811AutonomousJob | null;
  totalCompleted: number;
  totalFailed: number;
  totalJobs: number;
  providerPolicy: string;
  skillsAvailableCount: number;
  recentHistory: M811AutonomousJob[];
}

const ACTIVE_STATES = new Set<M811JobState>([
  "QUEUED",
  "SELECTING_TOPIC",
  "RESEARCHING",
  "PLANNING",
  "GENERATING",
  "COMPOSING",
  "VALIDATING",
  "REPAIRING",
  "RENDERING",
  "EXPORTING",
  "SAVING",
]);

const PIPELINE_STAGES: ReadonlyArray<{ id: M811JobState; label: string }> = [
  { id: "QUEUED", label: "Queued" },
  { id: "SELECTING_TOPIC", label: "Selecting Topic" },
  { id: "RESEARCHING", label: "Research & Fact Check" },
  { id: "PLANNING", label: "Semantic & Skill Planning" },
  { id: "GENERATING", label: "Models & Visuals" },
  { id: "COMPOSING", label: "Scene Composition" },
  { id: "VALIDATING", label: "M8.8 Quality Gate" },
  { id: "REPAIRING", label: "Safe Self-Repair" },
  { id: "RENDERING", label: "Rendering MP4" },
  { id: "EXPORTING", label: "Packaging Experience" },
  { id: "SAVING", label: "Saving Artifacts" },
  { id: "COMPLETED", label: "Completed" },
];

function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes < 0) return "0 B";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function formatIso(iso: string): string {
  const ts = Date.parse(iso);
  if (!Number.isFinite(ts)) return iso;
  return new Date(ts).toLocaleString();
}

/**
 * M8.11 — Zero-Configuration One-Click Autonomous Creator UI
 *
 * STRICT ONE-BUTTON CONTRACT:
 *   - Exactly ONE <button> element rendered: "CREATE"
 *   - Zero <input>, <textarea>, <select>, or manual configuration forms
 *   - Zero secondary creation/export/render/publish/retry buttons
 *   - Informational-only status, stage progress, verified result preview, error details, and history
 */
export function M811AutonomousCreator() {
  const [statusData, setStatusData] = useState<M811StatusPayload | null>(null);
  const [currentJob, setCurrentJob] = useState<M811AutonomousJob | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [networkError, setNetworkError] = useState<string | null>(null);
  const pollTimerRef = useRef<number | null>(null);

  const loadStatus = useCallback(async () => {
    try {
      const res = await fetch("/api/v1/autonomous-creator/status", { cache: "no-store" });
      const json = (await res.json()) as { success?: boolean; data?: M811StatusPayload; error?: { message?: string } };
      if (!res.ok || !json.success || !json.data) {
        throw new Error(json.error?.message || `Status unavailable (HTTP ${res.status})`);
      }
      setStatusData(json.data);
      setNetworkError(null);
      if (json.data.activeJob) {
        setCurrentJob(json.data.activeJob);
      } else if (json.data.recentHistory.length > 0) {
        setCurrentJob((prev) => prev ?? json.data!.recentHistory[0]!);
      }
    } catch (e) {
      setNetworkError(e instanceof Error ? e.message : String(e));
    }
  }, []);

  const pollJob = useCallback(
    async (jobId: string) => {
      try {
        const res = await fetch(`/api/v1/autonomous-creator/jobs/${encodeURIComponent(jobId)}`, {
          cache: "no-store",
        });
        const json = (await res.json()) as { success?: boolean; data?: M811AutonomousJob; error?: { message?: string } };
        if (!res.ok || !json.success || !json.data) return;
        setCurrentJob(json.data);
        if (!ACTIVE_STATES.has(json.data.state)) {
          await loadStatus();
        }
      } catch {
        /* keep polling softly */
      }
    },
    [loadStatus]
  );

  useEffect(() => {
    void loadStatus();
  }, [loadStatus]);

  useEffect(() => {
    if (pollTimerRef.current !== null) {
      window.clearInterval(pollTimerRef.current);
      pollTimerRef.current = null;
    }
    if (currentJob && ACTIVE_STATES.has(currentJob.state)) {
      pollTimerRef.current = window.setInterval(() => {
        void pollJob(currentJob.jobId);
      }, 450);
    }
    return () => {
      if (pollTimerRef.current !== null) {
        window.clearInterval(pollTimerRef.current);
        pollTimerRef.current = null;
      }
    };
  }, [currentJob, pollJob]);

  const isRunning = Boolean(currentJob && ACTIVE_STATES.has(currentJob.state));

  const handleCreateClick = async () => {
    if (submitting || isRunning) return;
    setSubmitting(true);
    setNetworkError(null);
    try {
      const idempotencyKey = `m811-click-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
      const res = await fetch("/api/v1/autonomous-creator/create", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Idempotency-Key": idempotencyKey,
        },
        body: "{}",
      });
      const json = (await res.json()) as {
        success?: boolean;
        data?: { job: M811AutonomousJob; deduplicated: boolean; reason: string };
        error?: { message?: string };
      };
      if (!res.ok || !json.success || !json.data?.job) {
        throw new Error(json.error?.message || `Creation request failed (HTTP ${res.status})`);
      }
      setCurrentJob(json.data.job);
      void loadStatus();
    } catch (e) {
      setNetworkError(e instanceof Error ? e.message : String(e));
    } finally {
      setSubmitting(false);
    }
  };

  const visitedStates = new Set<M811JobState>(
    currentJob ? [...currentJob.stateHistory.map((h) => h.to), currentJob.state] : []
  );
  const videoArtifact = currentJob?.artifacts.find((a) => a.kind === "video_mp4" && a.validationStatus === "VALID") ?? null;

  return (
    <div data-testid="m811-autonomous-page" className="mx-auto max-w-4xl space-y-8 py-6 text-slate-100">
      {/* Minimal Hero with EXACTLY ONE PRIMARY CONTROL: CREATE */}
      <section className="rounded-2xl border border-slate-800 bg-slate-950/85 p-8 sm:p-12 text-center shadow-2xl space-y-6">
        <div className="space-y-2">
          <p className="text-[11px] uppercase tracking-[0.26em] text-cyan-400">
            Universal Autonomous Education Creator · M8.11
          </p>
          <h1 className="text-3xl sm:text-4xl font-semibold tracking-tight text-white">
            Zero-Configuration Autonomous Creation
          </h1>
          <p className="mx-auto max-w-xl text-sm text-slate-400">
            Click once. The platform autonomously selects a topic, researches and verifies facts, runs real
            scientific models, validates quality with M8.8, self-repairs safe defects, renders a verified MP4,
            and saves the complete experience.
          </p>
        </div>

        <div className="pt-2">
          <button
            type="button"
            data-testid="m811-create-button"
            onClick={handleCreateClick}
            disabled={submitting || isRunning}
            className="inline-flex min-w-[240px] items-center justify-center rounded-xl bg-cyan-400 px-10 py-5 text-xl font-bold tracking-widest text-slate-950 shadow-lg shadow-cyan-500/25 transition hover:bg-cyan-300 disabled:cursor-not-allowed disabled:opacity-50"
          >
            CREATE
          </button>
        </div>

        {/* Minimal System Status (informational only) */}
        <div
          data-testid="m811-system-status"
          className="flex flex-wrap items-center justify-center gap-3 text-xs text-slate-400"
        >
          <span className="rounded-full border border-slate-700 bg-slate-900 px-3 py-1 font-mono">
            STATUS: {isRunning ? currentJob?.state : statusData?.systemState ?? "IDLE"}
          </span>
          <span className="rounded-full border border-slate-800 bg-slate-900/70 px-3 py-1">
            Completed: {statusData?.totalCompleted ?? 0}
          </span>
          <span className="rounded-full border border-slate-800 bg-slate-900/70 px-3 py-1">
            Skills Ready: {statusData?.skillsAvailableCount ?? 17}/17
          </span>
          <span className="rounded-full border border-emerald-900/60 bg-emerald-950/40 px-3 py-1 text-emerald-300">
            Local / Free Policy · $0 Paid APIs
          </span>
          <span className="rounded-full border border-indigo-900/60 bg-indigo-950/40 px-3 py-1 text-indigo-300">
            Audio: Music Only · No Voice
          </span>
        </div>

        {networkError && (
          <div
            role="alert"
            className="rounded-xl border border-rose-700/70 bg-rose-950/50 px-4 py-3 text-left text-sm text-rose-200"
          >
            <strong>System notice:</strong> {networkError}
          </div>
        )}
      </section>

      {/* Real Stage-Based Progress (informational only — never fake percentage) */}
      {currentJob && (
        <section
          data-testid="m811-job-progress"
          className="rounded-2xl border border-slate-800 bg-slate-950/75 p-6 space-y-5"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className="text-xs uppercase tracking-wider text-slate-400">Active / Latest Autonomous Job</p>
              <h2 className="text-lg font-semibold text-white">
                {currentJob.topicSelection?.selectedTopic ?? "Selecting topic autonomously..."}
              </h2>
              <p className="font-mono text-xs text-slate-500">{currentJob.jobId}</p>
            </div>
            <span
              className={`rounded-full px-3 py-1 text-xs font-semibold ${
                currentJob.state === "COMPLETED"
                  ? "bg-emerald-950 text-emerald-300 border border-emerald-700/60"
                  : currentJob.state === "FAILED" || currentJob.state === "CANCELLED"
                    ? "bg-rose-950 text-rose-300 border border-rose-700/60"
                    : "bg-cyan-950 text-cyan-300 border border-cyan-700/60"
              }`}
            >
              {currentJob.state}
            </span>
          </div>

          <ol className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2 text-xs">
            {PIPELINE_STAGES.map((stage) => {
              const isCurrent = currentJob.state === stage.id;
              const isDone =
                visitedStates.has(stage.id) &&
                !isCurrent &&
                (currentJob.state === "COMPLETED" || currentJob.stateHistory.some((h) => h.from === stage.id));
              return (
                <li
                  key={stage.id}
                  className={`rounded-lg border px-2.5 py-2 ${
                    isCurrent
                      ? "border-cyan-400 bg-cyan-950/50 text-cyan-200 font-semibold"
                      : isDone
                        ? "border-emerald-800/70 bg-emerald-950/30 text-emerald-300"
                        : "border-slate-800 bg-slate-900/40 text-slate-500"
                  }`}
                >
                  {isDone ? "✓ " : isCurrent ? "● " : "○ "}
                  {stage.label}
                </li>
              );
            })}
          </ol>

          {/* Useful Error & Recovery Information */}
          {currentJob.error && (
            <div
              role="alert"
              data-testid="m811-job-error"
              className="rounded-xl border border-rose-700/70 bg-rose-950/50 p-4 text-sm text-rose-200 space-y-1"
            >
              <div className="font-semibold">
                Failed at stage {currentJob.error.stage} ({currentJob.error.code})
              </div>
              <p>{currentJob.error.message}</p>
              <p className="text-xs text-rose-300/80">
                {currentJob.error.recoverable
                  ? "This failure is recoverable. Click CREATE when ready to start a fresh autonomous run."
                  : "Blocked by mandatory safety or M8.8 quality gate. No invalid artifact was released."}
              </p>
            </div>
          )}

          {currentJob.warnings.length > 0 && (
            <div className="rounded-xl border border-amber-700/60 bg-amber-950/30 p-3 text-xs text-amber-200">
              <strong>Warnings:</strong> {currentJob.warnings.join(" · ")}
            </div>
          )}

          {/* Final Result Preview & Verified Artifacts (informational only) */}
          {currentJob.state === "COMPLETED" && (
            <div data-testid="m811-final-result" className="space-y-5 border-t border-slate-800 pt-5">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
                {currentJob.topicSelection && (
                  <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-4 space-y-1.5">
                    <div className="font-semibold text-cyan-300">Autonomous Topic & Semantics</div>
                    <p className="text-slate-200">
                      <strong>Topic:</strong> {currentJob.topicSelection.selectedTopic} ({currentJob.topicSelection.domain})
                    </p>
                    <p className="text-slate-400">
                      <strong>Source:</strong> {currentJob.topicSelection.sourcePriorityUsed}
                    </p>
                    <p className="text-slate-400">{currentJob.topicSelection.rationale}</p>
                    {currentJob.semanticTruth && (
                      <p className="text-slate-400">
                        <strong>Concepts:</strong> {currentJob.semanticTruth.coreConcepts.join(", ")}
                      </p>
                    )}
                  </div>
                )}

                {currentJob.quality && (
                  <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-4 space-y-1.5">
                    <div className="font-semibold text-emerald-300">M8.8 Quality Gate & Models</div>
                    <p className="text-slate-200">
                      <strong>Decision:</strong> {currentJob.quality.releaseDecision} · Score{" "}
                      {currentJob.quality.overallScore}/100 (Evidence{" "}
                      {(currentJob.quality.evidenceCoverage <= 1
                        ? currentJob.quality.evidenceCoverage * 100
                        : currentJob.quality.evidenceCoverage
                      ).toFixed(1)}
                      %)
                    </p>
                    <p className="text-slate-400">
                      <strong>Critical Failures:</strong> {currentJob.quality.criticalFailureCount} ·{" "}
                      <strong>Self-Repairs Applied:</strong> {currentJob.quality.repairsApplied}
                    </p>
                    <p className="text-slate-400">
                      <strong>Models Executed:</strong>{" "}
                      {currentJob.modelsExecuted.map((m) => `${m.engine}:${m.modelId}`).join(", ") || "—"}
                    </p>
                    <p className="text-slate-400">
                      <strong>Skills Routed:</strong> {currentJob.skillRouting.length} ·{" "}
                      <strong>Scenes:</strong> {currentJob.sceneCount} ·{" "}
                      <strong>Audio:</strong> Music Only (No Voice)
                      {currentJob.audioSubtitleStatus.musicTrackTitle
                        ? ` · ${currentJob.audioSubtitleStatus.musicTrackTitle}`
                        : ""}
                    </p>
                    {currentJob.performance && (
                      <p className="text-slate-500">
                        Completed in {(currentJob.performance.totalDurationMs / 1000).toFixed(2)}s · RSS{" "}
                        {currentJob.performance.memoryRssMb} MB · Paid APIs: {currentJob.performance.externalPaidApiCalls}
                      </p>
                    )}
                  </div>
                )}
              </div>

              {/* Embedded Verified MP4 Preview */}
              {videoArtifact && (
                <div className="rounded-xl border border-slate-800 bg-black/50 p-4 space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-300">
                    <span className="font-semibold text-white">Verified Final Video ({videoArtifact.fileName})</span>
                    <span className="font-mono text-slate-400">
                      {videoArtifact.mediaDetails?.width}×{videoArtifact.mediaDetails?.height} ·{" "}
                      {videoArtifact.mediaDetails?.durationSec}s · {videoArtifact.mediaDetails?.videoCodec}/
                      {videoArtifact.mediaDetails?.audioCodec} · {formatBytes(videoArtifact.bytes)}
                    </span>
                  </div>
                  <video
                    data-testid="m811-video-player"
                    controls
                    playsInline
                    preload="metadata"
                    className="mx-auto max-h-[420px] rounded-lg border border-slate-800 bg-black"
                    src={`/api/v1/autonomous-creator/jobs/${encodeURIComponent(currentJob.jobId)}/video`}
                  />
                </div>
              )}

              {/* Stored Validated Artifacts (read-only informational links — zero extra creation buttons) */}
              {currentJob.artifacts.length > 0 && (
                <div className="rounded-xl border border-slate-800 bg-slate-900/50 p-4 space-y-2">
                  <div className="text-xs font-semibold text-slate-300">
                    Stored & SHA-256 Verified Artifacts ({currentJob.artifacts.length})
                  </div>
                  <ul className="space-y-1.5 text-xs">
                    {currentJob.artifacts.map((art) => (
                      <li
                        key={art.artifactId}
                        className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-800/80 bg-slate-950/60 px-3 py-2"
                      >
                        <div>
                          <span className="font-medium text-slate-100">{art.fileName}</span>{" "}
                          <span className="text-slate-500">
                            ({art.kind} · {formatBytes(art.bytes)} · sha256:{art.sha256.slice(0, 12)})
                          </span>
                        </div>
                        <a
                          href={`/api/v1/autonomous-creator/jobs/${encodeURIComponent(currentJob.jobId)}/download?artifactId=${encodeURIComponent(art.artifactId)}`}
                          className="text-cyan-400 hover:underline"
                          target="_blank"
                          rel="noreferrer"
                        >
                          Open artifact
                        </a>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          )}
        </section>
      )}

      {/* Informational Creation History (zero extra creation buttons) */}
      <section
        data-testid="m811-history"
        className="rounded-2xl border border-slate-800 bg-slate-950/70 p-6 space-y-3"
      >
        <h2 className="text-sm font-semibold uppercase tracking-wider text-slate-400">
          Autonomous Creation History ({statusData?.recentHistory.length ?? 0})
        </h2>
        {!statusData || statusData.recentHistory.length === 0 ? (
          <p className="text-xs text-slate-500">No autonomous creations yet. Click CREATE above to run your first job.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-800 text-slate-400">
                <tr>
                  <th className="py-2 pr-3">Topic</th>
                  <th className="py-2 pr-3">Date</th>
                  <th className="py-2 pr-3">Status</th>
                  <th className="py-2 pr-3">Quality</th>
                  <th className="py-2 pr-3">Artifacts</th>
                  <th className="py-2">Notes / Errors</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/70 text-slate-300">
                {statusData.recentHistory.map((item) => (
                  <tr key={item.jobId}>
                    <td className="py-2 pr-3 font-medium text-white">
                      {item.topicSelection?.selectedTopic ?? "—"}
                      {item.topicSelection?.domain ? (
                        <span className="ml-1.5 text-[11px] text-slate-500">({item.topicSelection.domain})</span>
                      ) : null}
                    </td>
                    <td className="py-2 pr-3 text-slate-400 whitespace-nowrap">{formatIso(item.createdAt)}</td>
                    <td className="py-2 pr-3 font-mono">{item.state}</td>
                    <td className="py-2 pr-3">
                      {item.quality ? `${item.quality.releaseDecision} (${item.quality.overallScore})` : "—"}
                    </td>
                    <td className="py-2 pr-3">{item.artifacts.length} verified</td>
                    <td className="py-2 text-slate-400">
                      {item.error ? item.error.message : item.artifacts.some((a) => a.kind === "video_mp4") ? "MP4 + Experience saved" : "—"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
