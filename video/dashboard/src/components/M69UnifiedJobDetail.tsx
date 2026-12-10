"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { parseFetchJson } from "@/lib/parseFetchJson";

interface VerificationMatrix {
  registered: boolean;
  integrity_verified: boolean;
  scientifically_validated: "VERIFIED" | "PARTIAL" | "BLOCKED" | "NOT_VERIFIED";
  human_approved: "APPROVED" | "REJECTED" | "NOT_REVIEWED";
}

interface UnifiedJobPayload {
  job: {
    create_job_id: string;
    request_id: string;
    owner_id: string;
    m6_job_id: string;
    workflow_execution_id: string | null;
    workflow_id: string;
    workflow_version: string;
    template_id: string | null;
    template_version: string | null;
    template_name: string | null;
    detected_domain: string | null;
    detected_concept: string | null;
    domain_capability_status: string;
    resource_allocation_ids: string[];
    status: string;
    current_stage: string | null;
    progress_pct: number;
    completed_stage_count: number;
    total_stage_count: number;
    created_at: string;
    updated_at: string;
    completed_at: string | null;
    request: {
      topic: string;
      description?: string;
      domain: string;
      learning_objectives: string[];
      target_audience: string;
      language: string;
      duration: number;
      aspect_ratio: string;
      resolution: string;
      visual_style: string;
      production_mode: string;
    };
    stages: Array<{
      stage_id: string;
      name: string;
      service: string;
      status: string;
      started_at?: string | null;
      completed_at?: string | null;
      duration_ms?: number | null;
      error?: string | null;
    }>;
    script_segments: Array<{
      segment_id: string;
      text: string;
      start_sec: number;
      end_sec: number;
      claim_ids: string[];
    }>;
    full_script_text: string | null;
    storyboard_scenes: Array<{
      scene_id: string;
      title: string;
      visual_goal: string;
      duration_sec: number;
      camera_note?: string;
    }>;
    subtitles: Array<{ index: number; start: string; end: string; text: string }>;
    sources: Array<{ source_id: string; title: string; kind: string; consulted: boolean; url?: string | null }>;
    scientific_qc: {
      status: string;
      verified_claims: number;
      total_claims: number;
      disputed_claims: number;
      sources_count: number;
      consulted_sources_count: number;
      gate_passed: boolean;
      warnings: string[];
    };
    technical_qc: {
      status: string;
      overall_score: number | null;
      checks: Array<{ id: string; label: string; passed: boolean; detail: string }>;
      warnings: string[];
    };
    traceability: {
      chain_stages: string[];
      all_scenes_grounded: boolean;
      flagged_scene_count: number;
      scientific_status: string;
      claims: Array<{ claim_id: string; text: string; verification_status: string; source_ids: string[] }>;
      scenes: Array<{ scene_id: string; title: string; claim_ids: string[]; source_ids: string[]; timecode_range: string; validation_status: string }>;
    } | null;
    logs: Array<{ timestamp: string; level: string; stage: string; message: string }>;
    error: { category: string; message: string } | null;
    warnings: string[];
    m7_intelligence?: {
      m710_plan_id: string;
      production_mode: string;
      selected_template: string;
      simulation_required: boolean;
      simulation_status: string;
      audio_provider: string;
      selected_skills: Array<{ skillId: string; role: string; skillFileExists: boolean }>;
      m79_evaluation: {
        report_id: string;
        before_status: string;
        after_status: string;
        resolved_defect_codes: string[];
        human_review_status: string;
        verification_taxonomy: {
          automatically_verified: string[];
          model_assisted_assessment: string[];
          human_reviewed: string[];
          not_verified: string[];
        };
      } | null;
    } | null;
    audit_events: Array<{ timestamp: string; action: string; from_status: string | null; to_status: string | null; detail: string }>;
  };
  outcome: string;
  workflow: {
    execution: {
      execution_id: string;
      workflow_id: string;
      workflow_version: string;
      status: string;
      node_states: Record<string, { node_id: string; status: string; attempts: number; error?: string | null }>;
    };
    checkpoints: Array<{ checkpoint_id: string; node_id: string; created_at: string }>;
    events: Array<{ event_id: string; event_type: string; node_id?: string | null; timestamp: string }>;
  } | null;
  artifacts: Array<{
    id: string;
    logical_key: string;
    type: string;
    name: string;
    version: number;
    content_hash: string;
    size_bytes: number;
    mime_type: string;
    physical_presence: string;
    integrity_status: string;
    validation_status: string;
    approval_status: string;
    verification: VerificationMatrix;
  }>;
  observability: {
    trace_id: string | null;
    correlation_id: string | null;
    queue_wait_ms: number;
    execution_duration_ms: number;
    retry_attempts: number;
    recovery_status: string;
    worker_state: { worker_id: string; worker_type: string; status: string; last_heartbeat_at: string } | null;
    active_incidents: Array<{ incident_id: string; severity: string; status: string; title: string; suspected_cause: string }>;
    recovery_history: Array<{ recovery_id: string; action_type: string; status: string; attempt: number; verification_detail: string; started_at: string; completed_at: string | null }>;
    trace_summary: { trace_id: string; span_count: number; failed_span_count: number; total_execution_ms: number; spans: Array<{ span_id: string; name: string; status: string; execution_duration_ms: number | null }> } | null;
  } | null;
  videoResult: {
    available: boolean;
    streamUrl: string | null;
    downloadUrl: string | null;
    filename: string | null;
    sha256: string | null;
    sizeBytes: number | null;
    metadata: {
      resolution: string | null;
      fps: number | null;
      durationSec: number | null;
      videoCodec: string | null;
      audioCodec: string | null;
      audioSampleRate: number | null;
      videoBitrateBps: number | null;
      audioBitrateBps: number | null;
      probedBy: string | null;
      subtitlesEnabled: boolean;
      subtitleFormat: string;
      subtitleCueCount: number;
    };
    verification: VerificationMatrix;
    technicalQc: UnifiedJobPayload["job"]["technical_qc"];
    scientificQc: UnifiedJobPayload["job"]["scientific_qc"];
  };
}

type DetailTab = "overview" | "workflow" | "content" | "artifacts" | "telemetry";

function statusTone(status: string): string {
  const s = status.toUpperCase();
  if (s === "COMPLETED" || s === "PASSED" || s === "VERIFIED" || s === "SCIENTIFICALLY_VERIFIED" || s === "APPROVED") {
    return "bg-emerald-900/60 text-emerald-300 border-emerald-700";
  }
  if (s === "FAILED" || s === "BLOCKED" || s === "DISPUTED" || s === "REJECTED" || s === "CORRUPTED") {
    return "bg-red-900/60 text-red-300 border-red-700";
  }
  if (s === "PARTIAL" || s === "PARTIALLY_VERIFIED" || s === "PAUSED" || s === "NOT_REVIEWED" || s === "NOT_VERIFIED") {
    return "bg-amber-900/60 text-amber-300 border-amber-700";
  }
  return "bg-blue-900/60 text-blue-300 border-blue-700";
}

function fmtBytes(n: number | null | undefined): string {
  if (typeof n !== "number" || !Number.isFinite(n)) return "—";
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
  return `${(n / (1024 * 1024)).toFixed(2)} MB`;
}

export function M69UnifiedJobDetail({ jobId }: { jobId: string }) {
  const [data, setData] = useState<UnifiedJobPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [tab, setTab] = useState<DetailTab>("overview");
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [actionNotice, setActionNotice] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const res = await fetch(`/api/v1/jobs/${encodeURIComponent(jobId)}`, { cache: "no-store" });
      const parsed = await parseFetchJson<{
        success?: boolean;
        data?: UnifiedJobPayload;
        error?: { code?: string; message?: string };
      }>(res);
      if (!parsed.ok || !parsed.data?.success || !parsed.data?.data) {
        throw new Error(parsed.data?.error?.message || `HTTP ${parsed.status}`);
      }
      setData(parsed.data.data);
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to load unified job detail");
    } finally {
      setLoading(false);
    }
  }, [jobId]);

  useEffect(() => {
    void load();
  }, [load]);

  // Auto-refresh while job is active
  useEffect(() => {
    if (!data) return;
    const st = data.job.status.toUpperCase();
    if (["COMPLETED", "FAILED", "CANCELLED", "BLOCKED"].includes(st)) return;
    const t = setInterval(() => void load(), 3000);
    return () => clearInterval(t);
  }, [data, load]);

  const runAction = async (action: "pause" | "resume" | "cancel" | "retry") => {
    setBusyAction(action);
    setActionNotice(null);
    try {
      const res = await fetch(`/api/v1/jobs/${encodeURIComponent(jobId)}/${action}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({}),
      });
      const parsed = await parseFetchJson<{ success?: boolean; error?: { message?: string } }>(res);
      if (!parsed.ok || !parsed.data?.success) {
        throw new Error(parsed.data?.error?.message || `Action ${action} failed`);
      }
      setActionNotice(`Action "${action}" executed against live backend.`);
      await load();
    } catch (e) {
      setActionNotice(`Action failed: ${e instanceof Error ? e.message : String(e)}`);
    } finally {
      setBusyAction(null);
    }
  };

  const verifyArtifact = async (artifactId: string) => {
    setBusyAction(artifactId);
    setActionNotice(null);
    try {
      const res = await fetch(`/api/v1/artifacts/${encodeURIComponent(artifactId)}/verify`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({}),
      });
      const parsed = await parseFetchJson<{ success?: boolean; error?: { message?: string } }>(res);
      if (!parsed.ok || !parsed.data?.success) {
        throw new Error(parsed.data?.error?.message || "Integrity verification failed");
      }
      setActionNotice(`Artifact ${artifactId} SHA256 re-verified.`);
      await load();
    } catch (e) {
      setActionNotice(`Verify failed: ${e instanceof Error ? e.message : String(e)}`);
    } finally {
      setBusyAction(null);
    }
  };

  if (loading) {
    return (
      <main className="min-h-screen bg-gray-950 text-white p-6">
        <div className="max-w-6xl mx-auto animate-pulse space-y-4">
          <div className="h-8 w-64 bg-gray-800 rounded" />
          <div className="h-40 bg-gray-900 rounded-xl border border-gray-800" />
          <div className="h-64 bg-gray-900 rounded-xl border border-gray-800" />
        </div>
      </main>
    );
  }

  if (error || !data) {
    return (
      <main className="min-h-screen bg-gray-950 text-white p-6">
        <div className="max-w-3xl mx-auto bg-red-950/50 border border-red-800 rounded-xl p-6 space-y-3">
          <h1 className="text-xl font-bold text-red-200">Unable to load unified job</h1>
          <p className="text-sm text-red-300 font-mono">{error || "Job not found"}</p>
          <div className="flex gap-3">
            <button onClick={() => void load()} className="px-4 py-2 rounded bg-red-800 hover:bg-red-700 text-sm">
              Retry
            </button>
            <Link href="/dashboard" className="px-4 py-2 rounded bg-gray-800 hover:bg-gray-700 text-sm">
              Back to Operations Dashboard
            </Link>
          </div>
        </div>
      </main>
    );
  }

  const { job, outcome, workflow, artifacts, observability, videoResult } = data;
  const terminal = ["COMPLETED", "FAILED", "CANCELLED", "BLOCKED"].includes(job.status.toUpperCase());

  return (
    <main className="min-h-screen bg-gray-950 text-white p-4 md:p-8">
      <div className="max-w-7xl mx-auto space-y-6">
        {/* Header Bar */}
        <div className="flex flex-wrap items-start justify-between gap-4 border-b border-gray-800 pb-4">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2 text-xs text-gray-400">
              <Link href="/dashboard" className="hover:text-white underline">Ops Dashboard</Link>
              <span>/</span>
              <Link href="/jobs" className="hover:text-white underline">Jobs</Link>
              <span>/</span>
              <span className="font-mono text-gray-300">{job.create_job_id}</span>
            </div>
            <h1 className="text-2xl md:text-3xl font-bold">{job.request.topic}</h1>
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <span className={`px-2.5 py-0.5 rounded border font-semibold ${statusTone(job.status)}`}>
                {job.status}
              </span>
              <span className="px-2 py-0.5 rounded bg-gray-800 text-gray-300 font-mono">
                Outcome: {outcome}
              </span>
              <span className="px-2 py-0.5 rounded bg-gray-800 text-gray-300">
                Domain: {job.detected_domain || job.request.domain} ({job.domain_capability_status})
              </span>
              <span className="px-2 py-0.5 rounded bg-gray-800 text-gray-300 font-mono">
                Template: {job.template_id || "—"}@{job.template_version || "—"}
              </span>
              <span className="px-2 py-0.5 rounded bg-gray-800 text-gray-300">
                Progress: {job.progress_pct}% ({job.completed_stage_count}/{job.total_stage_count})
              </span>
            </div>
          </div>

          <div className="flex flex-wrap gap-2">
            <button onClick={() => void load()} className="px-3 py-1.5 rounded bg-gray-800 hover:bg-gray-700 text-xs">
              Refresh
            </button>
            {!terminal && (
              <>
                <button
                  disabled={busyAction !== null}
                  onClick={() => void runAction("pause")}
                  className="px-3 py-1.5 rounded bg-amber-800 hover:bg-amber-700 disabled:opacity-50 text-xs"
                >
                  Pause
                </button>
                <button
                  disabled={busyAction !== null}
                  onClick={() => void runAction("resume")}
                  className="px-3 py-1.5 rounded bg-blue-800 hover:bg-blue-700 disabled:opacity-50 text-xs"
                >
                  Resume
                </button>
                <button
                  disabled={busyAction !== null}
                  onClick={() => void runAction("cancel")}
                  className="px-3 py-1.5 rounded bg-red-800 hover:bg-red-700 disabled:opacity-50 text-xs"
                >
                  Cancel
                </button>
              </>
            )}
            {(job.status === "FAILED" || job.status === "BLOCKED") && (
              <button
                disabled={busyAction !== null}
                onClick={() => void runAction("retry")}
                className="px-3 py-1.5 rounded bg-emerald-800 hover:bg-emerald-700 disabled:opacity-50 text-xs"
              >
                Retry Job
              </button>
            )}
          </div>
        </div>

        {actionNotice && (
          <div className="p-3 rounded-lg bg-blue-950/60 border border-blue-800 text-xs text-blue-200">
            {actionNotice}
          </div>
        )}

        {job.error && (
          <div className="p-4 rounded-xl bg-red-950/50 border border-red-800 text-sm text-red-200">
            <div className="font-semibold">Failure ({job.error.category})</div>
            <p className="font-mono text-xs mt-1">{job.error.message}</p>
          </div>
        )}

        {/* Section Tabs */}
        <div className="flex flex-wrap gap-2 border-b border-gray-800 pb-2">
          {([
            ["overview", "1. Overview & Video Result"],
            ["workflow", "2. Workflow DAG & Timeline"],
            ["content", "3. Script, Storyboard & Claims"],
            ["artifacts", `4. Artifacts (${artifacts.length}) & Provenance`],
            ["telemetry", "5. Logs, Trace, Incidents & Recovery"],
          ] as Array<[DetailTab, string]>).map(([id, label]) => (
            <button
              key={id}
              onClick={() => setTab(id)}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium transition ${
                tab === id
                  ? "bg-blue-600 text-white"
                  : "bg-gray-900 text-gray-300 hover:bg-gray-800 border border-gray-800"
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        {/* TAB 1 — OVERVIEW & UPGRADED VIDEO RESULT (PHASE K) */}
        {tab === "overview" && (
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            {/* Upgraded Video Result Panel */}
            <section className="lg:col-span-2 bg-gray-900 border border-gray-800 rounded-xl p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-lg font-semibold">Video Result & Verification Matrix</h2>
                {videoResult.available && videoResult.downloadUrl && (
                  <a
                    href={videoResult.downloadUrl}
                    download
                    className="px-3 py-1.5 rounded bg-emerald-700 hover:bg-emerald-600 text-xs font-semibold"
                  >
                    Download Verified MP4 ({fmtBytes(videoResult.sizeBytes)})
                  </a>
                )}
              </div>

              {/* Strict 4-Axis Verification Separation */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
                <div className={`p-2 rounded border ${statusTone(videoResult.verification.registered ? "VERIFIED" : "NOT_VERIFIED")}`}>
                  <div className="text-[10px] opacity-80">1. Registered</div>
                  <div className="font-semibold">{videoResult.verification.registered ? "REGISTERED" : "NOT_REGISTERED"}</div>
                </div>
                <div className={`p-2 rounded border ${statusTone(videoResult.verification.integrity_verified ? "VERIFIED" : "FAILED")}`}>
                  <div className="text-[10px] opacity-80">2. SHA256 Integrity</div>
                  <div className="font-semibold">{videoResult.verification.integrity_verified ? "INTEGRITY_VERIFIED" : "UNVERIFIED"}</div>
                </div>
                <div className={`p-2 rounded border ${statusTone(videoResult.verification.scientifically_validated)}`}>
                  <div className="text-[10px] opacity-80">3. Scientific Validation</div>
                  <div className="font-semibold">{videoResult.verification.scientifically_validated}</div>
                </div>
                <div className={`p-2 rounded border ${statusTone(videoResult.verification.human_approved)}`}>
                  <div className="text-[10px] opacity-80">4. Human Review</div>
                  <div className="font-semibold">{videoResult.verification.human_approved}</div>
                </div>
              </div>

              {/* Actual MP4 preview ONLY when file physically exists AND passes integrity */}
              {videoResult.available && videoResult.streamUrl ? (
                <div className="rounded-lg overflow-hidden bg-black border border-gray-800">
                  <video
                    controls
                    preload="metadata"
                    className="w-full max-h-[460px] mx-auto"
                    src={videoResult.streamUrl}
                  />
                </div>
              ) : (
                <div className="p-6 rounded-lg bg-gray-950 border border-dashed border-gray-700 text-center text-sm text-gray-400">
                  Final MP4 preview is locked until the artifact physically exists on disk and passes SHA256 integrity verification.
                  (Current status: <span className="font-mono text-gray-200">{job.status}</span>)
                </div>
              )}

              {/* Video Technical Metadata */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs bg-gray-950 p-3 rounded-lg border border-gray-800">
                <div><span className="text-gray-400">Resolution:</span> <span className="font-mono">{videoResult.metadata.resolution || "—"}</span></div>
                <div><span className="text-gray-400">FPS:</span> <span className="font-mono">{videoResult.metadata.fps ?? "—"}</span></div>
                <div><span className="text-gray-400">Duration:</span> <span className="font-mono">{videoResult.metadata.durationSec != null ? `${videoResult.metadata.durationSec.toFixed(2)}s` : "—"}</span></div>
                <div><span className="text-gray-400">Video Codec:</span> <span className="font-mono">{videoResult.metadata.videoCodec || "—"}</span></div>
                <div><span className="text-gray-400">Audio:</span> <span className="font-mono">{videoResult.metadata.audioCodec || "none"} {videoResult.metadata.audioSampleRate ? `(${videoResult.metadata.audioSampleRate}Hz)` : ""}</span></div>
                <div><span className="text-gray-400">Video Bitrate:</span> <span className="font-mono">{videoResult.metadata.videoBitrateBps ? `${Math.round(videoResult.metadata.videoBitrateBps / 1000)} kbps` : "—"}</span></div>
                <div><span className="text-gray-400">Subtitles:</span> <span className="font-mono">{videoResult.metadata.subtitlesEnabled ? `${videoResult.metadata.subtitleFormat} (${videoResult.metadata.subtitleCueCount} cues)` : "disabled"}</span></div>
                <div><span className="text-gray-400">Probed By:</span> <span className="font-mono">{videoResult.metadata.probedBy || "—"}</span></div>
              </div>

              {videoResult.sha256 && (
                <div className="text-xs font-mono bg-gray-950 p-2.5 rounded border border-gray-800 break-all text-gray-300">
                  <span className="text-gray-500">SHA256: </span>{videoResult.sha256}
                </div>
              )}

              {job.m7_intelligence && (
                <div
                  data-testid="m711-job-detail-intelligence"
                  className="rounded-lg border border-violet-700/70 bg-slate-950 p-3 text-xs space-y-1.5"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <strong className="text-violet-200">M7.11 Production Intelligence &amp; M7.9 Educational Quality</strong>
                    <span className="font-mono text-[11px] text-violet-300">
                      Mode: {job.m7_intelligence.production_mode} · Template: {job.m7_intelligence.selected_template}
                    </span>
                  </div>
                  <div className="text-gray-300">
                    <strong>Skills Routed:</strong> {job.m7_intelligence.selected_skills.map((s) => s.skillId).join(", ")}
                  </div>
                  {job.m7_intelligence.m79_evaluation && (
                    <div className="text-sky-200">
                      <strong>M7.9 Educational Quality:</strong> {job.m7_intelligence.m79_evaluation.before_status} → {job.m7_intelligence.m79_evaluation.after_status} · Human Review: {job.m7_intelligence.m79_evaluation.human_review_status}
                    </div>
                  )}
                </div>
              )}

              {/* Technical QC & Scientific Validation Details */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
                <div className="p-3 rounded-lg bg-gray-950 border border-gray-800 space-y-2">
                  <div className="flex justify-between">
                    <span className="font-semibold">Technical QC</span>
                    <span className={`px-2 py-0.5 rounded border ${statusTone(job.technical_qc.status)}`}>
                      {job.technical_qc.status} {job.technical_qc.overall_score != null ? `(${job.technical_qc.overall_score})` : ""}
                    </span>
                  </div>
                  {job.technical_qc.checks.map((c) => (
                    <div key={c.id} className="flex justify-between gap-2 text-gray-300">
                      <span>{c.passed ? "✓" : "✗"} {c.label}</span>
                      <span className="text-gray-400 truncate max-w-[160px]" title={c.detail}>{c.detail}</span>
                    </div>
                  ))}
                </div>
                <div className="p-3 rounded-lg bg-gray-950 border border-gray-800 space-y-2">
                  <div className="flex justify-between">
                    <span className="font-semibold">Scientific Validation</span>
                    <span className={`px-2 py-0.5 rounded border ${statusTone(job.scientific_qc.status)}`}>
                      {job.scientific_qc.status}
                    </span>
                  </div>
                  <div>Verified Claims: {job.scientific_qc.verified_claims} / {job.scientific_qc.total_claims} (Disputed: {job.scientific_qc.disputed_claims})</div>
                  <div>Consulted Sources: {job.scientific_qc.consulted_sources_count} / {job.scientific_qc.sources_count}</div>
                  <div>Gate Passed: {job.scientific_qc.gate_passed ? "YES" : "NO"}</div>
                  {job.scientific_qc.warnings.length > 0 && (
                    <ul className="list-disc pl-4 text-amber-300">
                      {job.scientific_qc.warnings.map((w, i) => <li key={i}>{w}</li>)}
                    </ul>
                  )}
                </div>
              </div>
            </section>

            {/* Right Column: Job Identity & Objectives */}
            <aside className="bg-gray-900 border border-gray-800 rounded-xl p-5 space-y-4 text-xs">
              <h2 className="text-base font-semibold">Job Identity & Specification</h2>
              <dl className="space-y-2">
                <div><dt className="text-gray-400">Create Job ID</dt><dd className="font-mono break-all">{job.create_job_id}</dd></div>
                <div><dt className="text-gray-400">Request ID</dt><dd className="font-mono break-all">{job.request_id}</dd></div>
                <div><dt className="text-gray-400">M6 Job ID</dt><dd className="font-mono break-all">{job.m6_job_id}</dd></div>
                <div><dt className="text-gray-400">Workflow Execution</dt><dd className="font-mono break-all">{job.workflow_execution_id || "—"}</dd></div>
                <div><dt className="text-gray-400">Target Audience</dt><dd>{job.request.target_audience}</dd></div>
                <div><dt className="text-gray-400">Format</dt><dd>{job.request.aspect_ratio} · {job.request.resolution} · {job.request.duration}s · {job.request.language.toUpperCase()}</dd></div>
                <div><dt className="text-gray-400">Visual Style</dt><dd>{job.request.visual_style}</dd></div>
                <div><dt className="text-gray-400">Resource Allocations</dt><dd className="font-mono">{job.resource_allocation_ids.length > 0 ? job.resource_allocation_ids.join(", ") : "Released / none active"}</dd></div>
                <div><dt className="text-gray-400">Created / Completed</dt><dd className="font-mono">{job.created_at} → {job.completed_at || "in progress"}</dd></div>
              </dl>

              <div>
                <h3 className="font-semibold text-gray-300 mb-1">Learning Objectives</h3>
                {job.request.learning_objectives.length === 0 ? (
                  <p className="text-gray-500">None specified</p>
                ) : (
                  <ul className="list-disc pl-4 space-y-1 text-gray-300">
                    {job.request.learning_objectives.map((obj, i) => <li key={i}>{obj}</li>)}
                  </ul>
                )}
              </div>

              <div>
                <h3 className="font-semibold text-gray-300 mb-1">Source References ({job.sources.length})</h3>
                {job.sources.length === 0 ? (
                  <p className="text-gray-500">No external sources attached</p>
                ) : (
                  <ul className="space-y-1">
                    {job.sources.map((s) => (
                      <li key={s.source_id} className="p-2 rounded bg-gray-950 border border-gray-800">
                        <div className="font-medium text-gray-200">{s.title}</div>
                        <div className="text-gray-400">{s.kind} · consulted: {s.consulted ? "yes" : "no"}</div>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </aside>
          </div>
        )}

        {/* TAB 2 — WORKFLOW DAG & STAGE TIMELINE */}
        {tab === "workflow" && (
          <div className="space-y-6">
            <section className="bg-gray-900 border border-gray-800 rounded-xl p-5">
              <h2 className="text-lg font-semibold mb-3">Production Stage Timeline ({job.stages.length} stages)</h2>
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3 text-xs">
                {job.stages.map((st) => (
                  <div key={st.stage_id} className="p-3 rounded-lg bg-gray-950 border border-gray-800 space-y-1">
                    <div className="flex justify-between items-center gap-2">
                      <span className="font-semibold">{st.name}</span>
                      <span className={`px-2 py-0.5 rounded border ${statusTone(st.status)}`}>{st.status}</span>
                    </div>
                    <div className="text-gray-400 font-mono">{st.stage_id} · {st.service}</div>
                    {st.duration_ms != null && <div className="text-gray-400">Duration: {st.duration_ms} ms</div>}
                    {st.error && <div className="text-red-300 font-mono">{st.error}</div>}
                  </div>
                ))}
              </div>
            </section>

            <section className="bg-gray-900 border border-gray-800 rounded-xl p-5 space-y-3">
              <h2 className="text-lg font-semibold">Executable Workflow DAG & Checkpoints</h2>
              {!workflow ? (
                <p className="text-xs text-gray-400">No workflow execution record linked to this job.</p>
              ) : (
                <div className="space-y-4 text-xs">
                  <div className="flex flex-wrap gap-3 font-mono text-gray-300">
                    <span>Execution: {workflow.execution.execution_id}</span>
                    <span>Definition: {workflow.execution.workflow_id}@{workflow.execution.workflow_version}</span>
                    <span>Status: {workflow.execution.status}</span>
                    <span>Checkpoints: {workflow.checkpoints.length}</span>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2">
                    {Object.values(workflow.execution.node_states).map((ns) => (
                      <div key={ns.node_id} className="p-2.5 rounded bg-gray-950 border border-gray-800">
                        <div className="font-mono font-semibold">{ns.node_id}</div>
                        <div className="mt-1 flex justify-between">
                          <span className={`px-1.5 py-0.5 rounded border ${statusTone(ns.status)}`}>{ns.status}</span>
                          <span className="text-gray-400">attempts: {ns.attempts}</span>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </section>
          </div>
        )}

        {/* TAB 3 — SCRIPT, STORYBOARD, CLAIMS & SUBTITLES */}
        {tab === "content" && (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 text-xs">
            <section className="bg-gray-900 border border-gray-800 rounded-xl p-5 space-y-3">
              <h2 className="text-base font-semibold">Script Segments ({job.script_segments.length})</h2>
              {job.script_segments.length === 0 ? (
                <p className="text-gray-400">{job.full_script_text || "No script segments recorded."}</p>
              ) : (
                job.script_segments.map((seg) => (
                  <div key={seg.segment_id} className="p-3 rounded bg-gray-950 border border-gray-800 space-y-1">
                    <div className="flex justify-between text-gray-400 font-mono">
                      <span>{seg.segment_id}</span>
                      <span>{seg.start_sec.toFixed(1)}s – {seg.end_sec.toFixed(1)}s</span>
                    </div>
                    <p className="text-gray-200">{seg.text}</p>
                    {seg.claim_ids.length > 0 && (
                      <div className="text-blue-300 font-mono">Claims: {seg.claim_ids.join(", ")}</div>
                    )}
                  </div>
                ))
              )}
            </section>

            <section className="bg-gray-900 border border-gray-800 rounded-xl p-5 space-y-3">
              <h2 className="text-base font-semibold">Storyboard & Claim-to-Scene Mapping ({job.storyboard_scenes.length})</h2>
              {job.storyboard_scenes.map((sc) => {
                const mapping = job.traceability?.scenes.find((s) => s.scene_id === sc.scene_id);
                return (
                  <div key={sc.scene_id} className="p-3 rounded bg-gray-950 border border-gray-800 space-y-1">
                    <div className="flex justify-between font-semibold">
                      <span>{sc.title}</span>
                      <span className="font-mono text-gray-400">{sc.duration_sec}s</span>
                    </div>
                    <p className="text-gray-300">{sc.visual_goal}</p>
                    {mapping && (
                      <div className="text-emerald-300 font-mono">
                        Timecode: {mapping.timecode_range} · Claims: {mapping.claim_ids.join(", ") || "none"} · {mapping.validation_status}
                      </div>
                    )}
                  </div>
                );
              })}

              <h3 className="text-sm font-semibold pt-2">Subtitles ({job.subtitles.length} cues)</h3>
              <div className="max-h-48 overflow-y-auto space-y-1">
                {job.subtitles.map((cue) => (
                  <div key={cue.index} className="p-2 rounded bg-gray-950 border border-gray-800 font-mono">
                    <span className="text-gray-500">[{cue.start} → {cue.end}] </span>
                    <span className="text-gray-200">{cue.text}</span>
                  </div>
                ))}
              </div>
            </section>
          </div>
        )}

        {/* TAB 4 — ARTIFACTS & KNOWLEDGE PROVENANCE */}
        {tab === "artifacts" && (
          <div className="space-y-6 text-xs">
            <section className="bg-gray-900 border border-gray-800 rounded-xl p-5 space-y-3">
              <h2 className="text-base font-semibold">Registered Artifacts ({artifacts.length})</h2>
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-gray-800 text-gray-400">
                      <th className="py-2 pr-3">Name / Type</th>
                      <th className="py-2 pr-3">Ver</th>
                      <th className="py-2 pr-3">Size</th>
                      <th className="py-2 pr-3">Integrity</th>
                      <th className="py-2 pr-3">Scientific</th>
                      <th className="py-2 pr-3">Human</th>
                      <th className="py-2">Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {artifacts.map((a) => (
                      <tr key={a.id} className="border-b border-gray-800/60">
                        <td className="py-2 pr-3">
                          <div className="font-medium">{a.name}</div>
                          <div className="font-mono text-gray-500">{a.type} · {a.content_hash.slice(0, 12)}…</div>
                        </td>
                        <td className="py-2 pr-3 font-mono">v{a.version}</td>
                        <td className="py-2 pr-3 font-mono">{fmtBytes(a.size_bytes)}</td>
                        <td className="py-2 pr-3"><span className={`px-2 py-0.5 rounded border ${statusTone(a.integrity_status)}`}>{a.integrity_status}</span></td>
                        <td className="py-2 pr-3"><span className={`px-2 py-0.5 rounded border ${statusTone(a.verification.scientifically_validated)}`}>{a.verification.scientifically_validated}</span></td>
                        <td className="py-2 pr-3"><span className={`px-2 py-0.5 rounded border ${statusTone(a.verification.human_approved)}`}>{a.verification.human_approved}</span></td>
                        <td className="py-2 flex gap-2">
                          <button
                            disabled={busyAction !== null}
                            onClick={() => void verifyArtifact(a.id)}
                            className="px-2 py-1 rounded bg-blue-800 hover:bg-blue-700"
                          >
                            Verify SHA256
                          </button>
                          <a
                            href={`/api/v1/artifacts/${encodeURIComponent(a.id)}/download`}
                            className="px-2 py-1 rounded bg-gray-800 hover:bg-gray-700"
                          >
                            Download
                          </a>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>

            <section className="bg-gray-900 border border-gray-800 rounded-xl p-5 space-y-2">
              <h2 className="text-base font-semibold">Knowledge Provenance & Production History</h2>
              {job.traceability ? (
                <div className="space-y-2">
                  <div>Chain: <span className="font-mono text-emerald-300">{job.traceability.chain_stages.join(" → ")}</span></div>
                  <div>Grounded Scenes: {job.traceability.all_scenes_grounded ? "ALL GROUNDED" : `${job.traceability.flagged_scene_count} flagged`}</div>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-2 pt-2">
                    {job.traceability.claims.map((c) => (
                      <div key={c.claim_id} className="p-2.5 rounded bg-gray-950 border border-gray-800">
                        <div className="flex justify-between font-mono">
                          <span>{c.claim_id}</span>
                          <span className={`px-1.5 rounded border ${statusTone(c.verification_status)}`}>{c.verification_status}</span>
                        </div>
                        <p className="mt-1 text-gray-200">{c.text}</p>
                      </div>
                    ))}
                  </div>
                </div>
              ) : (
                <p className="text-gray-400">No knowledge traceability records attached yet.</p>
              )}

              <h3 className="text-sm font-semibold pt-3">Audit Trail ({job.audit_events.length})</h3>
              <div className="space-y-1 max-h-48 overflow-y-auto">
                {job.audit_events.map((ev, idx) => (
                  <div key={idx} className="p-2 rounded bg-gray-950 border border-gray-800 font-mono">
                    <span className="text-gray-500">{ev.timestamp} </span>
                    <span className="text-blue-300">{ev.action}</span>{" "}
                    <span className="text-gray-300">{ev.detail}</span>
                  </div>
                ))}
              </div>
            </section>
          </div>
        )}

        {/* TAB 5 — LOGS, DISTRIBUTED TRACE, INCIDENTS & RECOVERY */}
        {tab === "telemetry" && (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 text-xs">
            <section className="bg-gray-900 border border-gray-800 rounded-xl p-5 space-y-3">
              <h2 className="text-base font-semibold">Distributed Trace & Worker Activity</h2>
              {observability ? (
                <div className="space-y-2">
                  <div className="font-mono text-gray-300">
                    Trace ID: {observability.trace_id || "—"} · Recovery: {observability.recovery_status} · Retries: {observability.retry_attempts}
                  </div>
                  <div className="font-mono text-gray-400">
                    Worker: {observability.worker_state ? `${observability.worker_state.worker_id} (${observability.worker_state.status})` : "No active worker"}
                  </div>
                  {observability.trace_summary && (
                    <div className="space-y-1 pt-2">
                      {observability.trace_summary.spans.map((sp) => (
                        <div key={sp.span_id} className="p-2 rounded bg-gray-950 border border-gray-800 flex justify-between font-mono">
                          <span>{sp.name}</span>
                          <span>{sp.status} · {sp.execution_duration_ms ?? 0}ms</span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              ) : (
                <p className="text-gray-400">No M6.8 telemetry recorded for this job.</p>
              )}

              <h3 className="text-sm font-semibold pt-2">Incidents ({observability?.active_incidents.length ?? 0}) & Recovery ({observability?.recovery_history.length ?? 0})</h3>
              {observability?.active_incidents.map((inc) => (
                <div key={inc.incident_id} className="p-2.5 rounded bg-red-950/40 border border-red-800">
                  <div className="font-semibold">{inc.severity} · {inc.title} ({inc.status})</div>
                  <div className="text-gray-300">{inc.suspected_cause}</div>
                </div>
              ))}
              {observability?.recovery_history.map((rec) => (
                <div key={rec.recovery_id} className="p-2.5 rounded bg-gray-950 border border-gray-800">
                  <div className="font-mono">{rec.action_type} (attempt {rec.attempt}) → {rec.status}</div>
                  <div className="text-gray-400">{rec.verification_detail}</div>
                </div>
              ))}
            </section>

            <section className="bg-gray-900 border border-gray-800 rounded-xl p-5 space-y-2">
              <h2 className="text-base font-semibold">Structured Logs ({job.logs.length})</h2>
              <div className="max-h-[420px] overflow-y-auto space-y-1 font-mono">
                {job.logs.length === 0 ? (
                  <p className="text-gray-500">No structured logs recorded yet.</p>
                ) : (
                  job.logs.map((l, i) => (
                    <div key={i} className="p-2 rounded bg-gray-950 border border-gray-800">
                      <span className="text-gray-500">{l.timestamp} </span>
                      <span className={l.level === "error" ? "text-red-400" : l.level === "warn" ? "text-amber-300" : "text-blue-300"}>
                        [{l.level.toUpperCase()}]
                      </span>{" "}
                      <span className="text-gray-400">({l.stage}) </span>
                      <span className="text-gray-200">{l.message}</span>
                    </div>
                  ))
                )}
              </div>
            </section>
          </div>
        )}
      </div>
    </main>
  );
}
