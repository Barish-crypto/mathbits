/**
 * M6 Phase B — Unified Job Control Plane.
 *
 * Manages every video production job with:
 * - Full 10-stage lifecycle + 8 alternative states
 * - Idempotency keys (`idempotency.json`)
 * - Persistent per-job state (`outputs/m6/jobs/<jobId>/job.json`)
 * - Per-job lock files (`job.lock`) with stale-lock metadata
 * - Immutable audit event log (`outputs/m6/job_audit.jsonl`)
 * - Refusal to mark COMPLETED when required artifacts or QC validation are absent
 */
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { assertSafeId } from "./securityGuard.js";
import type {
  M6JobAuditEvent,
  M6JobCheckpoint,
  M6JobRecord,
  M6JobStatus,
  M6SubmitJobInput,
} from "./types.js";

const VALID_TRANSITIONS: Record<M6JobStatus, Set<M6JobStatus>> = {
  CREATED: new Set(["VALIDATING", "WAITING_FOR_RESOURCE", "PAUSED", "CANCELLING", "CANCELLED", "FAILED", "BLOCKED"]),
  WAITING_FOR_RESOURCE: new Set(["VALIDATING", "PLANNING", "PRODUCING", "RENDERING", "PAUSED", "CANCELLING", "CANCELLED", "FAILED", "BLOCKED"]),
  VALIDATING: new Set(["PLANNING", "BLOCKED", "FAILED", "CANCELLING", "CANCELLED", "PAUSED"]),
  PLANNING: new Set(["RESEARCHING", "WAITING_FOR_APPROVAL", "BLOCKED", "FAILED", "CANCELLING", "CANCELLED", "PAUSED"]),
  WAITING_FOR_APPROVAL: new Set(["RESEARCHING", "PRODUCTION_PLANNING", "CANCELLED", "CANCELLING", "BLOCKED"]),
  RESEARCHING: new Set(["KNOWLEDGE_VALIDATION", "BLOCKED", "FAILED", "CANCELLING", "CANCELLED", "PAUSED"]),
  KNOWLEDGE_VALIDATION: new Set(["PRODUCTION_PLANNING", "BLOCKED", "FAILED", "CANCELLING", "CANCELLED", "PAUSED"]),
  PRODUCTION_PLANNING: new Set(["PRODUCING", "WAITING_FOR_RESOURCE", "BLOCKED", "FAILED", "CANCELLING", "CANCELLED", "PAUSED"]),
  PRODUCING: new Set(["RENDERING", "QUALITY_CONTROL", "WAITING_FOR_RESOURCE", "BLOCKED", "PARTIAL", "FAILED", "CANCELLING", "CANCELLED", "PAUSED"]),
  RENDERING: new Set(["QUALITY_CONTROL", "BLOCKED", "PARTIAL", "FAILED", "CANCELLING", "CANCELLED", "PAUSED"]),
  QUALITY_CONTROL: new Set(["COMPLETED", "PARTIAL", "FAILED", "BLOCKED", "CANCELLING", "CANCELLED"]),
  PAUSED: new Set(["VALIDATING", "PLANNING", "RESEARCHING", "PRODUCTION_PLANNING", "PRODUCING", "RENDERING", "CANCELLING", "CANCELLED"]),
  CANCELLING: new Set(["CANCELLED"]),
  CANCELLED: new Set(["CREATED", "VALIDATING"]),
  FAILED: new Set(["CREATED", "VALIDATING", "PLANNING", "PRODUCING", "RENDERING"]),
  BLOCKED: new Set(["CREATED", "VALIDATING"]),
  PARTIAL: new Set(["QUALITY_CONTROL", "RENDERING", "COMPLETED", "FAILED"]),
  COMPLETED: new Set([]),
};

export class M6JobControlPlane {
  public readonly jobsDir: string;
  public readonly auditPath: string;
  public readonly idempotencyPath: string;

  constructor(m6RootDir: string) {
    this.jobsDir = path.join(m6RootDir, "jobs");
    this.auditPath = path.join(m6RootDir, "job_audit.jsonl");
    this.idempotencyPath = path.join(m6RootDir, "idempotency.json");
    fs.mkdirSync(this.jobsDir, { recursive: true });
  }

  private jobDir(jobId: string): string {
    assertSafeId(jobId, "jobId");
    return path.join(this.jobsDir, jobId);
  }

  private jobFile(jobId: string): string {
    return path.join(this.jobDir(jobId), "job.json");
  }

  private lockFile(jobId: string): string {
    return path.join(this.jobDir(jobId), "job.lock");
  }

  private readIdempotencyMap(): Record<string, string> {
    if (!fs.existsSync(this.idempotencyPath)) return {};
    try {
      return JSON.parse(fs.readFileSync(this.idempotencyPath, "utf8")) as Record<string, string>;
    } catch {
      return {};
    }
  }

  private writeIdempotencyMap(map: Record<string, string>): void {
    fs.writeFileSync(this.idempotencyPath, JSON.stringify(map, null, 2), "utf8");
  }

  appendAudit(entry: Omit<M6JobAuditEvent, "eventId" | "timestamp">): M6JobAuditEvent {
    const ev: M6JobAuditEvent = {
      eventId: `aud-${Date.now()}-${crypto.randomBytes(2).toString("hex")}`,
      timestamp: new Date().toISOString(),
      ...entry,
    };
    fs.appendFileSync(this.auditPath, JSON.stringify(ev) + "\n", "utf8");
    return ev;
  }

  listAuditEvents(jobId?: string): M6JobAuditEvent[] {
    if (!fs.existsSync(this.auditPath)) return [];
    const lines = fs.readFileSync(this.auditPath, "utf8").split(/\r?\n/).filter(Boolean);
    const all = lines.map((l) => JSON.parse(l) as M6JobAuditEvent);
    return jobId ? all.filter((e) => e.jobId === jobId) : all;
  }

  /**
   * Idempotent job creation: if `idempotencyKey` was already used, returns the
   * existing job record without creating a duplicate.
   */
  createJob(input: M6SubmitJobInput, workflowVersion = "m6.0.0"): { job: M6JobRecord; deduplicated: boolean } {
    if (input.idempotencyKey) {
      const map = this.readIdempotencyMap();
      const existingId = map[input.idempotencyKey];
      if (existingId) {
        const existing = this.getJob(existingId);
        if (existing) return { job: existing, deduplicated: true };
      }
    }

    const jobId = `m6-${Date.now()}-${crypto.randomBytes(3).toString("hex")}`;
    const dir = this.jobDir(jobId);
    const workDir = path.join(dir, "work");
    const isolatedTempDir = path.join(dir, "tmp");
    fs.mkdirSync(workDir, { recursive: true });
    fs.mkdirSync(isolatedTempDir, { recursive: true });

    const now = new Date().toISOString();
    const job: M6JobRecord = {
      version: "m6.0",
      jobId,
      ownerId: input.ownerId ?? "local-system",
      idempotencyKey: input.idempotencyKey ?? null,
      topic: input.topic.trim(),
      language: input.language ?? "vi",
      orientation: input.orientation ?? "vertical_9x16",
      targetDurationSec: Math.max(45, Math.min(60, input.targetDurationSec ?? 52)),
      priority: input.priority ?? "normal",
      status: "CREATED",
      domainId: null,
      conceptId: null,
      templateId: null,
      workflowVersion,
      workDir,
      isolatedTempDir,
      artifactIds: [],
      checkpoints: [],
      strategyDecision: null,
      traceabilityId: null,
      m5JobId: null,
      finalVideo: null,
      independentQaVerdict: null,
      humanReviewStatus: "NOT_VERIFIED",
      queueWaitMs: 0,
      executionDurationMs: 0,
      retryCount: 0,
      error: null,
      createdAt: now,
      updatedAt: now,
      startedAt: null,
      completedAt: null,
    };

    this.saveJob(job);
    if (input.idempotencyKey) {
      const map = this.readIdempotencyMap();
      map[input.idempotencyKey] = jobId;
      this.writeIdempotencyMap(map);
    }

    this.appendAudit({
      jobId,
      actor: job.ownerId,
      action: "create_job",
      fromStatus: null,
      toStatus: "CREATED",
      detail: `Created isolated job for topic "${job.topic}" (priority=${job.priority})`,
    });

    return { job, deduplicated: false };
  }

  saveJob(job: M6JobRecord): void {
    job.updatedAt = new Date().toISOString();
    const dir = this.jobDir(job.jobId);
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(this.jobFile(job.jobId), JSON.stringify(job, null, 2), "utf8");
  }

  getJob(jobId: string): M6JobRecord | null {
    try {
      const fp = this.jobFile(jobId);
      if (!fs.existsSync(fp)) return null;
      return JSON.parse(fs.readFileSync(fp, "utf8")) as M6JobRecord;
    } catch {
      return null;
    }
  }

  listJobs(ownerId?: string): M6JobRecord[] {
    if (!fs.existsSync(this.jobsDir)) return [];
    const jobs: M6JobRecord[] = [];
    for (const ent of fs.readdirSync(this.jobsDir, { withFileTypes: true })) {
      if (!ent.isDirectory()) continue;
      const j = this.getJob(ent.name);
      if (j && (!ownerId || j.ownerId === ownerId)) jobs.push(j);
    }
    return jobs.sort((a, b) => (b.createdAt > a.createdAt ? 1 : -1));
  }

  /**
   * Strict state-machine transition with Completion Gate enforcement:
   * refuses COMPLETED unless required validation/artifacts exist.
   */
  transition(
    jobId: string,
    toStatus: M6JobStatus,
    actor: string,
    detail: string,
    opts?: { requireRenderedMp4?: boolean }
  ): M6JobRecord {
    const job = this.getJob(jobId);
    if (!job) throw new Error(`Job not found: ${jobId}`);
    if (job.status === toStatus) return job;

    const allowed = VALID_TRANSITIONS[job.status];
    if (!allowed || !allowed.has(toStatus)) {
      throw new Error(`Illegal job state transition for ${jobId}: ${job.status} -> ${toStatus}`);
    }

    if (toStatus === "COMPLETED") {
      if (job.artifactIds.length === 0) {
        throw new Error(`Refusing COMPLETED for ${jobId}: zero registered artifacts`);
      }
      if (!job.independentQaVerdict || job.independentQaVerdict === "FAILED") {
        throw new Error(`Refusing COMPLETED for ${jobId}: Independent QA verdict is ${job.independentQaVerdict ?? "missing"}`);
      }
      if (opts?.requireRenderedMp4 && (!job.finalVideo || !fs.existsSync(job.finalVideo.mp4Path))) {
        throw new Error(`Refusing COMPLETED for ${jobId}: required final MP4 is missing on disk`);
      }
      job.completedAt = new Date().toISOString();
    }

    if ((toStatus === "FAILED" || toStatus === "BLOCKED" || toStatus === "CANCELLED") && !job.completedAt) {
      job.completedAt = new Date().toISOString();
    }
    if (toStatus === "VALIDATING" && !job.startedAt) {
      job.startedAt = new Date().toISOString();
    }

    const from = job.status;
    job.status = toStatus;
    this.saveJob(job);
    this.appendAudit({ jobId, actor, action: "transition", fromStatus: from, toStatus, detail });
    return job;
  }

  addCheckpoint(jobId: string, cp: M6JobCheckpoint): M6JobRecord {
    const job = this.getJob(jobId);
    if (!job) throw new Error(`Job not found: ${jobId}`);
    job.checkpoints.push(cp);
    for (const id of cp.artifactIds) {
      if (!job.artifactIds.includes(id)) job.artifactIds.push(id);
    }
    this.saveJob(job);
    return job;
  }

  acquireLock(jobId: string, holder = `pid:${process.pid}`): boolean {
    const lf = this.lockFile(jobId);
    try {
      fs.writeFileSync(lf, JSON.stringify({ jobId, holder, pid: process.pid, acquiredAt: new Date().toISOString() }), { flag: "wx" });
      return true;
    } catch {
      return false;
    }
  }

  releaseLock(jobId: string): boolean {
    const lf = this.lockFile(jobId);
    if (fs.existsSync(lf)) {
      fs.unlinkSync(lf);
      return true;
    }
    return false;
  }

  readLock(jobId: string): { jobId: string; holder: string; pid: number; acquiredAt: string } | null {
    const lf = this.lockFile(jobId);
    if (!fs.existsSync(lf)) return null;
    try {
      return JSON.parse(fs.readFileSync(lf, "utf8"));
    } catch {
      return null;
    }
  }
}
