"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { M69UnifiedJobDetail } from "@/components/M69UnifiedJobDetail";
import {
  isJobInFlight,
  jobDetailPollIntervalMs,
  jobStatusBadgeClass,
  produceBannerClass,
  produceBannerCopy,
  produceBannerTone,
} from "@/lib/jobsStatus";
import { parseFetchJson } from "@/lib/parseFetchJson";
import { localeTag, uiCopy } from "@/lib/uiLocale";
import { useUiLang } from "@/lib/useUiLang";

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

export default function JobDetailPage() {
  const params = useParams<{ id: string }>();
  const jobId = params?.id;
  const [lang] = useUiLang();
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

  const isUnifiedM6Job = typeof jobId === "string" && (jobId.startsWith("create-") || jobId.startsWith("m6-"));

  const load = useCallback(async () => {
    if (!jobId || isUnifiedM6Job) return;
    try {
      const res = await fetch(`/api/jobs/${encodeURIComponent(jobId)}`, {
        cache: "no-store",
      });
      const { ok, status, data } = await parseFetchJson<JobDetail & { error?: string }>(res);
      if (!ok) throw new Error(data.error || `HTTP ${status}`);
      setJob(data);
      setError("");
    } catch (e) {
      setJob(null);
      setError(e instanceof Error ? e.message : "Unknown error");
    } finally {
      setLoading(false);
    }
  }, [jobId, isUnifiedM6Job]);

  useEffect(() => {
    setJob(null);
    setError("");
    setLoading(true);
    void load();
  }, [load]);

  useEffect(() => {
    if (!job) return;
    const ms = jobDetailPollIntervalMs(job.status || "");
    if (ms == null) return;
    const t = setInterval(() => {
      void load();
    }, ms);
    return () => clearInterval(t);
  }, [job, load]);

  const agents = job?.production?.agents || [];
  const videoSrc = jobId ? `/api/jobs/${encodeURIComponent(jobId)}/video` : null;
  // Only mount <video> when BE claims an artifact — status alone is not enough.
  const showVideo = !!(job?.production?.hasVideo || job?.render?.output_url);
  const terminalWithoutVideo =
    !!job &&
    !showVideo &&
    (job.status === "completed" || job.status === "qa_failed");

  if (isUnifiedM6Job && jobId) {
    return <M69UnifiedJobDetail jobId={jobId} />;
  }

  return (
    <main className="min-h-screen bg-gray-900 text-white p-8">
      <div className="flex flex-wrap items-center justify-between gap-4 mb-6">
        <h1 className="text-3xl font-bold">{uiCopy.jobs(lang, "detailTitle")}</h1>
        <div className="flex gap-3 text-sm">
          <Link href="/jobs" className="text-teal-400 hover:text-teal-300">
            {uiCopy.jobs(lang, "backJobs")}
          </Link>
          <Link href="/create" className="text-teal-400 hover:text-teal-300">
            {uiCopy.jobs(lang, "createAnother")}
          </Link>
        </div>
      </div>

      {justProduced &&
        (() => {
          const tone = produceBannerTone({
            jobStatus: job?.status,
            asyncProduce,
          });
          return (
            <div className={`mb-6 rounded-lg p-4 text-sm border ${produceBannerClass(tone)}`}>
              {produceBannerCopy(tone, job?.status, lang)}
            </div>
          );
        })()}

      {loading && <div className="text-gray-400">{uiCopy.jobs(lang, "loadingDetail")}</div>}
      {error && (
        <div className="bg-red-900/30 border border-red-600 rounded-lg p-4 text-red-300 mb-6">
          {error}
        </div>
      )}

      {job && (
        <div className="max-w-3xl space-y-6">
          <div className="flex items-center gap-3">
            <span
              className={`inline-block px-3 py-1 rounded-full text-xs font-medium ${jobStatusBadgeClass(job.status)}`}
            >
              {job.status}
              {isJobInFlight(job.status) ? uiCopy.jobs(lang, "asyncMark") : ""}
            </span>
            {job.production?.currentStage && (
              <span className="text-xs text-gray-400">stage: {job.production.currentStage}</span>
            )}
            {isJobInFlight(job.status) && (
              <span className="text-xs text-amber-200/90">{uiCopy.jobs(lang, "autoRefresh")}</span>
            )}
          </div>

          {job.status === "qa_failed" && (
            <p className="text-sm text-amber-100/95 border border-amber-800/50 rounded-lg px-3 py-2 bg-amber-950/20">
              {uiCopy.jobs(lang, "qaFailedBanner")}
            </p>
          )}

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
              <dd>
                {typeof job.production?.qualityScore === "number" &&
                Number.isFinite(job.production.qualityScore)
                  ? job.production.qualityScore
                  : "—"}
              </dd>
            </div>
            <div>
              <dt className="text-gray-400">Created</dt>
              <dd>
                {Number.isFinite(Date.parse(job.created_at))
                  ? new Date(job.created_at).toLocaleString(localeTag(lang))
                  : "—"}
              </dd>
            </div>
            <div>
              <dt className="text-gray-400">Updated</dt>
              <dd>
                {job.updated_at && Number.isFinite(Date.parse(job.updated_at))
                  ? new Date(job.updated_at).toLocaleString(localeTag(lang))
                  : "—"}
              </dd>
            </div>
            <div>
              <dt className="text-gray-400">Duration target</dt>
              <dd>
                {typeof job.duration_target === "number" && Number.isFinite(job.duration_target)
                  ? `${job.duration_target}s`
                  : "—"}
              </dd>
            </div>
          </dl>

          {showVideo && videoSrc && (
            <section className="space-y-2">
              <h2 className="text-lg font-semibold">
                {uiCopy.jobs(lang, "outputVideo")}
                {job.status === "qa_failed" ? (
                  <span className="ml-2 text-xs font-normal text-amber-300">
                    {uiCopy.jobs(lang, "qaFailedHint")}
                  </span>
                ) : null}
              </h2>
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

          {terminalWithoutVideo && (
            <p className="text-sm text-amber-200/90 border border-amber-800/50 rounded-lg px-3 py-2 bg-amber-950/20">
              {uiCopy.jobs(lang, "noMp4", { status: job.status })}
            </p>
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
              <h2 className="text-lg font-semibold mb-2">Pipeline agent intelligence</h2>
              <p className="text-xs text-gray-500 mb-3">
                Cinematic free pipeline · $0 ·{" "}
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

          <p className="text-xs text-gray-500">{uiCopy.jobs(lang, "foot")}</p>
        </div>
      )}
    </main>
  );
}
