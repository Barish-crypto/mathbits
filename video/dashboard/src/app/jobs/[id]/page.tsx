"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";

interface JobDetail {
  id: string;
  user_id: string;
  topic: string;
  status: string;
  mode: string;
  language: string;
  duration_target?: number | null;
  created_at: string;
  updated_at?: string;
  error_message?: string | null;
}

function statusColor(status: string): string {
  switch (status) {
    case "completed":
      return "bg-green-600";
    case "failed":
      return "bg-red-600";
    case "created":
      return "bg-gray-600";
    default:
      return "bg-yellow-600";
  }
}

export default function JobDetailPage() {
  const params = useParams<{ id: string }>();
  const jobId = params?.id;
  const [job, setJob] = useState<JobDetail | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    if (!jobId) return;
    try {
      const res = await fetch(`/api/jobs/${encodeURIComponent(jobId)}`, {
        cache: "no-store",
      });
      const text = await res.text();
      let data: JobDetail & { error?: string };
      try {
        data = JSON.parse(text);
      } catch {
        throw new Error(text || `HTTP ${res.status}`);
      }
      if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);
      setJob(data);
      setError("");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Unknown error");
    } finally {
      setLoading(false);
    }
  }, [jobId]);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    if (!job) return;
    const terminal = job.status === "completed" || job.status === "failed";
    if (terminal) return;
    const t = setInterval(() => {
      void load();
    }, 2500);
    return () => clearInterval(t);
  }, [job, load]);

  return (
    <main className="min-h-screen bg-gray-900 text-white p-8">
      <div className="flex flex-wrap items-center justify-between gap-4 mb-6">
        <h1 className="text-3xl font-bold">Job status</h1>
        <div className="flex gap-3 text-sm">
          <Link href="/jobs" className="text-blue-400 hover:text-blue-300">
            ← All jobs
          </Link>
          <Link href="/create" className="text-blue-400 hover:text-blue-300">
            Create another
          </Link>
        </div>
      </div>

      {loading && <div className="text-gray-400">Loading job…</div>}
      {error && (
        <div className="bg-red-900/30 border border-red-600 rounded-lg p-4 text-red-300 mb-6">
          {error}
        </div>
      )}

      {job && (
        <div className="max-w-2xl space-y-4">
          <div className="flex items-center gap-3">
            <span
              className={`inline-block px-3 py-1 rounded-full text-xs font-medium ${statusColor(job.status)}`}
            >
              {job.status}
            </span>
            {job.status !== "completed" && job.status !== "failed" && (
              <span className="text-xs text-gray-400">Auto-refreshing…</span>
            )}
          </div>

          <dl className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
            <div>
              <dt className="text-gray-400">Job ID</dt>
              <dd className="font-mono break-all">{job.id}</dd>
            </div>
            <div>
              <dt className="text-gray-400">Owner</dt>
              <dd className="font-mono break-all">{job.user_id}</dd>
            </div>
            <div className="sm:col-span-2">
              <dt className="text-gray-400">Topic</dt>
              <dd className="text-lg">{job.topic}</dd>
            </div>
            <div>
              <dt className="text-gray-400">Mode</dt>
              <dd className="capitalize">{job.mode}</dd>
            </div>
            <div>
              <dt className="text-gray-400">Language</dt>
              <dd>{job.language}</dd>
            </div>
            <div>
              <dt className="text-gray-400">Duration target</dt>
              <dd>{job.duration_target != null ? `${job.duration_target}s` : "—"}</dd>
            </div>
            <div>
              <dt className="text-gray-400">Created</dt>
              <dd>{new Date(job.created_at).toLocaleString()}</dd>
            </div>
          </dl>

          {job.error_message && (
            <div className="bg-red-900/20 border border-red-700 rounded-lg p-3 text-red-200 text-sm">
              {job.error_message}
            </div>
          )}

          <p className="text-xs text-gray-500">
            Trang Create chạy <code>POST /api/pipeline/free-produce</code> → 12-agent{" "}
            <code>freeOnlyLive</code> (topic trống = app tự chọn). Không cần viết prompt tay.
          </p>
        </div>
      )}
    </main>
  );
}
