"use client";

import { useCallback, useEffect, useState } from "react";
import { parseFetchJson } from "@/lib/parseFetchJson";

interface ReportSummary {
  id: string;
  createdAt: string;
  overallStatus: string;
  videoPath?: string;
}

interface StatusPayload {
  milestone?: string;
  engineVersion?: string;
  rubricVersion?: string;
  preservedM15?: { analyzerVersion: string; rubricVersion: string };
  agentCount?: number;
  features?: Record<string, unknown>;
  recentReports?: ReportSummary[];
  error?: string;
}

interface ReportDetail {
  id: string;
  overallStatus: string;
  overallScore: number | null;
  confidence: number;
  pathKind: string;
  createdAt: string;
  limitations: string[];
  warnings: string[];
  mocked: boolean;
  evidenceRoot?: string;
  inspectors: Array<{
    inspectorId: string;
    status: string;
    score: number | null;
    confidence: number;
    findings: Array<{ code: string; severity: string; message: string; confidence: number }>;
  }>;
  corrections: Array<{
    mode: string;
    code: string;
    executed: boolean;
    success?: boolean;
    detail?: string;
  }>;
  findings: Array<{
    code: string;
    severity: string;
    message: string;
    evidence: Array<{ kind: string; summary: string }>;
  }>;
}

function statusColor(status: string): string {
  switch (status) {
    case "PASSED":
      return "bg-green-700";
    case "PASSED_WITH_WARNINGS":
      return "bg-yellow-700";
    case "FAILED":
    case "PARTIAL":
      return "bg-red-700";
    case "NOT_CONNECTED":
    case "INSUFFICIENT_EVIDENCE":
    case "SKIPPED":
      return "bg-gray-600";
    default:
      return "bg-slate-600";
  }
}

export default function ProductionQaPage() {
  const [status, setStatus] = useState<StatusPayload | null>(null);
  const [reports, setReports] = useState<ReportSummary[]>([]);
  const [selected, setSelected] = useState<ReportDetail | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);

  const refresh = useCallback(async () => {
    try {
      const st = await fetch("/api/production-qa/status", { cache: "no-store" });
      const stParsed = await parseFetchJson<StatusPayload>(st);
      if (!stParsed.ok) throw new Error(stParsed.data?.error || `status ${stParsed.status}`);
      setStatus(stParsed.data);
      const list = await fetch("/api/production-qa/reports", { cache: "no-store" });
      const listParsed = await parseFetchJson<{ reports?: ReportSummary[]; error?: string }>(list);
      if (!listParsed.ok) throw new Error(listParsed.data?.error || `reports ${listParsed.status}`);
      setReports(listParsed.data.reports || stParsed.data.recentReports || []);
      setError("");
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refresh();
    const t = setInterval(() => void refresh(), 15000);
    return () => clearInterval(t);
  }, [refresh]);

  const openReport = async (id: string) => {
    try {
      const res = await fetch(`/api/production-qa/reports/${id}`, { cache: "no-store" });
      const parsed = await parseFetchJson<{ report?: ReportDetail; error?: string }>(res);
      if (!parsed.ok || !parsed.data.report) {
        throw new Error(parsed.data?.error || "Report unavailable");
      }
      setSelected(parsed.data.report);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  };

  return (
    <main className="min-h-screen bg-gray-950 text-gray-100 p-8">
      <h1 className="text-3xl font-semibold tracking-tight mb-2">Production QA (M20)</h1>
      <p className="text-gray-400 mb-6 text-sm max-w-3xl">
        Evidence-based cinematic / technical QA over real files. Scores declare measured,
        heuristic, subjective, unavailable, or mocked — never vanity defaults. OCR/ASR stay
        NOT_CONNECTED unless proven local.
      </p>

      {error ? (
        <div className="mb-6 border border-red-700 bg-red-950/40 text-red-200 rounded-lg p-4">
          {error}
        </div>
      ) : null}

      {loading ? (
        <p className="text-gray-500">Loading persisted reports…</p>
      ) : (
        <>
          <section className="mb-8 grid gap-4 md:grid-cols-3">
            <div className="border border-gray-800 rounded-lg p-4 bg-gray-900">
              <div className="text-xs uppercase text-gray-500 mb-1">Engine</div>
              <div className="font-mono text-sm">{status?.engineVersion || "—"}</div>
              <div className="text-xs text-gray-500 mt-2">Rubric {status?.rubricVersion}</div>
            </div>
            <div className="border border-gray-800 rounded-lg p-4 bg-gray-900">
              <div className="text-xs uppercase text-gray-500 mb-1">M15 calibration preserved</div>
              <div className="font-mono text-sm">
                {status?.preservedM15?.analyzerVersion || "—"}
              </div>
              <div className="text-xs text-gray-500 mt-2">
                {status?.preservedM15?.rubricVersion}
              </div>
            </div>
            <div className="border border-gray-800 rounded-lg p-4 bg-gray-900">
              <div className="text-xs uppercase text-gray-500 mb-1">Agents</div>
              <div className="font-mono text-sm">{status?.agentCount ?? "—"} / 12</div>
              <div className="text-xs text-gray-500 mt-2">
                OCR/ASR: {String(status?.features?.ocrAsr || "NOT_CONNECTED")}
              </div>
            </div>
          </section>

          <section className="mb-8">
            <h2 className="text-xl mb-3">Persisted reports</h2>
            {reports.length === 0 ? (
              <p className="text-gray-500 text-sm">
                No reports yet. Run POST /api/production-qa/run against a real media path.
              </p>
            ) : (
              <ul className="space-y-3">
                {reports.map((r) => (
                  <li
                    key={r.id}
                    className="border border-gray-800 rounded-lg p-4 bg-gray-900 flex flex-col md:flex-row md:items-center justify-between gap-3"
                  >
                    <div>
                      <div className="flex items-center gap-3 mb-1">
                        <span className="font-mono text-xs text-gray-400">{r.id}</span>
                        <span
                          className={`text-xs px-2 py-0.5 rounded ${statusColor(r.overallStatus)}`}
                        >
                          {r.overallStatus}
                        </span>
                      </div>
                      <div className="text-xs text-gray-500">{r.createdAt}</div>
                      <div className="text-xs text-gray-400 mt-1 break-all">{r.videoPath || "—"}</div>
                    </div>
                    <button
                      type="button"
                      className="text-sm px-3 py-2 rounded bg-gray-800 hover:bg-gray-700 border border-gray-700"
                      onClick={() => void openReport(r.id)}
                    >
                      Open evidence
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </section>

          {selected ? (
            <section className="border border-gray-800 rounded-lg p-6 bg-gray-900">
              <div className="flex items-start justify-between gap-4 mb-4">
                <div>
                  <h2 className="text-xl font-medium">{selected.id}</h2>
                  <p className="text-sm text-gray-400">
                    {selected.pathKind} · score{" "}
                    {selected.overallScore == null ? "null" : selected.overallScore} · conf{" "}
                    {selected.confidence}
                    {selected.mocked ? " · MOCKED" : ""}
                  </p>
                </div>
                <span className={`text-xs px-2 py-1 rounded ${statusColor(selected.overallStatus)}`}>
                  {selected.overallStatus}
                </span>
              </div>

              <div className="grid md:grid-cols-2 gap-4 mb-4">
                {selected.inspectors.map((ins) => (
                  <div key={ins.inspectorId} className="border border-gray-800 rounded p-3">
                    <div className="flex justify-between text-sm mb-1">
                      <span className="font-mono">{ins.inspectorId}</span>
                      <span className={statusColor(ins.status) + " px-2 py-0.5 rounded text-xs"}>
                        {ins.status}
                      </span>
                    </div>
                    <div className="text-xs text-gray-500">
                      score={ins.score ?? "null"} conf={ins.confidence} findings=
                      {ins.findings.length}
                    </div>
                  </div>
                ))}
              </div>

              <h3 className="text-sm uppercase text-gray-500 mb-2">Findings / evidence kinds</h3>
              <ul className="space-y-2 mb-4 max-h-64 overflow-auto text-sm">
                {selected.findings.slice(0, 40).map((f, i) => (
                  <li key={`${f.code}-${i}`} className="border-b border-gray-800 pb-2">
                    <div>
                      <span className="font-mono text-xs text-amber-200/80">{f.code}</span>{" "}
                      <span className="text-gray-400">[{f.severity}]</span> {f.message}
                    </div>
                    <div className="text-xs text-gray-500">
                      {(f.evidence || [])
                        .slice(0, 3)
                        .map((e) => `${e.kind}: ${e.summary}`)
                        .join(" · ")}
                    </div>
                  </li>
                ))}
              </ul>

              <h3 className="text-sm uppercase text-gray-500 mb-2">Corrections</h3>
              <ul className="text-sm space-y-1 mb-4">
                {selected.corrections.length === 0 ? (
                  <li className="text-gray-500">None</li>
                ) : (
                  selected.corrections.map((c, i) => (
                    <li key={i} className="font-mono text-xs">
                      {c.mode} {c.code} exec={String(c.executed)} ok={String(c.success)}{" "}
                      {c.detail || ""}
                    </li>
                  ))
                )}
              </ul>

              {selected.evidenceRoot ? (
                <p className="text-xs text-gray-500 break-all">Evidence: {selected.evidenceRoot}</p>
              ) : null}
              {selected.limitations?.length ? (
                <p className="text-xs text-gray-500 mt-2">
                  Limitations: {selected.limitations.slice(0, 6).join(" · ")}
                </p>
              ) : null}
            </section>
          ) : null}
        </>
      )}
    </main>
  );
}
