"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { parseFetchJson } from "@/lib/parseFetchJson";

export const M69_OPS_VIEWS = [
  { id: "overview", num: 1, label: "System Overview" },
  { id: "create", num: 2, label: "Create Video" },
  { id: "active-jobs", num: 3, label: "Active Jobs" },
  { id: "job-history", num: 4, label: "Job History" },
  { id: "batches", num: 5, label: "Batch Jobs" },
  { id: "workflows", num: 6, label: "Workflow Explorer" },
  { id: "scheduler", num: 7, label: "Resource Scheduler" },
  { id: "workers", num: 8, label: "Worker Monitor" },
  { id: "artifacts", num: 9, label: "Artifact Registry" },
  { id: "knowledge", num: 10, label: "Knowledge Traceability" },
  { id: "templates", num: 11, label: "Template Registry" },
  { id: "analytics", num: 12, label: "Production Analytics" },
  { id: "health", num: 13, label: "System Health" },
  { id: "traces", num: 14, label: "Distributed Traces" },
  { id: "metrics", num: 15, label: "Metrics Explorer" },
  { id: "incidents", num: 16, label: "Incident Center" },
  { id: "recovery", num: 17, label: "Recovery History" },
  { id: "settings", num: 18, label: "Settings" },
] as const;

export type M69OpsViewId = (typeof M69_OPS_VIEWS)[number]["id"];

interface Envelope<T> {
  success: boolean;
  data?: T;
  error?: { code: string; message: string };
  meta?: {
    requestId: string;
    timestamp: string;
    apiVersion: string;
    pagination?: { total: number; limit: number; offset: number; returned: number; hasMore: boolean };
  };
}

interface RealtimeEventItem {
  event_id: string;
  sequence: number;
  type: string;
  timestamp: string;
  job_id: string | null;
  payload: Record<string, unknown>;
}

async function fetchV1<T>(path: string, init?: RequestInit): Promise<Envelope<T>> {
  const res = await fetch(path, { cache: "no-store", ...init });
  const parsed = await parseFetchJson<Envelope<T>>(res);
  if (!parsed.ok || !parsed.data?.success) {
    throw new Error(parsed.data?.error?.message || `HTTP ${parsed.status}`);
  }
  return parsed.data;
}

function badgeColor(status: string): string {
  const s = String(status || "").toUpperCase();
  if (s === "HEALTHY" || s === "COMPLETED" || s === "NORMAL" || s === "ALIVE" || s === "VERIFIED" || s === "PASSED") {
    return "bg-emerald-900/60 text-emerald-300 border-emerald-700";
  }
  if (s === "UNHEALTHY" || s === "FAILED" || s === "CRITICAL" || s === "BLOCKED" || s === "P0" || s === "P1") {
    return "bg-red-900/60 text-red-300 border-red-700";
  }
  if (s === "DEGRADED" || s === "ELEVATED" || s === "HIGH" || s === "PARTIAL" || s === "PAUSED" || s === "P2") {
    return "bg-amber-900/60 text-amber-300 border-amber-700";
  }
  return "bg-blue-900/60 text-blue-300 border-blue-700";
}

export function M69UnifiedOpsDashboard() {
  const [view, setView] = useState<M69OpsViewId>("overview");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [payload, setPayload] = useState<any>(null);
  const [search, setSearch] = useState("");
  const [liveMode, setLiveMode] = useState<"sse" | "polling" | "disconnected">("disconnected");
  const [liveEvents, setLiveEvents] = useState<RealtimeEventItem[]>([]);
  const lastSeqRef = useRef<number>(0);

  const loadView = useCallback(async (targetView: M69OpsViewId, q = "") => {
    setLoading(true);
    setError(null);
    const qs = q.trim() ? `&q=${encodeURIComponent(q.trim())}` : "";
    try {
      let endpoint = "/api/v1/overview";
      switch (targetView) {
        case "overview":
          endpoint = "/api/v1/overview";
          break;
        case "create":
          endpoint = "/api/v1/create/capabilities";
          break;
        case "active-jobs":
          endpoint = `/api/v1/jobs?active=1&limit=50${qs}`;
          break;
        case "job-history":
          endpoint = `/api/v1/jobs?limit=50${qs}`;
          break;
        case "batches":
          endpoint = "/api/v1/batches?limit=50";
          break;
        case "workflows":
          endpoint = "/api/v1/workflows/executions?limit=50";
          break;
        case "scheduler":
          endpoint = "/api/v1/scheduler";
          break;
        case "workers":
          endpoint = "/api/v1/observability/workers";
          break;
        case "artifacts":
          endpoint = `/api/v1/artifacts?limit=50${qs}`;
          break;
        case "knowledge":
          endpoint = `/api/v1/knowledge/overview?${qs.replace(/^&/, "")}`;
          break;
        case "templates":
          endpoint = `/api/v1/templates?limit=50${qs}`;
          break;
        case "analytics":
          endpoint = "/api/v1/analytics";
          break;
        case "health":
          endpoint = "/api/v1/observability/health?refresh=1";
          break;
        case "traces":
          endpoint = "/api/v1/observability/traces?limit=40";
          break;
        case "metrics":
          endpoint = "/api/v1/observability/metrics?limit=50";
          break;
        case "incidents":
          endpoint = "/api/v1/observability/incidents?limit=50";
          break;
        case "recovery":
          endpoint = "/api/v1/observability/recovery?limit=50";
          break;
        case "settings":
          endpoint = "/api/v1";
          break;
      }
      const env = await fetchV1<any>(endpoint);
      setPayload(env);
    } catch (e) {
      setPayload(null);
      setError(e instanceof Error ? e.message : "Failed to load operations data");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadView(view, search);
  }, [view, loadView]);

  // Real-time SSE connection with automatic polling fallback
  useEffect(() => {
    let closed = false;
    let pollTimer: ReturnType<typeof setInterval> | null = null;
    let es: EventSource | null = null;

    const pushEvents = (incoming: RealtimeEventItem[]) => {
      if (incoming.length === 0) return;
      for (const ev of incoming) {
        if (ev.sequence > lastSeqRef.current) lastSeqRef.current = ev.sequence;
      }
      setLiveEvents((prev) => {
        const map = new Map<string, RealtimeEventItem>();
        for (const e of [...incoming, ...prev]) map.set(e.event_id, e);
        return Array.from(map.values())
          .sort((a, b) => b.sequence - a.sequence)
          .slice(0, 25);
      });
    };

    const startPollingFallback = () => {
      if (closed || pollTimer) return;
      setLiveMode("polling");
      const pollOnce = async () => {
        try {
          const env = await fetchV1<{ events: RealtimeEventItem[]; latestSequence: number }>(
            `/api/v1/events?afterSequence=${lastSeqRef.current}&limit=25`
          );
          if (!closed && env.data?.events) pushEvents(env.data.events);
        } catch {
          if (!closed) setLiveMode("disconnected");
        }
      };
      void pollOnce();
      pollTimer = setInterval(() => void pollOnce(), 8000);
    };

    if (typeof window !== "undefined" && "EventSource" in window) {
      try {
        es = new EventSource("/api/v1/events/stream");
        es.onopen = () => {
          if (!closed) setLiveMode("sse");
        };
        es.onerror = () => {
          if (es) {
            es.close();
            es = null;
          }
          startPollingFallback();
        };
        const eventTypes = [
          "JOB_CREATED", "JOB_STAGE_CHANGED", "JOB_PAUSED", "JOB_RESUMED",
          "JOB_CANCELLED", "JOB_COMPLETED", "JOB_FAILED", "INCIDENT_CREATED",
          "INCIDENT_UPDATED", "RECOVERY_COMPLETED", "ARTIFACT_VERIFIED", "QC_COMPLETED",
        ];
        for (const t of eventTypes) {
          es.addEventListener(t, (msg: MessageEvent) => {
            try {
              const ev = JSON.parse(msg.data) as RealtimeEventItem;
              pushEvents([ev]);
            } catch {
              /* ignore malformed frame */
            }
          });
        }
      } catch {
        startPollingFallback();
      }
    } else {
      startPollingFallback();
    }

    return () => {
      closed = true;
      if (es) es.close();
      if (pollTimer) clearInterval(pollTimer);
    };
  }, []);

  const data = payload?.data;

  return (
    <section className="rounded-2xl bg-gray-950 border border-gray-800 p-4 md:p-6 space-y-5 mb-8">
      {/* Top Command Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-gray-800 pb-4">
        <div>
          <div className="text-xs font-mono text-blue-400">M6.9 UNIFIED PLATFORM API v1 · 18 OPERATIONAL VIEWS</div>
          <h2 className="text-xl md:text-2xl font-bold text-white">Universal Education AI — Operations Dashboard</h2>
        </div>
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span className={`px-2.5 py-1 rounded-full border font-mono ${
            liveMode === "sse"
              ? "bg-emerald-950 text-emerald-300 border-emerald-700"
              : liveMode === "polling"
                ? "bg-blue-950 text-blue-300 border-blue-700"
                : "bg-gray-900 text-gray-400 border-gray-700"
          }`}>
            Live: {liveMode === "sse" ? "SSE Connected" : liveMode === "polling" ? "Polling Fallback" : "Connecting"}
          </span>
          <a
            href="/api/v1/openapi.json"
            target="_blank"
            rel="noreferrer"
            className="px-3 py-1 rounded bg-gray-800 hover:bg-gray-700 text-gray-200 font-mono"
          >
            OpenAPI v1
          </a>
          <button
            onClick={() => void loadView(view, search)}
            className="px-3 py-1 rounded bg-blue-700 hover:bg-blue-600 text-white font-medium"
          >
            Refresh
          </button>
        </div>
      </div>

      {/* Responsive Layout: Sidebar (desktop) + Horizontal Pills (mobile) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <nav aria-label="Operations Dashboard Views" className="lg:col-span-3 flex lg:flex-col gap-1.5 overflow-x-auto pb-2 lg:pb-0">
          {M69_OPS_VIEWS.map((v) => (
            <button
              key={v.id}
              onClick={() => setView(v.id)}
              className={`shrink-0 text-left px-3 py-2 rounded-lg text-xs font-medium transition flex items-center justify-between gap-2 ${
                view === v.id
                  ? "bg-blue-600 text-white"
                  : "bg-gray-900 text-gray-300 hover:bg-gray-800 border border-gray-800"
              }`}
            >
              <span>{v.num}. {v.label}</span>
            </button>
          ))}
        </nav>

        {/* Active View Content */}
        <div className="lg:col-span-9 space-y-4 min-w-0">
          {(view === "job-history" || view === "active-jobs" || view === "artifacts" || view === "knowledge" || view === "templates") && (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void loadView(view, search);
              }}
              className="flex gap-2"
            >
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder={`Filter ${view}…`}
                className="flex-1 bg-gray-900 border border-gray-700 rounded-lg px-3 py-1.5 text-xs text-white"
              />
              <button type="submit" className="px-3 py-1.5 rounded-lg bg-gray-800 hover:bg-gray-700 text-xs">
                Search
              </button>
            </form>
          )}

          {loading && (
            <div className="p-8 rounded-xl bg-gray-900 border border-gray-800 text-center text-xs text-gray-400 animate-pulse">
              Loading live backend data from /api/v1…
            </div>
          )}

          {error && !loading && (
            <div className="p-4 rounded-xl bg-red-950/50 border border-red-800 text-xs text-red-200 flex items-center justify-between gap-3">
              <span>Error: {error}</span>
              <button onClick={() => void loadView(view, search)} className="px-3 py-1 rounded bg-red-800 hover:bg-red-700">
                Retry
              </button>
            </div>
          )}

          {!loading && !error && data && (
            <div className="space-y-4 text-xs">
              {/* 1. System Overview */}
              {view === "overview" && (
                <>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                    <div className="p-3 rounded-xl bg-gray-900 border border-gray-800">
                      <div className="text-gray-400">System Health</div>
                      <div className={`mt-1 inline-block px-2 py-0.5 rounded border font-semibold ${badgeColor(data.health?.overall_status)}`}>
                        {data.health?.overall_status || "UNKNOWN"}
                      </div>
                    </div>
                    <div className="p-3 rounded-xl bg-gray-900 border border-gray-800">
                      <div className="text-gray-400">Resource Pressure</div>
                      <div className={`mt-1 inline-block px-2 py-0.5 rounded border font-semibold ${badgeColor(data.pressure?.level)}`}>
                        {data.pressure?.level || "UNKNOWN"}
                      </div>
                    </div>
                    <div className="p-3 rounded-xl bg-gray-900 border border-gray-800">
                      <div className="text-gray-400">Jobs (Active / Total)</div>
                      <div className="mt-1 text-lg font-bold">{data.counters?.activeJobs ?? 0} / {data.counters?.totalJobs ?? 0}</div>
                    </div>
                    <div className="p-3 rounded-xl bg-gray-900 border border-gray-800">
                      <div className="text-gray-400">Open Incidents / Recoveries</div>
                      <div className="mt-1 text-lg font-bold">{data.counters?.openIncidents ?? 0} / {data.counters?.recoveryRuns ?? 0}</div>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                    <div className="p-3 rounded-lg bg-gray-900 border border-gray-800">Completed Jobs: <strong>{data.counters?.completedJobs ?? 0}</strong></div>
                    <div className="p-3 rounded-lg bg-gray-900 border border-gray-800">Artifacts: <strong>{data.counters?.artifacts ?? 0}</strong></div>
                    <div className="p-3 rounded-lg bg-gray-900 border border-gray-800">Claims: <strong>{data.counters?.claims ?? 0}</strong></div>
                    <div className="p-3 rounded-lg bg-gray-900 border border-gray-800">Templates: <strong>{data.counters?.templates ?? 0}</strong></div>
                  </div>

                  <div className="bg-gray-900 border border-gray-800 rounded-xl p-4 space-y-2">
                    <div className="flex justify-between items-center">
                      <h3 className="font-semibold">Recent Unified Production Jobs</h3>
                      <Link href="/create" className="text-blue-400 hover:underline">+ New Educational Video</Link>
                    </div>
                    {(!data.recentJobs || data.recentJobs.length === 0) ? (
                      <p className="text-gray-500">No unified production jobs yet.</p>
                    ) : (
                      <div className="space-y-1.5">
                        {data.recentJobs.map((j: any) => (
                          <Link
                            key={j.create_job_id}
                            href={`/jobs/${encodeURIComponent(j.create_job_id)}`}
                            className="flex flex-wrap items-center justify-between gap-2 p-2.5 rounded-lg bg-gray-950 hover:bg-gray-800 border border-gray-800"
                          >
                            <div>
                              <div className="font-medium text-white">{j.request?.topic}</div>
                              <div className="font-mono text-gray-500">{j.create_job_id} · {j.detected_domain || j.request?.domain}</div>
                            </div>
                            <span className={`px-2 py-0.5 rounded border ${badgeColor(j.status)}`}>{j.status} ({j.progress_pct}%)</span>
                          </Link>
                        ))}
                      </div>
                    )}
                  </div>
                </>
              )}

              {/* 2. Create Video */}
              {view === "create" && (
                <div className="bg-gray-900 border border-gray-800 rounded-xl p-5 space-y-4">
                  <div className="flex flex-wrap justify-between items-center gap-2">
                    <div>
                      <h3 className="text-base font-semibold">Unified M4 × M6 Video Production Studio</h3>
                      <p className="text-gray-400">All domain capabilities below are queried live from /api/v1/create/capabilities.</p>
                    </div>
                    <Link href="/create" className="px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-500 text-white font-semibold">
                      Open Full Create Studio →
                    </Link>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                    {(data.domains || []).map((d: any) => (
                      <div key={d.domain} className="p-2.5 rounded bg-gray-950 border border-gray-800">
                        <div className="flex justify-between">
                          <span className="font-semibold capitalize">{d.domain.replace(/_/g, " ")}</span>
                          <span className={`px-1.5 rounded border ${badgeColor(d.status)}`}>{d.status}</span>
                        </div>
                        <div className="text-gray-400 mt-1">{d.note}</div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* 3 & 4. Active Jobs / Job History */}
              {(view === "active-jobs" || view === "job-history") && (
                <div className="bg-gray-900 border border-gray-800 rounded-xl p-4 space-y-2">
                  <div className="flex justify-between items-center">
                    <h3 className="font-semibold">
                      {view === "active-jobs" ? "Active Jobs" : "Job History"} ({payload?.meta?.pagination?.total ?? data.jobs?.length ?? 0})
                    </h3>
                    <Link href="/create" className="text-blue-400 hover:underline">Submit New Job</Link>
                  </div>
                  {(!data.jobs || data.jobs.length === 0) ? (
                    <p className="text-gray-500 py-4 text-center">No matching jobs found.</p>
                  ) : (
                    <div className="space-y-2">
                      {data.jobs.map((j: any) => (
                        <Link
                          key={j.create_job_id}
                          href={`/jobs/${encodeURIComponent(j.create_job_id)}`}
                          className="flex flex-wrap items-center justify-between gap-2 p-3 rounded-lg bg-gray-950 hover:bg-gray-800 border border-gray-800"
                        >
                          <div>
                            <div className="font-semibold text-white">{j.request?.topic}</div>
                            <div className="font-mono text-gray-500">
                              {j.create_job_id} · {j.detected_domain || j.request?.domain} · {j.template_id || "auto"}
                            </div>
                          </div>
                          <div className="flex items-center gap-2">
                            <span className="font-mono text-gray-400">{j.progress_pct}%</span>
                            <span className={`px-2 py-0.5 rounded border ${badgeColor(j.status)}`}>{j.status}</span>
                          </div>
                        </Link>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {/* 5. Batch Jobs */}
              {view === "batches" && (
                <div className="bg-gray-900 border border-gray-800 rounded-xl p-4 space-y-2">
                  <h3 className="font-semibold">Multi-Job Batches ({data.batches?.length ?? 0})</h3>
                  {(!data.batches || data.batches.length === 0) ? (
                    <p className="text-gray-500 py-4 text-center">No batches submitted yet.</p>
                  ) : (
                    data.batches.map((b: any) => (
                      <div key={b.batch_id} className="p-3 rounded bg-gray-950 border border-gray-800 flex flex-wrap justify-between gap-2">
                        <div>
                          <div className="font-semibold">{b.name}</div>
                          <div className="font-mono text-gray-500">{b.batch_id} · accepted {b.accepted_count}/{b.total_requested} · policy: {b.scheduling_policy}</div>
                        </div>
                        <span className={`px-2 py-0.5 rounded border self-start ${badgeColor(b.batch_status)}`}>{b.batch_status}</span>
                      </div>
                    ))
                  )}
                </div>
              )}

              {/* 6. Workflow Explorer */}
              {view === "workflows" && (
                <div className="bg-gray-900 border border-gray-800 rounded-xl p-4 space-y-2">
                  <h3 className="font-semibold">Workflow Executions ({data.executions?.length ?? 0})</h3>
                  {(!data.executions || data.executions.length === 0) ? (
                    <p className="text-gray-500 py-4 text-center">No workflow executions recorded.</p>
                  ) : (
                    data.executions.map((ex: any) => (
                      <div key={ex.execution_id} className="p-3 rounded bg-gray-950 border border-gray-800 flex flex-wrap justify-between gap-2">
                        <div>
                          <div className="font-mono font-semibold">{ex.execution_id}</div>
                          <div className="text-gray-400">{ex.workflow_id}@{ex.workflow_version} · job: {ex.job_id}</div>
                        </div>
                        <span className={`px-2 py-0.5 rounded border self-start ${badgeColor(ex.status)}`}>{ex.status}</span>
                      </div>
                    ))
                  )}
                </div>
              )}

              {/* 7. Resource Scheduler */}
              {view === "scheduler" && (
                <div className="bg-gray-900 border border-gray-800 rounded-xl p-4 space-y-3">
                  <h3 className="font-semibold">Resource Scheduler & Admission Control</h3>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                    <div className="p-2.5 rounded bg-gray-950 border border-gray-800">Pressure: <strong>{data.admissionControl?.pressureLevel}</strong></div>
                    <div className="p-2.5 rounded bg-gray-950 border border-gray-800">Admit New Jobs: <strong>{data.admissionControl?.admitNewJobs ? "YES" : "NO"}</strong></div>
                    <div className="p-2.5 rounded bg-gray-950 border border-gray-800">Max Renders: <strong>{data.admissionControl?.effectiveMaxConcurrentRenders}</strong></div>
                    <div className="p-2.5 rounded bg-gray-950 border border-gray-800">Active Allocations: <strong>{data.activeAllocations?.length ?? 0}</strong></div>
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 font-mono">
                    <div className="p-2 rounded bg-gray-950 border border-gray-800">CPU: {data.resources?.summary?.cpu_utilization_pct ?? "—"}% ({data.resources?.summary?.cpu_status})</div>
                    <div className="p-2 rounded bg-gray-950 border border-gray-800">RAM: {data.resources?.summary?.ram_used_pct}% ({data.resources?.summary?.ram_available_mb} MB free)</div>
                    <div className="p-2 rounded bg-gray-950 border border-gray-800">GPU: {data.resources?.summary?.gpu_available ? "Available" : data.resources?.summary?.gpu_status}</div>
                  </div>
                </div>
              )}

              {/* 8. Worker Monitor */}
              {view === "workers" && (
                <div className="bg-gray-900 border border-gray-800 rounded-xl p-4 space-y-2">
                  <h3 className="font-semibold">Worker Health & Heartbeats ({data.workers?.length ?? 0})</h3>
                  {(!data.workers || data.workers.length === 0) ? (
                    <p className="text-gray-500">No registered workers.</p>
                  ) : (
                    data.workers.map((w: any) => (
                      <div key={w.worker_id} className="p-3 rounded bg-gray-950 border border-gray-800 flex flex-wrap justify-between gap-2">
                        <div>
                          <div className="font-mono font-semibold">{w.worker_id} ({w.worker_type})</div>
                          <div className="text-gray-400">PID: {w.pid ?? "—"} · Last heartbeat: {w.last_heartbeat_at} · Restarts: {w.restart_count}</div>
                        </div>
                        <span className={`px-2 py-0.5 rounded border self-start ${badgeColor(w.status)}`}>{w.status}</span>
                      </div>
                    ))
                  )}
                </div>
              )}

              {/* 9. Artifact Registry */}
              {view === "artifacts" && (
                <div className="bg-gray-900 border border-gray-800 rounded-xl p-4 space-y-2">
                  <h3 className="font-semibold">Universal Artifact Registry ({payload?.meta?.pagination?.total ?? data.artifacts?.length ?? 0})</h3>
                  {(!data.artifacts || data.artifacts.length === 0) ? (
                    <p className="text-gray-500">No artifacts found.</p>
                  ) : (
                    data.artifacts.slice(0, 25).map((a: any) => (
                      <div key={a.id} className="p-2.5 rounded bg-gray-950 border border-gray-800 flex flex-wrap justify-between gap-2">
                        <div>
                          <div className="font-medium">{a.name} <span className="font-mono text-gray-500">v{a.version}</span></div>
                          <div className="font-mono text-gray-500">{a.type} · job: {a.job_id} · sha256:{String(a.content_hash).slice(0, 12)}…</div>
                        </div>
                        <div className="flex flex-wrap gap-1.5 items-center">
                          <span className={`px-2 py-0.5 rounded border ${badgeColor(a.integrity_status)}`}>{a.integrity_status}</span>
                          <span className={`px-2 py-0.5 rounded border ${badgeColor(a.verification?.scientifically_validated)}`}>{a.verification?.scientifically_validated}</span>
                          <a href={`/api/v1/artifacts/${encodeURIComponent(a.id)}/download`} className="px-2 py-0.5 rounded bg-gray-800 hover:bg-gray-700">Download</a>
                        </div>
                      </div>
                    ))
                  )}
                </div>
              )}

              {/* 10. Knowledge Traceability */}
              {view === "knowledge" && (
                <div className="bg-gray-900 border border-gray-800 rounded-xl p-4 space-y-3">
                  <h3 className="font-semibold">Knowledge Traceability Engine (M6.5)</h3>
                  <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
                    <div className="p-2 rounded bg-gray-950 border border-gray-800">Entities: <strong>{data.entities?.length ?? 0}</strong></div>
                    <div className="p-2 rounded bg-gray-950 border border-gray-800">Sources: <strong>{data.sources?.length ?? 0}</strong></div>
                    <div className="p-2 rounded bg-gray-950 border border-gray-800">Evidence: <strong>{data.evidence?.length ?? 0}</strong></div>
                    <div className="p-2 rounded bg-gray-950 border border-gray-800">Claims: <strong>{data.claims?.length ?? 0}</strong></div>
                    <div className="p-2 rounded bg-gray-950 border border-gray-800">Contradictions: <strong>{data.contradictions?.length ?? 0}</strong></div>
                  </div>
                  <div className="space-y-1.5 max-h-72 overflow-y-auto">
                    {(data.claims || []).slice(0, 20).map((c: any) => (
                      <div key={c.id} className="p-2.5 rounded bg-gray-950 border border-gray-800">
                        <div className="flex justify-between gap-2">
                          <span className="font-mono text-gray-400">{c.id} · {c.domain}</span>
                          <span className={`px-2 py-0.5 rounded border ${badgeColor(c.verification_status)}`}>{c.verification_status}</span>
                        </div>
                        <p className="mt-1 text-gray-200">{c.claim_text}</p>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* 11. Template Registry */}
              {view === "templates" && (
                <div className="bg-gray-900 border border-gray-800 rounded-xl p-4 space-y-2">
                  <h3 className="font-semibold">Production Template Registry ({data.templates?.length ?? 0})</h3>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {(data.templates || []).map((t: any) => (
                      <div key={t.template_id} className="p-3 rounded bg-gray-950 border border-gray-800">
                        <div className="flex justify-between">
                          <span className="font-semibold">{t.name}</span>
                          <span className={`px-1.5 py-0.5 rounded border ${badgeColor(t.capability_status)}`}>{t.capability_status}</span>
                        </div>
                        <div className="font-mono text-gray-500 mt-0.5">{t.template_id}@{t.version} · {t.category}</div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* 12. Production Analytics */}
              {view === "analytics" && (
                <div className="bg-gray-900 border border-gray-800 rounded-xl p-4 space-y-3">
                  <h3 className="font-semibold">Real Production Analytics (Total Jobs: {data.totalJobs ?? 0})</h3>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="p-3 rounded bg-gray-950 border border-gray-800">
                      <div className="font-semibold mb-1">By Status</div>
                      {Object.entries(data.byStatus || {}).map(([k, v]) => (
                        <div key={k} className="flex justify-between font-mono"><span>{k}</span><span>{String(v)}</span></div>
                      ))}
                    </div>
                    <div className="p-3 rounded bg-gray-950 border border-gray-800">
                      <div className="font-semibold mb-1">By Domain</div>
                      {Object.entries(data.byDomain || {}).map(([k, v]: [string, any]) => (
                        <div key={k} className="flex justify-between font-mono">
                          <span>{k}</span>
                          <span>{v.completed}/{v.total} completed</span>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              )}

              {/* 13. System Health */}
              {view === "health" && (
                <div className="bg-gray-900 border border-gray-800 rounded-xl p-4 space-y-3">
                  <div className="flex justify-between items-center">
                    <h3 className="font-semibold">Multi-Layer System Health</h3>
                    <span className={`px-2 py-0.5 rounded border ${badgeColor(data.overall_status)}`}>{data.overall_status}</span>
                  </div>
                  {(["m6", "m4", "infrastructure"] as const).map((layer) => (
                    <div key={layer} className="space-y-1">
                      <div className="uppercase font-mono text-gray-400">{layer} ({data[layer]?.length ?? 0})</div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                        {(data[layer] || []).map((c: any) => (
                          <div key={c.component_id} className="p-2 rounded bg-gray-950 border border-gray-800 flex justify-between gap-2">
                            <span className="truncate" title={c.detail}>{c.name}</span>
                            <span className={`px-1.5 rounded border shrink-0 ${badgeColor(c.status)}`}>{c.status}</span>
                          </div>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {/* 14. Distributed Traces */}
              {view === "traces" && (
                <div className="bg-gray-900 border border-gray-800 rounded-xl p-4 space-y-2">
                  <h3 className="font-semibold">Distributed Job & Workflow Traces ({data.traces?.length ?? 0})</h3>
                  {(!data.traces || data.traces.length === 0) ? (
                    <p className="text-gray-500">No distributed traces recorded yet.</p>
                  ) : (
                    data.traces.map((tr: any) => (
                      <div key={tr.trace_id} className="p-2.5 rounded bg-gray-950 border border-gray-800 flex flex-wrap justify-between gap-2 font-mono">
                        <span>{tr.trace_id} · job: {tr.job_id || "—"}</span>
                        <span>{tr.span_count} spans · {tr.total_execution_ms}ms · failed: {tr.failed_span_count}</span>
                      </div>
                    ))
                  )}
                </div>
              )}

              {/* 15. Metrics Explorer */}
              {view === "metrics" && (
                <div className="bg-gray-900 border border-gray-800 rounded-xl p-4 space-y-3">
                  <h3 className="font-semibold">Real Metrics Explorer (Honest Measurement Statuses)</h3>
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                    {(data.resources?.metrics || []).map((m: any) => (
                      <div key={m.metric_id} className="p-2.5 rounded bg-gray-950 border border-gray-800">
                        <div className="flex justify-between gap-1">
                          <span className="font-mono font-semibold">{m.name}</span>
                          <span className={`px-1.5 rounded border ${badgeColor(m.status === "MEASURED" ? "VERIFIED" : "PARTIAL")}`}>{m.status}</span>
                        </div>
                        <div className="mt-1 text-gray-200 font-mono">
                          {m.value !== null ? `${m.value} ${m.unit}` : "NOT_AVAILABLE"}
                        </div>
                        <div className="text-gray-500">{m.measurement_source}</div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* 16. Incident Center */}
              {view === "incidents" && (
                <div className="bg-gray-900 border border-gray-800 rounded-xl p-4 space-y-2">
                  <h3 className="font-semibold">Incident Center & RCA ({data.incidents?.length ?? 0})</h3>
                  {(!data.incidents || data.incidents.length === 0) ? (
                    <p className="text-emerald-400 py-4 text-center">No operational incidents recorded.</p>
                  ) : (
                    data.incidents.map((inc: any) => (
                      <div key={inc.incident_id} className="p-3 rounded bg-gray-950 border border-gray-800 space-y-1">
                        <div className="flex justify-between gap-2">
                          <span className="font-semibold">{inc.severity} · {inc.title}</span>
                          <span className={`px-2 py-0.5 rounded border ${badgeColor(inc.status)}`}>{inc.status}</span>
                        </div>
                        <div className="text-gray-400">{inc.suspected_cause}</div>
                      </div>
                    ))
                  )}
                </div>
              )}

              {/* 17. Recovery History */}
              {view === "recovery" && (
                <div className="bg-gray-900 border border-gray-800 rounded-xl p-4 space-y-2">
                  <h3 className="font-semibold">Autonomous Recovery History ({data.recovery_history?.length ?? 0})</h3>
                  {(!data.recovery_history || data.recovery_history.length === 0) ? (
                    <p className="text-gray-500 py-4 text-center">No recovery runs recorded yet.</p>
                  ) : (
                    data.recovery_history.map((r: any) => (
                      <div key={r.recovery_id} className="p-3 rounded bg-gray-950 border border-gray-800 space-y-1">
                        <div className="flex justify-between font-mono">
                          <span>{r.action_type} · job: {r.job_id} (attempt {r.attempt}/{r.max_attempts})</span>
                          <span className={`px-2 py-0.5 rounded border ${badgeColor(r.status)}`}>{r.status}</span>
                        </div>
                        <div className="text-gray-400">{r.verification_detail}</div>
                      </div>
                    ))
                  )}
                </div>
              )}

              {/* 18. Settings & API Contract */}
              {view === "settings" && (
                <div className="bg-gray-900 border border-gray-800 rounded-xl p-4 space-y-3">
                  <div className="flex justify-between items-center">
                    <h3 className="font-semibold">Platform API Contract & Settings</h3>
                    <Link href="/settings" className="px-3 py-1 rounded bg-blue-700 hover:bg-blue-600 text-white">
                      Open Full Settings Page →
                    </Link>
                  </div>
                  <div className="font-mono text-gray-300">
                    API Version: {data.apiVersion} · Schema: {data.schemaVersion} · Implemented Routes: {data.routeCount}
                  </div>
                  <div className="space-y-1">
                    {(data.deprecatedLegacyPrefixes || []).map((p: any) => (
                      <div key={p.legacyPrefix} className="p-2 rounded bg-gray-950 border border-gray-800 font-mono flex justify-between">
                        <span>{p.legacyPrefix} → {p.replacement}</span>
                        <span className="text-emerald-400">{p.status}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Live Event Stream Ticker */}
          <div className="bg-gray-900/70 border border-gray-800 rounded-xl p-3 space-y-1.5 text-xs">
            <div className="flex justify-between items-center text-gray-400 font-mono">
              <span>Live Platform Events ({liveEvents.length})</span>
              <span>Transport: {liveMode}</span>
            </div>
            {liveEvents.length === 0 ? (
              <div className="text-gray-500">Listening for real backend events (zero synthetic events generated)…</div>
            ) : (
              <div className="max-h-28 overflow-y-auto space-y-1 font-mono">
                {liveEvents.slice(0, 8).map((ev) => (
                  <div key={ev.event_id} className="flex justify-between gap-2 text-gray-300">
                    <span>[{ev.type}] {ev.job_id || "system"}</span>
                    <span className="text-gray-500">{ev.timestamp}</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
