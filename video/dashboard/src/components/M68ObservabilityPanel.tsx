"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import { parseFetchJson } from "../lib/parseFetchJson";

type HealthStatus = "HEALTHY" | "DEGRADED" | "UNHEALTHY" | "UNKNOWN" | "NOT_CONFIGURED";
type MeasurementStatus = "MEASURED" | "ESTIMATED" | "UNKNOWN" | "NOT_AVAILABLE";

interface MetricRecord {
  metric_id: string;
  name: string;
  category: string;
  value: number | null;
  unit: string;
  timestamp: string;
  measurement_source: string;
  collection_method: string;
  status: MeasurementStatus;
  sampling_interval_ms: number | null;
  job_id?: string | null;
  labels?: Record<string, string | number | boolean | null>;
}

interface ComponentHealth {
  component_id: string;
  name: string;
  layer: "M6" | "M4" | "INFRASTRUCTURE";
  status: HealthStatus;
  process_alive: boolean | null;
  process_responsive: boolean | null;
  dependency_available: boolean | null;
  production_capability_verified: boolean | null;
  latency_ms: number;
  checked_at: string;
  detail: string;
}

interface IncidentRecord {
  incident_id: string;
  severity: "P0" | "P1" | "P2" | "P3";
  status: string;
  category: string;
  title: string;
  occurrence_count: number;
  affected_jobs: string[];
  affected_workflows: string[];
  affected_workers: string[];
  affected_artifacts: string[];
  first_observed: string;
  last_observed: string;
  suspected_cause: string;
  confirmed_cause: string | null;
  mitigation: string | null;
  recovery_action: string | null;
  resolution_evidence: string | null;
  diagnosis_id: string | null;
}

interface DiagnosisReport {
  diagnosis_id: string;
  incident_id: string | null;
  category: string;
  status: "CONFIRMED" | "STRONGLY_SUSPECTED" | "POSSIBLE" | "UNKNOWN";
  suspected_cause: string;
  supporting_evidence: string[];
  contradicting_evidence: string[];
  affected_components: string[];
  affected_jobs: string[];
  confidence: number;
  unknown_information: string[];
  recommended_action: string;
  created_at: string;
}

interface RecoveryRun {
  recovery_id: string;
  incident_id: string | null;
  job_id: string;
  workflow_execution_id: string | null;
  node_id: string | null;
  action_type: string;
  attempt: number;
  max_attempts: number;
  backoff_ms: number;
  status: string;
  preserved_checkpoints: string[];
  regenerated_stages: string[];
  verification_detail: string;
  reason: string;
  started_at: string;
  completed_at: string | null;
}

interface TraceSummary {
  trace_id: string;
  correlation_id: string;
  job_id: string | null;
  workflow_id: string | null;
  started_at: string;
  ended_at: string | null;
  total_queue_wait_ms: number;
  total_execution_ms: number;
  span_count: number;
  failed_span_count: number;
  spans: Array<{
    span_id: string;
    stage_name: string;
    kind: string;
    node_id: string | null;
    attempt: number;
    queue_wait_ms: number;
    execution_duration_ms: number | null;
    status: string;
    error_message: string | null;
  }>;
}

interface M4ProdMetric {
  job_id: string;
  recorded_at: string;
  research: {
    duration_ms: number | null;
    source_count: number;
    consulted_source_count: number;
    research_failures: number;
    evidence_validation_failures: number;
  };
  script: {
    duration_ms: number | null;
    validation_failures: number;
    unsupported_claims: number;
    revision_count: number;
    segment_count: number;
  };
  visualization: {
    scene_generation_duration_ms: number | null;
    frame_generation_duration_ms: number | null;
    simulation_failures: number;
    unsupported_domain: boolean;
  };
  animation: {
    duration_ms: number | null;
    frame_count: number | null;
    frame_generation_errors: number;
    motion_validation_failures: number;
  };
  audio: {
    narration_duration_sec: number | null;
    generation_duration_ms: number | null;
    decoding_failures: number;
    silence_detected: boolean | null;
    quality_warnings: number;
  };
  subtitles: {
    generation_duration_ms: number | null;
    cue_count: number;
    out_of_range_cues: number;
    timing_mismatches: number;
  };
  rendering: {
    duration_ms: number | null;
    encoding_profile: string | null;
    frame_rate: number | null;
    resolution: string | null;
    video_bitrate_bps: number | null;
    audio_bitrate_bps: number | null;
    ffmpeg_exit_code: number | null;
    render_failures: number;
  };
  quality_control: {
    technical_qc_verdict: string;
    scientific_qc_verdict: string;
    human_review_status: string;
    integrity_status: string;
    failed_quality_gates: string[];
  };
}

interface WorkerRec {
  worker_id: string;
  worker_type: string;
  pid: number | null;
  status: string;
  current_job_id: string | null;
  last_heartbeat_at: string;
  restart_count: number;
  meta: Record<string, unknown>;
}

interface LogRec {
  log_id: string;
  timestamp: string;
  level: string;
  component: string;
  job_id: string | null;
  workflow_id: string | null;
  node_id: string | null;
  worker_id: string | null;
  trace_id: string | null;
  error_category: string | null;
  message: string;
}

interface OverviewPayload {
  version: "M6.8";
  generated_at: string;
  health: {
    overall_status: HealthStatus;
    checked_at: string;
    cached: boolean;
    m6: ComponentHealth[];
    m4: ComponentHealth[];
    infrastructure: ComponentHealth[];
  };
  resources: {
    captured_at: string;
    metrics: MetricRecord[];
    summary: {
      cpu_utilization_pct: number | null;
      cpu_status: MeasurementStatus;
      cpu_cores: number;
      ram_total_mb: number;
      ram_used_mb: number;
      ram_available_mb: number;
      ram_used_pct: number;
      process_rss_mb: number;
      gpu_available: boolean;
      gpu_utilization_pct: number | null;
      gpu_status: MeasurementStatus;
      vram_used_mb: number | null;
      vram_available_mb: number | null;
      disk_total_gb: number | null;
      disk_free_gb: number | null;
      disk_used_pct: number | null;
      disk_status: MeasurementStatus;
      artifact_storage_bytes: number;
      active_workers: number;
      ffmpeg_process_count: number | null;
      ffprobe_process_count: number | null;
      inference_process_count: number | null;
      network_error_count: number;
    };
  };
  pressure: {
    evaluated_at: string;
    level: string;
    admit_new_jobs: boolean;
    effective_max_concurrent_renders: number;
    delay_gpu_operations: boolean;
    use_cpu_fallback: boolean;
    pause_low_priority_jobs: boolean;
    expired_leases_released: number;
    active_actions: string[];
    reasons: string[];
    cooldown_active_until: string | null;
  };
  scheduler: {
    config: { maxConcurrentJobs: number; maxConcurrentRenders: number; maxQueueDepth: number };
    activeJobLeases: Array<{ leaseId: string; jobId: string }>;
    activeRenderLeases: Array<{ leaseId: string; jobId: string }>;
    queuedJobCount: number;
    queuedRenderCount: number;
  };
  workers: WorkerRec[];
  recent_traces: TraceSummary[];
  recent_logs: LogRec[];
  m4_production_metrics: M4ProdMetric[];
  artifact_storage: {
    total_artifacts: number;
    active_artifacts: number;
    unique_blobs: number;
    logical_bytes: number;
    physical_dedup_bytes: number;
    by_integrity: Record<string, number>;
  };
  traceability_overview: {
    totals: {
      entities: number;
      sources: number;
      evidence: number;
      claims: number;
      contradictions: number;
    };
  };
  incidents: IncidentRecord[];
  diagnoses: DiagnosisReport[];
  recovery_history: RecoveryRun[];
  historical_metrics: MetricRecord[];
}

type ViewKey =
  | "overview"
  | "m4_health"
  | "m6_health"
  | "active_jobs"
  | "workflow_traces"
  | "worker_health"
  | "resource_monitoring"
  | "queue_monitoring"
  | "rendering_monitoring"
  | "artifact_integrity"
  | "scientific_qc"
  | "incident_center"
  | "root_cause"
  | "recovery_history"
  | "historical_metrics";

const VIEW_TABS: Array<{ id: ViewKey; label: string }> = [
  { id: "overview", label: "1. System Overview" },
  { id: "m4_health", label: "2. M4 Production Health" },
  { id: "m6_health", label: "3. M6 Platform Health" },
  { id: "active_jobs", label: "4. Active Jobs" },
  { id: "workflow_traces", label: "5. Workflow Traces" },
  { id: "worker_health", label: "6. Worker Health" },
  { id: "resource_monitoring", label: "7. Resource Monitoring" },
  { id: "queue_monitoring", label: "8. Queue Monitoring" },
  { id: "rendering_monitoring", label: "9. Rendering Monitoring" },
  { id: "artifact_integrity", label: "10. Artifact Integrity" },
  { id: "scientific_qc", label: "11. Scientific QC" },
  { id: "incident_center", label: "12. Incident Center" },
  { id: "root_cause", label: "13. Root Cause Diagnostics" },
  { id: "recovery_history", label: "14. Recovery History" },
  { id: "historical_metrics", label: "15. Historical Metrics" },
];

function statusBadge(status: string): string {
  const s = status.toUpperCase();
  if (
    s === "HEALTHY" ||
    s === "MEASURED" ||
    s === "VERIFIED_RECOVERED" ||
    s === "RESOLVED" ||
    s === "CLOSED" ||
    s === "ALIVE" ||
    s === "PASSED" ||
    s === "NORMAL" ||
    s === "OK"
  ) {
    return "border-emerald-700 bg-emerald-950/50 text-emerald-300";
  }
  if (
    s === "DEGRADED" ||
    s === "ESTIMATED" ||
    s === "ELEVATED" ||
    s === "HIGH" ||
    s === "TRIAGED" ||
    s === "INVESTIGATING" ||
    s === "MITIGATING" ||
    s === "RECOVERING" ||
    s === "STRONGLY_SUSPECTED" ||
    s === "P2"
  ) {
    return "border-amber-700 bg-amber-950/50 text-amber-300";
  }
  if (
    s === "UNHEALTHY" ||
    s === "CRITICAL" ||
    s === "P0" ||
    s === "P1" ||
    s === "FAILED" ||
    s === "REFUSED" ||
    s === "CRASHED" ||
    s === "HEARTBEAT_LOST" ||
    s === "BLOCKED" ||
    s === "CONFIRMED"
  ) {
    return "border-rose-700 bg-rose-950/50 text-rose-300";
  }
  return "border-slate-600 bg-slate-900 text-slate-300";
}

function MetricCard({ m }: { m: MetricRecord }) {
  const displayVal =
    m.value === null || m.status === "NOT_AVAILABLE" || m.status === "UNKNOWN"
      ? m.status
      : `${Number.isInteger(m.value) ? m.value : Number(m.value).toFixed(2)} ${m.unit}`;
  return (
    <div className="rounded-lg border border-slate-800 bg-slate-950 p-3 text-xs space-y-1">
      <div className="flex items-center justify-between gap-2">
        <span className="font-semibold text-slate-200 font-mono text-[11px]">{m.name}</span>
        <span className={`rounded border px-1.5 py-0.5 font-mono text-[10px] ${statusBadge(m.status)}`}>
          {m.status}
        </span>
      </div>
      <div className="text-base font-mono font-bold text-cyan-200">{displayVal}</div>
      <div className="text-[10px] text-slate-400">
        Source: <span className="font-mono">{m.measurement_source}</span> ({m.collection_method})
      </div>
      <div className="text-[10px] text-slate-500 font-mono">
        {m.timestamp} · interval={m.sampling_interval_ms ?? "—"}ms
      </div>
    </div>
  );
}

export default function M68ObservabilityPanel() {
  const [data, setData] = useState<OverviewPayload | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [activeView, setActiveView] = useState<ViewKey>("overview");

  // Required 9 filters
  const [timeRange, setTimeRange] = useState<"all" | "15m" | "1h" | "24h">("all");
  const [jobFilter, setJobFilter] = useState("");
  const [workflowFilter, setWorkflowFilter] = useState("");
  const [workerFilter, setWorkerFilter] = useState("");
  const [componentFilter, setComponentFilter] = useState("");
  const [severityFilter, setSeverityFilter] = useState("");
  const [errorCategoryFilter, setErrorCategoryFilter] = useState("");
  const [incidentFilter, setIncidentFilter] = useState("");
  const [templateFilter, setTemplateFilter] = useState("");

  const load = useCallback(async (forceRefresh = false) => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`/api/m6/observability/overview${forceRefresh ? "?refresh=1" : ""}`, {
        cache: "no-store",
      });
      const parsed = await parseFetchJson<OverviewPayload>(res);
      if (parsed.ok && parsed.data) {
        setData(parsed.data);
      } else {
        setError(`HTTP ${res.status}`);
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load(false);
  }, [load]);

  const cutoffMs = useMemo(() => {
    if (timeRange === "all") return 0;
    const now = Date.now();
    if (timeRange === "15m") return now - 15 * 60_000;
    if (timeRange === "1h") return now - 60 * 60_000;
    return now - 24 * 60 * 60_000;
  }, [timeRange]);

  const withinTime = useCallback(
    (iso?: string | null) => {
      if (!cutoffMs || !iso) return true;
      const t = Date.parse(iso);
      return Number.isNaN(t) ? true : t >= cutoffMs;
    },
    [cutoffMs]
  );

  const filteredTraces = useMemo(() => {
    return (data?.recent_traces ?? []).filter((t) => {
      if (!withinTime(t.started_at)) return false;
      if (jobFilter && !(t.job_id ?? "").toLowerCase().includes(jobFilter.toLowerCase())) return false;
      if (workflowFilter && !(t.workflow_id ?? "").toLowerCase().includes(workflowFilter.toLowerCase())) return false;
      if (componentFilter && !t.spans.some((s) => s.stage_name.toLowerCase().includes(componentFilter.toLowerCase()) || s.kind.toLowerCase().includes(componentFilter.toLowerCase()))) return false;
      return true;
    });
  }, [data, withinTime, jobFilter, workflowFilter, componentFilter]);

  const filteredIncidents = useMemo(() => {
    return (data?.incidents ?? []).filter((inc) => {
      if (!withinTime(inc.last_observed)) return false;
      if (severityFilter && inc.severity !== severityFilter) return false;
      if (errorCategoryFilter && !inc.category.toLowerCase().includes(errorCategoryFilter.toLowerCase())) return false;
      if (incidentFilter && !inc.incident_id.toLowerCase().includes(incidentFilter.toLowerCase())) return false;
      if (jobFilter && !inc.affected_jobs.some((j) => j.toLowerCase().includes(jobFilter.toLowerCase()))) return false;
      if (workflowFilter && !inc.affected_workflows.some((w) => w.toLowerCase().includes(workflowFilter.toLowerCase()))) return false;
      if (workerFilter && !inc.affected_workers.some((w) => w.toLowerCase().includes(workerFilter.toLowerCase()))) return false;
      return true;
    });
  }, [data, withinTime, severityFilter, errorCategoryFilter, incidentFilter, jobFilter, workflowFilter, workerFilter]);

  const filteredDiagnoses = useMemo(() => {
    return (data?.diagnoses ?? []).filter((d) => {
      if (!withinTime(d.created_at)) return false;
      if (errorCategoryFilter && !d.category.toLowerCase().includes(errorCategoryFilter.toLowerCase())) return false;
      if (incidentFilter && !(d.incident_id ?? "").toLowerCase().includes(incidentFilter.toLowerCase())) return false;
      if (jobFilter && !d.affected_jobs.some((j) => j.toLowerCase().includes(jobFilter.toLowerCase()))) return false;
      if (componentFilter && !d.affected_components.some((c) => c.toLowerCase().includes(componentFilter.toLowerCase()))) return false;
      return true;
    });
  }, [data, withinTime, errorCategoryFilter, incidentFilter, jobFilter, componentFilter]);

  const filteredRecovery = useMemo(() => {
    return (data?.recovery_history ?? []).filter((r) => {
      if (!withinTime(r.started_at)) return false;
      if (jobFilter && !r.job_id.toLowerCase().includes(jobFilter.toLowerCase())) return false;
      if (workflowFilter && !(r.workflow_execution_id ?? "").toLowerCase().includes(workflowFilter.toLowerCase())) return false;
      if (incidentFilter && !(r.incident_id ?? "").toLowerCase().includes(incidentFilter.toLowerCase())) return false;
      return true;
    });
  }, [data, withinTime, jobFilter, workflowFilter, incidentFilter]);

  const filteredM4Prod = useMemo(() => {
    return (data?.m4_production_metrics ?? []).filter((m) => {
      if (!withinTime(m.recorded_at)) return false;
      if (jobFilter && !m.job_id.toLowerCase().includes(jobFilter.toLowerCase())) return false;
      if (templateFilter && !m.job_id.toLowerCase().includes(templateFilter.toLowerCase()) && !(m.rendering.encoding_profile ?? "").toLowerCase().includes(templateFilter.toLowerCase())) return false;
      return true;
    });
  }, [data, withinTime, jobFilter, templateFilter]);

  const filteredLogs = useMemo(() => {
    return (data?.recent_logs ?? []).filter((l) => {
      if (!withinTime(l.timestamp)) return false;
      if (jobFilter && !(l.job_id ?? "").toLowerCase().includes(jobFilter.toLowerCase())) return false;
      if (workflowFilter && !(l.workflow_id ?? "").toLowerCase().includes(workflowFilter.toLowerCase())) return false;
      if (workerFilter && !(l.worker_id ?? "").toLowerCase().includes(workerFilter.toLowerCase())) return false;
      if (componentFilter && !l.component.toLowerCase().includes(componentFilter.toLowerCase())) return false;
      if (errorCategoryFilter && !(l.error_category ?? "").toLowerCase().includes(errorCategoryFilter.toLowerCase())) return false;
      return true;
    });
  }, [data, withinTime, jobFilter, workflowFilter, workerFilter, componentFilter, errorCategoryFilter]);

  const filteredHistMetrics = useMemo(() => {
    return (data?.historical_metrics ?? []).filter((m) => {
      if (!withinTime(m.timestamp)) return false;
      if (jobFilter && !(m.job_id ?? "").toLowerCase().includes(jobFilter.toLowerCase())) return false;
      if (componentFilter && !m.measurement_source.toLowerCase().includes(componentFilter.toLowerCase()) && !m.name.toLowerCase().includes(componentFilter.toLowerCase())) return false;
      return true;
    });
  }, [data, withinTime, jobFilter, componentFilter]);

  const transitionIncident = async (incidentId: string, nextStatus: string) => {
    try {
      const res = await fetch(`/api/m6/observability/incidents/${encodeURIComponent(incidentId)}/transition`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          status: nextStatus,
          resolution_evidence: nextStatus === "RESOLVED" || nextStatus === "CLOSED" ? "Operator verified from M6.8 Operations Console" : undefined,
        }),
      });
      if (res.ok) {
        await load(false);
      }
    } catch {
      /* ignore */
    }
  };

  return (
    <section
      id="m68-observability"
      className="mt-8 rounded-2xl border border-cyan-800/80 bg-slate-900/95 p-5 space-y-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 pb-3">
        <div>
          <h2 className="text-lg font-bold text-cyan-200">
            M6.8 — Universal Observability & Autonomous Recovery Operations Console
          </h2>
          <p className="text-xs text-slate-400">
            Real persisted telemetry, distributed traces, measured host/M4 metrics (UNKNOWN/NOT_AVAILABLE explicitly labeled), 27 multi-layer health probes, incident lifecycle, evidence-based RCA, and bounded recovery history.
          </p>
        </div>
        <div className="flex items-center gap-2 text-xs">
          {data && (
            <span className={`rounded border px-2 py-1 font-mono font-semibold ${statusBadge(data.health.overall_status)}`}>
              SYSTEM: {data.health.overall_status}
            </span>
          )}
          <button
            type="button"
            disabled={loading}
            onClick={() => void load(true)}
            className="rounded-lg border border-cyan-600 bg-cyan-950/60 px-3 py-1.5 font-medium text-cyan-200 hover:bg-cyan-900/60 disabled:opacity-50"
          >
            {loading ? "Refreshing…" : "Live Refresh"}
          </button>
        </div>
      </div>

      {error && (
        <div className="rounded-lg border border-rose-700 bg-rose-950/40 p-3 text-xs text-rose-200">
          M6.8 Observability fetch error: {error}
        </div>
      )}

      {/* 9-Dimension Global Filter Bar */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2 text-xs">
        <select
          aria-label="Filter time range"
          value={timeRange}
          onChange={(e) => setTimeRange(e.target.value as "all" | "15m" | "1h" | "24h")}
          className="rounded border border-slate-700 bg-slate-950 px-2 py-1.5 text-slate-200"
        >
          <option value="all">Time: All</option>
          <option value="15m">Time: Last 15m</option>
          <option value="1h">Time: Last 1h</option>
          <option value="24h">Time: Last 24h</option>
        </select>
        <input
          value={jobFilter}
          onChange={(e) => setJobFilter(e.target.value)}
          placeholder="Filter Job ID…"
          className="rounded border border-slate-700 bg-slate-950 px-2 py-1.5 text-slate-200"
        />
        <input
          value={workflowFilter}
          onChange={(e) => setWorkflowFilter(e.target.value)}
          placeholder="Filter Workflow ID…"
          className="rounded border border-slate-700 bg-slate-950 px-2 py-1.5 text-slate-200"
        />
        <input
          value={workerFilter}
          onChange={(e) => setWorkerFilter(e.target.value)}
          placeholder="Filter Worker ID…"
          className="rounded border border-slate-700 bg-slate-950 px-2 py-1.5 text-slate-200"
        />
        <input
          value={componentFilter}
          onChange={(e) => setComponentFilter(e.target.value)}
          placeholder="Filter Component…"
          className="rounded border border-slate-700 bg-slate-950 px-2 py-1.5 text-slate-200"
        />
        <select
          aria-label="Filter severity"
          value={severityFilter}
          onChange={(e) => setSeverityFilter(e.target.value)}
          className="rounded border border-slate-700 bg-slate-950 px-2 py-1.5 text-slate-200"
        >
          <option value="">Severity: All</option>
          <option value="P0">P0 (Critical)</option>
          <option value="P1">P1 (Major)</option>
          <option value="P2">P2 (Partial)</option>
          <option value="P3">P3 (Minor)</option>
        </select>
        <input
          value={errorCategoryFilter}
          onChange={(e) => setErrorCategoryFilter(e.target.value)}
          placeholder="Filter Error Category…"
          className="rounded border border-slate-700 bg-slate-950 px-2 py-1.5 text-slate-200"
        />
        <input
          value={incidentFilter}
          onChange={(e) => setIncidentFilter(e.target.value)}
          placeholder="Filter Incident ID…"
          className="rounded border border-slate-700 bg-slate-950 px-2 py-1.5 text-slate-200"
        />
        <input
          value={templateFilter}
          onChange={(e) => setTemplateFilter(e.target.value)}
          placeholder="Filter Template Version…"
          className="rounded border border-slate-700 bg-slate-950 px-2 py-1.5 text-slate-200"
        />
        <button
          type="button"
          onClick={() => {
            setTimeRange("all");
            setJobFilter("");
            setWorkflowFilter("");
            setWorkerFilter("");
            setComponentFilter("");
            setSeverityFilter("");
            setErrorCategoryFilter("");
            setIncidentFilter("");
            setTemplateFilter("");
          }}
          className="rounded border border-slate-700 bg-slate-950 px-2 py-1.5 text-slate-400 hover:text-white"
        >
          Clear Filters
        </button>
      </div>

      {/* 15 Required Operations Views Navigation */}
      <div className="flex flex-wrap gap-1.5 border-b border-slate-800 pb-3 text-[11px]">
        {VIEW_TABS.map((v) => (
          <button
            key={v.id}
            type="button"
            onClick={() => setActiveView(v.id)}
            className={`rounded-md border px-2.5 py-1 transition-colors ${
              activeView === v.id
                ? "border-cyan-400 bg-cyan-950/70 font-semibold text-cyan-100"
                : "border-slate-700 bg-slate-950/60 text-slate-400 hover:border-slate-500 hover:text-slate-200"
            }`}
          >
            {v.label}
          </button>
        ))}
      </div>

      {!data ? (
        <div className="p-4 text-xs text-slate-400">Loading real M6.8 telemetry from backend…</div>
      ) : (
        <div className="space-y-4 text-xs">
          {/* 1. SYSTEM OVERVIEW */}
          {activeView === "overview" && (
            <div className="space-y-4">
              <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                <div className="rounded-lg border border-slate-800 bg-slate-950 p-3">
                  <div className="text-slate-400">Health Probes</div>
                  <div className="text-lg font-bold text-white">
                    {[...data.health.m6, ...data.health.m4, ...data.health.infrastructure].filter((c) => c.status === "HEALTHY").length} /{" "}
                    {data.health.m6.length + data.health.m4.length + data.health.infrastructure.length} HEALTHY
                  </div>
                  <div className="text-[10px] text-slate-500 font-mono">{data.health.checked_at}</div>
                </div>
                <div className="rounded-lg border border-slate-800 bg-slate-950 p-3">
                  <div className="text-slate-400">Resource Pressure</div>
                  <div className={`mt-1 inline-block rounded border px-2 py-0.5 font-mono ${statusBadge(data.pressure.level)}`}>
                    {data.pressure.level} · admit={String(data.pressure.admit_new_jobs)}
                  </div>
                  <div className="mt-1 text-[10px] text-slate-400">
                    Effective renders: {data.pressure.effective_max_concurrent_renders} · CPU fallback: {String(data.pressure.use_cpu_fallback)}
                  </div>
                </div>
                <div className="rounded-lg border border-slate-800 bg-slate-950 p-3">
                  <div className="text-slate-400">Incidents / Recoveries</div>
                  <div className="text-lg font-bold text-white">
                    {data.incidents.length} incidents · {data.recovery_history.length} recoveries
                  </div>
                  <div className="text-[10px] text-slate-400">
                    Verified recovered: {data.recovery_history.filter((r) => r.status === "VERIFIED_RECOVERED").length}
                  </div>
                </div>
                <div className="rounded-lg border border-slate-800 bg-slate-950 p-3">
                  <div className="text-slate-400">Traces / Logs / Artifacts</div>
                  <div className="text-lg font-bold text-white">
                    {data.recent_traces.length} traces · {data.artifact_storage.total_artifacts} artifacts
                  </div>
                  <div className="text-[10px] text-slate-400">
                    Knowledge: {data.traceability_overview.totals.claims} claims ({data.traceability_overview.totals.contradictions} contradicted)
                  </div>
                </div>
              </div>

              <div className="rounded-lg border border-slate-800 bg-slate-950 p-3 space-y-2">
                <h4 className="font-semibold text-cyan-200">Recent Redacted Structured Logs ({filteredLogs.length})</h4>
                <div className="max-h-56 overflow-y-auto space-y-1 font-mono text-[11px]">
                  {filteredLogs.length === 0 ? (
                    <div className="text-slate-500">No structured logs matching current filter.</div>
                  ) : (
                    filteredLogs.slice(0, 40).map((l) => (
                      <div key={l.log_id} className="border-b border-slate-900 pb-1 text-slate-300">
                        <span className="text-slate-500">{l.timestamp}</span>{" "}
                        <span
                          className={`rounded px-1 ${
                            l.level === "ERROR" || l.level === "CRITICAL"
                              ? "bg-rose-950 text-rose-300"
                              : l.level === "WARN"
                                ? "bg-amber-950 text-amber-300"
                                : "bg-slate-800 text-cyan-300"
                          }`}
                        >
                          {l.level}
                        </span>{" "}
                        <span className="text-cyan-400">[{l.component}]</span>{" "}
                        {l.job_id ? <span className="text-slate-400">job={l.job_id} </span> : null}
                        {l.message}
                      </div>
                    ))
                  )}
                </div>
              </div>
            </div>
          )}

          {/* 2. M4 PRODUCTION HEALTH */}
          {activeView === "m4_health" && (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2.5">
              {data.health.m4
                .filter((c) => !componentFilter || c.component_id.includes(componentFilter) || c.name.toLowerCase().includes(componentFilter.toLowerCase()))
                .map((c) => (
                  <div key={c.component_id} className="rounded-lg border border-slate-800 bg-slate-950 p-3 space-y-1">
                    <div className="flex items-center justify-between">
                      <strong className="text-white">{c.name}</strong>
                      <span className={`rounded border px-1.5 py-0.5 font-mono text-[10px] ${statusBadge(c.status)}`}>{c.status}</span>
                    </div>
                    <div className="text-[11px] text-slate-300">{c.detail}</div>
                    <div className="text-[10px] text-slate-400 font-mono">
                      alive={String(c.process_alive)} · resp={String(c.process_responsive)} · dep={String(c.dependency_available)} · prodVerified={String(c.production_capability_verified)} · {c.latency_ms}ms
                    </div>
                  </div>
                ))}
            </div>
          )}

          {/* 3. M6 PLATFORM HEALTH + INFRASTRUCTURE */}
          {activeView === "m6_health" && (
            <div className="space-y-3">
              <h4 className="font-semibold text-cyan-200">M6 Operating System ({data.health.m6.length})</h4>
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2.5">
                {data.health.m6.map((c) => (
                  <div key={c.component_id} className="rounded-lg border border-slate-800 bg-slate-950 p-3 space-y-1">
                    <div className="flex items-center justify-between">
                      <strong className="text-white">{c.name}</strong>
                      <span className={`rounded border px-1.5 py-0.5 font-mono text-[10px] ${statusBadge(c.status)}`}>{c.status}</span>
                    </div>
                    <div className="text-[11px] text-slate-300">{c.detail}</div>
                    <div className="text-[10px] text-slate-500 font-mono">prodVerified={String(c.production_capability_verified)} · {c.latency_ms}ms</div>
                  </div>
                ))}
              </div>
              <h4 className="font-semibold text-cyan-200">Infrastructure Layer ({data.health.infrastructure.length})</h4>
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2.5">
                {data.health.infrastructure.map((c) => (
                  <div key={c.component_id} className="rounded-lg border border-slate-800 bg-slate-950 p-3 space-y-1">
                    <div className="flex items-center justify-between">
                      <strong className="text-white">{c.name}</strong>
                      <span className={`rounded border px-1.5 py-0.5 font-mono text-[10px] ${statusBadge(c.status)}`}>{c.status}</span>
                    </div>
                    <div className="text-[11px] text-slate-300">{c.detail}</div>
                    <div className="text-[10px] text-slate-500 font-mono">dep={String(c.dependency_available)} · prodVerified={String(c.production_capability_verified)}</div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* 4. ACTIVE JOBS */}
          {activeView === "active_jobs" && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <div className="rounded-lg border border-slate-800 bg-slate-950 p-3 space-y-2">
                <h4 className="font-semibold text-cyan-200">Active Job Leases ({data.scheduler.activeJobLeases.length})</h4>
                {data.scheduler.activeJobLeases.length === 0 ? (
                  <div className="text-slate-400">No active job leases currently held.</div>
                ) : (
                  data.scheduler.activeJobLeases.map((l) => (
                    <div key={l.leaseId} className="rounded border border-slate-800 p-2 font-mono">
                      lease={l.leaseId} · job={l.jobId}
                    </div>
                  ))
                )}
              </div>
              <div className="rounded-lg border border-slate-800 bg-slate-950 p-3 space-y-2">
                <h4 className="font-semibold text-cyan-200">Active Render Leases ({data.scheduler.activeRenderLeases.length})</h4>
                {data.scheduler.activeRenderLeases.length === 0 ? (
                  <div className="text-slate-400">No active FFmpeg render leases currently held.</div>
                ) : (
                  data.scheduler.activeRenderLeases.map((l) => (
                    <div key={l.leaseId} className="rounded border border-slate-800 p-2 font-mono">
                      lease={l.leaseId} · job={l.jobId}
                    </div>
                  ))
                )}
              </div>
            </div>
          )}

          {/* 5. WORKFLOW TRACES */}
          {activeView === "workflow_traces" && (
            <div className="space-y-3">
              {filteredTraces.length === 0 ? (
                <div className="text-slate-400">No distributed traces matching current filter.</div>
              ) : (
                filteredTraces.map((tr) => (
                  <div key={tr.trace_id} className="rounded-lg border border-slate-800 bg-slate-950 p-3 space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2 font-mono">
                      <span className="text-cyan-300">trace={tr.trace_id} · job={tr.job_id ?? "—"}</span>
                      <span className="text-slate-400">
                        queueWait={tr.total_queue_wait_ms}ms · exec={tr.total_execution_ms}ms · spans={tr.span_count} · failed={tr.failed_span_count}
                      </span>
                    </div>
                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-1.5">
                      {tr.spans.map((sp) => (
                        <div key={sp.span_id} className="rounded border border-slate-800/80 bg-slate-900/70 px-2 py-1.5 font-mono text-[10px]">
                          <div className="flex justify-between">
                            <strong className="text-white">{sp.stage_name}</strong>
                            <span className={sp.status === "FAILED" ? "text-rose-400" : "text-emerald-400"}>{sp.status}</span>
                          </div>
                          <div className="text-slate-400">
                            wait={sp.queue_wait_ms}ms · exec={sp.execution_duration_ms ?? "—"}ms · att={sp.attempt}
                          </div>
                          {sp.error_message && <div className="text-rose-300 truncate">{sp.error_message}</div>}
                        </div>
                      ))}
                    </div>
                  </div>
                ))
              )}
            </div>
          )}

          {/* 6. WORKER HEALTH */}
          {activeView === "worker_health" && (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2.5">
              {data.workers
                .filter((w) => !workerFilter || w.worker_id.toLowerCase().includes(workerFilter.toLowerCase()))
                .map((w) => (
                  <div key={w.worker_id} className="rounded-lg border border-slate-800 bg-slate-950 p-3 space-y-1 font-mono">
                    <div className="flex justify-between">
                      <strong className="text-white">{w.worker_id}</strong>
                      <span className={`rounded border px-1.5 py-0.5 text-[10px] ${statusBadge(w.status)}`}>{w.status}</span>
                    </div>
                    <div className="text-[11px] text-slate-400">type={w.worker_type} · pid={w.pid ?? "—"} · restarts={w.restart_count}</div>
                    <div className="text-[10px] text-slate-500">heartbeat={w.last_heartbeat_at}</div>
                    {w.current_job_id && <div className="text-[10px] text-cyan-300">job={w.current_job_id}</div>}
                  </div>
                ))}
            </div>
          )}

          {/* 7. RESOURCE MONITORING */}
          {activeView === "resource_monitoring" && (
            <div className="space-y-3">
              <div className="rounded-lg border border-slate-800 bg-slate-950 p-3 flex flex-wrap justify-between gap-2">
                <span>
                  Pressure: <strong className="font-mono text-cyan-200">{data.pressure.level}</strong> · Admit new jobs:{" "}
                  <strong>{String(data.pressure.admit_new_jobs)}</strong> · Cooldown:{" "}
                  <strong>{data.pressure.cooldown_active_until ?? "none"}</strong>
                </span>
                <span className="text-slate-400 font-mono">reasons: {data.pressure.reasons.join("; ") || "nominal"}</span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
                {data.resources.metrics.map((m) => (
                  <MetricCard key={m.metric_id} m={m} />
                ))}
              </div>
            </div>
          )}

          {/* 8. QUEUE MONITORING */}
          {activeView === "queue_monitoring" && (
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              <div className="rounded-lg border border-slate-800 bg-slate-950 p-3">
                <div className="text-slate-400">Job Queue Depth</div>
                <div className="text-xl font-bold text-white">{data.scheduler.queuedJobCount} / {data.scheduler.config.maxQueueDepth}</div>
                <div className="text-[11px] text-slate-400">Active jobs: {data.scheduler.activeJobLeases.length} / {data.scheduler.config.maxConcurrentJobs}</div>
              </div>
              <div className="rounded-lg border border-slate-800 bg-slate-950 p-3">
                <div className="text-slate-400">Render Queue Depth</div>
                <div className="text-xl font-bold text-white">{data.scheduler.queuedRenderCount}</div>
                <div className="text-[11px] text-slate-400">Effective render cap: {data.pressure.effective_max_concurrent_renders} (config {data.scheduler.config.maxConcurrentRenders})</div>
              </div>
              <div className="rounded-lg border border-slate-800 bg-slate-950 p-3">
                <div className="text-slate-400">Admission Control</div>
                <div className="text-xl font-bold text-cyan-300">{data.pressure.admit_new_jobs ? "OPEN" : "PAUSED (BACKPRESSURE)"}</div>
                <div className="text-[11px] text-slate-400">{data.pressure.active_actions.join("; ") || "Nominal operation"}</div>
              </div>
            </div>
          )}

          {/* 9. RENDERING MONITORING */}
          {activeView === "rendering_monitoring" && (
            <div className="space-y-2">
              {filteredM4Prod.length === 0 ? (
                <div className="text-slate-400">No M4 rendering telemetry recorded yet.</div>
              ) : (
                filteredM4Prod.map((m) => (
                  <div key={`${m.job_id}-${m.recorded_at}`} className="rounded-lg border border-slate-800 bg-slate-950 p-3 font-mono text-[11px] flex flex-wrap justify-between gap-2">
                    <div>
                      <strong className="text-cyan-300">{m.job_id}</strong> · recorded={m.recorded_at}
                      <div className="text-slate-400">
                        {m.rendering.resolution ?? "—"} @ {m.rendering.frame_rate ?? "—"}fps · profile={m.rendering.encoding_profile ?? "—"} · vBps={m.rendering.video_bitrate_bps ?? "—"} · aBps={m.rendering.audio_bitrate_bps ?? "—"}
                      </div>
                    </div>
                    <div className="text-right">
                      <div>render={m.rendering.duration_ms ?? "—"}ms · ffmpegExit={m.rendering.ffmpeg_exit_code ?? "—"}</div>
                      <div className="text-slate-400">subs={m.subtitles.cue_count} (outOfRange={m.subtitles.out_of_range_cues})</div>
                    </div>
                  </div>
                ))
              )}
            </div>
          )}

          {/* 10. ARTIFACT INTEGRITY */}
          {activeView === "artifact_integrity" && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <div className="rounded-lg border border-slate-800 bg-slate-950 p-3 space-y-1">
                <h4 className="font-semibold text-cyan-200">M6.4 Content-Addressed Storage</h4>
                <div>Total artifacts: <strong>{data.artifact_storage.total_artifacts}</strong> (active: {data.artifact_storage.active_artifacts})</div>
                <div>Unique SHA256 blobs: <strong>{data.artifact_storage.unique_blobs}</strong></div>
                <div>Physical dedup bytes: <strong>{data.artifact_storage.physical_dedup_bytes.toLocaleString()} B</strong> (logical {data.artifact_storage.logical_bytes.toLocaleString()} B)</div>
              </div>
              <div className="rounded-lg border border-slate-800 bg-slate-950 p-3 space-y-1">
                <h4 className="font-semibold text-cyan-200">Integrity Status Breakdown</h4>
                {Object.entries(data.artifact_storage.by_integrity).map(([k, v]) => (
                  <div key={k} className="flex justify-between font-mono">
                    <span>{k}</span>
                    <strong>{v}</strong>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* 11. SCIENTIFIC QC */}
          {activeView === "scientific_qc" && (
            <div className="space-y-3">
              <div className="rounded-lg border border-slate-800 bg-slate-950 p-3">
                <strong className="text-cyan-200">M6.5 Knowledge Traceability Totals:</strong>{" "}
                entities={data.traceability_overview.totals.entities} · sources={data.traceability_overview.totals.sources} · evidence={data.traceability_overview.totals.evidence} · claims={data.traceability_overview.totals.claims} ·{" "}
                <span className="text-rose-300">contradictions={data.traceability_overview.totals.contradictions}</span>
              </div>
              <div className="space-y-2">
                {filteredM4Prod.map((m) => (
                  <div key={`${m.job_id}-${m.recorded_at}`} className="rounded-lg border border-slate-800 bg-slate-950 p-3 flex flex-wrap justify-between gap-2">
                    <div>
                      <strong className="font-mono text-white">{m.job_id}</strong>
                      <div className="text-[11px] text-slate-400">
                        Failed gates: {m.quality_control.failed_quality_gates.join(", ") || "none"} · Human review: {m.quality_control.human_review_status}
                      </div>
                    </div>
                    <div className="flex flex-wrap gap-1.5 font-mono text-[10px] items-center">
                      <span className={`rounded border px-1.5 py-0.5 ${statusBadge(m.quality_control.scientific_qc_verdict)}`}>SCI: {m.quality_control.scientific_qc_verdict}</span>
                      <span className={`rounded border px-1.5 py-0.5 ${statusBadge(m.quality_control.technical_qc_verdict)}`}>TECH: {m.quality_control.technical_qc_verdict}</span>
                      <span className={`rounded border px-1.5 py-0.5 ${statusBadge(m.quality_control.integrity_status)}`}>INT: {m.quality_control.integrity_status}</span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* 12. INCIDENT CENTER */}
          {activeView === "incident_center" && (
            <div className="space-y-2.5">
              {filteredIncidents.length === 0 ? (
                <div className="text-slate-400">No incidents matching current filter.</div>
              ) : (
                filteredIncidents.map((inc) => (
                  <div key={inc.incident_id} className="rounded-lg border border-slate-800 bg-slate-950 p-3 space-y-1.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span className={`rounded border px-1.5 py-0.5 font-mono text-[10px] ${statusBadge(inc.severity)}`}>{inc.severity}</span>
                        <span className={`rounded border px-1.5 py-0.5 font-mono text-[10px] ${statusBadge(inc.status)}`}>{inc.status}</span>
                        <strong className="text-white">{inc.title}</strong>
                      </div>
                      <span className="font-mono text-[10px] text-slate-400">
                        {inc.incident_id} · occurrences={inc.occurrence_count} · {inc.category}
                      </span>
                    </div>
                    <div className="text-slate-300">Suspected: {inc.suspected_cause}</div>
                    {inc.confirmed_cause && <div className="text-emerald-300">Confirmed: {inc.confirmed_cause}</div>}
                    {inc.resolution_evidence && <div className="text-cyan-300">Resolution evidence: {inc.resolution_evidence}</div>}
                    <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-[10px] text-slate-400 font-mono">
                      <span>jobs=[{inc.affected_jobs.join(", ")}] · first={inc.first_observed}</span>
                      {inc.status !== "CLOSED" && (
                        <div className="flex gap-1.5">
                          {inc.status === "DETECTED" && (
                            <button type="button" onClick={() => void transitionIncident(inc.incident_id, "TRIAGED")} className="rounded border border-amber-700 px-2 py-0.5 text-amber-200 hover:bg-amber-950">
                              Triage
                            </button>
                          )}
                          {inc.status !== "RESOLVED" && (
                            <button type="button" onClick={() => void transitionIncident(inc.incident_id, "RESOLVED")} className="rounded border border-emerald-700 px-2 py-0.5 text-emerald-200 hover:bg-emerald-950">
                              Resolve
                            </button>
                          )}
                          <button type="button" onClick={() => void transitionIncident(inc.incident_id, "CLOSED")} className="rounded border border-slate-600 px-2 py-0.5 text-slate-200 hover:bg-slate-800">
                            Close
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                ))
              )}
            </div>
          )}

          {/* 13. ROOT CAUSE DIAGNOSTICS */}
          {activeView === "root_cause" && (
            <div className="space-y-2.5">
              {filteredDiagnoses.length === 0 ? (
                <div className="text-slate-400">No root cause diagnoses matching current filter.</div>
              ) : (
                filteredDiagnoses.map((d) => (
                  <div key={d.diagnosis_id} className="rounded-lg border border-slate-800 bg-slate-950 p-3 space-y-1.5">
                    <div className="flex flex-wrap justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span className={`rounded border px-1.5 py-0.5 font-mono text-[10px] ${statusBadge(d.status)}`}>{d.status}</span>
                        <strong className="text-white">{d.category}</strong>
                        <span className="font-mono text-slate-400">confidence={(d.confidence * 100).toFixed(0)}%</span>
                      </div>
                      <span className="font-mono text-[10px] text-slate-500">{d.diagnosis_id}</span>
                    </div>
                    <div className="text-slate-200">{d.suspected_cause}</div>
                    <div className="text-[11px] text-emerald-300">Supporting: {d.supporting_evidence.join(" | ") || "none"}</div>
                    {d.contradicting_evidence.length > 0 && (
                      <div className="text-[11px] text-amber-300">Contradicting: {d.contradicting_evidence.join(" | ")}</div>
                    )}
                    <div className="text-[11px] text-cyan-300">Recommended action: {d.recommended_action}</div>
                  </div>
                ))
              )}
            </div>
          )}

          {/* 14. RECOVERY HISTORY */}
          {activeView === "recovery_history" && (
            <div className="space-y-2.5">
              {filteredRecovery.length === 0 ? (
                <div className="text-slate-400">No recovery executions matching current filter.</div>
              ) : (
                filteredRecovery.map((r) => (
                  <div key={r.recovery_id} className="rounded-lg border border-slate-800 bg-slate-950 p-3 space-y-1">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span className={`rounded border px-1.5 py-0.5 font-mono text-[10px] ${statusBadge(r.status)}`}>{r.status}</span>
                        <strong className="font-mono text-white">{r.action_type}</strong>
                        <span className="font-mono text-slate-400">attempt {r.attempt}/{r.max_attempts} · backoff={r.backoff_ms}ms</span>
                      </div>
                      <span className="font-mono text-[10px] text-slate-500">{r.recovery_id} · job={r.job_id}</span>
                    </div>
                    <div className="text-slate-300">{r.reason}</div>
                    <div className="text-[11px] text-cyan-300">Post-recovery verification: {r.verification_detail}</div>
                    <div className="text-[10px] text-slate-400 font-mono">
                      preserved=[{r.preserved_checkpoints.join(", ") || "none"}] · regenerated=[{r.regenerated_stages.join(", ") || "none"}]
                    </div>
                  </div>
                ))
              )}
            </div>
          )}

          {/* 15. HISTORICAL METRICS */}
          {activeView === "historical_metrics" && (
            <div className="rounded-lg border border-slate-800 bg-slate-950 p-3 overflow-x-auto">
              <table className="w-full text-left font-mono text-[11px]">
                <thead className="border-b border-slate-800 text-slate-400">
                  <tr>
                    <th className="py-1 pr-3">Timestamp</th>
                    <th className="py-1 pr-3">Metric</th>
                    <th className="py-1 pr-3">Value</th>
                    <th className="py-1 pr-3">Status</th>
                    <th className="py-1 pr-3">Source</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredHistMetrics.slice(0, 60).map((m) => (
                    <tr key={m.metric_id} className="border-b border-slate-900 text-slate-300">
                      <td className="py-1 pr-3 text-slate-500">{m.timestamp}</td>
                      <td className="py-1 pr-3">{m.name}</td>
                      <td className="py-1 pr-3 text-cyan-200">
                        {m.value === null ? m.status : `${Number.isInteger(m.value) ? m.value : Number(m.value).toFixed(2)} ${m.unit}`}
                      </td>
                      <td className="py-1 pr-3">
                        <span className={`rounded border px-1 py-0.5 text-[10px] ${statusBadge(m.status)}`}>{m.status}</span>
                      </td>
                      <td className="py-1 pr-3 text-slate-400">{m.measurement_source}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
    </section>
  );
}
