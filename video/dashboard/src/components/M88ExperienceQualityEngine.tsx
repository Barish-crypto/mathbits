"use client";

import { useState } from "react";
import { parseFetchJson } from "@/lib/parseFetchJson";

interface CategoryScore {
  category: string;
  weight: number;
  score: number;
  evidenceCoverage: number;
  status: string;
  criticalCount: number;
  errorCount: number;
  warningCount: number;
}

interface ValidatorRes {
  validatorId: string;
  name: string;
  status: string;
  score: number;
  evidenceCoverage: number;
  durationMs: number;
  issues: Array<{ code: string; severity: string; message: string; recommendedAction: string }>;
}

interface QualityReport {
  reportId: string;
  experienceId: string;
  topic: string;
  domain: string;
  overallStatus: string;
  weightedScore: number;
  overallEvidenceCoverage: number;
  categoryScores: CategoryScore[];
  validatorResults: ValidatorRes[];
  criticalIssues: Array<{ code: string; message: string; recommendedAction: string }>;
  warnings: Array<{ code: string; message: string }>;
  releaseGate: { decision: string; reason: string };
  totalDurationMs: number;
}

const QA_TOPICS = [
  "Bitcoin Proof of Work",
  "Neural Network Forward Propagation",
  "A* Pathfinding",
  "Physics Projectile Motion",
  "DNA Replication",
];

export function M88ExperienceQualityEngine() {
  const [topic, setTopic] = useState("Bitcoin Proof of Work");
  const [report, setReport] = useState<QualityReport | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const runValidatedCreate = async (targetTopic: string) => {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/v1/quality/create-validated", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ topic: targetTopic, autoRepair: true }),
      });
      const parsed = await parseFetchJson<{
        success?: boolean;
        data?: { qualityReport?: QualityReport };
        error?: { message?: string };
      }>(res);
      if (!parsed.data?.data?.qualityReport) {
        throw new Error(parsed.data?.error?.message || `HTTP ${parsed.status}`);
      }
      setReport(parsed.data.data.qualityReport);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="bg-gray-900/90 border border-emerald-700/60 rounded-2xl p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <span className="text-xs uppercase tracking-wider text-emerald-400 font-semibold">
            M8.8 · Interactive Experience Quality Engine (15 Modular Validators · Hard Release Gates · Bounded Repair)
          </span>
          <h2 className="text-2xl font-bold mt-1">Quality Assurance &amp; Release Gate Console</h2>
        </div>
        {report && (
          <div className="flex flex-wrap gap-2 text-xs">
            <span
              className={`px-2.5 py-1 rounded border font-semibold ${
                report.releaseGate.decision === "APPROVED"
                  ? "bg-emerald-950 border-emerald-600 text-emerald-300"
                  : report.releaseGate.decision === "APPROVED_WITH_WARNINGS"
                    ? "bg-amber-950 border-amber-600 text-amber-300"
                    : "bg-red-950 border-red-600 text-red-300"
              }`}
            >
              Gate: {report.releaseGate.decision} ({report.overallStatus})
            </span>
            <span className="px-2.5 py-1 rounded bg-gray-800 border border-gray-700 text-gray-200">
              Score: {report.weightedScore}/100 · Evidence: {Math.round(report.overallEvidenceCoverage * 100)}% · {report.totalDurationMs}ms
            </span>
          </div>
        )}
      </div>

      <div className="flex flex-wrap gap-2 items-center">
        <input
          value={topic}
          onChange={(e) => setTopic(e.target.value)}
          placeholder="Topic to compose & validate through all 15 M8.8 quality validators..."
          className="flex-1 min-w-[260px] bg-gray-800 border border-gray-700 rounded-lg px-3 py-2 text-sm"
        />
        <button
          type="button"
          disabled={busy || topic.trim().length < 2}
          onClick={() => runValidatedCreate(topic)}
          className="px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-sm font-semibold disabled:opacity-50"
        >
          {busy ? "Validating..." : "Create & Validate (15 Validators)"}
        </button>
      </div>

      <div className="flex flex-wrap gap-1.5 text-xs">
        {QA_TOPICS.map((t) => (
          <button
            key={t}
            type="button"
            onClick={() => {
              setTopic(t);
              void runValidatedCreate(t);
            }}
            className="px-2.5 py-1 rounded bg-gray-800 hover:bg-gray-700 border border-gray-700 text-gray-300"
          >
            Validate: {t}
          </button>
        ))}
      </div>

      {error && <div className="text-xs text-red-300 bg-red-950/50 border border-red-700 rounded px-3 py-2">{error}</div>}

      {report && (
        <div className="space-y-3 text-xs">
          <div className="bg-gray-950/80 border border-gray-800 rounded-xl p-3 text-gray-300">
            <strong className="text-white">Release Gate Reason:</strong> {report.releaseGate.reason} (Report ID: <span className="font-mono">{report.reportId}</span>)
          </div>

          <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-2">
            {report.categoryScores.map((c) => (
              <div key={c.category} className="bg-gray-950/80 border border-gray-800 rounded-lg p-2.5">
                <div className="text-gray-400 font-medium truncate">{c.category}</div>
                <div className="flex justify-between items-baseline mt-1">
                  <span className="text-lg font-bold text-emerald-300">{c.score}</span>
                  <span className="text-[11px] text-gray-400">
                    w={Math.round(c.weight * 100)}% · ev={Math.round(c.evidenceCoverage * 100)}%
                  </span>
                </div>
                <div className="text-[11px] text-gray-500 mt-0.5">{c.status}</div>
              </div>
            ))}
          </div>

          <div className="bg-gray-950/80 border border-gray-800 rounded-xl p-3">
            <div className="font-semibold text-gray-300 mb-2">15 Modular Validators Breakdown</div>
            <div className="grid sm:grid-cols-3 gap-1.5">
              {report.validatorResults.map((v) => (
                <div key={v.validatorId} className="px-2.5 py-1.5 rounded bg-gray-900 border border-gray-800 flex justify-between gap-2">
                  <span className="truncate text-gray-200">{v.name}</span>
                  <span className={`font-mono ${v.status === "PASS" ? "text-emerald-400" : v.status === "PASS_WITH_WARNINGS" ? "text-amber-300" : "text-red-400"}`}>
                    {v.status} ({v.score})
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
