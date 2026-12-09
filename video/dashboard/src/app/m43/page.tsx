"use client";

import { useCallback, useEffect, useState } from "react";
import { parseFetchJson } from "@/lib/parseFetchJson";
import { uiCopy } from "@/lib/uiLocale";
import { useUiLang } from "@/lib/useUiLang";
import { Button, ErrorBanner, Panel } from "@/components/ui";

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

interface M43DomainCapability {
  domainId: string;
  label: string;
  capabilityStatus: string;
  liveVideoStatus: string;
  supportedConcepts: string[];
  limitations: string[];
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
] as const;

const PRESET_TOPICS = [
  { label: "Toán · Hàm bậc hai y = x² - 2x - 3", topic: "Quadratic function y = x^2 - 2x - 3" },
  { label: "Vật lý · Chuyển động ném xiên", topic: "Projectile motion" },
  { label: "Sinh học · Nhân đôi DNA", topic: "DNA replication" },
] as const;

function badgeClass(status: string | null | undefined): string {
  const s = String(status || "").toUpperCase();
  if (s === "COMPLETED" || s === "PASS" || s === "VERIFIED" || s === "IMPLEMENTED") {
    return "bg-emerald-950/70 text-emerald-200 border-emerald-700/70";
  }
  if (s === "RUNNING" || s === "READY") {
    return "bg-sky-950/70 text-sky-200 border-sky-700/70";
  }
  if (s === "FAILED" || s === "CONTRADICTED" || s === "UNSUPPORTED") {
    return "bg-rose-950/70 text-rose-200 border-rose-700/70";
  }
  if (s === "WARNING" || s === "PARTIAL" || s === "PARTIALLY_VERIFIED") {
    return "bg-amber-950/70 text-amber-200 border-amber-700/70";
  }
  return "bg-ku-surface2 text-ku-muted border-ku-border";
}

function fmtNum(v: number | null | undefined, digits = 1): string {
  return typeof v === "number" && Number.isFinite(v) ? v.toFixed(digits) : "—";
}

export default function M43ProductionPage() {
  const [lang] = useUiLang();
  const [jobs, setJobs] = useState<M43Job[]>([]);
  const [domains, setDomains] = useState<M43DomainCapability[]>([]);
  const [selectedId, setSelectedId] = useState<string>("");
  const [selectedJob, setSelectedJob] = useState<M43Job | null>(null);
  const [reports, setReports] = useState<M43Reports | null>(null);
  const [topic, setTopic] = useState("Quadratic function y = x^2 - 2x - 3");
  const [durationSec, setDurationSec] = useState(52);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    try {
      const params = new URLSearchParams(window.location.search);
      const qTopic = params.get("topic");
      const qJobId = params.get("jobId");
      if (qTopic?.trim()) setTopic(qTopic.trim());
      if (qJobId?.trim()) setSelectedId(qJobId.trim());
    } catch {
      /* ignore */
    }
  }, []);

  const loadDomains = useCallback(async () => {
    try {
      const res = await fetch("/api/m43/domains", { cache: "no-store" });
      const { ok, data } = await parseFetchJson<{ domains?: M43DomainCapability[] }>(res);
      if (ok && Array.isArray(data?.domains)) setDomains(data.domains);
    } catch {
      /* optional metadata */
    }
  }, []);

  const loadJobs = useCallback(async () => {
    try {
      const res = await fetch("/api/m43/jobs", { cache: "no-store" });
      const { ok, status, data } = await parseFetchJson<{ items?: M43Job[]; error?: string }>(res);
      if (!ok) {
        setJobs([]);
        setError(data?.error || `HTTP ${status}`);
        return;
      }
      const list = Array.isArray(data?.items) ? data.items : [];
      setJobs(list);
      setError(null);
      setSelectedId((prev) => prev || list[0]?.jobId || "");
    } catch (e) {
      setJobs([]);
      setError(e instanceof Error ? e.message : String(e));
    }
  }, []);

  const loadDetail = useCallback(async (id: string) => {
    if (!id) return;
    try {
      const [jRes, rRes] = await Promise.all([
        fetch(`/api/m43/jobs/${encodeURIComponent(id)}`, { cache: "no-store" }),
        fetch(`/api/m43/jobs/${encodeURIComponent(id)}/reports`, { cache: "no-store" }),
      ]);
      const jParsed = await parseFetchJson<M43Job & { error?: string }>(jRes);
      if (jParsed.ok) {
        setSelectedJob(jParsed.data);
      } else {
        setSelectedJob(null);
        setError(jParsed.data?.error || `HTTP ${jParsed.status}`);
      }
      const rParsed = await parseFetchJson<M43Reports>(rRes);
      setReports(rParsed.ok ? rParsed.data : null);
    } catch (e) {
      setSelectedJob(null);
      setReports(null);
      setError(e instanceof Error ? e.message : String(e));
    }
  }, []);

  useEffect(() => {
    void loadJobs();
    void loadDomains();
  }, [loadJobs, loadDomains]);

  useEffect(() => {
    if (selectedId) void loadDetail(selectedId);
  }, [selectedId, loadDetail]);

  const hasActiveJob =
    selectedJob?.status === "RUNNING" ||
    selectedJob?.status === "PENDING" ||
    jobs.some((j) => j.status === "RUNNING" || j.status === "PENDING");

  useEffect(() => {
    if (!hasActiveJob) return;
    const timer = setInterval(() => {
      void loadJobs();
      if (selectedId) void loadDetail(selectedId);
    }, 2500);
    return () => clearInterval(timer);
  }, [hasActiveJob, selectedId, loadJobs, loadDetail]);

  const createAndStart = async () => {
    if (!topic.trim()) return;
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const safeDur = Number.isFinite(durationSec) ? Math.min(120, Math.max(15, Math.round(durationSec))) : 52;
      const res = await fetch("/api/m43/jobs", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          topic: topic.trim(),
          language: lang === "en" ? "en" : "vi",
          orientation: "vertical_9x16",
          targetDurationSec: safeDur,
          startImmediately: true,
        }),
      });
      const { ok, status, data } = await parseFetchJson<M43Job & { error?: string }>(res);
      if (!ok) throw new Error(data?.error || `HTTP ${status}`);
      setSelectedId(data.jobId);
      setNotice(`Job ${data.jobId} (${data.status})`);
      await loadJobs();
      await loadDetail(data.jobId);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  const runAction = async (action: "start" | "cancel" | "resume") => {
    if (!selectedId) return;
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const res = await fetch(`/api/m43/jobs/${encodeURIComponent(selectedId)}/action`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action }),
      });
      const { ok, status, data } = await parseFetchJson<{ error?: string }>(res);
      if (!ok) throw new Error(data?.error || `HTTP ${status}`);
      setNotice(`Action "${action}" → ${selectedId}`);
      await loadJobs();
      await loadDetail(selectedId);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  const completedStages = selectedJob
    ? STAGE_ORDER.filter((s) => selectedJob.stages[s]?.status === "COMPLETED").length
    : 0;

  return (
    <div className="text-ku-text space-y-6 ku-fade-in">
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div className="space-y-1.5">
          <p className="text-[11px] uppercase tracking-[0.22em] text-ku-accentText">
            {uiCopy.m43(lang, "eyebrow")}
          </p>
          <h1 className="ku-display text-2xl sm:text-3xl">{uiCopy.m43(lang, "title")}</h1>
          <p className="text-sm text-ku-muted max-w-3xl">{uiCopy.m43(lang, "blurb")}</p>
        </div>
        <Button
          type="button"
          variant="secondary"
          onClick={() => {
            void loadJobs();
            if (selectedId) void loadDetail(selectedId);
          }}
        >
          {uiCopy.m43(lang, "refresh")}
        </Button>
      </header>

      {error ? <ErrorBanner message={error} /> : null}

      <Panel className="space-y-3">
        <h2 className="text-sm font-semibold text-ku-accentText">{uiCopy.m43(lang, "createTitle")}</h2>
        <div className="flex flex-wrap gap-2">
          <input
            type="text"
            value={topic}
            onChange={(e) => setTopic(e.target.value)}
            placeholder={uiCopy.m43(lang, "topicPlaceholder")}
            className="flex-1 min-w-[260px] rounded-lg bg-ku-bg border border-ku-border px-3 py-2 text-sm text-ku-text focus:outline-none focus:border-ku-accent"
          />
          <input
            type="number"
            min={15}
            max={120}
            value={durationSec}
            onChange={(e) => {
              const n = Number(e.target.value);
              setDurationSec(Number.isFinite(n) ? Math.min(120, Math.max(15, n)) : 52);
            }}
            className="w-24 rounded-lg bg-ku-bg border border-ku-border px-3 py-2 text-sm text-ku-text"
            title="Target duration (seconds)"
          />
          <Button type="button" disabled={busy || !topic.trim()} onClick={createAndStart}>
            {busy ? uiCopy.m43(lang, "busyBtn") : uiCopy.m43(lang, "createBtn")}
          </Button>
        </div>
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span className="text-ku-faint">{uiCopy.m43(lang, "presets")}:</span>
          {PRESET_TOPICS.map((p) => (
            <button
              key={p.topic}
              type="button"
              onClick={() => setTopic(p.topic)}
              className="rounded-md border border-ku-border px-2.5 py-1 text-ku-muted hover:border-ku-accent/50 hover:text-ku-accentText transition"
            >
              {p.label}
            </button>
          ))}
        </div>
        {notice ? <p className="text-xs text-ku-accentText">{notice}</p> : null}
      </Panel>

      {domains.length > 0 ? (
        <Panel className="space-y-2.5">
          <h2 className="text-sm font-semibold">{uiCopy.m43(lang, "domainsTitle")}</h2>
          <div className="flex flex-wrap gap-2">
            {domains.map((d) => (
              <div
                key={d.domainId}
                className="rounded-lg border border-ku-border bg-ku-bg/60 px-2.5 py-1.5 text-xs flex items-center gap-2"
                title={d.limitations.join(" | ")}
              >
                <span className="font-medium text-ku-text">{d.label}</span>
                <span className={`px-1.5 py-0.5 rounded border text-[10px] ${badgeClass(d.capabilityStatus)}`}>
                  {d.capabilityStatus}
                </span>
              </div>
            ))}
          </div>
        </Panel>
      ) : null}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <Panel className="space-y-3">
          <h2 className="text-sm font-semibold">{uiCopy.m43(lang, "jobsTitle", { n: jobs.length })}</h2>
          <div className="space-y-1.5 max-h-[640px] overflow-auto pr-1">
            {jobs.map((j) => (
              <button
                key={j.jobId}
                type="button"
                onClick={() => setSelectedId(j.jobId)}
                className={`w-full text-left p-2.5 rounded-lg border text-xs transition ${
                  selectedId === j.jobId
                    ? "bg-ku-surface2 border-ku-accent/60"
                    : "bg-ku-bg/60 border-ku-border hover:border-ku-accent/30"
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono truncate text-ku-muted">{j.jobId}</span>
                  <span className={`px-1.5 py-0.5 rounded border text-[10px] ${badgeClass(j.status)}`}>
                    {j.status}
                  </span>
                </div>
                <div className="text-ku-text font-medium mt-1 truncate">{j.originalTopic}</div>
                <div className="text-ku-faint mt-0.5">
                  {j.domainId || "—"} / {j.conceptId || "—"} · {Number.isFinite(j.targetDurationSec) ? `${j.targetDurationSec}s` : "—"}
                </div>
              </button>
            ))}
            {jobs.length === 0 ? <p className="text-xs text-ku-faint">{uiCopy.m43(lang, "emptyJobs")}</p> : null}
          </div>
        </Panel>

        <section className="lg:col-span-2 space-y-4">
          {selectedJob ? (
            <>
              <Panel className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 className="font-semibold text-lg text-ku-text">{selectedJob.originalTopic}</h2>
                    <p className="text-xs text-ku-faint font-mono">
                      {selectedJob.jobId} · {selectedJob.orientation} ·{" "}
                      {Number.isFinite(selectedJob.targetDurationSec) ? `${selectedJob.targetDurationSec}s` : "—"} ·
                      mode={selectedJob.executionModeLabel}
                    </p>
                  </div>
                  <div className="flex gap-2">
                    <Button type="button" variant="secondary" disabled={busy} onClick={() => runAction("start")}>
                      Start
                    </Button>
                    <Button type="button" variant="secondary" disabled={busy} onClick={() => runAction("resume")}>
                      Resume
                    </Button>
                    <Button type="button" variant="ghost" disabled={busy} onClick={() => runAction("cancel")}>
                      Cancel
                    </Button>
                  </div>
                </div>

                <div className="grid grid-cols-2 md:grid-cols-4 gap-2 text-xs">
                  <div className="bg-ku-bg/70 border border-ku-border rounded-lg p-2.5">
                    <div className="text-ku-faint">Domain / Concept</div>
                    <div className="font-semibold mt-0.5">
                      {selectedJob.domainId || "—"} / {selectedJob.conceptId || "—"}
                    </div>
                    <div className="text-ku-faint">{selectedJob.capabilityStatus || "PENDING"}</div>
                  </div>
                  <div className="bg-ku-bg/70 border border-ku-border rounded-lg p-2.5">
                    <div className="text-ku-faint">Stage Progress</div>
                    <div className="font-semibold mt-0.5">
                      {completedStages} / {STAGE_ORDER.length}
                    </div>
                    <div className="text-ku-faint">Status: {selectedJob.status}</div>
                  </div>
                  <div className="bg-ku-bg/70 border border-ku-border rounded-lg p-2.5">
                    <div className="text-ku-faint">Script / Storyboard</div>
                    <div className="font-semibold mt-0.5">
                      {selectedJob.stages.educational_script?.status || "PENDING"} /{" "}
                      {selectedJob.stages.storyboard?.status || "PENDING"}
                    </div>
                    <div className="text-ku-faint">
                      Timeline: {selectedJob.stages.timeline_synchronization?.status || "PENDING"}
                    </div>
                  </div>
                  <div className="bg-ku-bg/70 border border-ku-border rounded-lg p-2.5">
                    <div className="text-ku-faint">QC Status</div>
                    <div className="font-semibold mt-0.5">
                      Auto: {selectedJob.validationSummary.automatedQcVerdict || "PENDING"}
                    </div>
                    <div className="text-ku-faint">
                      Overall: {selectedJob.validationSummary.overallQcVerdict || "NOT_VERIFIED"}
                    </div>
                  </div>
                </div>
              </Panel>

              <Panel className="space-y-2.5">
                <h3 className="text-sm font-semibold">{uiCopy.m43(lang, "stagesTitle")}</h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 text-xs">
                  {STAGE_ORDER.map((id) => {
                    const st = selectedJob.stages[id];
                    return (
                      <div
                        key={id}
                        className="flex items-center justify-between bg-ku-bg/70 rounded-lg px-2.5 py-1.5 border border-ku-border"
                      >
                        <span className="font-mono text-ku-text">{id}</span>
                        <div className="flex items-center gap-2">
                          {typeof st?.durationMs === "number" && Number.isFinite(st.durationMs) ? (
                            <span className="text-ku-faint">{st.durationMs}ms</span>
                          ) : null}
                          <span className={`px-1.5 py-0.5 rounded border text-[10px] ${badgeClass(st?.status)}`}>
                            {st?.status || "PENDING"}
                          </span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </Panel>

              {reports?.traceability ? (
                <Panel className="space-y-2 text-xs">
                  <h3 className="text-sm font-semibold">{uiCopy.m43(lang, "traceTitle")}</h3>
                  <p className="text-ku-faint">
                    Sources: {reports.traceability.sources?.length ?? 0} · Claims:{" "}
                    {reports.traceability.claims?.length ?? 0} · Traced links:{" "}
                    {reports.traceability.links?.length ?? 0}
                  </p>
                  <div className="space-y-1.5">
                    {(reports.traceability.claims || []).map((c) => (
                      <div key={c.claimId} className="bg-ku-bg/70 p-2 rounded-lg border border-ku-border">
                        <span
                          className={`inline-block px-1.5 py-0.5 mr-2 rounded border text-[10px] ${badgeClass(c.verificationStatus)}`}
                        >
                          {c.verificationStatus}
                        </span>
                        <span className="text-ku-text">{c.claimText}</span>
                      </div>
                    ))}
                  </div>
                </Panel>
              ) : null}

              {selectedJob.finalVideo ? (
                <Panel className="space-y-3 text-xs">
                  <h3 className="text-sm font-semibold">{uiCopy.m43(lang, "videoTitle")}</h3>
                  <video
                    controls
                    className="max-h-[460px] rounded-lg border border-ku-border bg-black"
                    src={`/api/m43/jobs/${encodeURIComponent(selectedJob.jobId)}/video`}
                  />
                  <div className="font-mono text-ku-faint space-y-0.5 break-all">
                    <div>Path: {selectedJob.finalVideo.mp4Path}</div>
                    <div>SHA256: {selectedJob.finalVideo.sha256}</div>
                    <div>
                      {selectedJob.finalVideo.width}×{selectedJob.finalVideo.height} · {selectedJob.finalVideo.fps}fps ·{" "}
                      {fmtNum(selectedJob.finalVideo.durationSec, 2)}s · {selectedJob.finalVideo.videoCodec}/
                      {selectedJob.finalVideo.audioCodec || "none"} ·{" "}
                      {typeof selectedJob.finalVideo.bitrateKbps === "number" &&
                      Number.isFinite(selectedJob.finalVideo.bitrateKbps)
                        ? `${selectedJob.finalVideo.bitrateKbps} kbps`
                        : "—"}{" "}
                      · {fmtNum(selectedJob.finalVideo.sizeBytes / 1024, 1)} KB
                    </div>
                  </div>
                </Panel>
              ) : null}

              {selectedJob.artifacts?.length > 0 ? (
                <Panel className="space-y-2 text-xs">
                  <h3 className="text-sm font-semibold">
                    {uiCopy.m43(lang, "artifactsTitle", { n: selectedJob.artifacts.length })}
                  </h3>
                  <div className="max-h-56 overflow-auto space-y-1 font-mono text-[11px]">
                    {selectedJob.artifacts.map((a) => (
                      <div
                        key={a.artifactId}
                        className="flex flex-wrap items-center justify-between gap-2 bg-ku-bg/60 px-2.5 py-1.5 rounded border border-ku-border"
                      >
                        <span className="text-ku-text">
                          {a.type} <span className="text-ku-faint">v{a.version}</span>
                        </span>
                        <span className="text-ku-faint">
                          sha256:{a.sha256.slice(0, 12)}… · {fmtNum(a.sizeBytes / 1024, 1)} KB
                        </span>
                      </div>
                    ))}
                  </div>
                </Panel>
              ) : null}

              <Panel className="space-y-1.5 text-xs">
                <h3 className="text-sm font-semibold">{uiCopy.m43(lang, "warningsTitle")}</h3>
                {selectedJob.error ? <p className="text-rose-300">ERROR: {selectedJob.error}</p> : null}
                {(selectedJob.validationSummary.warnings || []).map((w, i) => (
                  <p key={`w-${i}`} className="text-amber-300">
                    WARN: {w}
                  </p>
                ))}
                {(reports?.qcReport?.notVerifiedItems || []).map((n, i) => (
                  <p key={`nv-${i}`} className="text-ku-faint">
                    NOT_VERIFIED: {n}
                  </p>
                ))}
                {(selectedJob.validationSummary.limitations || []).map((l, i) => (
                  <p key={`lim-${i}`} className="text-ku-faint">
                    LIMITATION: {l}
                  </p>
                ))}
              </Panel>
            </>
          ) : (
            <Panel className="text-sm text-ku-muted">{uiCopy.m43(lang, "selectPrompt")}</Panel>
          )}
        </section>
      </div>
    </div>
  );
}
