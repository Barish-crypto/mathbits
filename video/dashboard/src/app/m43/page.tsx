"use client";

import { useEffect, useState } from "react";
import { parseFetchJson } from "@/lib/parseFetchJson";

interface M43Stage {
  stageId: string;
  status: string;
  durationMs: number | null;
  attempts: number;
  artifactIds: string[];
  error: string | null;
}

interface M43Artifact {
  artifactId: string;
  type: string;
  version: number;
  filePath: string;
  sha256: string;
  sizeBytes: number;
  producedByStage: string;
}

interface M43Job {
  jobId: string;
  status: string;
  originalTopic: string;
  normalizedTopic: string;
  language: string;
  orientation: string;
  targetDurationSec: number;
  domainId: string | null;
  conceptId: string | null;
  capabilityStatus: string | null;
  executionModeLabel: string;
  stages: Record<string, M43Stage>;
  artifacts: M43Artifact[];
  evidenceRefs: string[];
  validationSummary: {
    scientificOk: boolean | null;
    timelineOk: boolean | null;
    automatedQcVerdict: string | null;
    overallQcVerdict: string | null;
    warnings: string[];
    limitations: string[];
  };
  finalVideo: {
    mp4Path: string;
    sha256: string;
    sizeBytes: number;
    width: number;
    height: number;
    fps: number;
    durationSec: number;
    videoCodec: string;
    audioCodec: string | null;
    audioSampleRate: number | null;
    bitrateKbps: number | null;
  } | null;
  error: string | null;
  createdAt: string;
  completedAt: string | null;
}

interface M43Reports {
  qcReport: {
    automatedVerdict?: string;
    overallVerdict?: string;
    checks?: Array<{ id: string; category: string; status: string; detail: string; automated: boolean }>;
    warnings?: string[];
    failures?: string[];
    notVerifiedItems?: string[];
  } | null;
  traceability: {
    sources?: Array<{ sourceId: string; title: string; consulted: boolean }>;
    claims?: Array<{ claimId: string; claimText: string; verificationStatus: string }>;
    links?: Array<{ claimId: string; storyboardSceneId: string | null; timelineWindowSec: [number, number] | null }>;
  } | null;
}

const STAGE_ORDER = [
  "topic_understanding",
  "domain_detection",
  "research_plan",
  "source_collection",
  "knowledge_validation",
  "video_concept",
  "educational_script",
  "storyboard",
  "domain_visualization",
  "animation_simulation",
  "narration_audio",
  "subtitle_generation",
  "timeline_synchronization",
  "video_rendering",
  "automated_qc",
  "final_video_package",
];

function badgeClass(status: string | null | undefined): string {
  const s = String(status || "").toUpperCase();
  if (s === "COMPLETED" || s === "PASS" || s === "VERIFIED") return "bg-emerald-900/60 text-emerald-200 border-emerald-700";
  if (s === "RUNNING" || s === "READY") return "bg-sky-900/60 text-sky-200 border-sky-700";
  if (s === "FAILED" || s === "CONTRADICTED") return "bg-rose-900/60 text-rose-200 border-rose-700";
  if (s === "WARNING" || s === "PARTIAL" || s === "PARTIALLY_VERIFIED") return "bg-amber-900/60 text-amber-200 border-amber-700";
  return "bg-gray-800 text-gray-300 border-gray-600";
}

export default function M43ProductionPage() {
  const [jobs, setJobs] = useState<M43Job[]>([]);
  const [selectedId, setSelectedId] = useState<string>("");
  const [selectedJob, setSelectedJob] = useState<M43Job | null>(null);
  const [reports, setReports] = useState<M43Reports | null>(null);
  const [topic, setTopic] = useState("Quadratic function y = x^2 - 2x - 3");
  const [durationSec, setDurationSec] = useState(50);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");

  const loadJobs = async () => {
    try {
      const res = await fetch("/api/m43/jobs", { cache: "no-store" });
      const { ok, data } = await parseFetchJson<{ items?: M43Job[]; error?: string }>(res);
      if (!ok) {
        setMsg(data?.error || "Failed to load M4.3 jobs");
        return;
      }
      const list = Array.isArray(data?.items) ? data.items : [];
      setJobs(list);
      if (!selectedId && list.length > 0) {
        setSelectedId(list[0]!.jobId);
      }
    } catch (e) {
      setMsg(e instanceof Error ? e.message : String(e));
    }
  };

  const loadDetail = async (id: string) => {
    if (!id) return;
    try {
      const [jRes, rRes] = await Promise.all([
        fetch(`/api/m43/jobs/${encodeURIComponent(id)}`, { cache: "no-store" }),
        fetch(`/api/m43/jobs/${encodeURIComponent(id)}/reports`, { cache: "no-store" }),
      ]);
      const jParsed = await parseFetchJson<M43Job>(jRes);
      if (jParsed.ok) setSelectedJob(jParsed.data);
      const rParsed = await parseFetchJson<M43Reports>(rRes);
      if (rParsed.ok) setReports(rParsed.data);
    } catch (e) {
      setMsg(e instanceof Error ? e.message : String(e));
    }
  };

  useEffect(() => {
    void loadJobs();
  }, []);

  useEffect(() => {
    if (selectedId) void loadDetail(selectedId);
  }, [selectedId]);

  const createAndStart = async () => {
    if (!topic.trim()) return;
    setBusy(true);
    setMsg("");
    try {
      const res = await fetch("/api/m43/jobs", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          topic: topic.trim(),
          language: "vi",
          orientation: "vertical_9x16",
          targetDurationSec: durationSec,
          startImmediately: true,
        }),
      });
      const { ok, data } = await parseFetchJson<M43Job & { error?: string }>(res);
      if (!ok) throw new Error(data?.error || "Create failed");
      setSelectedId(data.jobId);
      setMsg(`Created & started ${data.jobId}`);
      await loadJobs();
      await loadDetail(data.jobId);
    } catch (e) {
      setMsg(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  const runAction = async (action: "start" | "cancel" | "resume") => {
    if (!selectedId) return;
    setBusy(true);
    setMsg("");
    try {
      const res = await fetch(`/api/m43/jobs/${encodeURIComponent(selectedId)}/action`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action }),
      });
      const { ok, data } = await parseFetchJson<{ error?: string }>(res);
      if (!ok) throw new Error(data?.error || `${action} failed`);
      setMsg(`Action ${action} dispatched for ${selectedId}`);
      await loadJobs();
      await loadDetail(selectedId);
    } catch (e) {
      setMsg(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  const completedStages = selectedJob
    ? STAGE_ORDER.filter((s) => selectedJob.stages[s]?.status === "COMPLETED").length
    : 0;

  return (
    <main className="max-w-7xl mx-auto p-6 space-y-6 text-gray-100">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">M4.3 Universal Topic-to-Video Orchestrator</h1>
          <p className="text-xs text-gray-400">
            Evidence-traced educational video jobs (M3 Knowledge + M4.2 Domains + M4.1.1 QC). Real stage counts only — no fake progress %.
          </p>
        </div>
        <button
          type="button"
          className="px-3 py-1.5 rounded bg-gray-700 hover:bg-gray-600 text-xs"
          onClick={() => {
            void loadJobs();
            if (selectedId) void loadDetail(selectedId);
          }}
        >
          Refresh
        </button>
      </header>

      <section className="bg-gray-800 border border-gray-700 rounded-lg p-4 space-y-3">
        <h2 className="text-sm font-semibold text-teal-200">Create Production Job</h2>
        <div className="flex flex-wrap gap-2">
          <input
            type="text"
            value={topic}
            onChange={(e) => setTopic(e.target.value)}
            placeholder="Topic (e.g. Quadratic function y = x^2 - 2x - 3, Projectile motion, DNA replication)"
            className="flex-1 min-w-[260px] rounded bg-gray-900 border border-gray-700 px-3 py-2 text-sm"
          />
          <input
            type="number"
            min={15}
            max={120}
            value={durationSec}
            onChange={(e) => setDurationSec(Number(e.target.value) || 50)}
            className="w-24 rounded bg-gray-900 border border-gray-700 px-3 py-2 text-sm"
            title="Target duration (seconds)"
          />
          <button
            type="button"
            disabled={busy}
            onClick={createAndStart}
            className="px-4 py-2 rounded bg-teal-600 hover:bg-teal-500 disabled:opacity-50 text-sm font-medium"
          >
            Create &amp; Start
          </button>
        </div>
        {msg && <p className="text-xs text-cyan-300">{msg}</p>}
      </section>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <aside className="bg-gray-800 border border-gray-700 rounded-lg p-4 space-y-2">
          <h2 className="text-sm font-semibold">Jobs ({jobs.length})</h2>
          <div className="space-y-1.5 max-h-[600px] overflow-auto">
            {jobs.map((j) => (
              <button
                key={j.jobId}
                type="button"
                onClick={() => setSelectedId(j.jobId)}
                className={`w-full text-left p-2.5 rounded border text-xs ${
                  selectedId === j.jobId
                    ? "bg-teal-950/50 border-teal-500"
                    : "bg-gray-900/60 border-gray-700 hover:border-gray-500"
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono truncate">{j.jobId}</span>
                  <span className={`px-1.5 py-0.5 rounded border text-[10px] ${badgeClass(j.status)}`}>
                    {j.status}
                  </span>
                </div>
                <div className="text-gray-300 mt-1 truncate">{j.originalTopic}</div>
                <div className="text-gray-500 mt-0.5">
                  {j.domainId || "—"} / {j.conceptId || "—"} · {j.targetDurationSec}s
                </div>
              </button>
            ))}
            {jobs.length === 0 && <p className="text-xs text-gray-500">No M4.3 jobs yet.</p>}
          </div>
        </aside>

        <section className="lg:col-span-2 space-y-4">
          {selectedJob ? (
            <>
              <div className="bg-gray-800 border border-gray-700 rounded-lg p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 className="font-bold text-lg">{selectedJob.originalTopic}</h2>
                    <p className="text-xs text-gray-400 font-mono">
                      {selectedJob.jobId} · {selectedJob.orientation} · {selectedJob.targetDurationSec}s · mode={selectedJob.executionModeLabel}
                    </p>
                  </div>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => runAction("start")}
                      className="px-3 py-1 rounded bg-sky-700 hover:bg-sky-600 text-xs"
                    >
                      Start
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => runAction("resume")}
                      className="px-3 py-1 rounded bg-emerald-700 hover:bg-emerald-600 text-xs"
                    >
                      Resume
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => runAction("cancel")}
                      className="px-3 py-1 rounded bg-rose-700 hover:bg-rose-600 text-xs"
                    >
                      Cancel
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-2 md:grid-cols-4 gap-2 text-xs">
                  <div className="bg-gray-900 rounded p-2.5">
                    <div className="text-gray-400">Domain / Concept</div>
                    <div className="font-semibold mt-0.5">
                      {selectedJob.domainId || "—"} / {selectedJob.conceptId || "—"}
                    </div>
                    <div className="text-gray-500">{selectedJob.capabilityStatus || "PENDING"}</div>
                  </div>
                  <div className="bg-gray-900 rounded p-2.5">
                    <div className="text-gray-400">Render / Stage Progress</div>
                    <div className="font-semibold mt-0.5">
                      {completedStages} / {STAGE_ORDER.length} stages completed
                    </div>
                    <div className="text-gray-500">Status: {selectedJob.status}</div>
                  </div>
                  <div className="bg-gray-900 rounded p-2.5">
                    <div className="text-gray-400">Script / Storyboard</div>
                    <div className="font-semibold mt-0.5">
                      {selectedJob.stages.educational_script?.status || "PENDING"} /{" "}
                      {selectedJob.stages.storyboard?.status || "PENDING"}
                    </div>
                    <div className="text-gray-500">Timeline: {selectedJob.stages.timeline_synchronization?.status || "PENDING"}</div>
                  </div>
                  <div className="bg-gray-900 rounded p-2.5">
                    <div className="text-gray-400">QC Status</div>
                    <div className="font-semibold mt-0.5">
                      Auto: {selectedJob.validationSummary.automatedQcVerdict || "PENDING"}
                    </div>
                    <div className="text-gray-500">
                      Overall: {selectedJob.validationSummary.overallQcVerdict || "NOT_VERIFIED"}
                    </div>
                  </div>
                </div>
              </div>

              <div className="bg-gray-800 border border-gray-700 rounded-lg p-4 space-y-2">
                <h3 className="text-sm font-semibold">Pipeline Stages ({STAGE_ORDER.length})</h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 text-xs">
                  {STAGE_ORDER.map((id) => {
                    const st = selectedJob.stages[id];
                    return (
                      <div key={id} className="flex items-center justify-between bg-gray-900/70 rounded px-2.5 py-1.5 border border-gray-700/70">
                        <span className="font-mono">{id}</span>
                        <div className="flex items-center gap-2">
                          {st?.durationMs != null && <span className="text-gray-500">{st.durationMs}ms</span>}
                          <span className={`px-1.5 py-0.5 rounded border text-[10px] ${badgeClass(st?.status)}`}>
                            {st?.status || "PENDING"}
                          </span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {reports?.traceability && (
                <div className="bg-gray-800 border border-gray-700 rounded-lg p-4 space-y-2 text-xs">
                  <h3 className="text-sm font-semibold">Research &amp; Evidence Traceability</h3>
                  <p className="text-gray-400">
                    Sources: {reports.traceability.sources?.length ?? 0} · Claims: {reports.traceability.claims?.length ?? 0} · Traced links: {reports.traceability.links?.length ?? 0}
                  </p>
                  <div className="space-y-1">
                    {(reports.traceability.claims || []).map((c) => (
                      <div key={c.claimId} className="bg-gray-900/70 p-2 rounded border border-gray-700">
                        <span className={`inline-block px-1.5 py-0.5 mr-2 rounded border text-[10px] ${badgeClass(c.verificationStatus)}`}>
                          {c.verificationStatus}
                        </span>
                        <span>{c.claimText}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {selectedJob.finalVideo && (
                <div className="bg-gray-800 border border-gray-700 rounded-lg p-4 space-y-3 text-xs">
                  <h3 className="text-sm font-semibold">Final Video Artifact</h3>
                  <video
                    controls
                    className="max-h-[420px] rounded border border-gray-700 bg-black"
                    src={`/api/m43/jobs/${encodeURIComponent(selectedJob.jobId)}/video`}
                  />
                  <div className="font-mono text-gray-400 space-y-0.5 break-all">
                    <div>Path: {selectedJob.finalVideo.mp4Path}</div>
                    <div>SHA256: {selectedJob.finalVideo.sha256}</div>
                    <div>
                      {selectedJob.finalVideo.width}x{selectedJob.finalVideo.height} · {selectedJob.finalVideo.fps}fps ·{" "}
                      {selectedJob.finalVideo.durationSec.toFixed(2)}s · {selectedJob.finalVideo.videoCodec}/
                      {selectedJob.finalVideo.audioCodec || "none"} · {selectedJob.finalVideo.bitrateKbps ?? "—"} kbps ·{" "}
                      {(selectedJob.finalVideo.sizeBytes / 1024).toFixed(1)} KB
                    </div>
                  </div>
                </div>
              )}

              <div className="bg-gray-800 border border-gray-700 rounded-lg p-4 space-y-2 text-xs">
                <h3 className="text-sm font-semibold">Warnings, NOT_VERIFIED &amp; Limitations</h3>
                {selectedJob.error && <p className="text-rose-300">Error: {selectedJob.error}</p>}
                {(selectedJob.validationSummary.warnings || []).map((w, i) => (
                  <p key={`w-${i}`} className="text-amber-300">WARN: {w}</p>
                ))}
                {(reports?.qcReport?.notVerifiedItems || []).map((n, i) => (
                  <p key={`nv-${i}`} className="text-gray-400">NOT_VERIFIED: {n}</p>
                ))}
                {(selectedJob.validationSummary.limitations || []).map((l, i) => (
                  <p key={`lim-${i}`} className="text-gray-400">LIMITATION: {l}</p>
                ))}
              </div>
            </>
          ) : (
            <div className="bg-gray-800 border border-gray-700 rounded-lg p-6 text-sm text-gray-400">
              Select a job on the left or create a new M4.3 job above.
            </div>
          )}
        </section>
      </div>
    </main>
  );
}
