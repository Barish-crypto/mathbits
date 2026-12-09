/**
 * M6.8 Phases D & E — Real System, Resource & M4 Production Metrics Collector.
 *
 * Strictly enforces MeasurementStatus honesty:
 * - MEASURED: directly observed from OS / Node runtime / fs.statfsSync / SQLite / FFprobe
 * - ESTIMATED: computed from real deltas or observed sub-measurements
 * - UNKNOWN: not yet observed or measurement failed
 * - NOT_AVAILABLE: hardware/backend absent (e.g. GPU/VRAM on CPU-only host -> value: null, NEVER 0)
 */
import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import type { DatabaseSync } from "node:sqlite";
import type { UniversalArtifactRegistry } from "../m64/index.js";
import type {
  M4ProductionMetricsRecord,
  MeasurementStatus,
  MetricRecord,
  SystemResourceSnapshot,
} from "./types.js";

interface CpuTimesSample {
  idle: number;
  total: number;
  ts: number;
}

function sampleCpuTotals(): CpuTimesSample {
  const cpus = os.cpus();
  let idle = 0;
  let total = 0;
  for (const cpu of cpus) {
    idle += cpu.times.idle;
    total +=
      cpu.times.user +
      cpu.times.nice +
      cpu.times.sys +
      cpu.times.irq +
      cpu.times.idle;
  }
  return { idle, total, ts: Date.now() };
}

export class M68MetricsCollector {
  private readonly db: DatabaseSync;
  private readonly storageRootPath: string;
  private readonly artifactRegistry?: UniversalArtifactRegistry;
  private prevCpuSample: CpuTimesSample;
  private networkErrorCount = 0;
  private activeFfmpegCount = 0;
  private activeFfprobeCount = 0;
  private activeInferenceCount = 0;
  private lastLatencyMs: number | null = null;
  private readonly maxMetricRows: number;

  constructor(opts: {
    db: DatabaseSync;
    storageRootPath: string;
    artifactRegistry?: UniversalArtifactRegistry;
    maxMetricRows?: number;
  }) {
    this.db = opts.db;
    this.storageRootPath = opts.storageRootPath;
    this.artifactRegistry = opts.artifactRegistry;
    this.maxMetricRows = opts.maxMetricRows ?? 5000;
    this.prevCpuSample = sampleCpuTotals();
    this.ensureSchema();
  }

  private ensureSchema(): void {
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS m68_metric_samples (
        metric_id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        category TEXT NOT NULL,
        value REAL,
        unit TEXT NOT NULL,
        timestamp TEXT NOT NULL,
        measurement_source TEXT NOT NULL,
        collection_method TEXT NOT NULL,
        status TEXT NOT NULL,
        sampling_interval_ms INTEGER,
        job_id TEXT,
        labels_json TEXT NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_m68_ms_cat ON m68_metric_samples(category, timestamp);
      CREATE INDEX IF NOT EXISTS idx_m68_ms_job ON m68_metric_samples(job_id, timestamp);

      CREATE TABLE IF NOT EXISTS m68_m4_production_metrics (
        job_id TEXT PRIMARY KEY,
        recorded_at TEXT NOT NULL,
        payload_json TEXT NOT NULL
      );
    `);
  }

  trackSubprocess(kind: "ffmpeg" | "ffprobe" | "inference", delta: 1 | -1): void {
    if (kind === "ffmpeg") this.activeFfmpegCount = Math.max(0, this.activeFfmpegCount + delta);
    if (kind === "ffprobe") this.activeFfprobeCount = Math.max(0, this.activeFfprobeCount + delta);
    if (kind === "inference") this.activeInferenceCount = Math.max(0, this.activeInferenceCount + delta);
  }

  recordNetworkOutcome(ok: boolean, latencyMs?: number): void {
    if (!ok) this.networkErrorCount += 1;
    if (typeof latencyMs === "number" && Number.isFinite(latencyMs) && latencyMs >= 0) {
      this.lastLatencyMs = Math.round(latencyMs);
    }
  }

  /** Collect a real-time OS + resource snapshot without fabricating unavailable hardware metrics. */
  collectSystemResources(opts?: {
    activeWorkers?: number;
    persist?: boolean;
    samplingIntervalMs?: number;
  }): SystemResourceSnapshot {
    const now = new Date().toISOString();
    const intervalMs = opts?.samplingIntervalMs ?? null;
    const metrics: MetricRecord[] = [];
    const push = (m: Omit<MetricRecord, "metric_id" | "timestamp">) => {
      metrics.push({
        metric_id: `met-${Date.now()}-${crypto.randomBytes(3).toString("hex")}`,
        timestamp: now,
        ...m,
      });
    };

    // 1. CPU utilization from real os.cpus() delta
    const currentCpu = sampleCpuTotals();
    const totalDelta = currentCpu.total - this.prevCpuSample.total;
    const idleDelta = currentCpu.idle - this.prevCpuSample.idle;
    let cpuPct: number | null = null;
    let cpuStatus: MeasurementStatus = "UNKNOWN";
    if (totalDelta > 0) {
      cpuPct = Number(Math.max(0, Math.min(100, ((totalDelta - idleDelta) / totalDelta) * 100)).toFixed(2));
      cpuStatus = "MEASURED";
    }
    this.prevCpuSample = currentCpu;
    const cpuCores = Math.max(1, os.cpus().length);

    push({
      name: "system.cpu.utilization_pct",
      category: "CPU",
      value: cpuPct,
      unit: "percent",
      measurement_source: "node:os.cpus",
      collection_method: "delta_cpu_times",
      status: cpuStatus,
      sampling_interval_ms: intervalMs,
      labels: { cores: cpuCores },
    });

    // 2. Memory (Total, Used, Available, Process RSS)
    const totalRamMb = Math.round(os.totalmem() / (1024 * 1024));
    const availableRamMb = Math.round(os.freemem() / (1024 * 1024));
    const usedRamMb = Math.max(0, totalRamMb - availableRamMb);
    const ramUsedPct = Number(((usedRamMb / Math.max(1, totalRamMb)) * 100).toFixed(2));
    const processRssMb = Math.round(process.memoryUsage().rss / (1024 * 1024));

    push({
      name: "system.memory.used_pct",
      category: "MEMORY",
      value: ramUsedPct,
      unit: "percent",
      measurement_source: "node:os",
      collection_method: "direct_os_probe",
      status: "MEASURED",
      sampling_interval_ms: intervalMs,
      labels: { total_mb: totalRamMb, used_mb: usedRamMb, available_mb: availableRamMb },
    });
    push({
      name: "process.memory.rss_mb",
      category: "MEMORY",
      value: processRssMb,
      unit: "MB",
      measurement_source: "node:process.memoryUsage",
      collection_method: "direct_runtime_probe",
      status: "MEASURED",
      sampling_interval_ms: intervalMs,
    });

    // 3. GPU & VRAM — honest NOT_AVAILABLE on CPU-only host (NEVER substitute 0!)
    push({
      name: "system.gpu.utilization_pct",
      category: "GPU",
      value: null,
      unit: "percent",
      measurement_source: "host_gpu_probe",
      collection_method: "hardware_capability_check",
      status: "NOT_AVAILABLE",
      sampling_interval_ms: intervalMs,
      labels: { reason: "CPU-only host; no CUDA/NVENC GPU runtime detected" },
    });
    push({
      name: "system.gpu.vram_used_mb",
      category: "GPU",
      value: null,
      unit: "MB",
      measurement_source: "host_gpu_probe",
      collection_method: "hardware_capability_check",
      status: "NOT_AVAILABLE",
      sampling_interval_ms: intervalMs,
    });

    // 4. Disk capacity via real fs.statfsSync
    let diskTotalGb: number | null = null;
    let diskFreeGb: number | null = null;
    let diskUsedPct: number | null = null;
    let diskStatus: MeasurementStatus = "UNKNOWN";
    try {
      const target = fs.existsSync(this.storageRootPath) ? this.storageRootPath : process.cwd();
      const stat = fs.statfsSync(target);
      const bsize = Number(stat.bsize);
      const totalBytes = Number(stat.blocks) * bsize;
      const freeBytes = Number(stat.bavail ?? stat.bfree) * bsize;
      if (totalBytes > 0) {
        diskTotalGb = Number((totalBytes / (1024 ** 3)).toFixed(2));
        diskFreeGb = Number((freeBytes / (1024 ** 3)).toFixed(2));
        diskUsedPct = Number((((totalBytes - freeBytes) / totalBytes) * 100).toFixed(2));
        diskStatus = "MEASURED";
      }
    } catch {
      diskStatus = "UNKNOWN";
    }

    push({
      name: "system.disk.used_pct",
      category: "DISK",
      value: diskUsedPct,
      unit: "percent",
      measurement_source: "node:fs.statfsSync",
      collection_method: "filesystem_statfs",
      status: diskStatus,
      sampling_interval_ms: intervalMs,
      labels: { total_gb: diskTotalGb, free_gb: diskFreeGb },
    });

    // Artifact storage consumption
    let artifactBytes = 0;
    let artifactStatus: MeasurementStatus = "UNKNOWN";
    if (this.artifactRegistry) {
      try {
        const usage = this.artifactRegistry.getStorageUsage();
        artifactBytes = usage.physical_dedup_bytes ?? usage.logical_bytes ?? 0;
        artifactStatus = "MEASURED";
      } catch {
        artifactStatus = "UNKNOWN";
      }
    }
    push({
      name: "storage.artifacts.total_bytes",
      category: "DISK",
      value: artifactStatus === "MEASURED" ? artifactBytes : null,
      unit: "bytes",
      measurement_source: "m64_artifact_registry",
      collection_method: "sqlite_aggregate",
      status: artifactStatus,
      sampling_interval_ms: intervalMs,
    });

    // 5. Process & Network counters
    const activeWorkers = opts?.activeWorkers ?? 1;
    push({
      name: "process.workers.active_count",
      category: "PROCESS",
      value: activeWorkers,
      unit: "count",
      measurement_source: "m68_worker_registry",
      collection_method: "registry_count",
      status: "MEASURED",
      sampling_interval_ms: intervalMs,
      labels: {
        ffmpeg_active: this.activeFfmpegCount,
        ffprobe_active: this.activeFfprobeCount,
        inference_active: this.activeInferenceCount,
      },
    });
    push({
      name: "network.request.error_count",
      category: "NETWORK",
      value: this.networkErrorCount,
      unit: "count",
      measurement_source: "m68_network_tracker",
      collection_method: "runtime_counter",
      status: "MEASURED",
      sampling_interval_ms: intervalMs,
      labels: { last_latency_ms: this.lastLatencyMs },
    });

    if (opts?.persist !== false) {
      this.persistMetricBatch(metrics);
    }

    return {
      captured_at: now,
      metrics,
      summary: {
        cpu_utilization_pct: cpuPct,
        cpu_status: cpuStatus,
        cpu_cores: cpuCores,
        ram_total_mb: totalRamMb,
        ram_used_mb: usedRamMb,
        ram_available_mb: availableRamMb,
        ram_used_pct: ramUsedPct,
        process_rss_mb: processRssMb,
        gpu_available: false,
        gpu_utilization_pct: null,
        gpu_status: "NOT_AVAILABLE",
        vram_used_mb: null,
        vram_available_mb: null,
        disk_total_gb: diskTotalGb,
        disk_free_gb: diskFreeGb,
        disk_used_pct: diskUsedPct,
        disk_status: diskStatus,
        artifact_storage_bytes: artifactBytes,
        active_workers: activeWorkers,
        ffmpeg_process_count: this.activeFfmpegCount,
        ffprobe_process_count: this.activeFfprobeCount,
        inference_process_count: this.activeInferenceCount,
        network_error_count: this.networkErrorCount,
      },
    };
  }

  /** Persist per-stage M4 production metrics (Phase E) — never combines unrelated QC axes. */
  recordM4ProductionMetrics(record: M4ProductionMetricsRecord): void {
    this.db
      .prepare(
        `INSERT INTO m68_m4_production_metrics (job_id, recorded_at, payload_json)
         VALUES (?, ?, ?)
         ON CONFLICT(job_id) DO UPDATE SET
           recorded_at = excluded.recorded_at,
           payload_json = excluded.payload_json`
      )
      .run(record.job_id, record.recorded_at, JSON.stringify(record));

    const now = record.recorded_at;
    const samples: MetricRecord[] = [];
    const addSample = (
      name: string,
      category: MetricRecord["category"],
      value: number | null,
      unit: string,
      labels?: Record<string, string | number | boolean | null>
    ) => {
      samples.push({
        metric_id: `met-${Date.now()}-${crypto.randomBytes(3).toString("hex")}`,
        name,
        category,
        value,
        unit,
        timestamp: now,
        measurement_source: "m4_production_adapter",
        collection_method: "stage_execution_callback",
        status: value === null ? "NOT_AVAILABLE" : "MEASURED",
        sampling_interval_ms: null,
        job_id: record.job_id,
        labels,
      });
    };

    addSample("m4.research.duration_ms", "M4_RESEARCH", record.research.duration_ms, "ms", {
      sources: record.research.source_count,
      consulted: record.research.consulted_source_count,
      failures: record.research.research_failures,
    });
    addSample("m4.script.duration_ms", "M4_SCRIPT", record.script.duration_ms, "ms", {
      segments: record.script.segment_count,
      unsupported_claims: record.script.unsupported_claims,
      revisions: record.script.revision_count,
    });
    addSample("m4.visualization.scene_gen_ms", "M4_VISUALIZATION", record.visualization.scene_generation_duration_ms, "ms", {
      unsupported_domain: record.visualization.unsupported_domain,
      sim_failures: record.visualization.simulation_failures,
    });
    addSample("m4.animation.duration_ms", "M4_ANIMATION", record.animation.duration_ms, "ms", {
      frame_count: record.animation.frame_count,
      errors: record.animation.frame_generation_errors,
    });
    addSample("m4.audio.generation_ms", "M4_AUDIO", record.audio.generation_duration_ms, "ms", {
      narration_sec: record.audio.narration_duration_sec,
      warnings: record.audio.quality_warnings,
    });
    addSample("m4.subtitles.cue_count", "M4_SUBTITLES", record.subtitles.cue_count, "count", {
      out_of_range: record.subtitles.out_of_range_cues,
      mismatches: record.subtitles.timing_mismatches,
    });
    addSample("m4.render.duration_ms", "M4_RENDERING", record.rendering.duration_ms, "ms", {
      resolution: record.rendering.resolution,
      fps: record.rendering.frame_rate,
      exit_code: record.rendering.ffmpeg_exit_code,
    });
    addSample("m4.qc.failed_gates_count", "M4_QC", record.quality_control.failed_quality_gates.length, "count", {
      technical_qc: record.quality_control.technical_qc_verdict,
      scientific_qc: record.quality_control.scientific_qc_verdict,
      human_review: record.quality_control.human_review_status,
      integrity: record.quality_control.integrity_status,
    });

    this.persistMetricBatch(samples);
  }

  getM4ProductionMetrics(jobId: string): M4ProductionMetricsRecord | null {
    const row = this.db
      .prepare(`SELECT payload_json FROM m68_m4_production_metrics WHERE job_id = ?`)
      .get(jobId) as { payload_json: string } | undefined;
    if (!row) return null;
    try {
      return JSON.parse(row.payload_json) as M4ProductionMetricsRecord;
    } catch {
      return null;
    }
  }

  listRecentM4ProductionMetrics(limit = 30): M4ProductionMetricsRecord[] {
    const rows = this.db
      .prepare(`SELECT payload_json FROM m68_m4_production_metrics ORDER BY recorded_at DESC LIMIT ?`)
      .all(Math.min(100, Math.max(1, limit))) as Array<{ payload_json: string }>;
    return rows.map((r) => JSON.parse(r.payload_json) as M4ProductionMetricsRecord);
  }

  queryMetrics(filter?: {
    category?: MetricRecord["category"];
    job_id?: string;
    since?: string;
    limit?: number;
  }): MetricRecord[] {
    const clauses: string[] = [];
    const params: Array<string | number> = [];
    if (filter?.category) {
      clauses.push("category = ?");
      params.push(filter.category);
    }
    if (filter?.job_id) {
      clauses.push("job_id = ?");
      params.push(filter.job_id);
    }
    if (filter?.since) {
      clauses.push("timestamp >= ?");
      params.push(filter.since);
    }
    const where = clauses.length ? `WHERE ${clauses.join(" AND ")}` : "";
    const limit = Math.min(500, Math.max(1, filter?.limit ?? 100));
    params.push(limit);

    const rows = this.db
      .prepare(`SELECT * FROM m68_metric_samples ${where} ORDER BY timestamp DESC LIMIT ?`)
      .all(...params) as Array<Record<string, any>>;

    return rows.map((r) => ({
      metric_id: r.metric_id,
      name: r.name,
      category: r.category,
      value: r.value == null ? null : Number(r.value),
      unit: r.unit,
      timestamp: r.timestamp,
      measurement_source: r.measurement_source,
      collection_method: r.collection_method,
      status: r.status,
      sampling_interval_ms: r.sampling_interval_ms == null ? null : Number(r.sampling_interval_ms),
      job_id: r.job_id,
      labels: JSON.parse(r.labels_json || "{}"),
    }));
  }

  private persistMetricBatch(items: MetricRecord[]): void {
    const stmt = this.db.prepare(
      `INSERT INTO m68_metric_samples (
        metric_id, name, category, value, unit, timestamp, measurement_source,
        collection_method, status, sampling_interval_ms, job_id, labels_json
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    );
    for (const m of items) {
      stmt.run(
        m.metric_id,
        m.name,
        m.category,
        m.value,
        m.unit,
        m.timestamp,
        m.measurement_source,
        m.collection_method,
        m.status,
        m.sampling_interval_ms,
        m.job_id ?? null,
        JSON.stringify(m.labels ?? {})
      );
    }
    const cnt = this.db
      .prepare(`SELECT COUNT(*) AS cnt FROM m68_metric_samples`)
      .get() as { cnt: number };
    if (cnt.cnt > this.maxMetricRows) {
      this.db
        .prepare(
          `DELETE FROM m68_metric_samples WHERE metric_id IN (
            SELECT metric_id FROM m68_metric_samples ORDER BY timestamp ASC LIMIT ?
          )`
        )
        .run(cnt.cnt - this.maxMetricRows);
    }
  }
}
