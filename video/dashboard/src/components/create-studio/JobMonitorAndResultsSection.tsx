"use client";

import React from "react";
import Link from "next/link";
import {
  statusTone,
  TERMINAL_STATUSES,
  type ResultTabId,
  type UnifiedCreateJob,
} from "./types";

interface JobMonitorAndResultsSectionProps {
  activeJob: UnifiedCreateJob;
  actionBusy: boolean;
  resultTab: ResultTabId;
  onChangeTab: (tab: ResultTabId) => void;
  onJobAction: (
    action: "pause" | "resume" | "cancel" | "retry" | "retry_stage",
    stageId?: string
  ) => void;
  onRefreshJob: (jobId: string) => void;
}

export function JobMonitorAndResultsSection({
  activeJob,
  actionBusy,
  resultTab,
  onChangeTab,
  onJobAction,
  onRefreshJob,
}: JobMonitorAndResultsSectionProps) {
  return (
    <section className="rounded-xl border border-gray-700 bg-gray-900/95 p-5 space-y-5">
      {/* Header + Status + Controls (Phase K) */}
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-gray-800 pb-4">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className={`rounded border px-2.5 py-0.5 text-xs font-mono font-bold ${statusTone(activeJob.status)}`}>
              {activeJob.status}
            </span>
            <h3 className="text-base font-bold text-white">{activeJob.request.topic}</h3>
          </div>
          <p className="text-[11px] text-gray-400 font-mono">
            Create: {activeJob.create_job_id} · M6 Job: {activeJob.m6_job_id} · Workflow: {activeJob.workflow_execution_id ?? "pending"} · Template: {activeJob.template_id ?? "auto"} v{activeJob.template_version ?? "—"}
          </p>
        </div>
        <div className="flex flex-wrap gap-2 text-xs">
          {!TERMINAL_STATUSES.has(activeJob.status) && activeJob.status !== "PAUSED" && (
            <button
              type="button"
              disabled={actionBusy}
              onClick={() => onJobAction("pause")}
              className="rounded border border-amber-600/70 px-3 py-1.5 text-amber-200 hover:bg-amber-950/50"
            >
              Pause
            </button>
          )}
          {activeJob.status === "PAUSED" && (
            <button
              type="button"
              disabled={actionBusy}
              onClick={() => onJobAction("resume")}
              className="rounded border border-emerald-600/70 px-3 py-1.5 text-emerald-200 hover:bg-emerald-950/50"
            >
              Resume
            </button>
          )}
          {activeJob.status !== "COMPLETED" && activeJob.status !== "CANCELLED" && (
            <button
              type="button"
              disabled={actionBusy}
              onClick={() => onJobAction("cancel")}
              className="rounded border border-rose-600/70 px-3 py-1.5 text-rose-200 hover:bg-rose-950/50"
            >
              Cancel
            </button>
          )}
          {(activeJob.status === "FAILED" || activeJob.status === "CANCELLED" || activeJob.status === "PARTIAL") && (
            <button
              type="button"
              disabled={actionBusy}
              onClick={() => onJobAction("retry")}
              className="rounded border border-cyan-500/70 px-3 py-1.5 text-cyan-200 hover:bg-cyan-950/50"
            >
              Retry (Idempotent)
            </button>
          )}
          <button
            type="button"
            onClick={() => onRefreshJob(activeJob.create_job_id)}
            className="rounded border border-gray-600 px-3 py-1.5 text-gray-300 hover:border-gray-400"
          >
            Refresh
          </button>
        </div>
      </div>

      {/* M7.11 Real Backend-Driven 9-Milestone Progress Tracker (Zero Fake Timers) */}
      {activeJob.progress_milestones && activeJob.progress_milestones.length > 0 && (
        <div
          data-testid="m711-one-click-progress"
          className="rounded-lg border border-gray-800 bg-slate-950/90 p-3.5 space-y-2"
        >
          <div className="flex items-center justify-between text-xs">
            <strong className="text-emerald-300">
              M7.11 Live Production Progress (Persisted Backend State)
            </strong>
            <a
              href={`/jobs/${encodeURIComponent(activeJob.create_job_id)}`}
              className="text-cyan-300 hover:underline font-mono text-[11px]"
            >
              Open Unified Result Page →
            </a>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-xs">
            {activeJob.progress_milestones.map((m) => (
              <div
                key={m.key}
                className="flex items-center justify-between rounded border border-gray-800 bg-gray-900/70 px-2.5 py-1.5"
              >
                <span className="text-gray-200">{m.label}</span>
                <span className={`font-mono text-[10px] px-1.5 py-0.5 rounded border ${statusTone(m.status)}`}>
                  {m.status}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* M7.11 Unified Final Intelligence, M1 Skills & M7.9 Verification Summary */}
      {activeJob.m7_intelligence && (
        <div
          data-testid="m711-final-result"
          className="rounded-lg border border-violet-700/70 bg-slate-950/90 p-3.5 text-xs space-y-2"
        >
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-violet-900/60 pb-1.5">
            <strong className="text-violet-200">
              M7.10 Production Brain × M7.9 Educational Quality × M1 Skills
            </strong>
            <span className="font-mono text-[11px] text-violet-300">
              Mode: {activeJob.m7_intelligence.production_mode} · Template: {activeJob.m7_intelligence.selected_template}
            </span>
          </div>
          <div className="text-gray-300">
            <strong>Skills Routed (Disk-Verified):</strong>{" "}
            {activeJob.m7_intelligence.selected_skills
              .map((s) => `${s.skillId}${s.skillFileExists ? "" : " (missing)"}`)
              .join(", ")}
          </div>
          <div className="text-gray-300">
            <strong>Strategy:</strong> Research={activeJob.m7_intelligence.research_depth} · Explanation={activeJob.m7_intelligence.explanation_strategy} · Narrative={activeJob.m7_intelligence.narrative_structure} · Simulation={String(activeJob.m7_intelligence.simulation_required)} ({activeJob.m7_intelligence.simulation_status}) · Audio={activeJob.m7_intelligence.audio_provider}
          </div>
          {activeJob.m7_intelligence.m79_evaluation && (
            <div className="space-y-1 border-t border-gray-800 pt-2">
              <div className="text-sky-200">
                <strong>M7.9 Educational Quality:</strong> {activeJob.m7_intelligence.m79_evaluation.before_status} → <strong>{activeJob.m7_intelligence.m79_evaluation.after_status}</strong> · Human Review: {activeJob.m7_intelligence.m79_evaluation.human_review_status}
                {activeJob.m7_intelligence.m79_evaluation.resolved_defect_codes.length > 0 && (
                  <> · Auto-Repaired: {activeJob.m7_intelligence.m79_evaluation.resolved_defect_codes.join(", ")}</>
                )}
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 text-[11px] text-gray-400">
                <div><strong className="text-emerald-300">Automatically verified:</strong> {activeJob.m7_intelligence.m79_evaluation.verification_taxonomy.automatically_verified.join("; ")}</div>
                <div><strong className="text-amber-300">Not verified:</strong> {activeJob.m7_intelligence.m79_evaluation.verification_taxonomy.not_verified.join("; ")}</div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Real Backend Stage Progress Bar (Derived strictly from persisted M6.2 stages) */}
      <div className="space-y-1.5">
        <div className="flex justify-between text-xs text-gray-300">
          <span>
            Stage: <strong className="font-mono text-cyan-300">{activeJob.current_stage ?? "—"}</strong>
          </span>
          <span>
            {activeJob.completed_stage_count}/{activeJob.total_stage_count} stages ({activeJob.progress_pct}%)
          </span>
        </div>
        <div className="h-2.5 w-full overflow-hidden rounded-full bg-gray-800">
          <div
            className="h-full bg-gradient-to-r from-cyan-500 to-emerald-400 transition-all duration-300"
            style={{ width: `${activeJob.progress_pct}%` }}
          />
        </div>
      </div>

      {activeJob.error && (
        <div className="rounded-lg border border-rose-600/80 bg-rose-950/30 p-3 text-xs text-rose-200 space-y-1">
          <div className="font-bold">
            {activeJob.error.category} @ {activeJob.error.stage}
          </div>
          <div>{activeJob.error.message}</div>
          <div className="text-rose-300/80">
            Recovery: {activeJob.error.recovery_recommendation} · Retry eligible: {String(activeJob.error.retry_eligible)}
          </div>
        </div>
      )}

      {activeJob.warnings.length > 0 && (
        <div className="rounded-lg border border-amber-700/70 bg-amber-950/25 p-3 text-xs text-amber-200">
          {activeJob.warnings.map((w, i) => <div key={i}>⚠ {w}</div>)}
        </div>
      )}

      {/* M6.8 Real-Time Observability, Resource Pressure & Recovery Telemetry Bar */}
      {activeJob.observability && (
        <div className="rounded-lg border border-cyan-900/70 bg-slate-950/90 p-3 text-[11px] space-y-1.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2 font-mono">
              <span className="text-cyan-300 font-semibold">M6.8 Telemetry</span>
              <span className="text-slate-400">
                queueWait={activeJob.observability.queue_wait_ms}ms · exec={activeJob.observability.execution_duration_ms}ms
              </span>
              <span className="text-slate-400">retries={activeJob.observability.retry_attempts}</span>
              {activeJob.observability.worker_state && (
                <span className="text-slate-400">
                  worker={activeJob.observability.worker_state.worker_id} ({activeJob.observability.worker_state.status})
                </span>
              )}
              {activeJob.observability.resource_pressure && (
                <span className="text-slate-300">
                  pressure={activeJob.observability.resource_pressure.level}
                </span>
              )}
            </div>
            <div className="flex items-center gap-2 font-mono">
              <span
                className={`rounded border px-1.5 py-0.5 text-[10px] ${
                  activeJob.observability.recovery_status === "VERIFIED_RECOVERED"
                    ? "border-emerald-700 bg-emerald-950/60 text-emerald-300"
                    : activeJob.observability.recovery_status === "RECOVERY_REFUSED" ||
                        activeJob.observability.recovery_status === "RECOVERY_FAILED"
                      ? "border-rose-700 bg-rose-950/60 text-rose-300"
                      : activeJob.observability.recovery_status === "RECOVERING"
                        ? "border-amber-700 bg-amber-950/60 text-amber-300"
                        : "border-slate-700 bg-slate-900 text-slate-300"
                }`}
              >
                RECOVERY: {activeJob.observability.recovery_status}
              </span>
              <Link href="/m6#m68-observability" className="text-cyan-300 hover:underline font-sans">
                Ops Console ↗
              </Link>
            </div>
          </div>
          {activeJob.observability.active_incidents.length > 0 && (
            <div className="rounded border border-amber-800/70 bg-amber-950/30 px-2.5 py-1.5 text-amber-200">
              <strong>Incidents ({activeJob.observability.active_incidents.length}):</strong>{" "}
              {activeJob.observability.active_incidents
                .map((i) => `[${i.severity}/${i.status}] ${i.title}`)
                .join(" · ")}
            </div>
          )}
        </div>
      )}

      {/* Result & Inspector Tabs */}
      <div className="flex flex-wrap gap-2 border-b border-gray-800 pb-3 text-xs">
        {(
          [
            ["overview", "1. Video & QC Result"],
            ["workflow", `2. Workflow DAG (${activeJob.stages.length})`],
            ["script", `3. Script · Storyboard · Subtitles`],
            ["artifacts", `4. M6.4 Artifacts (${activeJob.artifacts.length})`],
            ["traceability", "5. M6.5 Traceability & Sources"],
            ["logs", `6. Logs & Audit (${activeJob.logs.length})`],
            [
              "observability",
              `7. M6.8 Trace & Recovery (${activeJob.observability?.recovery_history.length ?? 0})`,
            ],
          ] as const
        ).map(([tabId, label]) => (
          <button
            key={tabId}
            type="button"
            onClick={() => onChangeTab(tabId)}
            className={`rounded-lg border px-3 py-1.5 ${
              resultTab === tabId
                ? "border-cyan-400 bg-cyan-950/60 text-cyan-100 font-medium"
                : "border-gray-700 text-gray-400 hover:border-gray-500"
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {/* TAB 1: Final Video Preview, Metadata, Download, Scientific vs Technical QC */}
      {resultTab === "overview" && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 text-xs">
          <div className="space-y-3">
            <h4 className="text-sm font-semibold text-cyan-200">Final Educational Video</h4>
            {activeJob.video.exists && activeJob.video.integrity_verified && activeJob.video.preview_url ? (
              <>
                <video
                  controls
                  className="w-full max-h-[460px] rounded-lg border border-gray-700 bg-black"
                  src={activeJob.video.preview_url}
                />
                <div className="flex flex-wrap gap-2">
                  {activeJob.video.download_url && (
                    <a
                      href={activeJob.video.download_url}
                      download
                      className="rounded-lg bg-emerald-600 hover:bg-emerald-500 px-4 py-2 font-semibold text-white"
                    >
                      Download Verified MP4
                    </a>
                  )}
                  <Link
                    href="/m6"
                    className="rounded-lg border border-cyan-700 px-3 py-2 text-cyan-200 hover:bg-cyan-950/50"
                  >
                    Inspect in M6 OS Console
                  </Link>
                </div>
              </>
            ) : (
              <div className="rounded-lg border border-gray-800 bg-gray-950 p-4 text-gray-400">
                {TERMINAL_STATUSES.has(activeJob.status)
                  ? "No integrity-verified MP4 available for this job."
                  : "Video is currently being produced by the M4 × M6 pipeline…"}
              </div>
            )}

            <div className="rounded-lg border border-gray-800 bg-gray-950 p-3 grid grid-cols-2 gap-2 text-[11px]">
              <div>Duration: <strong>{activeJob.video.duration_sec != null ? `${activeJob.video.duration_sec.toFixed(2)}s` : "—"}</strong></div>
              <div>Resolution: <strong>{activeJob.video.width && activeJob.video.height ? `${activeJob.video.width}×${activeJob.video.height}` : "—"}</strong></div>
              <div>FPS: <strong>{activeJob.video.fps ?? "—"}</strong></div>
              <div>Size: <strong>{activeJob.video.size_bytes != null ? `${(activeJob.video.size_bytes / 1024).toFixed(1)} KB` : "—"}</strong></div>
              <div>Codecs: <strong>{activeJob.video.video_codec ?? "—"} / {activeJob.video.audio_codec ?? "—"}</strong></div>
              <div>Integrity: <strong className={activeJob.video.integrity_verified ? "text-emerald-300" : "text-amber-300"}>{activeJob.video.integrity_verified ? "SHA256 VERIFIED" : "NOT VERIFIED"}</strong></div>
              <div className="col-span-2 font-mono text-[10px] text-gray-400 break-all">
                SHA256: {activeJob.video.sha256 ?? "—"}
              </div>
            </div>
          </div>

          <div className="space-y-4">
            {/* Scientific Verification Card (Strictly separate from Technical QC) */}
            <div className="rounded-lg border border-gray-800 bg-gray-950 p-4 space-y-2">
              <div className="flex items-center justify-between">
                <h4 className="text-sm font-semibold text-white">Scientific Verification Report</h4>
                <span className={`rounded border px-2 py-0.5 font-mono text-[10px] ${statusTone(activeJob.scientific_qc.status)}`}>
                  {activeJob.scientific_qc.status}
                </span>
              </div>
              <div className="text-gray-300">
                Claims verified: <strong>{activeJob.scientific_qc.verified_claims}/{activeJob.scientific_qc.total_claims}</strong> · Disputed: <strong>{activeJob.scientific_qc.disputed_claims}</strong> · Consulted sources: <strong>{activeJob.scientific_qc.consulted_sources_count}/{activeJob.scientific_qc.sources_count}</strong>
              </div>
              <p className="text-[11px] text-gray-500">
                Technical video rendering never implies scientific verification — scientific status is evaluated strictly from verified M4.2/M6.5 claims & sources.
              </p>
            </div>

            {/* Technical QC Card */}
            <div className="rounded-lg border border-gray-800 bg-gray-950 p-4 space-y-2">
              <div className="flex items-center justify-between">
                <h4 className="text-sm font-semibold text-white">Technical Quality Control Report</h4>
                <span className={`rounded border px-2 py-0.5 font-mono text-[10px] ${statusTone(activeJob.technical_qc.status)}`}>
                  {activeJob.technical_qc.status}
                  {activeJob.technical_qc.overall_score != null ? ` (${activeJob.technical_qc.overall_score}%)` : ""}
                </span>
              </div>
              <div className="space-y-1 max-h-48 overflow-y-auto">
                {activeJob.technical_qc.checks.map((ck) => (
                  <div key={ck.id} className="flex items-start justify-between gap-2 border-b border-gray-800/80 pb-1 text-[11px]">
                    <span className={ck.passed ? "text-emerald-300" : "text-amber-300"}>
                      {ck.passed ? "✓" : "⚠"} {ck.label}
                    </span>
                    <span className="text-gray-400 text-right">{ck.detail}</span>
                  </div>
                ))}
                {activeJob.technical_qc.checks.length === 0 && (
                  <p className="text-gray-500">Technical QC checks not yet recorded.</p>
                )}
              </div>
            </div>

            {/* Production Metadata Summary */}
            <div className="rounded-lg border border-gray-800 bg-gray-950 p-4 space-y-1 text-[11px] text-gray-300">
              <h4 className="text-sm font-semibold text-white mb-1">Production Summary</h4>
              <div>Domain / Concept: <strong>{activeJob.detected_domain ?? "—"} / {activeJob.detected_concept ?? "—"}</strong></div>
              <div>M6.7 Template: <strong>{activeJob.template_name ?? activeJob.template_id ?? "—"} (v{activeJob.template_version ?? "—"})</strong></div>
              <div>M6.2 Workflow: <strong>{activeJob.workflow_id} v{activeJob.workflow_version}</strong></div>
              <div>M6.3 Leases: <strong className="font-mono">{activeJob.resource_allocation_ids.join(", ") || "—"}</strong></div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: Real M6.2 Workflow DAG Stages */}
      {resultTab === "workflow" && (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2.5 text-xs">
          {activeJob.stages.map((st) => (
            <div key={st.stage_id} className="rounded-lg border border-gray-800 bg-gray-950 p-3 space-y-1">
              <div className="flex items-center justify-between gap-2">
                <span className="font-semibold text-white">{st.stage_name}</span>
                <span className={`rounded border px-1.5 py-0.5 text-[10px] font-mono ${statusTone(st.status)}`}>
                  {st.status}
                </span>
              </div>
              <div className="flex justify-between text-[11px] text-gray-400">
                <span>Owner: {st.service_owner}</span>
                <span>{st.duration_ms} ms {st.reused_from_checkpoint ? "· checkpoint" : ""}</span>
              </div>
              {st.error && <p className="text-[11px] text-rose-300">{st.error.message}</p>}
              {st.status === "FAILED" && st.retry_eligible && (
                <button
                  type="button"
                  disabled={actionBusy}
                  onClick={() => onJobAction("retry_stage", st.stage_id)}
                  className="mt-1 rounded border border-cyan-700 px-2 py-0.5 text-[10px] text-cyan-200 hover:bg-cyan-950"
                >
                  Retry stage
                </button>
              )}
            </div>
          ))}
        </div>
      )}

      {/* TAB 3: Script, Storyboard & Subtitles */}
      {resultTab === "script" && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 text-xs">
          <div className="rounded-lg border border-gray-800 bg-gray-950 p-3 space-y-2">
            <h4 className="font-semibold text-cyan-200">Script ({activeJob.script_segments.length} segments)</h4>
            {activeJob.script_segments.map((seg) => (
              <div key={seg.segment_id} className="border-b border-gray-800 pb-1.5">
                <span className="font-mono text-[10px] text-gray-400">{seg.start_sec}s–{seg.end_sec}s</span>
                <p className="text-gray-200">{seg.text}</p>
              </div>
            ))}
            {activeJob.script_segments.length === 0 && <p className="text-gray-500">No script generated yet.</p>}
          </div>
          <div className="rounded-lg border border-gray-800 bg-gray-950 p-3 space-y-2">
            <h4 className="font-semibold text-cyan-200">Storyboard ({activeJob.storyboard_scenes.length} scenes)</h4>
            {activeJob.storyboard_scenes.map((sc) => (
              <div key={sc.scene_id} className="border-b border-gray-800 pb-1.5">
                <div className="font-medium text-white">{sc.title} ({sc.duration_sec}s)</div>
                <p className="text-gray-400">{sc.visual_goal}</p>
              </div>
            ))}
            {activeJob.storyboard_scenes.length === 0 && <p className="text-gray-500">No storyboard generated yet.</p>}
          </div>
          <div className="rounded-lg border border-gray-800 bg-gray-950 p-3 space-y-2 max-h-96 overflow-y-auto">
            <h4 className="font-semibold text-cyan-200">Subtitles ({activeJob.subtitles.length} cues)</h4>
            {activeJob.subtitles.map((cue) => (
              <div key={cue.index} className="border-b border-gray-800 pb-1">
                <div className="font-mono text-[10px] text-gray-400">{cue.start} → {cue.end}</div>
                <div className="text-gray-200">{cue.text}</div>
              </div>
            ))}
            {activeJob.subtitles.length === 0 && <p className="text-gray-500">No subtitles generated yet.</p>}
          </div>
        </div>
      )}

      {/* TAB 4: M6.4 Artifact Registry */}
      {resultTab === "artifacts" && (
        <div className="space-y-2 text-xs">
          {activeJob.artifacts.map((art) => (
            <div key={art.artifact_id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-gray-800 bg-gray-950 px-3 py-2">
              <div>
                <strong className="text-white">{art.name}</strong>{" "}
                <span className="font-mono text-[11px] text-cyan-300">[{art.type}]</span>{" "}
                <span className="text-gray-400">v{art.version} · {art.producer}</span>
              </div>
              <div className="flex items-center gap-2 font-mono text-[11px]">
                <span className="text-gray-400">{art.content_hash.slice(0, 14)}… ({art.size_bytes} B)</span>
                <span className={`rounded border px-1.5 py-0.5 text-[10px] ${statusTone(art.integrity_status)}`}>
                  {art.integrity_status}
                </span>
              </div>
            </div>
          ))}
          {activeJob.artifacts.length === 0 && <p className="text-gray-500">No M6.4 artifacts registered yet.</p>}
        </div>
      )}

      {/* TAB 5: M6.5 Knowledge Traceability & Sources */}
      {resultTab === "traceability" && (
        <div className="space-y-4 text-xs">
          {activeJob.traceability ? (
            <>
              <div className="rounded-lg border border-gray-800 bg-gray-950 p-3 space-y-1">
                <div className="font-mono text-[11px] text-cyan-300">
                  {activeJob.traceability.chain_stages.join(" → ")}
                </div>
                <div>
                  All Scenes Grounded: <strong>{String(activeJob.traceability.all_scenes_grounded)}</strong> · Flagged: <strong>{activeJob.traceability.flagged_scene_count}</strong> · Scientific Status: <strong>{activeJob.traceability.scientific_status}</strong>
                </div>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <div className="rounded-lg border border-gray-800 bg-gray-950 p-3 space-y-1.5">
                  <h5 className="font-semibold text-white">Sources ({activeJob.sources.length})</h5>
                  {activeJob.sources.map((src) => (
                    <div key={src.source_id} className="border-b border-gray-800 pb-1">
                      <div className="text-gray-200">{src.title}</div>
                      <div className="text-[10px] text-gray-400">{src.kind} · consulted={String(src.consulted)}</div>
                    </div>
                  ))}
                </div>
                <div className="rounded-lg border border-gray-800 bg-gray-950 p-3 space-y-1.5">
                  <h5 className="font-semibold text-white">Scene-to-Claim Trace ({activeJob.traceability.scenes.length})</h5>
                  {activeJob.traceability.scenes.map((sc) => (
                    <div key={sc.scene_id} className="border-b border-gray-800 pb-1">
                      <strong className="text-white">{sc.title}</strong> ({sc.timecode_range}) · [{sc.validation_status}] · claims={sc.claim_ids.length}
                    </div>
                  ))}
                </div>
              </div>
            </>
          ) : (
            <p className="text-gray-500">Knowledge traceability will populate upon stage completion.</p>
          )}
        </div>
      )}

      {/* TAB 6: Production Logs & M6.1 Audit Trail */}
      {resultTab === "logs" && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 text-[11px]">
          <div className="rounded-lg border border-gray-800 bg-gray-950 p-3 max-h-72 overflow-y-auto space-y-1 font-mono">
            <h5 className="font-sans text-xs font-semibold text-cyan-200 mb-1">Production Logs</h5>
            {activeJob.logs.map((l, idx) => (
              <div key={idx} className={l.level === "error" ? "text-rose-300" : l.level === "warn" ? "text-amber-200" : "text-gray-300"}>
                [{l.stage}] {l.message}
              </div>
            ))}
          </div>
          <div className="rounded-lg border border-gray-800 bg-gray-950 p-3 max-h-72 overflow-y-auto space-y-1 font-mono">
            <h5 className="font-sans text-xs font-semibold text-cyan-200 mb-1">M6.1 Audit Trail</h5>
            {activeJob.audit_events.map((ev, idx) => (
              <div key={idx} className="text-gray-300">
                {ev.action} ({ev.from_status ?? "—"} → {ev.to_status ?? "—"}): {ev.detail}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* TAB 7: M6.8 Distributed Trace, Incidents, RCA & Recovery History */}
      {resultTab === "observability" && (
        <div className="space-y-4 text-xs">
          {activeJob.observability ? (
            <>
              <div className="rounded-lg border border-gray-800 bg-gray-950 p-3 font-mono text-[11px] flex flex-wrap justify-between gap-2">
                <span>trace_id={activeJob.observability.trace_id ?? "—"}</span>
                <span>correlation_id={activeJob.observability.correlation_id ?? "—"}</span>
                <span>queue_wait={activeJob.observability.queue_wait_ms}ms · exec={activeJob.observability.execution_duration_ms}ms</span>
              </div>

              {activeJob.observability.trace_summary && (
                <div className="rounded-lg border border-gray-800 bg-gray-950 p-3 space-y-1.5">
                  <h5 className="font-semibold text-cyan-200">
                    Distributed Trace Spans ({activeJob.observability.trace_summary.spans.length})
                  </h5>
                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-1.5 font-mono text-[10px]">
                    {activeJob.observability.trace_summary.spans.map((sp) => (
                      <div key={sp.span_id} className="rounded border border-gray-800 bg-gray-900/70 p-2">
                        <div className="flex justify-between">
                          <strong className="text-white">{sp.stage_name}</strong>
                          <span className={sp.status === "FAILED" ? "text-rose-400" : "text-emerald-400"}>
                            {sp.status}
                          </span>
                        </div>
                        <div className="text-gray-400">
                          wait={sp.queue_wait_ms}ms · exec={sp.execution_duration_ms}ms · att={sp.attempt}
                        </div>
                        {sp.error_message && <div className="text-rose-300 truncate">{sp.error_message}</div>}
                      </div>
                    ))}
                  </div>
                </div>
              )}

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
                <div className="rounded-lg border border-gray-800 bg-gray-950 p-3 space-y-2">
                  <h5 className="font-semibold text-cyan-200">
                    Recovery History ({activeJob.observability.recovery_history.length})
                  </h5>
                  {activeJob.observability.recovery_history.length === 0 ? (
                    <div className="text-gray-500">No recovery actions were required for this job.</div>
                  ) : (
                    activeJob.observability.recovery_history.map((rec) => (
                      <div key={rec.recovery_id} className="rounded border border-gray-800 bg-gray-900/60 p-2 space-y-1">
                        <div className="flex justify-between font-mono text-[11px]">
                          <strong className="text-white">{rec.action_type} (att {rec.attempt}/{rec.max_attempts})</strong>
                          <span className={rec.status === "VERIFIED_RECOVERED" ? "text-emerald-300" : "text-rose-300"}>
                            {rec.status}
                          </span>
                        </div>
                        <div className="text-gray-300">{rec.reason}</div>
                        <div className="text-cyan-300 text-[11px]">Verification: {rec.verification_detail}</div>
                        <div className="text-[10px] font-mono text-gray-400">
                          preserved=[{rec.preserved_checkpoints.join(", ") || "none"}] · regenerated=[{rec.regenerated_stages.join(", ") || "none"}]
                        </div>
                      </div>
                    ))
                  )}
                </div>

                <div className="rounded-lg border border-gray-800 bg-gray-950 p-3 space-y-2">
                  <h5 className="font-semibold text-cyan-200">
                    Incidents &amp; RCA ({activeJob.observability.active_incidents.length})
                  </h5>
                  {activeJob.observability.active_incidents.length === 0 ? (
                    <div className="text-gray-500">No incidents recorded for this job.</div>
                  ) : (
                    activeJob.observability.active_incidents.map((inc) => (
                      <div key={inc.incident_id} className="rounded border border-gray-800 bg-gray-900/60 p-2 space-y-1">
                        <div className="flex justify-between font-mono text-[11px]">
                          <strong className="text-amber-200">[{inc.severity}] {inc.title}</strong>
                          <span className="text-gray-400">{inc.status}</span>
                        </div>
                        <div className="text-gray-300">Cause: {inc.confirmed_cause ?? inc.suspected_cause}</div>
                        {inc.resolution_evidence && (
                          <div className="text-emerald-300 text-[11px]">Resolution: {inc.resolution_evidence}</div>
                        )}
                      </div>
                    ))
                  )}
                </div>
              </div>
            </>
          ) : (
            <div className="text-gray-500">M6.8 telemetry is loading from the backend…</div>
          )}
        </div>
      )}
    </section>
  );
}
