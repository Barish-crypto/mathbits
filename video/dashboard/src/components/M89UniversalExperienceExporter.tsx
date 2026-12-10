"use client";

import React, { useEffect, useState } from "react";

interface FormatDesc {
  formatId: string;
  displayName: string;
  fileExtension: string;
  supportLevel: string;
  interactiveControlsPreserved: boolean;
  offlineCapable: boolean;
  supportedFeatures: string[];
  transformedFeatures: string[];
  unsupportedFeatures: string[];
}

interface ExportProfile {
  profileId: string;
  name: string;
  description: string;
  formatId: string;
  isDefault: boolean;
}

interface ExportJob {
  jobId: string;
  topic: string;
  domain: string;
  formatId: string;
  status: string;
  progressPct: number;
  createdAt: string;
  durationMs?: number;
  qualityGate: {
    qualityReportId: string;
    releaseGateDecision: string;
    weightedScore: number;
    evidenceCoverage: number;
    warningsVisible: string[];
  };
  artifacts: Array<{
    artifactId: string;
    fileName: string;
    mimeType: string;
    sizeBytes: number;
  }>;
  validation?: {
    valid: boolean;
    checksPassed: string[];
    checksFailed: string[];
    warnings: string[];
  };
  error?: { code: string; message: string };
}

export function M89UniversalExperienceExporter() {
  const [formats, setFormats] = useState<FormatDesc[]>([]);
  const [profiles, setProfiles] = useState<ExportProfile[]>([]);
  const [jobs, setJobs] = useState<ExportJob[]>([]);
  const [selectedProfileId, setSelectedProfileId] = useState("prof_offline_edu");
  const [topic, setTopic] = useState("Bitcoin Proof of Work");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [activeJob, setActiveJob] = useState<ExportJob | null>(null);

  const loadMeta = async () => {
    try {
      const [fRes, pRes, jRes] = await Promise.all([
        fetch("/api/v1/exports/formats"),
        fetch("/api/v1/exports/profiles"),
        fetch("/api/v1/exports/jobs"),
      ]);
      const fJson = await fRes.json();
      const pJson = await pRes.json();
      const jJson = await jRes.json();
      if (fJson?.data?.formats) setFormats(fJson.data.formats);
      if (pJson?.data?.profiles) setProfiles(pJson.data.profiles);
      if (jJson?.data?.jobs) setJobs(jJson.data.jobs);
    } catch {
      /* ignore initial fetch error when unauthenticated */
    }
  };

  useEffect(() => {
    void loadMeta();
  }, []);

  const selectedProfile = profiles.find((p) => p.profileId === selectedProfileId);
  const selectedFormat = formats.find((f) => f.formatId === selectedProfile?.formatId);

  const runCreateAndExport = async () => {
    setBusy(true);
    setError(null);
    try {
      const createRes = await fetch("/api/v1/quality/create-validated", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ topic, autoRepair: true }),
      });
      const created = await createRes.json();
      const exp = created?.data?.experience;
      if (!exp) {
        setError(created?.error?.message || "M8.8 blocked experience creation.");
        return;
      }
      const expRes = await fetch("/api/v1/exports/jobs", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ experience: exp, profileId: selectedProfileId }),
      });
      const expJson = await expRes.json();
      if (expJson?.data) {
        setActiveJob(expJson.data);
        await loadMeta();
      } else {
        setError(expJson?.error?.message || "Export job failed.");
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="rounded-2xl border border-cyan-500/30 bg-slate-950/80 p-5 text-slate-100 shadow-lg">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 pb-3">
        <div>
          <span className="rounded bg-cyan-500/20 px-2 py-0.5 text-xs font-semibold text-cyan-300">
            M8.9 Universal Experience Exporter
          </span>
          <h2 className="mt-1 text-lg font-bold text-white">
            Quality-Gated Multi-Format Export Studio
          </h2>
          <p className="text-xs text-slate-400">
            Export M8.8-validated experiences to Interactive Web, Standalone Offline, FFmpeg MP4, PPTX, HTML/PDF Reports, Structured Packages &amp; Source Archives.
          </p>
        </div>
      </div>

      <div className="mt-4 grid gap-4 md:grid-cols-3">
        <div className="space-y-3 rounded-xl border border-slate-800 bg-slate-900/60 p-4">
          <label className="block text-xs font-semibold text-slate-300">
            Experience Topic
            <input
              value={topic}
              onChange={(e) => setTopic(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white"
            />
          </label>
          <label className="block text-xs font-semibold text-slate-300">
            Export Profile
            <select
              value={selectedProfileId}
              onChange={(e) => setSelectedProfileId(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white"
            >
              {profiles.map((p) => (
                <option key={p.profileId} value={p.profileId}>
                  {p.name}
                </option>
              ))}
            </select>
          </label>
          <button
            type="button"
            disabled={busy}
            onClick={runCreateAndExport}
            className="w-full rounded-lg bg-cyan-500 px-4 py-2 text-sm font-semibold text-slate-950 hover:bg-cyan-400 disabled:opacity-50"
          >
            {busy ? "Validating & Exporting..." : "Validate (M8.8) & Export"}
          </button>
          {error && <p className="rounded bg-rose-950/60 p-2 text-xs text-rose-300">{error}</p>}
        </div>

        <div className="space-y-2 rounded-xl border border-slate-800 bg-slate-900/60 p-4 text-xs">
          <h3 className="font-semibold text-cyan-300">Feature Compatibility Matrix</h3>
          {selectedFormat ? (
            <>
              <div className="flex flex-wrap gap-2">
                <span className="rounded bg-slate-800 px-2 py-0.5">{selectedFormat.supportLevel}</span>
                <span className="rounded bg-slate-800 px-2 py-0.5">
                  Interactive: {selectedFormat.interactiveControlsPreserved ? "Yes" : "No (Static/Recorded)"}
                </span>
                <span className="rounded bg-slate-800 px-2 py-0.5">
                  Offline: {selectedFormat.offlineCapable ? "Yes" : "Partial"}
                </span>
              </div>
              <p className="font-semibold text-emerald-300">Preserved ({selectedFormat.supportedFeatures.length})</p>
              <ul className="list-disc pl-4 text-slate-300">
                {selectedFormat.supportedFeatures.slice(0, 3).map((f) => (
                  <li key={f}>{f}</li>
                ))}
              </ul>
              {selectedFormat.transformedFeatures.length > 0 && (
                <>
                  <p className="font-semibold text-amber-300">Transformed</p>
                  <p className="text-slate-300">{selectedFormat.transformedFeatures[0]}</p>
                </>
              )}
              {selectedFormat.unsupportedFeatures.length > 0 && (
                <>
                  <p className="font-semibold text-rose-300">Omitted / Unsupported</p>
                  <p className="text-slate-400">{selectedFormat.unsupportedFeatures[0]}</p>
                </>
              )}
            </>
          ) : (
            <p className="text-slate-400">Select an export profile to inspect preserved and omitted features.</p>
          )}
        </div>

        <div className="space-y-2 rounded-xl border border-slate-800 bg-slate-900/60 p-4 text-xs">
          <h3 className="font-semibold text-cyan-300">Active Export Job &amp; Gate Status</h3>
          {activeJob ? (
            <>
              <div className="flex items-center justify-between">
                <span className="font-mono text-slate-200">{activeJob.jobId}</span>
                <span
                  className={`rounded px-2 py-0.5 font-semibold ${
                    activeJob.status === "COMPLETED"
                      ? "bg-emerald-500/20 text-emerald-300"
                      : "bg-rose-500/20 text-rose-300"
                  }`}
                >
                  {activeJob.status} ({activeJob.progressPct}%)
                </span>
              </div>
              <p className="text-slate-300">
                M8.8 Gate: <strong>{activeJob.qualityGate.releaseGateDecision}</strong> (Score {activeJob.qualityGate.weightedScore}/100, Evidence {Math.round(activeJob.qualityGate.evidenceCoverage * 100)}%)
              </p>
              {activeJob.error && <p className="text-rose-300">{activeJob.error.message}</p>}
              {activeJob.status === "COMPLETED" && activeJob.validation?.valid && activeJob.artifacts.length > 0 && (
                <div className="space-y-1 pt-1">
                  {activeJob.artifacts.map((art) => (
                    <a
                      key={art.artifactId}
                      href={`/api/v1/exports/jobs/${activeJob.jobId}/download?artifactId=${art.artifactId}`}
                      className="block rounded border border-emerald-500/40 bg-emerald-950/40 px-2.5 py-1.5 text-emerald-200 hover:bg-emerald-900/50"
                    >
                      Download {art.fileName} ({Math.max(1, Math.round(art.sizeBytes / 1024))} KB)
                    </a>
                  ))}
                </div>
              )}
            </>
          ) : (
            <p className="text-slate-400">
              Recent history: {jobs.length} export job(s). Downloads appear strictly after independent validation passes.
            </p>
          )}
        </div>
      </div>
    </section>
  );
}
