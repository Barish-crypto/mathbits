/**
 * M6 Phase I — Centralized Observability & Reliability Hub.
 *
 * Emits secret-redacted structured JSONL logs, computes measured runtime metrics
 * directly from persisted jobs and scheduler snapshots (never invents missing
 * numbers), and exports diagnostic bundles + health checks.
 */
import fs from "node:fs";
import path from "node:path";
import { redactSecrets } from "./securityGuard.js";
import type {
  M6DiagnosticBundle,
  M6JobRecord,
  M6SchedulerSnapshot,
} from "./types.js";

export interface M6StructuredLogEntry {
  timestamp: string;
  level: "INFO" | "WARN" | "ERROR";
  component: string;
  jobId?: string;
  message: string;
  meta?: Record<string, unknown>;
}

export class M6ObservabilityHub {
  public readonly logPath: string;

  constructor(m6RootDir: string) {
    fs.mkdirSync(m6RootDir, { recursive: true });
    this.logPath = path.join(m6RootDir, "os_telemetry.jsonl");
  }

  log(level: M6StructuredLogEntry["level"], component: string, message: string, opts?: { jobId?: string; meta?: Record<string, unknown> }): M6StructuredLogEntry {
    const safeMsg = redactSecrets(message);
    const safeMeta = opts?.meta
      ? (JSON.parse(redactSecrets(JSON.stringify(opts.meta))) as Record<string, unknown>)
      : undefined;
    const entry: M6StructuredLogEntry = {
      timestamp: new Date().toISOString(),
      level,
      component,
      jobId: opts?.jobId,
      message: safeMsg,
      meta: safeMeta,
    };
    fs.appendFileSync(this.logPath, JSON.stringify(entry) + "\n", "utf8");
    return entry;
  }

  readRecentLogs(limit = 50): M6StructuredLogEntry[] {
    if (!fs.existsSync(this.logPath)) return [];
    const lines = fs.readFileSync(this.logPath, "utf8").split(/\r?\n/).filter(Boolean);
    return lines.slice(-limit).map((l) => JSON.parse(l) as M6StructuredLogEntry);
  }

  buildDiagnosticBundle(opts: {
    jobs: M6JobRecord[];
    scheduler: M6SchedulerSnapshot;
    artifactCount: number;
    recoveryEventsCount: number;
  }): M6DiagnosticBundle {
    const jobCountsByStatus: Record<string, number> = {};
    const failureCategories: Record<string, number> = {};
    let totalQueueWait = 0;
    let totalRenderMs = 0;
    let renderedCount = 0;
    let totalRetries = 0;

    for (const j of opts.jobs) {
      jobCountsByStatus[j.status] = (jobCountsByStatus[j.status] ?? 0) + 1;
      totalQueueWait += j.queueWaitMs;
      totalRetries += j.retryCount;
      if (j.finalVideo && j.executionDurationMs > 0) {
        totalRenderMs += j.executionDurationMs;
        renderedCount++;
      }
      if (j.error) {
        const cat = j.error.split(":")[0]?.trim().slice(0, 48) || "unknown";
        failureCategories[cat] = (failureCategories[cat] ?? 0) + 1;
      }
    }

    const totalSubmitted = opts.jobs.length;
    const health: "HEALTHY" | "DEGRADED" =
      opts.scheduler.host.freeRamMb >= opts.scheduler.config.minFreeRamMb ? "HEALTHY" : "DEGRADED";

    return {
      generatedAt: new Date().toISOString(),
      osVersion: "m6.0",
      health,
      scheduler: opts.scheduler,
      jobCountsByStatus,
      artifactCount: opts.artifactCount,
      recoveryEventsCount: opts.recoveryEventsCount,
      metrics: {
        totalJobsSubmitted: totalSubmitted,
        totalJobsCompleted: jobCountsByStatus["COMPLETED"] ?? 0,
        totalJobsFailed: jobCountsByStatus["FAILED"] ?? 0,
        totalJobsBlocked: jobCountsByStatus["BLOCKED"] ?? 0,
        avgQueueWaitMs: totalSubmitted > 0 ? Math.round(totalQueueWait / totalSubmitted) : 0,
        avgRenderDurationMs: renderedCount > 0 ? Math.round(totalRenderMs / renderedCount) : 0,
        totalRetries,
        failureCategories,
      },
      recentLogs: this.readRecentLogs(30).map((e) => ({
        timestamp: e.timestamp,
        level: e.level,
        component: e.component,
        message: e.message,
      })),
    };
  }
}
