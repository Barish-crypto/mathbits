"use client";

import { useState, useEffect } from "react";
import { parseFetchJson } from "@/lib/parseFetchJson";

interface QARun {
  id: string;
  video_job_id: string;
  render_job_id: string | null;
  status: string;
  overall_score: number | null;
  report_json: string | null;
  started_at: string | null;
  completed_at: string | null;
  created_at: string;
}

export default function QAPage() {
  const [runs, setRuns] = useState<QARun[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    fetchRuns();
    const interval = setInterval(fetchRuns, 10000);
    return () => clearInterval(interval);
  }, []);

  const fetchRuns = async () => {
    try {
      const res = await fetch("/api/qa-runs", { cache: "no-store" });
      const { ok, status, data } = await parseFetchJson<QARun[] | { error?: string }>(res);
      if (!ok) {
        throw new Error(
          !Array.isArray(data) && data.error ? data.error : `Failed to fetch QA runs (${status})`
        );
      }
      setRuns(Array.isArray(data) ? data : []);
      setError("");
    } catch (e) {
      setRuns([]);
      setError(e instanceof Error ? e.message : "Unknown error");
    } finally {
      setLoading(false);
    }
  };

  const getStatusColor = (status: string) => {
    switch (status) {
      case "passed": return "bg-green-600";
      case "warnings": return "bg-yellow-600";
      case "failed": return "bg-red-600";
      case "rejected": return "bg-red-600";
      case "running": return "bg-blue-600";
      default: return "bg-gray-600";
    }
  };

  return (
    <main className="min-h-screen bg-gray-900 text-white p-8">
      <h1 className="text-3xl font-bold mb-6">QA Inspection Results</h1>

      {error && (
        <div className="bg-red-900/30 border border-red-600 rounded-lg p-4 text-red-300 mb-6">
          {error}
        </div>
      )}

      {loading ? (
        <div className="text-center py-12 text-gray-400">Loading...</div>
      ) : (
        <div className="space-y-4">
          {runs.map((run) => (
            <div key={run.id} className="bg-gray-800 rounded-lg p-6 border border-gray-700">
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-4">
                <div>
                  <div className="flex items-center gap-3">
                    <span className="font-mono text-sm text-gray-400">{run.id}</span>
                    <span className={`inline-block px-3 py-1 rounded-full text-xs font-medium ${getStatusColor(run.status)}`}>
                      {run.status}
                    </span>
                  </div>
                  <div className="text-sm text-gray-400 mt-1">
                    Video Job: {run.video_job_id} {run.render_job_id && `• Render: ${run.render_job_id}`}
                  </div>
                </div>
                <div className="text-right">
                  <div className="text-sm text-gray-400">
                    Created:{" "}
                    {Number.isFinite(Date.parse(run.created_at))
                      ? new Date(run.created_at).toLocaleString()
                      : "—"}
                  </div>
                  {run.completed_at && (
                    <div className="text-sm text-gray-400">
                      Completed:{" "}
                      {Number.isFinite(Date.parse(run.completed_at))
                        ? new Date(run.completed_at).toLocaleString()
                        : "—"}
                    </div>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-4">
                <div className="bg-gray-700 rounded-lg p-4">
                  <div className="text-sm text-gray-400">Overall Score</div>
                  <div className="text-3xl font-bold text-white">
                    {typeof run.overall_score === "number" && Number.isFinite(run.overall_score)
                      ? `${run.overall_score}%`
                      : "N/A"}
                  </div>
                </div>
                <div className="bg-gray-700 rounded-lg p-4">
                  <div className="text-sm text-gray-400">Status</div>
                  <div className={`text-2xl font-bold ${run.status === "passed" ? "text-green-400" : run.status === "failed" || run.status === "rejected" ? "text-red-400" : "text-yellow-400"}`}>
                    {run.status}
                  </div>
                </div>
                <div className="bg-gray-700 rounded-lg p-4">
                  <div className="text-sm text-gray-400">Video Job</div>
                  <div className="font-mono text-sm text-white">{run.video_job_id}</div>
                </div>
              </div>

              {run.report_json && (
                <details className="group">
                  <summary className="cursor-pointer text-blue-400 hover:text-blue-300 flex items-center gap-2">
                    <span>View Full Report</span>
                    <span className="text-xs text-gray-400">(click to expand)</span>
                  </summary>
                  <div className="mt-3 p-4 bg-gray-700 rounded-lg overflow-x-auto">
                    <pre className="text-sm text-gray-300 whitespace-pre-wrap">{run.report_json}</pre>
                  </div>
                </details>
              )}
            </div>
          ))}
        </div>
      )}
    </main>
  );
}
