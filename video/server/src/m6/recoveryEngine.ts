/**
 * M6 Phase J — Controlled Recovery & Self-Healing Engine.
 *
 * Handles:
 * - Stale lock detection & safe release
 * - Interrupted/incomplete job detection on startup
 * - Recreation of missing/corrupted isolated temporary directories
 * - Transient error classification vs permanent scientific failure refusal
 *   (NEVER retries permanent scientific blockers or bypasses QC gates!)
 * - Full audit trail of every recovery event (`outputs/m6/recovery_events.jsonl`)
 */
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import type { M6JobControlPlane } from "./jobControlPlane.js";
import type { M6ObservabilityHub } from "./observability.js";
import type { M6RecoveryEvent } from "./types.js";

const PERMANENT_FAILURE_RE = /BLOCKED|UNSUPPORTED|SCIENTIFIC|CONTRADICTION|HARD_BLOCKER|INVALID_INPUT/i;
const TRANSIENT_FAILURE_RE = /ETIMEDOUT|ECONNRESET|EAI_AGAIN|edge-tts|rate.?limit|temporar|timeout|EBUSY/i;

export function classifyRetryableFailure(errorMessage: string): { retryable: boolean; reason: string } {
  if (PERMANENT_FAILURE_RE.test(errorMessage)) {
    return {
      retryable: false,
      reason: "Permanent scientific/validation blocker — automatic retry strictly forbidden.",
    };
  }
  if (TRANSIENT_FAILURE_RE.test(errorMessage)) {
    return {
      retryable: true,
      reason: "Transient I/O or free-TTS network error eligible for bounded retry.",
    };
  }
  return {
    retryable: false,
    reason: "Unclassified failure — requires inspection rather than blind retry.",
  };
}

export class M6RecoveryEngine {
  public readonly eventsPath: string;

  constructor(
    m6RootDir: string,
    private readonly controlPlane: M6JobControlPlane,
    private readonly observability: M6ObservabilityHub
  ) {
    fs.mkdirSync(m6RootDir, { recursive: true });
    this.eventsPath = path.join(m6RootDir, "recovery_events.jsonl");
  }

  recordEvent(entry: Omit<M6RecoveryEvent, "recoveryId" | "timestamp">): M6RecoveryEvent {
    const ev: M6RecoveryEvent = {
      recoveryId: `rec-${Date.now()}-${crypto.randomBytes(2).toString("hex")}`,
      timestamp: new Date().toISOString(),
      ...entry,
    };
    fs.appendFileSync(this.eventsPath, JSON.stringify(ev) + "\n", "utf8");
    this.observability.log(entry.success ? "INFO" : "WARN", "recovery_engine", `${entry.category}: ${entry.detail}`, {
      jobId: entry.jobId ?? undefined,
    });
    return ev;
  }

  listEvents(): M6RecoveryEvent[] {
    if (!fs.existsSync(this.eventsPath)) return [];
    const lines = fs.readFileSync(this.eventsPath, "utf8").split(/\r?\n/).filter(Boolean);
    return lines.map((l) => JSON.parse(l) as M6RecoveryEvent);
  }

  /**
   * Scan persisted jobs for stale locks (older than `staleLockMs`) and interrupted
   * in-flight states after an unexpected process restart; safely mark interrupted
   * jobs `PARTIAL` (never `COMPLETED`) and recreate missing temp directories.
   */
  runRecoverySweep(staleLockMs = 15 * 60 * 1000): {
    staleLocksReleased: string[];
    incompleteJobsDetected: string[];
    tempDirsRecreated: string[];
  } {
    const staleLocksReleased: string[] = [];
    const incompleteJobsDetected: string[] = [];
    const tempDirsRecreated: string[] = [];
    const now = Date.now();
    const inFlightStates = new Set([
      "VALIDATING",
      "PLANNING",
      "RESEARCHING",
      "KNOWLEDGE_VALIDATION",
      "PRODUCTION_PLANNING",
      "PRODUCING",
      "RENDERING",
      "QUALITY_CONTROL",
    ]);

    for (const job of this.controlPlane.listJobs()) {
      const lock = this.controlPlane.readLock(job.jobId);
      if (lock) {
        const ageMs = now - Date.parse(lock.acquiredAt);
        if (ageMs >= staleLockMs) {
          this.controlPlane.releaseLock(job.jobId);
          staleLocksReleased.push(job.jobId);
          this.recordEvent({
            jobId: job.jobId,
            category: "stale_lock_released",
            detail: `Released stale lock held by ${lock.holder} (age ${Math.round(ageMs / 1000)}s).`,
            success: true,
          });
        }
      }

      if (inFlightStates.has(job.status) && !this.controlPlane.readLock(job.jobId)) {
        incompleteJobsDetected.push(job.jobId);
        job.status = "PARTIAL";
        job.error = "Recovered interrupted job without active lock; ready for explicit resume.";
        this.controlPlane.saveJob(job);
        this.controlPlane.appendAudit({
          jobId: job.jobId,
          actor: "m6_recovery_engine",
          action: "recover_incomplete_job",
          fromStatus: null,
          toStatus: "PARTIAL",
          detail: job.error,
        });
        this.recordEvent({
          jobId: job.jobId,
          category: "incomplete_job_detected",
          detail: `Interrupted job marked PARTIAL for safe resume (never marked COMPLETED).`,
          success: true,
        });
      }

      if (job.isolatedTempDir && !fs.existsSync(job.isolatedTempDir)) {
        fs.mkdirSync(job.isolatedTempDir, { recursive: true });
        tempDirsRecreated.push(job.jobId);
        this.recordEvent({
          jobId: job.jobId,
          category: "temp_recreated",
          detail: `Recreated isolated temp directory: ${job.isolatedTempDir}`,
          success: true,
        });
      }
    }

    return { staleLocksReleased, incompleteJobsDetected, tempDirsRecreated };
  }
}
