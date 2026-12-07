/**
 * Reconcile free-pipeline jobs left in generating_* after process kill / BE restart.
 * If final.mp4 (+ optional manifest) exists, flip status to completed|qa_failed.
 */
import fs from "node:fs";
import path from "node:path";
import type { DatabaseSync } from "node:sqlite";
import { logger } from "../utils/logger.js";
import { positiveIntOr } from "../utils/finiteNumber.js";
import { durationWithinTolerance } from "./durationIntegrity.js";

/** Free-pipeline statuses eligible for stale MP4 reconcile (subset of in-progress). */
export const STALE_RECONCILE_STATUSES = [
  "scripting",
  "generating_assets",
  "generating_video",
  "generating_voice",
  "storyboarding",
  "rendering",
] as const;

const STALE_STATUSES = new Set<string>(STALE_RECONCILE_STATUSES);

function staleStatusSqlList(): string {
  return [...STALE_STATUSES].map((s) => `'${s}'`).join(",");
}

export type StaleReconcileResult = {
  scanned: number;
  updated: number;
  jobs: Array<{ id: string; from: string; to: string }>;
};

function resolveFreeOutputDir(jobId: string, cwd = process.cwd()): string {
  return path.resolve(cwd, "outputs", "free", jobId);
}

/** True when duration_trace proves a failed gate (divergence / mismatch). */
function traceIndicatesFailure(workDir: string): boolean {
  const tracePath = path.join(workDir, "duration_trace.json");
  if (!fs.existsSync(tracePath)) return false;
  try {
    const t = JSON.parse(fs.readFileSync(tracePath, "utf8")) as {
      firstDivergenceStage?: string;
      requestedDurationSec?: number;
      ffprobeDurationSec?: number;
    };
    const requestedOk =
      typeof t.requestedDurationSec === "number" && Number.isFinite(t.requestedDurationSec);
    const probedOk =
      typeof t.ffprobeDurationSec === "number" && Number.isFinite(t.ffprobeDurationSec);
    const finalRecovered =
      requestedOk &&
      probedOk &&
      durationWithinTolerance(t.ffprobeDurationSec as number, t.requestedDurationSec as number);

    // Mid-pipeline notes (e.g. voice longer before trim) keep firstDivergenceStage even when
    // the final MP4 already matches the request — do not treat that recovered case as hard fail.
    if (t.firstDivergenceStage && !finalRecovered) return true;
    if (requestedOk && probedOk && !finalRecovered) return true;
  } catch {
    /* ignore corrupt trace */
  }
  return false;
}

/** Exported for unit honesty tests (manifest vs duration_trace). */
export function decideStatus(workDir: string): "completed" | "qa_failed" | null {
  const finalMp4 = path.join(workDir, "final.mp4");
  if (!fs.existsSync(finalMp4) || fs.statSync(finalMp4).size < 50_000) return null;

  // Unrecovered duration divergence wins over a stale/optimistic productionSuccess flag.
  if (traceIndicatesFailure(workDir)) return "qa_failed";

  const manifestPath = path.join(workDir, "manifest.json");
  if (fs.existsSync(manifestPath)) {
    try {
      const m = JSON.parse(fs.readFileSync(manifestPath, "utf8")) as {
        productionSuccess?: boolean;
      };
      if (m.productionSuccess === true) return "completed";
      if (m.productionSuccess === false) return "qa_failed";
    } catch {
      /* fall through */
    }
  }

  // MP4 present but manifest not written yet — common while freeLivePipeline is still in
  // QA/analytics after ffmpeg finishes. Defer; abandonStaleFreeJobs skips sizeable MP4s.
  const mp4AgeMs = Date.now() - fs.statSync(finalMp4).mtimeMs;
  if (Number.isFinite(mp4AgeMs) && mp4AgeMs < 10 * 60_000) return null;

  // Older MP4 with no success marker — treat as qa_failed (safe, inspectable crash leftover)
  return "qa_failed";
}

/**
 * @param maxAgeMs Only touch rows whose updated_at is older than this (default 8 min).
 */
export function reconcileStaleFreeJobs(
  db: DatabaseSync,
  opts?: { maxAgeMs?: number; cwd?: string; limit?: number }
): StaleReconcileResult {
  // NaN maxAge would throw in Date#toISOString; NaN limit could surprise SQLite.
  const maxAgeMs = positiveIntOr(opts?.maxAgeMs, 8 * 60_000);
  const cwd = opts?.cwd ?? process.cwd();
  const limit = positiveIntOr(opts?.limit, 40);
  const cutoff = new Date(Date.now() - maxAgeMs).toISOString().replace("T", " ").slice(0, 19);

  const rows = db
    .prepare(
      `SELECT id, status, updated_at FROM video_jobs
       WHERE status IN (${staleStatusSqlList()})
         AND id LIKE 'job-free-%'
         AND updated_at <= ?
       ORDER BY updated_at ASC
       LIMIT ?`
    )
    .all(cutoff, limit) as Array<{ id: string; status: string; updated_at: string }>;

  const out: StaleReconcileResult = { scanned: rows.length, updated: 0, jobs: [] };

  for (const row of rows) {
    if (!STALE_STATUSES.has(row.status)) continue;
    const workDir = resolveFreeOutputDir(row.id, cwd);
    const next = decideStatus(workDir);
    if (!next || next === row.status) continue;
    db.prepare(
      `UPDATE video_jobs SET status = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ? AND status = ?`
    ).run(next, row.id, row.status);
    out.updated += 1;
    out.jobs.push({ id: row.id, from: row.status, to: next });
    logger.info("reconciled stale free job", { jobId: row.id, from: row.status, to: next });
  }

  return out;
}

/**
 * M16: Fail free-pipeline jobs stuck in-progress with no usable final.mp4
 * after maxAge (default 30 min). Prevents infinite "generating_*" zombies.
 */
export function abandonStaleFreeJobs(
  db: DatabaseSync,
  opts?: { maxAgeMs?: number; cwd?: string; limit?: number }
): StaleReconcileResult {
  const maxAgeMs = positiveIntOr(opts?.maxAgeMs, 30 * 60_000);
  const cwd = opts?.cwd ?? process.cwd();
  const limit = positiveIntOr(opts?.limit, 40);
  const cutoff = new Date(Date.now() - maxAgeMs).toISOString().replace("T", " ").slice(0, 19);

  const rows = db
    .prepare(
      `SELECT id, status, updated_at FROM video_jobs
       WHERE status IN (${staleStatusSqlList()})
         AND id LIKE 'job-free-%'
         AND updated_at <= ?
       ORDER BY updated_at ASC
       LIMIT ?`
    )
    .all(cutoff, limit) as Array<{ id: string; status: string; updated_at: string }>;

  const out: StaleReconcileResult = { scanned: rows.length, updated: 0, jobs: [] };

  for (const row of rows) {
    if (!STALE_STATUSES.has(row.status)) continue;
    const workDir = resolveFreeOutputDir(row.id, cwd);
    // If reconcile can heal via MP4 (or is still deciding), leave for reconcileStaleFreeJobs
    if (decideStatus(workDir) != null) continue;
    const finalMp4 = path.join(workDir, "final.mp4");
    if (fs.existsSync(finalMp4) && fs.statSync(finalMp4).size >= 50_000) continue;

    const next = "failed";
    db.prepare(
      `UPDATE video_jobs SET status = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ? AND status = ?`
    ).run(next, row.id, row.status);
    out.updated += 1;
    out.jobs.push({ id: row.id, from: row.status, to: next });
    logger.info("abandoned stale free job without final.mp4", {
      jobId: row.id,
      from: row.status,
      maxAgeMs,
    });
  }

  return out;
}
