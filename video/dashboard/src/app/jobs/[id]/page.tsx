"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { isJobInFlight } from "@/lib/jobsStatus";

interface AgentLog {
  stage?: string;
  agent: string;
  status: string;
  reason?: string;
  providerHints?: string[];
}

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
  videoUrl?: string | null;
  production?: {
    workflowId?: string;
    currentStage?: string;
    completedStages?: string[];
    outputPath?: string | null;
    agents?: AgentLog[] | null;
    providersUsed?: Record<string, string> | null;
    qualityScore?: number | null;
    hasVideo?: boolean;
  } | null;
  render?: {
    id?: string;
    status?: string;
    output_url?: string | null;
    local_path?: string | null;
  } | null;
}

function statusColor(status: string): string {
  switch (status) {
    case "completed":
      return "bg-green-600";
    case "failed":
    case "qa_failed":
      return "bg-red-600";
    case "created":
      return "bg-gray-600";
    default:
      return isJobInFlight(status) ? "bg-amber-700" : "bg-yellow-600";
  }
}

export default function JobDetailPage() {
  const params = useParams<{ id: string }>();
  const jobId = params?.id;
  const [job, setJob] = useState<JobDetail | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [justProduced, setJustProduced] = useState(false);

  const [asyncProduce, setAsyncProduce] = useState(false);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const q = new URLSearchParams(window.location.search);
    setJustProduced(q.get("produced") === "1");
    setAsyncProduce(q.get("async") === "1");
  }, []);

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
    // qa_failed is a real terminal outcome (MP4 may still exist for inspection)
    const terminal = /^(completed|failed|qa_failed|cancelled|canceled|error|done)$/i.test(
      job.status || ""
    );
    if (terminal) return;
    const t = setInterval(() => {
      void load();
    }, 2500);
    return () => clearInterval(t);
  }, [job, load]);

  const agents = job?.production?.agents || [];
  const videoSrc = jobId ? `/api/jobs/${encodeURIComponent(jobId)}/video` : null;
  const showVideo = !!(
    job?.production?.hasVideo ||
    job?.render?.output_url ||
    job?.status === "completed" ||
    job?.status === "qa_failed"
  );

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

      {justProduced && (
        <div
          className={`mb-6 rounded-lg p-4 text-sm border ${
            asyncProduce &&
            job &&
            !/^(completed|failed|qa_failed|cancelled|canceled|error|done)$/i.test(job.status || "")
              ? "bg-amber-900/30 border-amber-700 text-amber-100"
              : "bg-green-900/30 border-green-700 text-green-200"
          }`}
        >
          {asyncProduce &&
          job &&
          !/^(completed|failed|qa_failed|cancelled|canceled|error|done)$/i.test(job.status || "")
            ? `Pipeline đang chạy nền (status: ${job.status}). Trang tự refresh mỗi 2.5s.`
            : "Free 12-agent produce xong — xem video / agent log bên dưới."}
        </div>
      )}

      {loading && <div className="text-gray-400">Loading job…</div>}
      {error && (
        <div className="bg-red-900/30 border border-red-600 rounded-lg p-4 text-red-300 mb-6">
          {error}
        </div>
      )}

      {job && (
        <div className="max-w-3xl space-y-6">
          <div className="flex items-center gap-3">
            <span
              className={`inline-block px-3 py-1 rounded-full text-xs font-medium ${statusColor(job.status)}`}
            >
              {job.status}
              {isJobInFlight(job.status) ? " · async" : ""}
            </span>
            {job.production?.currentStage && (
              <span className="text-xs text-gray-400">stage: {job.production.currentStage}</span>
            )}
            {isJobInFlight(job.status) && (
              <span className="text-xs text-amber-200/90">Auto-refresh 2.5s · FreeLLM nền</span>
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
              <dt className="text-gray-400">Quality</dt>
              <dd>{job.production?.qualityScore != null ? job.production.qualityScore : "—"}</dd>
            </div>
            <div>
              <dt className="text-gray-400">Created</dt>
              <dd>{new Date(job.created_at).toLocaleString()}</dd>
            </div>
          </dl>

          {showVideo && videoSrc && (
            <section className="space-y-2">
              <h2 className="text-lg font-semibold">Output video</h2>
              <video
                key={videoSrc}
                controls
                playsInline
                className="w-full max-w-sm rounded-lg bg-black border border-gray-700"
                src={videoSrc}
              />
              {job.production?.outputPath && (
                <p className="text-xs text-gray-500 font-mono break-all">{job.production.outputPath}</p>
              )}
            </section>
          )}

          {job.production?.providersUsed && (
            <section>
              <h2 className="text-lg font-semibold mb-2">Providers</h2>
              <ul className="text-sm text-gray-300 space-y-1">
                {Object.entries(job.production.providersUsed).map(([k, v]) => (
                  <li key={k}>
                    <span className="text-gray-500">{k}:</span> {v}
                  </li>
                ))}
              </ul>
            </section>
          )}

          {agents.length > 0 && (
            <section>
              <h2 className="text-lg font-semibold mb-2">12-Agent Intelligence</h2>
              <p className="text-xs text-gray-500 mb-3">
                FreeLLM / template / live pipeline · $0 ·{" "}
                {agents.filter((a) => a.status === "ran").length} ran ·{" "}
                {agents.filter((a) => a.status === "skipped").length} skipped
              </p>
              <ol className="space-y-2 text-sm border border-gray-700 rounded-lg p-3 bg-gray-950/40">
                {agents.map((a, i) => (
                  <li
                    key={`${a.agent}-${i}`}
                    className="flex flex-wrap items-baseline gap-x-2 gap-y-1 border-b border-gray-800 pb-2 last:border-0 last:pb-0"
                  >
                    <span className="text-gray-500 font-mono w-5">{i + 1}.</span>
                    <span
                      className={
                        a.status === "ran"
                          ? "text-green-400"
                          : a.status === "skipped"
                            ? "text-yellow-400"
                            : "text-gray-400"
                      }
                    >
                      {a.status}
                    </span>
                    <span className="font-medium">{a.agent}</span>
                    {a.stage && <span className="text-gray-500">[{a.stage}]</span>}
                    {a.providerHints && a.providerHints.length > 0 && (
                      <span className="text-xs text-cyan-600/90">
                        {a.providerHints.join(", ")}
                      </span>
                    )}
                    {a.reason && <span className="text-gray-500 w-full pl-7">— {a.reason}</span>}
                  </li>
                ))}
              </ol>
            </section>
          )}

          {job.error_message && (
            <div className="bg-red-900/20 border border-red-700 rounded-lg p-3 text-red-200 text-sm">
              {job.error_message}
            </div>
          )}

          <p className="text-xs text-gray-500">
            Create → <code>free-produce</code> → 12-agent <code>freeOnlyLive</code>. Soft caps:{" "}
            <code>docs/FREE_IMAGE_SOFT_CAPS.md</code>
          </p>
        </div>
      )}
    </main>
  );
}
