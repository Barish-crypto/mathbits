/**
 * M18 quality supervision — bounded scan of recent qa_failed jobs.
 * Extends AutonomousOperationsCore stall pass; does NOT create a competing scheduler.
 * Never auto-claims productionSuccess. Never fabricates QA scores.
 */
import type { DatabaseSync } from "node:sqlite";
import { logger } from "../utils/logger.js";
import {
  SelfHealingEngine,
  type HealAction,
  type HealResult,
} from "./selfHealingEngine.js";

export interface QaFailedJobRow {
  id: string;
  userId: string;
  topic: string | null;
  status: string;
  updatedAt: string;
  createdAt: string;
}

export interface ScanRecentQaFailedOpts {
  /** Max jobs to return (default 20, capped at 100). */
  limit?: number;
  /** Only jobs updated within this window (default 24h). */
  maxAgeMs?: number;
}

export interface SuperviseJobResult {
  jobId: string;
  action: HealAction;
  findingId?: string;
  repairId?: string;
  heal: HealResult;
}

export interface SuperviseOnceResult {
  scanned: number;
  supervised: SuperviseJobResult[];
  errors: Array<{ jobId: string; error: string }>;
}

const DEFAULT_LIMIT = 20;
const DEFAULT_MAX_AGE_MS = 24 * 60 * 60 * 1000;

export function scanRecentQaFailed(
  db: DatabaseSync,
  opts?: ScanRecentQaFailedOpts
): QaFailedJobRow[] {
  const limit = Math.min(Math.max(opts?.limit ?? DEFAULT_LIMIT, 1), 100);
  const maxAgeMs =
    typeof opts?.maxAgeMs === "number" && Number.isFinite(opts.maxAgeMs) && opts.maxAgeMs > 0
      ? opts.maxAgeMs
      : DEFAULT_MAX_AGE_MS;
  const cutoff = new Date(Date.now() - maxAgeMs).toISOString();

  const rows = db
    .prepare(
      `SELECT id, user_id, topic, status, updated_at, created_at
       FROM video_jobs
       WHERE status = 'qa_failed' AND updated_at >= ?
       ORDER BY updated_at DESC
       LIMIT ?`
    )
    .all(cutoff, limit) as Array<{
    id: string;
    user_id: string;
    topic: string | null;
    status: string;
    updated_at: string;
    created_at: string;
  }>;

  return rows.map((r) => ({
    id: r.id,
    userId: r.user_id,
    topic: r.topic,
    status: r.status,
    updatedAt: r.updated_at,
    createdAt: r.created_at,
  }));
}

function findAutoRepairableFinding(
  db: DatabaseSync,
  jobId: string
): { id: string } | undefined {
  return db
    .prepare(
      `SELECT id FROM qa_findings
       WHERE video_job_id = ? AND auto_repairable = 1
       ORDER BY created_at ASC
       LIMIT 1`
    )
    .get(jobId) as { id: string } | undefined;
}

/**
 * One bounded supervision pass over recent qa_failed jobs.
 * - No auto_repairable finding → heal_action / record_only (via SelfHealingEngine).
 * - auto_repairable=1 → requestRepair(strategy=rerender) with idempotent key
 *   `qa-supervise:${jobId}:${findingId}`.
 */
export async function superviseOnce(
  db: DatabaseSync,
  healer?: SelfHealingEngine
): Promise<SuperviseOnceResult> {
  const engine = healer ?? new SelfHealingEngine();
  const jobs = scanRecentQaFailed(db, { limit: DEFAULT_LIMIT });
  const supervised: SuperviseJobResult[] = [];
  const errors: Array<{ jobId: string; error: string }> = [];

  for (const job of jobs) {
    try {
      const finding = findAutoRepairableFinding(db, job.id);
      if (finding) {
        const idempotencyKey = `qa-supervise:${job.id}:${finding.id}`;
        const heal = await engine.heal({
          trigger: "qa",
          jobId: job.id,
          findingId: finding.id,
          strategy: "rerender",
          idempotencyKey,
          reason: "quality_supervision",
          db,
        });
        supervised.push({
          jobId: job.id,
          action: heal.action,
          findingId: finding.id,
          repairId: heal.repairId,
          heal,
        });
      } else {
        const heal = await engine.heal({
          trigger: "qa",
          jobId: job.id,
          idempotencyKey: `qa-supervise:${job.id}:record`,
          reason: "quality_supervision_record_only",
          db,
        });
        supervised.push({
          jobId: job.id,
          action: heal.action,
          heal,
        });
      }
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      errors.push({ jobId: job.id, error: msg });
      logger.warn("quality supervision job failed", { jobId: job.id, error: msg });
    }
  }

  return { scanned: jobs.length, supervised, errors };
}
