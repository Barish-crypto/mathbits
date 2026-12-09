/**
 * M6.8 Phases B, C & F — Persistent Telemetry Store, Distributed Trace Manager,
 * Searchable Secret-Redacted Structured Logger & Worker Heartbeat Registry.
 *
 * Extends existing SQLite (`reel_factory.db`) with append-only `m68_*` tables
 * and bounded rotated JSONL files. Preserves audit/security logs and never
 * exposes secrets, JWTs, API keys, passwords, or private environment variables.
 */
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import type { DatabaseSync } from "node:sqlite";
import { redactSecrets } from "../m6/securityGuard.js";
import type {
  DistributedTraceSummary,
  LogSearchFilter,
  StructuredLogRecord,
  TelemetryEvent,
  TelemetryEventType,
  TelemetryOutcome,
  TelemetrySeverity,
  TelemetrySubsystem,
  TraceSpanKind,
  TraceSpanRecord,
  WorkerRecord,
} from "./types.js";

const EXTRA_SECRET_PATTERNS: Array<{ re: RegExp; replacement: string }> = [
  { re: /(ghp_[A-Za-z0-9]{20,})/g, replacement: "[REDACTED_GH_TOKEN]" },
  { re: /(xox[baprs]-[A-Za-z0-9-]{10,})/g, replacement: "[REDACTED_SLACK_TOKEN]" },
  { re: /(-----BEGIN [A-Z ]+PRIVATE KEY-----[\s\S]*?-----END [A-Z ]+PRIVATE KEY-----)/g, replacement: "[REDACTED_PRIVATE_KEY]" },
  { re: /((?:authorization|cookie|set-cookie|x-api-key|jwt_secret|database_url|private_key|access_token|refresh_token|client_secret)\s*[:=]\s*["']?)[^\s"',}]+/gi, replacement: "$1[REDACTED]" },
  { re: /([A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,})/g, replacement: "[REDACTED_EMAIL]" },
];

export function redactSensitiveText(input: string): string {
  let out = redactSecrets(String(input ?? ""));
  for (const p of EXTRA_SECRET_PATTERNS) {
    out = out.replace(p.re, p.replacement);
  }
  return out;
}

export function redactSensitiveObject<T>(value: T): T {
  if (value === null || value === undefined) return value;
  if (typeof value === "string") return redactSensitiveText(value) as unknown as T;
  if (typeof value !== "object") return value;
  if (Array.isArray(value)) {
    return value.map((item) => redactSensitiveObject(item)) as unknown as T;
  }
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
    if (/(password|secret|token|api[_-]?key|authorization|cookie|private[_-]?key|credential)/i.test(k)) {
      out[k] = "[REDACTED]";
    } else {
      out[k] = redactSensitiveObject(v);
    }
  }
  return out as T;
}

export function serializeSafeError(err: unknown): Record<string, unknown> {
  if (err instanceof Error) {
    return {
      name: err.name,
      message: redactSensitiveText(err.message),
      stack: err.stack
        ? redactSensitiveText(err.stack.split(/\r?\n/).slice(0, 6).join("\n"))
        : undefined,
    };
  }
  return { message: redactSensitiveText(String(err)) };
}

export interface M68TelemetryStoreOptions {
  db: DatabaseSync;
  logDir: string;
  maxLogFileBytes?: number;
  maxRotatedFiles?: number;
  maxDbLogs?: number;
  maxDbEvents?: number;
  duplicateWindowMs?: number;
}

export class M68TelemetryStore {
  private readonly db: DatabaseSync;
  public readonly logDir: string;
  public readonly activeLogFile: string;
  private readonly maxLogFileBytes: number;
  private readonly maxRotatedFiles: number;
  private readonly maxDbLogs: number;
  private readonly maxDbEvents: number;
  private readonly duplicateWindowMs: number;
  private recentLogFingerprints = new Map<string, { logId: string; ts: number }>();

  constructor(opts: M68TelemetryStoreOptions) {
    this.db = opts.db;
    this.logDir = path.resolve(opts.logDir);
    fs.mkdirSync(this.logDir, { recursive: true });
    this.activeLogFile = path.join(this.logDir, "m68_structured.jsonl");
    this.maxLogFileBytes = opts.maxLogFileBytes ?? 2 * 1024 * 1024; // 2 MB per file
    this.maxRotatedFiles = opts.maxRotatedFiles ?? 5;
    this.maxDbLogs = opts.maxDbLogs ?? 5000;
    this.maxDbEvents = opts.maxDbEvents ?? 10000;
    this.duplicateWindowMs = opts.duplicateWindowMs ?? 3000;
    this.ensureSchema();
  }

  private ensureSchema(): void {
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS m68_telemetry_events (
        event_id TEXT PRIMARY KEY,
        timestamp TEXT NOT NULL,
        event_type TEXT NOT NULL,
        severity TEXT NOT NULL,
        source_component TEXT NOT NULL,
        subsystem TEXT NOT NULL,
        job_id TEXT,
        batch_id TEXT,
        workflow_execution_id TEXT,
        node_execution_id TEXT,
        worker_id TEXT,
        artifact_id TEXT,
        template_id TEXT,
        correlation_id TEXT,
        trace_id TEXT,
        span_id TEXT,
        parent_span_id TEXT,
        attempt INTEGER NOT NULL DEFAULT 1,
        duration REAL,
        outcome TEXT NOT NULL,
        attributes_json TEXT NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_m68_te_job ON m68_telemetry_events(job_id, timestamp);
      CREATE INDEX IF NOT EXISTS idx_m68_te_trace ON m68_telemetry_events(trace_id, timestamp);
      CREATE INDEX IF NOT EXISTS idx_m68_te_type ON m68_telemetry_events(event_type, timestamp);

      CREATE TABLE IF NOT EXISTS m68_trace_spans (
        span_id TEXT PRIMARY KEY,
        trace_id TEXT NOT NULL,
        parent_span_id TEXT,
        correlation_id TEXT NOT NULL,
        job_id TEXT,
        workflow_id TEXT,
        node_id TEXT,
        stage_name TEXT NOT NULL,
        kind TEXT NOT NULL,
        attempt INTEGER NOT NULL DEFAULT 1,
        status TEXT NOT NULL,
        started_at TEXT NOT NULL,
        ended_at TEXT,
        queue_wait_ms REAL NOT NULL DEFAULT 0,
        execution_duration_ms REAL,
        artifact_refs_json TEXT NOT NULL,
        error_message TEXT,
        attributes_json TEXT NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_m68_sp_trace ON m68_trace_spans(trace_id, started_at);
      CREATE INDEX IF NOT EXISTS idx_m68_sp_job ON m68_trace_spans(job_id, started_at);

      CREATE TABLE IF NOT EXISTS m68_structured_logs (
        log_id TEXT PRIMARY KEY,
        timestamp TEXT NOT NULL,
        level TEXT NOT NULL,
        component TEXT NOT NULL,
        message TEXT NOT NULL,
        job_id TEXT,
        workflow_id TEXT,
        node_id TEXT,
        worker_id TEXT,
        artifact_id TEXT,
        trace_id TEXT,
        error_category TEXT,
        duplicate_count INTEGER NOT NULL DEFAULT 1,
        is_audit INTEGER NOT NULL DEFAULT 0,
        meta_json TEXT NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_m68_log_ts ON m68_structured_logs(timestamp);
      CREATE INDEX IF NOT EXISTS idx_m68_log_job ON m68_structured_logs(job_id, timestamp);
      CREATE INDEX IF NOT EXISTS idx_m68_log_trace ON m68_structured_logs(trace_id, timestamp);
      CREATE INDEX IF NOT EXISTS idx_m68_log_level ON m68_structured_logs(level, timestamp);

      CREATE TABLE IF NOT EXISTS m68_worker_registry (
        worker_id TEXT PRIMARY KEY,
        worker_type TEXT NOT NULL,
        pid INTEGER,
        status TEXT NOT NULL,
        current_job_id TEXT,
        last_heartbeat_at TEXT NOT NULL,
        started_at TEXT NOT NULL,
        restart_count INTEGER NOT NULL DEFAULT 0,
        meta_json TEXT NOT NULL
      );
    `);
  }

  // ── Append-Only Telemetry Events (Phase B) ──────────────────────────────────

  recordEvent(input: {
    event_type: TelemetryEventType;
    severity: TelemetrySeverity;
    source_component: string;
    subsystem: TelemetrySubsystem;
    job_id?: string | null;
    batch_id?: string | null;
    workflow_execution_id?: string | null;
    node_execution_id?: string | null;
    worker_id?: string | null;
    artifact_id?: string | null;
    template_id?: string | null;
    correlation_id?: string | null;
    trace_id?: string | null;
    span_id?: string | null;
    parent_span_id?: string | null;
    attempt?: number;
    duration?: number | null;
    outcome: TelemetryOutcome;
    attributes?: Record<string, unknown>;
  }): TelemetryEvent {
    const ev: TelemetryEvent = {
      event_id: `tev-${Date.now()}-${crypto.randomBytes(4).toString("hex")}`,
      timestamp: new Date().toISOString(),
      event_type: input.event_type,
      severity: input.severity,
      source_component: input.source_component,
      subsystem: input.subsystem,
      job_id: input.job_id ?? null,
      batch_id: input.batch_id ?? null,
      workflow_execution_id: input.workflow_execution_id ?? null,
      node_execution_id: input.node_execution_id ?? null,
      worker_id: input.worker_id ?? null,
      artifact_id: input.artifact_id ?? null,
      template_id: input.template_id ?? null,
      correlation_id: input.correlation_id ?? null,
      trace_id: input.trace_id ?? null,
      span_id: input.span_id ?? null,
      parent_span_id: input.parent_span_id ?? null,
      attempt: input.attempt ?? 1,
      duration: input.duration ?? null,
      outcome: input.outcome,
      attributes: redactSensitiveObject(input.attributes ?? {}),
    };

    this.db
      .prepare(
        `INSERT INTO m68_telemetry_events (
          event_id, timestamp, event_type, severity, source_component, subsystem,
          job_id, batch_id, workflow_execution_id, node_execution_id, worker_id,
          artifact_id, template_id, correlation_id, trace_id, span_id, parent_span_id,
          attempt, duration, outcome, attributes_json
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        ev.event_id,
        ev.timestamp,
        ev.event_type,
        ev.severity,
        ev.source_component,
        ev.subsystem,
        ev.job_id,
        ev.batch_id,
        ev.workflow_execution_id,
        ev.node_execution_id,
        ev.worker_id,
        ev.artifact_id,
        ev.template_id,
        ev.correlation_id,
        ev.trace_id,
        ev.span_id,
        ev.parent_span_id,
        ev.attempt,
        ev.duration,
        ev.outcome,
        JSON.stringify(ev.attributes)
      );

    this.enforceEventRetention();
    return ev;
  }

  queryEvents(filter?: {
    job_id?: string;
    trace_id?: string;
    workflow_execution_id?: string;
    worker_id?: string;
    event_type?: TelemetryEventType;
    severity?: TelemetrySeverity;
    subsystem?: TelemetrySubsystem;
    since?: string;
    until?: string;
    limit?: number;
  }): TelemetryEvent[] {
    const clauses: string[] = [];
    const params: Array<string | number> = [];
    if (filter?.job_id) {
      clauses.push("job_id = ?");
      params.push(filter.job_id);
    }
    if (filter?.trace_id) {
      clauses.push("trace_id = ?");
      params.push(filter.trace_id);
    }
    if (filter?.workflow_execution_id) {
      clauses.push("workflow_execution_id = ?");
      params.push(filter.workflow_execution_id);
    }
    if (filter?.worker_id) {
      clauses.push("worker_id = ?");
      params.push(filter.worker_id);
    }
    if (filter?.event_type) {
      clauses.push("event_type = ?");
      params.push(filter.event_type);
    }
    if (filter?.severity) {
      clauses.push("severity = ?");
      params.push(filter.severity);
    }
    if (filter?.subsystem) {
      clauses.push("subsystem = ?");
      params.push(filter.subsystem);
    }
    if (filter?.since) {
      clauses.push("timestamp >= ?");
      params.push(filter.since);
    }
    if (filter?.until) {
      clauses.push("timestamp <= ?");
      params.push(filter.until);
    }
    const where = clauses.length ? `WHERE ${clauses.join(" AND ")}` : "";
    const limit = Math.min(500, Math.max(1, filter?.limit ?? 100));
    params.push(limit);

    const rows = this.db
      .prepare(`SELECT * FROM m68_telemetry_events ${where} ORDER BY timestamp DESC LIMIT ?`)
      .all(...params) as Array<Record<string, any>>;

    return rows.map((r) => ({
      event_id: r.event_id,
      timestamp: r.timestamp,
      event_type: r.event_type,
      severity: r.severity,
      source_component: r.source_component,
      subsystem: r.subsystem,
      job_id: r.job_id,
      batch_id: r.batch_id,
      workflow_execution_id: r.workflow_execution_id,
      node_execution_id: r.node_execution_id,
      worker_id: r.worker_id,
      artifact_id: r.artifact_id,
      template_id: r.template_id,
      correlation_id: r.correlation_id,
      trace_id: r.trace_id,
      span_id: r.span_id,
      parent_span_id: r.parent_span_id,
      attempt: r.attempt,
      duration: r.duration,
      outcome: r.outcome,
      attributes: JSON.parse(r.attributes_json || "{}"),
    }));
  }

  private enforceEventRetention(): void {
    // Preserve SECURITY_AUDIT and RECOVERY_EVENT records; prune oldest non-audit events above cap
    const countRow = this.db
      .prepare(`SELECT COUNT(*) AS cnt FROM m68_telemetry_events`)
      .get() as { cnt: number };
    if (countRow.cnt > this.maxDbEvents) {
      const toDelete = countRow.cnt - this.maxDbEvents;
      this.db
        .prepare(
          `DELETE FROM m68_telemetry_events WHERE event_id IN (
            SELECT event_id FROM m68_telemetry_events
            WHERE event_type NOT IN ('SECURITY_AUDIT', 'RECOVERY_EVENT', 'INCIDENT_EVENT')
            ORDER BY timestamp ASC LIMIT ?
          )`
        )
        .run(toDelete);
    }
  }

  // ── Distributed Tracing (Phase C) ───────────────────────────────────────────

  createTraceIds(): { trace_id: string; correlation_id: string } {
    return {
      trace_id: `tr-${Date.now()}-${crypto.randomBytes(6).toString("hex")}`,
      correlation_id: `cor-${Date.now()}-${crypto.randomBytes(4).toString("hex")}`,
    };
  }

  startSpan(input: {
    trace_id: string;
    parent_span_id?: string | null;
    correlation_id: string;
    job_id?: string | null;
    workflow_id?: string | null;
    node_id?: string | null;
    stage_name: string;
    kind: TraceSpanKind;
    attempt?: number;
    queue_wait_ms?: number;
    attributes?: Record<string, unknown>;
  }): TraceSpanRecord {
    const span: TraceSpanRecord = {
      span_id: `sp-${Date.now()}-${crypto.randomBytes(4).toString("hex")}`,
      trace_id: input.trace_id,
      parent_span_id: input.parent_span_id ?? null,
      correlation_id: input.correlation_id,
      job_id: input.job_id ?? null,
      workflow_id: input.workflow_id ?? null,
      node_id: input.node_id ?? null,
      stage_name: input.stage_name,
      kind: input.kind ?? "WORKFLOW_NODE",
      attempt: input.attempt ?? 1,
      status: "RUNNING",
      started_at: new Date().toISOString(),
      ended_at: null,
      queue_wait_ms: Math.max(0, input.queue_wait_ms ?? 0),
      execution_duration_ms: null,
      artifact_refs: [],
      error_message: null,
      attributes: redactSensitiveObject(input.attributes ?? {}),
    };

    this.db
      .prepare(
        `INSERT INTO m68_trace_spans (
          span_id, trace_id, parent_span_id, correlation_id, job_id, workflow_id, node_id,
          stage_name, kind, attempt, status, started_at, ended_at, queue_wait_ms,
          execution_duration_ms, artifact_refs_json, error_message, attributes_json
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        span.span_id,
        span.trace_id,
        span.parent_span_id,
        span.correlation_id,
        span.job_id,
        span.workflow_id,
        span.node_id,
        span.stage_name,
        span.kind,
        span.attempt,
        span.status,
        span.started_at,
        span.ended_at,
        span.queue_wait_ms,
        span.execution_duration_ms,
        JSON.stringify(span.artifact_refs),
        span.error_message,
        JSON.stringify(span.attributes)
      );
    return span;
  }

  finishSpan(
    spanId: string,
    update: {
      status: TraceSpanRecord["status"];
      queue_wait_ms?: number;
      execution_duration_ms?: number;
      artifact_refs?: string[];
      error_message?: string | null;
      attributes?: Record<string, unknown>;
    }
  ): TraceSpanRecord | null {
    const existing = this.getSpan(spanId);
    if (!existing) return null;
    const endedAt = new Date().toISOString();
    const measuredExecMs =
      update.execution_duration_ms ??
      Math.max(0, Date.parse(endedAt) - Date.parse(existing.started_at));
    const mergedAttrs = redactSensitiveObject({
      ...existing.attributes,
      ...(update.attributes ?? {}),
    });
    const refs = update.artifact_refs ?? existing.artifact_refs;
    const errMsg = update.error_message ? redactSensitiveText(update.error_message) : null;
    const qWait = update.queue_wait_ms ?? existing.queue_wait_ms;

    this.db
      .prepare(
        `UPDATE m68_trace_spans
         SET status = ?, ended_at = ?, queue_wait_ms = ?, execution_duration_ms = ?,
             artifact_refs_json = ?, error_message = ?, attributes_json = ?
         WHERE span_id = ?`
      )
      .run(
        update.status,
        endedAt,
        qWait,
        measuredExecMs,
        JSON.stringify(refs),
        errMsg,
        JSON.stringify(mergedAttrs),
        spanId
      );

    return this.getSpan(spanId);
  }

  getSpan(spanId: string): TraceSpanRecord | null {
    const r = this.db
      .prepare(`SELECT * FROM m68_trace_spans WHERE span_id = ?`)
      .get(spanId) as Record<string, any> | undefined;
    return r ? this.mapSpanRow(r) : null;
  }

  getTrace(traceId: string): DistributedTraceSummary | null {
    const rows = this.db
      .prepare(`SELECT * FROM m68_trace_spans WHERE trace_id = ? ORDER BY started_at ASC`)
      .all(traceId) as Array<Record<string, any>>;
    if (rows.length === 0) return null;
    return this.buildTraceSummary(rows.map((r) => this.mapSpanRow(r)));
  }

  getTraceForJob(jobId: string): DistributedTraceSummary | null {
    const latest = this.db
      .prepare(`SELECT trace_id FROM m68_trace_spans WHERE job_id = ? ORDER BY started_at DESC LIMIT 1`)
      .get(jobId) as { trace_id: string } | undefined;
    if (!latest) return null;
    return this.getTrace(latest.trace_id);
  }

  listRecentTraces(limit = 25): DistributedTraceSummary[] {
    const ids = this.db
      .prepare(
        `SELECT trace_id, MAX(started_at) AS latest_ts
         FROM m68_trace_spans
         GROUP BY trace_id
         ORDER BY latest_ts DESC
         LIMIT ?`
      )
      .all(Math.min(100, Math.max(1, limit))) as Array<{ trace_id: string }>;
    const out: DistributedTraceSummary[] = [];
    for (const row of ids) {
      const t = this.getTrace(row.trace_id);
      if (t) out.push(t);
    }
    return out;
  }

  private mapSpanRow(r: Record<string, any>): TraceSpanRecord {
    return {
      span_id: r.span_id,
      trace_id: r.trace_id,
      parent_span_id: r.parent_span_id,
      correlation_id: r.correlation_id,
      job_id: r.job_id,
      workflow_id: r.workflow_id,
      node_id: r.node_id,
      stage_name: r.stage_name,
      kind: r.kind,
      attempt: r.attempt,
      status: r.status,
      started_at: r.started_at,
      ended_at: r.ended_at,
      queue_wait_ms: Number(r.queue_wait_ms ?? 0),
      execution_duration_ms: r.execution_duration_ms == null ? null : Number(r.execution_duration_ms),
      artifact_refs: JSON.parse(r.artifact_refs_json || "[]"),
      error_message: r.error_message,
      attributes: JSON.parse(r.attributes_json || "{}"),
    };
  }

  private buildTraceSummary(spans: TraceSpanRecord[]): DistributedTraceSummary {
    const first = spans[0]!;
    const endedTimes = spans
      .map((s) => s.ended_at)
      .filter((x): x is string => Boolean(x))
      .sort();
    const totalQueueWait = spans.reduce((sum, s) => sum + (s.queue_wait_ms || 0), 0);
    const totalExec = spans
      .filter((s) => s.kind !== "CREATE_REQUEST")
      .reduce((sum, s) => sum + (s.execution_duration_ms ?? 0), 0);
    return {
      trace_id: first.trace_id,
      correlation_id: first.correlation_id,
      job_id: first.job_id,
      workflow_id: spans.find((s) => s.workflow_id)?.workflow_id ?? null,
      started_at: first.started_at,
      ended_at: endedTimes.length ? endedTimes[endedTimes.length - 1]! : null,
      total_queue_wait_ms: Math.round(totalQueueWait),
      total_execution_ms: Math.round(totalExec),
      span_count: spans.length,
      failed_span_count: spans.filter((s) => s.status === "FAILED" || s.status === "BLOCKED").length,
      spans,
    };
  }

  // ── Structured Secret-Redacted Logging (Phase F) ────────────────────────────

  log(input: {
    level: TelemetrySeverity;
    component: string;
    message: string;
    job_id?: string | null;
    workflow_id?: string | null;
    node_id?: string | null;
    worker_id?: string | null;
    artifact_id?: string | null;
    trace_id?: string | null;
    error_category?: string | null;
    is_audit?: boolean;
    meta?: Record<string, unknown>;
  }): StructuredLogRecord {
    const safeMsg = redactSensitiveText(input.message);
    const safeMeta = redactSensitiveObject(input.meta ?? {});
    const isAudit = Boolean(input.is_audit);

    // Duplicate suppression within short window (never suppress audit/security events)
    const fp = `${input.level}|${input.component}|${input.job_id ?? ""}|${input.node_id ?? ""}|${safeMsg}`;
    const nowMs = Date.now();
    const recent = this.recentLogFingerprints.get(fp);
    if (!isAudit && recent && nowMs - recent.ts <= this.duplicateWindowMs) {
      this.db
        .prepare(
          `UPDATE m68_structured_logs
           SET duplicate_count = duplicate_count + 1, timestamp = ?
           WHERE log_id = ?`
        )
        .run(new Date(nowMs).toISOString(), recent.logId);
      recent.ts = nowMs;
      const updated = this.db
        .prepare(`SELECT * FROM m68_structured_logs WHERE log_id = ?`)
        .get(recent.logId) as Record<string, any> | undefined;
      if (updated) return this.mapLogRow(updated);
    }

    const rec: StructuredLogRecord = {
      log_id: `log-${nowMs}-${crypto.randomBytes(4).toString("hex")}`,
      timestamp: new Date(nowMs).toISOString(),
      level: input.level,
      component: input.component,
      message: safeMsg,
      job_id: input.job_id ?? null,
      workflow_id: input.workflow_id ?? null,
      node_id: input.node_id ?? null,
      worker_id: input.worker_id ?? null,
      artifact_id: input.artifact_id ?? null,
      trace_id: input.trace_id ?? null,
      error_category: input.error_category ?? null,
      duplicate_count: 1,
      is_audit: isAudit,
      meta: safeMeta,
    };

    this.db
      .prepare(
        `INSERT INTO m68_structured_logs (
          log_id, timestamp, level, component, message, job_id, workflow_id, node_id,
          worker_id, artifact_id, trace_id, error_category, duplicate_count, is_audit, meta_json
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        rec.log_id,
        rec.timestamp,
        rec.level,
        rec.component,
        rec.message,
        rec.job_id,
        rec.workflow_id,
        rec.node_id,
        rec.worker_id,
        rec.artifact_id,
        rec.trace_id,
        rec.error_category,
        rec.duplicate_count,
        rec.is_audit ? 1 : 0,
        JSON.stringify(rec.meta)
      );

    this.recentLogFingerprints.set(fp, { logId: rec.log_id, ts: nowMs });
    if (this.recentLogFingerprints.size > 500) {
      for (const [k, v] of this.recentLogFingerprints) {
        if (nowMs - v.ts > this.duplicateWindowMs * 2) this.recentLogFingerprints.delete(k);
      }
    }

    this.appendRotatedLogLine(rec);
    this.enforceLogRetention();
    return rec;
  }

  searchLogs(filter?: LogSearchFilter): StructuredLogRecord[] {
    const clauses: string[] = [];
    const params: Array<string | number> = [];
    if (filter?.level) {
      clauses.push("level = ?");
      params.push(filter.level);
    }
    if (filter?.job_id) {
      clauses.push("job_id = ?");
      params.push(filter.job_id);
    }
    if (filter?.workflow_id) {
      clauses.push("workflow_id = ?");
      params.push(filter.workflow_id);
    }
    if (filter?.node_id) {
      clauses.push("node_id = ?");
      params.push(filter.node_id);
    }
    if (filter?.worker_id) {
      clauses.push("worker_id = ?");
      params.push(filter.worker_id);
    }
    if (filter?.artifact_id) {
      clauses.push("artifact_id = ?");
      params.push(filter.artifact_id);
    }
    if (filter?.trace_id) {
      clauses.push("trace_id = ?");
      params.push(filter.trace_id);
    }
    if (filter?.component) {
      clauses.push("component = ?");
      params.push(filter.component);
    }
    if (filter?.error_category) {
      clauses.push("error_category = ?");
      params.push(filter.error_category);
    }
    if (filter?.since) {
      clauses.push("timestamp >= ?");
      params.push(filter.since);
    }
    if (filter?.until) {
      clauses.push("timestamp <= ?");
      params.push(filter.until);
    }
    if (filter?.query) {
      clauses.push("(message LIKE ? OR component LIKE ?)");
      const like = `%${filter.query}%`;
      params.push(like, like);
    }

    const where = clauses.length ? `WHERE ${clauses.join(" AND ")}` : "";
    const limit = Math.min(500, Math.max(1, filter?.limit ?? 100));
    params.push(limit);

    const rows = this.db
      .prepare(`SELECT * FROM m68_structured_logs ${where} ORDER BY timestamp DESC LIMIT ?`)
      .all(...params) as Array<Record<string, any>>;

    return rows.map((r) => this.mapLogRow(r));
  }

  private mapLogRow(r: Record<string, any>): StructuredLogRecord {
    return {
      log_id: r.log_id,
      timestamp: r.timestamp,
      level: r.level,
      component: r.component,
      message: r.message,
      job_id: r.job_id,
      workflow_id: r.workflow_id,
      node_id: r.node_id,
      worker_id: r.worker_id,
      artifact_id: r.artifact_id,
      trace_id: r.trace_id,
      error_category: r.error_category,
      duplicate_count: Number(r.duplicate_count ?? 1),
      is_audit: Boolean(r.is_audit),
      meta: JSON.parse(r.meta_json || "{}"),
    };
  }

  private appendRotatedLogLine(rec: StructuredLogRecord): void {
    try {
      const line = JSON.stringify(rec) + "\n";
      if (fs.existsSync(this.activeLogFile)) {
        const size = fs.statSync(this.activeLogFile).size;
        if (size + Buffer.byteLength(line) > this.maxLogFileBytes) {
          this.rotateLogFiles();
        }
      }
      fs.appendFileSync(this.activeLogFile, line, "utf8");
    } catch {
      // Never crash production on log disk rotation error
    }
  }

  private rotateLogFiles(): void {
    for (let i = this.maxRotatedFiles - 1; i >= 1; i--) {
      const src = `${this.activeLogFile}.${i}`;
      const dst = `${this.activeLogFile}.${i + 1}`;
      if (fs.existsSync(src)) {
        if (i + 1 > this.maxRotatedFiles) {
          fs.rmSync(src, { force: true });
        } else {
          fs.renameSync(src, dst);
        }
      }
    }
    if (fs.existsSync(this.activeLogFile)) {
      fs.renameSync(this.activeLogFile, `${this.activeLogFile}.1`);
    }
  }

  public enforceLogRetention(maxNonAuditOverride?: number): void {
    const cap = maxNonAuditOverride ?? this.maxDbLogs;
    const countRow = this.db
      .prepare(`SELECT COUNT(*) AS cnt FROM m68_structured_logs WHERE is_audit = 0`)
      .get() as { cnt: number };
    if (countRow.cnt > cap) {
      const excess = countRow.cnt - cap;
      this.db
        .prepare(
          `DELETE FROM m68_structured_logs WHERE log_id IN (
            SELECT log_id FROM m68_structured_logs
            WHERE is_audit = 0
            ORDER BY timestamp ASC LIMIT ?
          )`
        )
        .run(excess);
    }
  }

  // ── Worker Heartbeat Registry (Integrated with M18 worker_heartbeats) ───────

  upsertWorker(input: {
    worker_id: string;
    worker_type: WorkerRecord["worker_type"];
    pid?: number | null;
    status: WorkerRecord["status"];
    current_job_id?: string | null;
    restart_count?: number;
    meta?: Record<string, unknown>;
  }): WorkerRecord {
    const now = new Date().toISOString();
    const existing = this.getWorker(input.worker_id);
    const startedAt = existing?.started_at ?? now;
    const restartCount = input.restart_count ?? existing?.restart_count ?? 0;
    const rec: WorkerRecord = {
      worker_id: input.worker_id,
      worker_type: input.worker_type,
      pid: input.pid !== undefined ? input.pid : existing?.pid ?? process.pid,
      status: input.status,
      current_job_id:
        input.current_job_id !== undefined ? input.current_job_id : existing?.current_job_id ?? null,
      last_heartbeat_at: now,
      started_at: startedAt,
      restart_count: restartCount,
      meta: redactSensitiveObject({ ...(existing?.meta ?? {}), ...(input.meta ?? {}) }),
    };

    this.db
      .prepare(
        `INSERT INTO m68_worker_registry (
          worker_id, worker_type, pid, status, current_job_id,
          last_heartbeat_at, started_at, restart_count, meta_json
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT(worker_id) DO UPDATE SET
          worker_type = excluded.worker_type,
          pid = excluded.pid,
          status = excluded.status,
          current_job_id = excluded.current_job_id,
          last_heartbeat_at = excluded.last_heartbeat_at,
          restart_count = excluded.restart_count,
          meta_json = excluded.meta_json`
      )
      .run(
        rec.worker_id,
        rec.worker_type,
        rec.pid,
        rec.status,
        rec.current_job_id,
        rec.last_heartbeat_at,
        rec.started_at,
        rec.restart_count,
        JSON.stringify(rec.meta)
      );
    return rec;
  }

  getWorker(workerId: string): WorkerRecord | null {
    const r = this.db
      .prepare(`SELECT * FROM m68_worker_registry WHERE worker_id = ?`)
      .get(workerId) as Record<string, any> | undefined;
    return r ? this.mapWorkerRow(r) : null;
  }

  listWorkers(): WorkerRecord[] {
    const rows = this.db
      .prepare(`SELECT * FROM m68_worker_registry ORDER BY last_heartbeat_at DESC`)
      .all() as Array<Record<string, any>>;
    return rows.map((r) => this.mapWorkerRow(r));
  }

  detectStaleWorkers(heartbeatTimeoutMs = 30_000): WorkerRecord[] {
    const nowMs = Date.now();
    const stale: WorkerRecord[] = [];
    for (const w of this.listWorkers()) {
      if (w.status === "ALIVE" || w.status === "DEGRADED") {
        const ageMs = nowMs - Date.parse(w.last_heartbeat_at);
        if (ageMs > heartbeatTimeoutMs) {
          const updated = this.upsertWorker({
            worker_id: w.worker_id,
            worker_type: w.worker_type,
            pid: w.pid,
            status: "HEARTBEAT_LOST",
            current_job_id: w.current_job_id,
            meta: { missed_heartbeat_ms: ageMs },
          });
          stale.push(updated);
        }
      }
    }
    return stale;
  }

  private mapWorkerRow(r: Record<string, any>): WorkerRecord {
    return {
      worker_id: r.worker_id,
      worker_type: r.worker_type,
      pid: r.pid == null ? null : Number(r.pid),
      status: r.status,
      current_job_id: r.current_job_id,
      last_heartbeat_at: r.last_heartbeat_at,
      started_at: r.started_at,
      restart_count: Number(r.restart_count ?? 0),
      meta: JSON.parse(r.meta_json || "{}"),
    };
  }
}
