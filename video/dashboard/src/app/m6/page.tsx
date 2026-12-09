"use client";

import React, { useEffect, useState } from "react";
import M62WorkflowPanel from "../../components/M62WorkflowPanel";
import M64ArtifactRegistryPanel from "../../components/M64ArtifactRegistryPanel";
import M65KnowledgeTraceabilityPanel from "../../components/M65KnowledgeTraceabilityPanel";
import M66MultiJobPanel from "../../components/M66MultiJobPanel";
import M67TemplateIntelligencePanel from "../../components/M67TemplateIntelligencePanel";
import M68ObservabilityPanel from "../../components/M68ObservabilityPanel";
import { parseFetchJson } from "../../lib/parseFetchJson";

type M6Job = {
  jobId: string;
  ownerId: string;
  topic: string;
  priority: string;
  status: string;
  domainId: string | null;
  conceptId: string | null;
  templateId: string | null;
  workDir: string;
  artifactIds: string[];
  queueWaitMs: number;
  executionDurationMs: number;
  independentQaVerdict: string | null;
  humanReviewStatus: string;
  finalVideo: {
    mp4Path: string;
    sha256: string;
    width: number;
    height: number;
    fps: number;
    durationSec: number;
    sizeBytes: number;
  } | null;
  error: string | null;
};

type M6JobDetail = {
  job: M6Job;
  artifacts: Array<{ artifactId: string; logicalKey: string; type: string; version: number; contentHash: string; sizeBytes: number; validationStatus: string }>;
  traceability: {
    traceabilityId: string;
    allScenesGrounded: boolean;
    flaggedSceneCount: number;
    chainStages: string[];
    scenes: Array<{ sceneId: string; title: string; validationStatus: string; claimIds: string[]; sourceIds: string[] }>;
  } | null;
  auditEvents: Array<{ eventId: string; timestamp: string; action: string; fromStatus: string | null; toStatus: string | null; detail: string }>;
};

type M6StatusPayload = {
  diagnostics: {
    health: string;
    artifactCount: number;
    recoveryEventsCount: number;
    scheduler: {
      config: { maxConcurrentJobs: number; maxConcurrentRenders: number; maxQueueDepth: number };
      host: { cpuCores: number; totalRamMb: number; freeRamMb: number; processRssMb: number; gpuAvailable: boolean; gpuNote: string };
      activeJobLeases: Array<{ leaseId: string; jobId: string }>;
      activeRenderLeases: Array<{ leaseId: string; jobId: string }>;
      queuedJobCount: number;
      queuedRenderCount: number;
    };
    metrics: {
      totalJobsSubmitted: number;
      totalJobsCompleted: number;
      totalJobsFailed: number;
      totalJobsBlocked: number;
      avgQueueWaitMs: number;
      avgRenderDurationMs: number;
    };
  };
  workflow: { workflowId: string; version: string; nodes: Array<{ nodeId: string; name: string; dependencies: string[]; executionMode: string }> };
  templates: Array<{ templateId: string; category: string; domainId: string; version: string; domainSupportStatus: string }>;
  recoveryEvents: Array<{ recoveryId: string; category: string; detail: string; timestamp: string }>;
};

export default function M6OperatingSystemPage() {
  const [osStatus, setOsStatus] = useState<M6StatusPayload | null>(null);
  const [jobs, setJobs] = useState<M6Job[]>([]);
  const [detail, setDetail] = useState<M6JobDetail | null>(null);
  const [topic, setTopic] = useState("Mathematics — Fourier series");
  const [priority, setPriority] = useState<"low" | "normal" | "high" | "urgent">("normal");
  const [runMediaRender, setRunMediaRender] = useState(false);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function refresh() {
    try {
      const [sRes, jRes] = await Promise.all([fetch("/api/m6/status"), fetch("/api/m6/jobs")]);
      const sData = await parseFetchJson<M6StatusPayload>(sRes);
      const jData = await parseFetchJson<{ jobs: M6Job[] }>(jRes);
      if (sData.ok && sData.data) setOsStatus(sData.data);
      if (jData.ok && jData.data) {
        setJobs(jData.data.jobs);
        if (!detail && jData.data.jobs.length > 0) {
          void loadDetail(jData.data.jobs[0]!.jobId);
        }
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  }

  async function loadDetail(jobId: string) {
    const res = await fetch(`/api/m6/jobs/${encodeURIComponent(jobId)}`);
    const parsed = await parseFetchJson<M6JobDetail>(res);
    if (parsed.ok && parsed.data) setDetail(parsed.data);
  }

  useEffect(() => {
    void refresh();
  }, []);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const res = await fetch("/api/m6/jobs", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ topic, priority, runMediaRender }),
      });
      const parsed = await parseFetchJson<{ job?: M6Job; error?: string }>(res);
      if (!parsed.data?.job) throw new Error(parsed.error || parsed.data?.error || "Failed to submit M6 job");
      setNotice(`Job ${parsed.data.job.jobId} finished with status ${parsed.data.job.status}`);
      await refresh();
      await loadDetail(parsed.data.job.jobId);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  }

  async function handleJobAction(jobId: string, action: "pause" | "resume" | "cancel" | "retry") {
    setError(null);
    const res = await fetch(`/api/m6/jobs/${encodeURIComponent(jobId)}/action`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action }),
    });
    const parsed = await parseFetchJson<{ error?: string }>(res);
    if (!parsed.ok) setError(parsed.error || parsed.data?.error || `Action ${action} failed`);
    await refresh();
    await loadDetail(jobId);
  }

  async function handleRecoverySweep() {
    setNotice(null);
    const res = await fetch("/api/m6/recovery/sweep", { method: "POST" });
    const parsed = await parseFetchJson<{ staleLocksReleased?: string[]; incompleteJobsDetected?: string[] }>(res);
    if (parsed.ok && parsed.data) {
      setNotice(
        `Recovery sweep complete: ${parsed.data.staleLocksReleased?.length ?? 0} stale lock(s) released, ${parsed.data.incompleteJobsDetected?.length ?? 0} interrupted job(s) recovered.`
      );
      await refresh();
    }
  }

  return (
    <main className="mx-auto max-w-6xl space-y-6 p-6 text-slate-100">
      <header className="rounded-xl border border-slate-700 bg-slate-900/90 p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl font-bold text-cyan-300">M6 — Universal Knowledge-to-Video Operating System</h1>
            <p className="text-sm text-slate-300">
              Global Job Control Plane, DAG Workflow Engine, Measured Resource Scheduler, Content-Addressed Artifact
              Registry, 10-Link Knowledge Traceability, Production Templates &amp; Recovery Controls.
            </p>
          </div>
          {osStatus && (
            <div className="rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-xs">
              <div>OS Health: <strong className="text-emerald-300">{osStatus.diagnostics.health}</strong></div>
              <div>Host CPU: <strong>{osStatus.diagnostics.scheduler.host.cpuCores} cores</strong> | Free RAM: <strong>{osStatus.diagnostics.scheduler.host.freeRamMb} MB</strong></div>
              <div>GPU: <strong>{String(osStatus.diagnostics.scheduler.host.gpuAvailable)}</strong> (CPU-only)</div>
            </div>
          )}
        </div>
      </header>

      <section className="rounded-xl border border-slate-700 bg-slate-900/90 p-5">
        <h2 className="mb-3 text-base font-semibold text-white">Create Isolated M6 Job</h2>
        <form onSubmit={handleSubmit} className="flex flex-wrap items-center gap-3">
          <input
            type="text"
            value={topic}
            onChange={(e) => setTopic(e.target.value)}
            className="min-w-[300px] flex-1 rounded-lg border border-slate-600 bg-slate-950 px-3 py-2 text-sm text-white"
            required
          />
          <select
            value={priority}
            onChange={(e) => setPriority(e.target.value as "low" | "normal" | "high" | "urgent")}
            className="rounded-lg border border-slate-600 bg-slate-950 px-3 py-2 text-xs text-white"
          >
            <option value="low">Low</option>
            <option value="normal">Normal</option>
            <option value="high">High</option>
            <option value="urgent">Urgent</option>
          </select>
          <label className="flex items-center gap-2 text-xs text-slate-300">
            <input type="checkbox" checked={runMediaRender} onChange={(e) => setRunMediaRender(e.target.checked)} />
            Render MP4 (CPU)
          </label>
          <button type="submit" disabled={busy} className="rounded-lg bg-cyan-500 px-4 py-2 text-sm font-semibold text-slate-950 disabled:opacity-50">
            {busy ? "Running…" : "Submit Job"}
          </button>
          <button type="button" onClick={handleRecoverySweep} className="rounded-lg border border-amber-500/60 px-3 py-2 text-xs text-amber-300">
            Run Recovery Sweep
          </button>
        </form>
        {notice && <p className="mt-2 text-xs text-emerald-300">{notice}</p>}
        {error && <p className="mt-2 text-xs text-rose-400">{error}</p>}
      </section>

      <div className="grid gap-6 lg:grid-cols-3">
        <section className="rounded-xl border border-slate-700 bg-slate-900/90 p-4">
          <h2 className="mb-3 text-base font-semibold text-cyan-200">Global Job Queue ({jobs.length})</h2>
          <div className="space-y-2">
            {jobs.map((j) => (
              <button
                key={j.jobId}
                onClick={() => void loadDetail(j.jobId)}
                className={`w-full rounded-lg border p-3 text-left text-xs ${
                  detail?.job.jobId === j.jobId ? "border-cyan-400 bg-cyan-950/40" : "border-slate-700 bg-slate-950/60"
                }`}
              >
                <div className="font-semibold text-white">{j.topic}</div>
                <div className="mt-1 flex justify-between text-slate-400">
                  <span>{j.jobId}</span>
                  <span className="font-mono">{j.status}</span>
                </div>
              </button>
            ))}
            {jobs.length === 0 && <p className="text-xs text-slate-400">No M6 jobs yet.</p>}
          </div>
        </section>

        <section className="space-y-4 lg:col-span-2">
          {detail ? (
            <>
              <div className="rounded-xl border border-slate-700 bg-slate-900/90 p-4 text-xs text-slate-300">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-base font-semibold text-cyan-200">Job Detail &amp; Controls — {detail.job.jobId}</h3>
                  <div className="flex gap-2">
                    <button onClick={() => void handleJobAction(detail.job.jobId, "pause")} className="rounded border border-slate-600 px-2 py-1">Pause</button>
                    <button onClick={() => void handleJobAction(detail.job.jobId, "resume")} className="rounded border border-slate-600 px-2 py-1">Resume</button>
                    <button onClick={() => void handleJobAction(detail.job.jobId, "retry")} className="rounded border border-slate-600 px-2 py-1">Retry</button>
                    <button onClick={() => void handleJobAction(detail.job.jobId, "cancel")} className="rounded border border-rose-500/60 px-2 py-1 text-rose-300">Cancel</button>
                  </div>
                </div>
                <div className="mt-2 grid gap-2 md:grid-cols-2">
                  <div>Status: <strong>{detail.job.status}</strong> | Priority: <strong>{detail.job.priority}</strong></div>
                  <div>Template: <strong>{detail.job.templateId ?? "—"}</strong> | QA: <strong>{detail.job.independentQaVerdict ?? "NOT_VERIFIED"}</strong></div>
                  <div>Queue wait: <strong>{detail.job.queueWaitMs} ms</strong> | Duration: <strong>{detail.job.executionDurationMs} ms</strong></div>
                  <div>Human Review: <strong className="text-amber-300">{detail.job.humanReviewStatus}</strong></div>
                </div>
              </div>

              <div className="rounded-xl border border-slate-700 bg-slate-900/90 p-4 text-xs text-slate-300">
                <h3 className="mb-2 text-base font-semibold text-cyan-200">Knowledge Traceability View (10-Link Lineage)</h3>
                {detail.traceability ? (
                  <div className="space-y-1">
                    <div>All Scenes Grounded: <strong>{String(detail.traceability.allScenesGrounded)}</strong> | Flagged Scenes: <strong>{detail.traceability.flaggedSceneCount}</strong></div>
                    <div className="font-mono text-[11px] text-cyan-300">{detail.traceability.chainStages.join(" → ")}</div>
                    <div className="mt-2 space-y-1">
                      {detail.traceability.scenes.map((s) => (
                        <div key={s.sceneId} className="rounded border border-slate-800 bg-slate-950 px-2 py-1">
                          <strong>{s.title}</strong> [{s.validationStatus}] · claims={s.claimIds.length} · sources={s.sourceIds.length}
                        </div>
                      ))}
                    </div>
                  </div>
                ) : <p className="text-slate-400">Traceability graph not available.</p>}
              </div>

              <div className="rounded-xl border border-slate-700 bg-slate-900/90 p-4 text-xs text-slate-300">
                <h3 className="mb-2 text-base font-semibold text-cyan-200">Artifact Browser ({detail.artifacts.length})</h3>
                <div className="space-y-1">
                  {detail.artifacts.map((a) => (
                    <div key={a.artifactId} className="flex justify-between rounded border border-slate-800 bg-slate-950 px-2 py-1">
                      <span>{a.logicalKey} (v{a.version}, {a.type})</span>
                      <span className="font-mono text-slate-400">{a.contentHash.slice(0, 12)}… · {a.validationStatus}</span>
                    </div>
                  ))}
                </div>
              </div>

              <div className="rounded-xl border border-slate-700 bg-slate-900/90 p-4 text-xs text-slate-300">
                <h3 className="mb-2 text-base font-semibold text-cyan-200">Final MP4 Artifact</h3>
                {detail.job.finalVideo ? (
                  <div className="space-y-2">
                    <div>
                      {detail.job.finalVideo.width}×{detail.job.finalVideo.height} @ {detail.job.finalVideo.fps}fps |{" "}
                      SHA256: <span className="font-mono">{detail.job.finalVideo.sha256.slice(0, 16)}…</span>
                    </div>
                    <video controls className="max-h-[420px] rounded-lg border border-slate-700 bg-black" src={`/api/m6/jobs/${encodeURIComponent(detail.job.jobId)}/video`} />
                  </div>
                ) : (
                  <p className="text-slate-400">No rendered MP4 for this job.</p>
                )}
              </div>
            </>
          ) : (
            <div className="rounded-xl border border-slate-700 bg-slate-900/90 p-6 text-sm text-slate-400">
              Select a job from the queue or submit a new M6 job above.
            </div>
          )}

          {osStatus && (
            <div className="grid gap-4 md:grid-cols-2">
              <div className="rounded-xl border border-slate-700 bg-slate-900/90 p-4 text-xs text-slate-300">
                <h3 className="mb-2 text-base font-semibold text-cyan-200">Workflow DAG ({osStatus.workflow.workflowId} v{osStatus.workflow.version})</h3>
                {osStatus.workflow.nodes.map((n) => (
                  <div key={n.nodeId} className="mb-1 border-b border-slate-800 pb-1">
                    <strong>{n.nodeId}</strong> ({n.executionMode}) ← deps: [{n.dependencies.join(", ") || "root"}]
                  </div>
                ))}
              </div>

              <div className="rounded-xl border border-slate-700 bg-slate-900/90 p-4 text-xs text-slate-300">
                <h3 className="mb-2 text-base font-semibold text-cyan-200">Production Templates ({osStatus.templates.length})</h3>
                {osStatus.templates.map((t) => (
                  <div key={t.templateId} className="mb-1 flex justify-between border-b border-slate-800 pb-1">
                    <span>{t.category} ({t.version})</span>
                    <span className="font-mono">{t.domainSupportStatus}</span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </section>
      </div>

      <M62WorkflowPanel />
      <M64ArtifactRegistryPanel />
      <M65KnowledgeTraceabilityPanel />
      <M66MultiJobPanel />
      <M67TemplateIntelligencePanel />
      <M68ObservabilityPanel />
    </main>
  );
}
