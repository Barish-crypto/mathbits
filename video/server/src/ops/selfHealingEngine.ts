/**
 * M18 SelfHealingEngine — bounded autonomous recovery decisions.
 * Extends existing reconcile / render retry / RepairEngine / MCP breaker.
 * Does NOT start a competing produce scheduler.
 */
import type { DatabaseSync } from "node:sqlite";
import { getDb } from "../db/index.js";
import { logger } from "../utils/logger.js";
import {
  abandonStaleFreeJobs,
  reconcileStaleFreeJobs,
} from "../pipeline/staleJobReconcile.js";
import { RepairEngine, type RepairStrategyId } from "../rendering/repairEngine.js";
import { getSharedRenderJobManager } from "../perf/sharedRenderManager.js";
import { recoverStaleWorkers } from "./workerHeartbeat.js";
import { getLastCompletedStage, listCheckpointsForJob } from "./jobCheckpoints.js";
import {
  OPS_SYSTEM_WORKFLOW_ID,
  recordWorkflowEvent,
} from "./workflowEvents.js";

export type HealTrigger =
  | "stall"
  | "worker_stale"
  | "provider"
  | "mcp"
  | "ffmpeg"
  | "qa"
  | "db"
  | "manual";

export type HealAction =
  | "reconcile_stale"
  | "abandon_stale"
  | "recover_workers"
  | "retry_render"
  | "request_repair"
  | "record_only"
  | "skip_duplicate";

export interface HealRequest {
  trigger: HealTrigger;
  jobId?: string;
  workflowId?: string;
  findingId?: string;
  renderJobId?: string;
  strategy?: RepairStrategyId;
  /** Stable key for idempotent heal attempts. */
  idempotencyKey?: string;
  /** Mocked demos must set true — never claim as real recovery. */
  mocked?: boolean;
  reason?: string;
  db?: DatabaseSync;
}

export interface HealResult {
  ok: boolean;
  action: HealAction;
  mocked: boolean;
  detail: Record<string, unknown>;
  repairId?: string;
}

const HEAL_DEDUPE = new Map<string, number>();
const DEDUPE_TTL_MS = 60_000;

function resolveDb(db?: DatabaseSync): DatabaseSync {
  return db ?? getDb();
}

function dedupe(key: string): boolean {
  const now = Date.now();
  for (const [k, ts] of HEAL_DEDUPE) {
    if (now - ts > DEDUPE_TTL_MS) HEAL_DEDUPE.delete(k);
  }
  if (HEAL_DEDUPE.has(key)) return true;
  HEAL_DEDUPE.set(key, now);
  return false;
}

export class SelfHealingEngine {
  private repairs: RepairEngine;

  constructor(private dbPath?: string) {
    this.repairs = new RepairEngine(dbPath);
  }

  /** Inspect checkpoints for selective stage retry planning (no auto full re-produce). */
  resumeHint(jobId: string, db?: DatabaseSync): {
    lastCompletedStage: string | null;
    checkpoints: ReturnType<typeof listCheckpointsForJob>;
  } {
    const d = resolveDb(db ?? (this.dbPath ? getDb(this.dbPath) : undefined));
    return {
      lastCompletedStage: getLastCompletedStage(jobId, d),
      checkpoints: listCheckpointsForJob(jobId, d),
    };
  }

  async heal(req: HealRequest): Promise<HealResult> {
    const mocked = req.mocked === true;
    const d = resolveDb(req.db ?? (this.dbPath ? getDb(this.dbPath) : undefined));
    const key =
      req.idempotencyKey ||
      `heal:${req.trigger}:${req.jobId || ""}:${req.renderJobId || ""}:${req.findingId || ""}:${req.strategy || ""}`;

    if (dedupe(key)) {
      return {
        ok: true,
        action: "skip_duplicate",
        mocked,
        detail: { idempotencyKey: key, note: "duplicate heal suppressed within TTL" },
      };
    }

    recordWorkflowEvent({
      db: d,
      workflowId: req.workflowId || OPS_SYSTEM_WORKFLOW_ID,
      eventType: "heal_action",
      stage: req.trigger,
      correlationId: key,
      payload: {
        trigger: req.trigger,
        jobId: req.jobId,
        mocked,
        reason: req.reason ?? null,
      },
    });

    if (mocked) {
      return {
        ok: true,
        action: "record_only",
        mocked: true,
        detail: {
          note: "MOCKED recovery demo — no side effects beyond event log",
          trigger: req.trigger,
        },
      };
    }

    switch (req.trigger) {
      case "stall": {
        // Use default 8-minute reconcile age (not 2m): freeLivePipeline often stays in
        // generating_video for several minutes after final.mp4 appears, before manifest write.
        const reconciled = reconcileStaleFreeJobs(d, { maxAgeMs: 8 * 60_000 });
        const abandoned = abandonStaleFreeJobs(d, { maxAgeMs: 30 * 60_000 });
        logger.info("SelfHealingEngine stall pass", {
          reconciled: reconciled.updated,
          abandoned: abandoned.updated,
        });
        return {
          ok: true,
          action: reconciled.updated > 0 ? "reconcile_stale" : "abandon_stale",
          mocked: false,
          detail: { reconciled, abandoned },
        };
      }
      case "worker_stale": {
        const recovered = recoverStaleWorkers(d, 30_000);
        return {
          ok: true,
          action: "recover_workers",
          mocked: false,
          detail: { recovered },
        };
      }
      case "ffmpeg": {
        if (!req.renderJobId) {
          return {
            ok: false,
            action: "record_only",
            mocked: false,
            detail: { error: "renderJobId required for ffmpeg heal" },
          };
        }
        const mgr = getSharedRenderJobManager();
        const retried = await mgr.retryJob(req.renderJobId);
        return {
          ok: !!retried,
          action: "retry_render",
          mocked: false,
          detail: { renderJobId: req.renderJobId, retried: !!retried },
        };
      }
      case "qa":
      case "provider":
      case "mcp": {
        if (!req.findingId || !req.strategy) {
          return {
            ok: true,
            action: "record_only",
            mocked: false,
            detail: {
              note: "No findingId/strategy — event recorded; RepairEngine not invoked",
              trigger: req.trigger,
            },
          };
        }
        const repair = await this.repairs.requestRepair(req.findingId, req.strategy, {
          idempotencyKey: key,
        });
        recordWorkflowEvent({
          db: d,
          workflowId: req.workflowId || OPS_SYSTEM_WORKFLOW_ID,
          eventType: "repair_requested",
          correlationId: repair.idempotency_key,
          payload: { repairId: repair.id, strategy: repair.strategy, status: repair.status },
        });
        return {
          ok: true,
          action: "request_repair",
          mocked: false,
          repairId: repair.id,
          detail: { repair },
        };
      }
      case "db":
        return {
          ok: true,
          action: "record_only",
          mocked: false,
          detail: {
            note: "DB heal is integrity_check / restore-recommend only — see backupVerify",
            reason: req.reason ?? null,
          },
        };
      case "manual":
      default:
        return {
          ok: true,
          action: "record_only",
          mocked: false,
          detail: { trigger: req.trigger, reason: req.reason ?? null },
        };
    }
  }
}

export const selfHealingEngine = new SelfHealingEngine();
