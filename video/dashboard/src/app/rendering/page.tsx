"use client";

import { useState, useEffect } from "react";
import { parseFetchJson } from "@/lib/parseFetchJson";
import { unwrapList } from "@/lib/unwrapList";

interface RenderJob {
  id: string;
  video_job_id: string;
  status: string;
  progress: number;
  output_url: string | null;
  error: string | null;
  created_at: string;
}

export default function RenderingPage() {
  const [jobs, setJobs] = useState<RenderJob[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [retrying, setRetrying] = useState<string | null>(null);
  const [notice, setNotice] = useState("");

  useEffect(() => {
    fetchJobs();
    const interval = setInterval(fetchJobs, 5000);
    return () => clearInterval(interval);
  }, []);

  const fetchJobs = async () => {
    try {
      const res = await fetch("/api/render-jobs?limit=50", { cache: "no-store" });
      const { ok, status, data } = await parseFetchJson<
        RenderJob[] | { items?: RenderJob[]; error?: string }
      >(res);
      if (!ok) {
        throw new Error(
          data && typeof data === "object" && "error" in data && data.error
            ? String(data.error)
            : `Failed to fetch render jobs (${status})`
        );
      }
      setJobs(unwrapList<RenderJob>(data));
      setError("");
    } catch (e) {
      setJobs([]);
      setError(e instanceof Error ? e.message : "Unknown error");
    } finally {
      setLoading(false);
    }
  };

  const retryJob = async (id: string) => {
    setRetrying(id);
    setNotice("");
    setError("");
    try {
      const res = await fetch(`/api/render-jobs/${encodeURIComponent(id)}/retry`, {
        method: "POST",
      });
      const { ok, status, data } = await parseFetchJson<{ error?: string }>(res);
      if (!ok) {
        throw new Error(data.error || `Retry failed (${status})`);
      }
      setNotice(`Re-queued render job ${id}`);
      await fetchJobs();
    } catch (e) {
      setNotice("");
      setError(e instanceof Error ? e.message : "Retry failed");
    } finally {
      setRetrying(null);
    }
  };

  return (
    <main className="min-h-screen bg-gray-900 text-white p-8">
      <h1 className="text-3xl font-bold mb-6">Rendering Jobs</h1>

      {error && <div className="bg-red-900/30 border border-red-600 rounded-lg p-4 text-red-300 mb-6">{error}</div>}
      {notice && <div className="bg-emerald-900/30 border border-emerald-600 rounded-lg p-4 text-emerald-200 mb-6">{notice}</div>}

      {loading ? (
        <div className="text-center py-12 text-gray-400">Loading...</div>
      ) : jobs.length === 0 ? (
        <div className="text-center py-12 text-gray-400">No rendering jobs yet.</div>
      ) : (
        <div className="space-y-4">
          {jobs.map((job) => (
            <div key={job.id} className="bg-gray-800 rounded-lg p-6 border border-gray-700">
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-4">
                <div>
                  <div className="flex items-center gap-3">
                    <span className="font-mono text-sm text-gray-400">{job.id}</span>
                    <span className={`inline-block px-3 py-1 rounded-full text-xs font-medium ${
                      job.status === "completed" ? "bg-green-600" :
                      job.status === "failed" ? "bg-red-600" :
                      job.status === "processing" ? "bg-yellow-600" : "bg-gray-600"
                    }`}>
                      {job.status}
                    </span>
                  </div>
                  <div className="text-sm text-gray-400 mt-1">Video Job: {job.video_job_id}</div>
                </div>
                <div className="text-right space-y-2">
                  <div className="text-sm text-gray-400">Created: {Number.isFinite(Date.parse(job.created_at)) ? new Date(job.created_at).toLocaleString() : "—"}</div>
                  {(job.status === "failed" || job.status === "cancelled") && (
                    <button
                      type="button"
                      onClick={() => retryJob(job.id)}
                      disabled={retrying === job.id}
                      className="px-3 py-1.5 text-sm rounded bg-blue-600 hover:bg-blue-500 disabled:opacity-50 disabled:cursor-not-allowed"
                    >
                      {retrying === job.id ? "Retrying…" : "Retry"}
                    </button>
                  )}
                </div>
              </div>

              <div className="w-full bg-gray-700 rounded-full h-3 overflow-hidden">
                <div
                  className={`h-3 rounded-full transition-all duration-300 ${
                    job.status === "completed" ? "bg-green-500" :
                    job.status === "failed" ? "bg-red-500" : "bg-blue-500"
                  }`}
                  style={{
                    width: `${
                      typeof job.progress === "number" && Number.isFinite(job.progress)
                        ? Math.min(100, Math.max(0, job.progress))
                        : 0
                    }%`,
                  }}
                ></div>
              </div>
              <div className="flex justify-between text-sm text-gray-400 mt-1">
                <span>
                  {typeof job.progress === "number" && Number.isFinite(job.progress)
                    ? `${Math.min(100, Math.max(0, job.progress))}%`
                    : "—"}
                </span>
                <span>{job.status}</span>
              </div>

              {job.error && (
                <div className="mt-3 p-3 bg-red-900/30 border border-red-600 rounded-lg text-red-300 text-sm">
                  Error: {job.error}
                </div>
              )}

              {job.output_url && (
                <div className="mt-3">
                  <a href={job.output_url} target="_blank" className="text-blue-400 hover:text-blue-300 font-medium">
                    → View Output Video
                  </a>
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </main>
  );
}
