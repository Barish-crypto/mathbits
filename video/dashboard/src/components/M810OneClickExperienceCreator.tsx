"use client";

import React, { useEffect, useState } from "react";

interface StageResult {
  stageId: string;
  label: string;
  status: string;
  durationMs: number;
  cacheHit: boolean;
  summary: string;
  warnings: string[];
}

interface RoutingStep {
  stepId: string;
  concept: string;
  selectedSkillId: string;
  skillFileExists: boolean;
  selectedEngine: string;
  parallelGroup: number;
  rationale: string;
}

interface CreationJob {
  jobId: string;
  status: string;
  completedStageCount: number;
  totalStageCount: number;
  stages: StageResult[];
  semanticTruth?: {
    normalizedTopic: string;
    domain: string;
    subdomain: string;
    recommendedMode: string;
    coreConcepts: string[];
    excludedConcepts: string[];
  };
  routingPlan: RoutingStep[];
  experience?: {
    experienceId: string;
    topic: string;
    scenes: Array<{
      sceneId: string;
      title: string;
      durationSec: number;
      conceptsCovered: string[];
      narrationSegments: Array<{ text: string }>;
    }>;
  };
  qualityReport?: {
    reportId: string;
    overallStatus: string;
    weightedScore: number;
    overallEvidenceCoverage: number;
    releaseGate: { decision: string; reason: string };
  };
  repairAppliedCount: number;
  versionId?: string;
  exportJobs: Array<{
    jobId: string;
    formatId: string;
    status: string;
    validation?: { valid: boolean };
    artifacts: Array<{ artifactId: string; fileName: string; sizeBytes: number }>;
  }>;
  availableExportFormats: Array<{
    formatId: string;
    displayName: string;
    supportLevel: string;
    interactiveControlsPreserved: boolean;
    ready: boolean;
  }>;
  warnings: string[];
  error?: { code: string; message: string };
  performance: { totalDurationMs: number; cacheHits: number; memoryRssMb: number; providerPolicy: string };
}

const SAMPLE_TOPICS = [
  "Bitcoin Proof of Work",
  "Thuật toán Bitcoin",
  "Neural Network Forward Propagation",
  "Genetic Algorithm",
  "A* Pathfinding",
  "DNA Replication",
  "Projectile Motion",
];

export function M810OneClickExperienceCreator() {
  const [topic, setTopic] = useState("Bitcoin Proof of Work");
  const [showAdvanced, setShowAdvanced] = useState(false);
  const [language, setLanguage] = useState("");
  const [audienceLevel, setAudienceLevel] = useState<"beginner" | "intermediate" | "advanced">("intermediate");
  const [experienceType, setExperienceType] = useState("auto");
  const [outputFormat, setOutputFormat] = useState("none");
  const [depth, setDepth] = useState<"concise" | "standard" | "deep">("standard");
  const [busy, setBusy] = useState(false);
  const [exportingFmt, setExportingFmt] = useState<string | null>(null);
  const [job, setJob] = useState<CreationJob | null>(null);
  const [selectedSceneId, setSelectedSceneId] = useState<string | null>(null);
  const [editTitle, setEditTitle] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [skillCount, setSkillCount] = useState<number>(17);

  useEffect(() => {
    fetch("/api/v1/universal-creator/skills")
      .then((r) => r.json())
      .then((j) => {
        if (typeof j?.data?.total === "number") setSkillCount(j.data.total);
      })
      .catch(() => {});
  }, []);

  const handleOneClickCreate = async () => {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/v1/universal-creator/create", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          topic,
          language: language || undefined,
          audienceLevel,
          experienceType,
          outputFormat,
          depth,
        }),
      });
      const json = await res.json();
      if (json?.data) {
        setJob(json.data);
        const firstScene = json.data.experience?.scenes?.[0];
        if (firstScene) {
          setSelectedSceneId(firstScene.sceneId);
          setEditTitle(firstScene.title);
        }
      } else {
        setError(json?.error?.message || "Creation failed.");
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  const handleSaveSceneEdit = async () => {
    if (!job || !selectedSceneId || !editTitle.trim()) return;
    setError(null);
    const res = await fetch(`/api/v1/universal-creator/jobs/${job.jobId}/edit`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ sceneId: selectedSceneId, title: editTitle.trim() }),
    });
    const json = await res.json();
    if (json?.data) setJob(json.data);
    else setError(json?.error?.message || "Edit failed.");
  };

  const handleExport = async (formatId: string) => {
    if (!job) return;
    setExportingFmt(formatId);
    setError(null);
    try {
      const res = await fetch(`/api/v1/universal-creator/jobs/${job.jobId}/export`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ formatId }),
      });
      const json = await res.json();
      if (json?.data) {
        setJob((prev) => (prev ? { ...prev, exportJobs: [...prev.exportJobs, json.data] } : prev));
      } else {
        setError(json?.error?.message || "Export failed.");
      }
    } finally {
      setExportingFmt(null);
    }
  };

  const activeScene = job?.experience?.scenes.find((s) => s.sceneId === selectedSceneId) ?? job?.experience?.scenes[0];

  return (
    <section className="rounded-2xl border border-indigo-500/40 bg-slate-950/90 p-5 text-slate-100 shadow-xl">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-3">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="rounded bg-indigo-500/20 px-2 py-0.5 text-xs font-semibold text-indigo-300">
              M8.10 One-Click Universal Experience Creator
            </span>
            <span className="rounded border border-indigo-900/60 bg-indigo-950/50 px-2 py-0.5 text-[11px] font-medium text-indigo-200">
              Audio: Music Only · No Voice
            </span>
          </div>
          <h2 className="mt-1 text-xl font-bold text-white">
            Enter Any Topic → Complete Validated Interactive Experience
          </h2>
          <p className="text-xs text-slate-400">
            Automatically orchestrates M7.9/M7.10 Semantics → {skillCount} Canonical Skills → M8.1–M8.7 Engines → M8.8 Quality Gate &amp; Repair → M8.9 Exports.
          </p>
        </div>
      </div>

      {/* Primary One-Click Bar */}
      <div className="mt-4 flex flex-wrap gap-2">
        <input
          aria-label="Experience Topic"
          value={topic}
          onChange={(e) => setTopic(e.target.value)}
          placeholder="e.g., Bitcoin Proof of Work, Neural Network Forward Propagation, DNA Replication..."
          className="min-w-[260px] flex-1 rounded-xl border border-slate-700 bg-slate-900 px-4 py-2.5 text-sm text-white focus:border-indigo-400 focus:outline-none"
        />
        <button
          type="button"
          disabled={busy || !topic.trim()}
          onClick={handleOneClickCreate}
          className="rounded-xl bg-indigo-500 px-6 py-2.5 text-sm font-bold text-white hover:bg-indigo-400 disabled:opacity-50"
        >
          {busy ? "Orchestrating 11 Stages..." : "Create"}
        </button>
        <button
          type="button"
          onClick={() => setShowAdvanced((v) => !v)}
          className="rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-xs text-slate-300 hover:bg-slate-800"
        >
          {showAdvanced ? "Hide Advanced" : "Advanced Options"}
        </button>
      </div>

      <div className="mt-2 flex flex-wrap gap-1.5">
        {SAMPLE_TOPICS.map((t) => (
          <button
            key={t}
            type="button"
            onClick={() => setTopic(t)}
            className="rounded-full border border-slate-800 bg-slate-900/70 px-2.5 py-1 text-[11px] text-slate-300 hover:border-indigo-500/60"
          >
            {t}
          </button>
        ))}
      </div>

      {showAdvanced && (
        <div className="mt-3 grid gap-3 rounded-xl border border-slate-800 bg-slate-900/60 p-3 text-xs sm:grid-cols-5">
          <label>
            Language
            <input
              value={language}
              onChange={(e) => setLanguage(e.target.value)}
              placeholder="auto (en / vi)"
              className="mt-1 w-full rounded border border-slate-700 bg-slate-950 px-2 py-1 text-white"
            />
          </label>
          <label>
            Audience Level
            <select
              value={audienceLevel}
              onChange={(e) => setAudienceLevel(e.target.value as any)}
              className="mt-1 w-full rounded border border-slate-700 bg-slate-950 px-2 py-1 text-white"
            >
              <option value="beginner">Beginner</option>
              <option value="intermediate">Intermediate</option>
              <option value="advanced">Advanced</option>
            </select>
          </label>
          <label>
            Experience Type
            <select
              value={experienceType}
              onChange={(e) => setExperienceType(e.target.value)}
              className="mt-1 w-full rounded border border-slate-700 bg-slate-950 px-2 py-1 text-white"
            >
              <option value="auto">Auto</option>
              <option value="interactive_lab">Interactive Lab</option>
              <option value="visual_explainer">Visual Explainer</option>
              <option value="guided_simulation">Guided Simulation</option>
            </select>
          </label>
          <label>
            Depth
            <select
              value={depth}
              onChange={(e) => setDepth(e.target.value as any)}
              className="mt-1 w-full rounded border border-slate-700 bg-slate-950 px-2 py-1 text-white"
            >
              <option value="concise">Concise</option>
              <option value="standard">Standard</option>
              <option value="deep">Deep</option>
            </select>
          </label>
          <label>
            Immediate Export
            <select
              value={outputFormat}
              onChange={(e) => setOutputFormat(e.target.value)}
              className="mt-1 w-full rounded border border-slate-700 bg-slate-950 px-2 py-1 text-white"
            >
              <option value="none">Preview First (Recommended)</option>
              <option value="standalone_offline">Standalone Offline (.zip)</option>
              <option value="interactive_web">Interactive Web (.zip)</option>
              <option value="video_mp4">Video (.mp4)</option>
              <option value="presentation_pptx">Presentation (.pptx)</option>
              <option value="document_pdf">Scientific Report (.pdf)</option>
            </select>
          </label>
        </div>
      )}

      {error && <p className="mt-3 rounded-lg bg-rose-950/60 p-2.5 text-xs text-rose-300">{error}</p>}

      {job && (
        <div className="mt-5 space-y-4">
          {/* Real Stage-Based Progress */}
          <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-xs font-bold uppercase tracking-wider text-indigo-300">
                Stage Progress: {job.completedStageCount} / {job.totalStageCount} Stages Completed
              </h3>
              <span
                className={`rounded px-2 py-0.5 text-xs font-bold ${
                  job.status === "COMPLETED"
                    ? "bg-emerald-500/20 text-emerald-300"
                    : job.status === "BLOCKED"
                      ? "bg-amber-500/20 text-amber-300"
                      : "bg-rose-500/20 text-rose-300"
                }`}
              >
                {job.status} · {job.performance.totalDurationMs} ms · Cache hits: {job.performance.cacheHits}
              </span>
            </div>
            <div className="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
              {job.stages.map((st) => (
                <div key={st.stageId} className="rounded-lg border border-slate-800 bg-slate-950/80 p-2 text-[11px]">
                  <div className="flex items-center justify-between gap-1">
                    <span className="font-semibold text-slate-200">{st.label}</span>
                    <span className="font-mono text-[10px] text-emerald-300">{st.status}</span>
                  </div>
                  <p className="mt-1 text-slate-400">{st.summary}</p>
                </div>
              ))}
            </div>
          </div>

          {/* Unified Workspace: Semantic Truth, Routing, Editor & Exports */}
          <div className="grid gap-4 lg:grid-cols-3">
            <div className="space-y-2 rounded-xl border border-slate-800 bg-slate-900/60 p-4 text-xs">
              <h3 className="font-bold text-indigo-300">Semantic Truth &amp; Skill Routing</h3>
              {job.semanticTruth && (
                <>
                  <p>
                    Domain: <strong>{job.semanticTruth.domain}</strong> / {job.semanticTruth.subdomain} ({job.semanticTruth.recommendedMode})
                  </p>
                  <p className="text-slate-300">Core: {job.semanticTruth.coreConcepts.join(", ")}</p>
                  {job.semanticTruth.excludedConcepts.length > 0 && (
                    <p className="text-rose-300">Excluded: {job.semanticTruth.excludedConcepts.join(", ")}</p>
                  )}
                </>
              )}
              <p className="pt-1 font-semibold text-slate-200">Routed Skills ({job.routingPlan.length}):</p>
              <ul className="max-h-36 space-y-1 overflow-auto text-[11px] text-slate-400">
                {job.routingPlan.map((r) => (
                  <li key={r.stepId}>
                    <span className="text-cyan-300">{r.selectedSkillId}</span> → {r.selectedEngine}
                  </li>
                ))}
              </ul>
            </div>

            <div className="space-y-2 rounded-xl border border-slate-800 bg-slate-900/60 p-4 text-xs">
              <h3 className="font-bold text-indigo-300">Unified Scene Preview &amp; Editor</h3>
              {job.experience && (
                <>
                  <div className="flex flex-wrap gap-1">
                    {job.experience.scenes.map((sc, i) => (
                      <button
                        key={sc.sceneId}
                        type="button"
                        onClick={() => {
                          setSelectedSceneId(sc.sceneId);
                          setEditTitle(sc.title);
                        }}
                        className={`rounded px-2 py-1 text-[11px] ${
                          activeScene?.sceneId === sc.sceneId ? "bg-indigo-500 text-white" : "bg-slate-800 text-slate-300"
                        }`}
                      >
                        S{i + 1}
                      </button>
                    ))}
                  </div>
                  {activeScene && (
                    <div className="space-y-2 pt-1">
                      <input
                        value={editTitle}
                        onChange={(e) => setEditTitle(e.target.value)}
                        className="w-full rounded border border-slate-700 bg-slate-950 px-2 py-1 text-xs text-white"
                      />
                      <button
                        type="button"
                        onClick={handleSaveSceneEdit}
                        className="rounded bg-slate-800 px-3 py-1 text-[11px] text-cyan-300 hover:bg-slate-700"
                      >
                        Save Edit &amp; Revalidate (M8.8)
                      </button>
                      <p className="text-slate-300">{activeScene.narrationSegments?.[0]?.text}</p>
                    </div>
                  )}
                </>
              )}
              {job.qualityReport && (
                <div className="mt-2 rounded border border-slate-800 bg-slate-950 p-2">
                  M8.8 Gate: <strong>{job.qualityReport.releaseGate.decision}</strong> · Score {job.qualityReport.weightedScore}/100 · Evidence{" "}
                  {Math.round(job.qualityReport.overallEvidenceCoverage * 100)}% · Version{" "}
                  <span className="font-mono text-indigo-300">{job.versionId ?? "blocked"}</span>
                </div>
              )}
            </div>

            <div className="space-y-2 rounded-xl border border-slate-800 bg-slate-900/60 p-4 text-xs">
              <h3 className="font-bold text-indigo-300">Unified M8.9 Exports</h3>
              <div className="flex flex-wrap gap-1.5">
                {job.availableExportFormats.map((f) => (
                  <button
                    key={f.formatId}
                    type="button"
                    disabled={!f.ready || exportingFmt !== null}
                    onClick={() => handleExport(f.formatId)}
                    className="rounded border border-slate-700 bg-slate-950 px-2.5 py-1 text-[11px] text-slate-200 hover:border-cyan-400 disabled:opacity-40"
                    title={`${f.supportLevel} · Interactive: ${f.interactiveControlsPreserved ? "Yes" : "No"}`}
                  >
                    {exportingFmt === f.formatId ? "Exporting..." : f.formatId}
                  </button>
                ))}
              </div>
              {job.exportJobs.length > 0 && (
                <div className="space-y-1 pt-2">
                  {job.exportJobs.map((ej) => (
                    <div key={ej.jobId} className="rounded border border-emerald-500/30 bg-emerald-950/30 p-2">
                      <span className="font-semibold text-emerald-300">{ej.formatId}</span> ({ej.status})
                      {ej.status === "COMPLETED" && ej.validation?.valid && ej.artifacts[0] && (
                        <a
                          href={`/api/v1/exports/jobs/${ej.jobId}/download?artifactId=${ej.artifacts[0].artifactId}`}
                          className="ml-2 underline text-cyan-300"
                        >
                          Download {ej.artifacts[0].fileName}
                        </a>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
