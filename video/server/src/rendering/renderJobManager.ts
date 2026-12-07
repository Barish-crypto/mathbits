import { getDb } from "../db/index.js";
import { randomUUID } from "node:crypto";
import { FFmpegRenderer } from "./ffmpegRenderer.js";
import type { RenderJobConfig, RenderJobState } from "./types.js";
import { logger } from "../utils/logger.js";
import { killScope } from "../utils/childProcessRegistry.js";
import { runWithProcessScope } from "../utils/trackedExec.js";
import { resolveAdaptiveConcurrency } from "../perf/adaptiveConcurrency.js";

/** SQLite/API progress — NaN is truthy so `x || 0` is unsafe. */
export function normalizeRenderProgress(raw: unknown): number {
  return typeof raw === "number" && Number.isFinite(raw)
    ? Math.min(100, Math.max(0, raw))
    : 0;
}

export interface RenderRouteDeps {
  legacy: (config: RenderJobConfig, onProgress: (pct: number) => void) => Promise<string>;
  directed?: (config: RenderJobConfig, onProgress: (pct: number) => void) => Promise<string>;
}

async function renderDirectedConfig(config: RenderJobConfig, onProgress: (pct: number) => void): Promise<string> {
  const { renderDirectedSequence, directedInputFromConfig } = await import("../direction/sequenceRenderer.js");
  const res = await renderDirectedSequence(directedInputFromConfig(config, onProgress));
  return res.outputPath;
}

/** M30.1: configs carrying a directed sequence go to the shot renderer; everything else is the legacy path. */
export function renderForConfig(
  config: RenderJobConfig,
  onProgress: (pct: number) => void,
  deps: RenderRouteDeps
): Promise<string> {
  const d = config.directed;
  if (d && d.sequence && Array.isArray(d.sequence.shots) && d.sequence.shots.length > 0 && typeof d.workDir === "string") {
    return (deps.directed ?? renderDirectedConfig)(config, onProgress);
  }
  return deps.legacy(config, onProgress);
}

export class RenderJobManager {
  private db = getDb();
  private renderer = new FFmpegRenderer();
  /** M17: refreshed from hardware probe / env — no hardcoded dual-socket SKUs. */
  private concurrency = 2;
  private active = 0;
  private queue: { id: string; config: RenderJobConfig }[] = [];
  private cancelled = new Set<string>();

  constructor() {
    this.refreshConcurrency();
    this.recoverPendingJobs();
  }

  /** Expose queue depth for ops / load harness (queued ≠ completed). */
  getQueueStats(): { active: number; queued: number; concurrency: number } {
    return { active: this.active, queued: this.queue.length, concurrency: this.concurrency };
  }

  private refreshConcurrency(): void {
    try {
      const plan = resolveAdaptiveConcurrency();
      this.concurrency = plan.renderConcurrency;
    } catch (e) {
      logger.warn("adaptive concurrency probe failed — keeping prior concurrency", {
        concurrency: this.concurrency,
        error: e instanceof Error ? e.message : String(e),
      });
    }
  }

  /** Re-queue jobs that were queued/processing when the process last exited. */
  private recoverPendingJobs(): void {
    try {
      const rows = this.db
        .prepare(
          "SELECT id, config_json, status FROM render_jobs WHERE status IN ('queued', 'processing') AND config_json IS NOT NULL"
        )
        .all() as Array<{ id: string; config_json: string; status: string }>;

      for (const row of rows) {
        try {
          const config = JSON.parse(row.config_json) as RenderJobConfig;
          // Mark interrupted processing jobs as queued again
          this.db
            .prepare(
              "UPDATE render_jobs SET status='queued', progress=0, error=NULL, updated_at=CURRENT_TIMESTAMP WHERE id=?"
            )
            .run(row.id);
          this.queue.push({ id: row.id, config });
          logger.info("Recovered render job after restart", { id: row.id, previousStatus: row.status });
        } catch (e) {
          logger.warn("Failed to recover render job", {
            id: row.id,
            error: e instanceof Error ? e.message : String(e),
          });
          this.db
            .prepare(
              "UPDATE render_jobs SET status='failed', error=?, updated_at=CURRENT_TIMESTAMP WHERE id=?"
            )
            .run("Unrecoverable after restart: invalid config_json", row.id);
        }
      }
      if (rows.length > 0) {
        this.processQueue();
      }
    } catch (e) {
      logger.warn("Render job recovery skipped", {
        error: e instanceof Error ? e.message : String(e),
      });
    }
  }

  async createJob(videoJobId: string, config: Omit<RenderJobConfig, "jobId">): Promise<string> {
    const parent = this.db.prepare("SELECT id FROM video_jobs WHERE id = ?").get(videoJobId) as
      | { id: string }
      | undefined;
    if (!parent) {
      throw new Error(`video_job not found: ${videoJobId}`);
    }
    const id = randomUUID();
    const fullConfig: RenderJobConfig = { ...config, jobId: id };
    const stmt = this.db.prepare(
      "INSERT INTO render_jobs (id, video_job_id, status, progress, config_json) VALUES (?, ?, ?, ?, ?)"
    );
    stmt.run(id, videoJobId, "queued", 0, JSON.stringify(fullConfig));
    this.queue.push({ id, config: fullConfig });
    this.processQueue();
    return id;
  }

  private async processQueue(): Promise<void> {
    this.refreshConcurrency();
    while (this.active < this.concurrency && this.queue.length > 0) {
      const item = this.queue.shift()!;
      if (this.cancelled.has(item.id)) {
        this.cancelled.delete(item.id);
        continue;
      }
      this.active++;
      this.runJob(item.id, item.config).finally(() => {
        this.active--;
        this.processQueue();
      });
    }
  }

  private async runJob(id: string, config: RenderJobConfig): Promise<void> {
    if (this.cancelled.has(id)) {
      this.cancelled.delete(id);
      return;
    }

    const update = (status: string, progress: number, error?: string, outputPath?: string) => {
      const pct = normalizeRenderProgress(progress);
      try {
        const stmt = this.db.prepare(
          "UPDATE render_jobs SET status=?, progress=?, error=?, output_url=?, updated_at=CURRENT_TIMESTAMP WHERE id=?"
        );
        stmt.run(status, pct, error || null, outputPath || null, id);
      } catch (dbErr) {
        // Fallback if legacy DB lacks error column
        const stmt = this.db.prepare(
          "UPDATE render_jobs SET status=?, progress=?, output_url=?, updated_at=CURRENT_TIMESTAMP WHERE id=?"
        );
        stmt.run(status, pct, outputPath || null, id);
        if (error) {
          logger.error(`render job ${id} error (not persisted)`, {
            error,
            dbErr: dbErr instanceof Error ? dbErr.message : String(dbErr),
          });
        }
      }
    };

    try {
      update("processing", 0);
      // M16 resource preflight — fail-closed on disk; skip when RESOURCE_PREFLIGHT=0
      try {
        const { assertResourcesForRender } = await import("../utils/resourcePreflight.js");
        const diskPath =
          typeof config.outputPath === "string" && config.outputPath
            ? config.outputPath
            : process.cwd();
        assertResourcesForRender(diskPath);
      } catch (preErr) {
        const msg = preErr instanceof Error ? preErr.message : String(preErr);
        if (/Cannot find module|ERR_MODULE_NOT_FOUND/i.test(msg)) {
          logger.warn("resource preflight module missing — continuing", { id });
        } else {
          update("failed", 0, msg);
          return;
        }
      }

      const outputPath = await runWithProcessScope(id, () =>
        renderForConfig(
          config,
          (pct) => {
            if (this.cancelled.has(id)) {
              killScope(id, "SIGTERM");
              return;
            }
            update("processing", pct);
          },
          { legacy: (c, p) => this.renderer.render(c, p) }
        )
      );
      if (this.cancelled.has(id)) {
        this.cancelled.delete(id);
        killScope(id, "SIGKILL");
        update("cancelled", 0);
        return;
      }
      update("completed", 100, undefined, outputPath);
    } catch (e) {
      if (this.cancelled.has(id)) {
        this.cancelled.delete(id);
        update("cancelled", 0);
        return;
      }
      update("failed", 0, e instanceof Error ? e.message : String(e));
    } finally {
      killScope(id, "SIGTERM");
    }
  }

  async getJob(id: string): Promise<RenderJobState | null> {
    const stmt = this.db.prepare("SELECT * FROM render_jobs WHERE id = ?");
    const row = stmt.get(id) as any;
    if (!row) return null;
    return {
      id: row.id,
      videoJobId: row.video_job_id,
      status: row.status,
      progress: normalizeRenderProgress(row.progress),
      outputPath: row.output_url,
      error: row.error,
      createdAt: row.created_at,
      updatedAt: row.updated_at,
    };
  }

  async cancelJob(id: string): Promise<void> {
    this.cancelled.add(id);
    // Remove from pending in-memory queue if still waiting
    this.queue = this.queue.filter((item) => item.id !== id);
    const killed = killScope(id, "SIGTERM");
    if (killed > 0) {
      logger.info("Cancelled render job — signaled FFmpeg children", { id, killed });
    }
    const stmt = this.db.prepare(
      "UPDATE render_jobs SET status='cancelled', updated_at=CURRENT_TIMESTAMP WHERE id=?"
    );
    stmt.run(id);
  }

  /** Re-queue a failed/cancelled job that still has config_json (manual retry). */
  async retryJob(id: string): Promise<boolean> {
    const row = this.db
      .prepare("SELECT id, config_json, status FROM render_jobs WHERE id = ?")
      .get(id) as { id: string; config_json?: string; status: string } | undefined;
    if (!row?.config_json) return false;
    if (row.status !== "failed" && row.status !== "cancelled") return false;
    try {
      const config = JSON.parse(row.config_json) as RenderJobConfig;
      this.cancelled.delete(id);
      this.db
        .prepare(
          "UPDATE render_jobs SET status='queued', progress=0, error=NULL, updated_at=CURRENT_TIMESTAMP WHERE id=?"
        )
        .run(id);
      this.queue.push({ id, config });
      this.processQueue();
      logger.info("Render job re-queued", { id });
      return true;
    } catch (e) {
      logger.warn("retryJob failed", { id, error: e instanceof Error ? e.message : String(e) });
      return false;
    }
  }
}
