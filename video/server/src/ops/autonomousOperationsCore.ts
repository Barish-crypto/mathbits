/**
 * M18 AutonomousOperationsCore — control plane for continuous local ops.
 * Extends DailyQuotaScheduler (does NOT create a competing scheduler).
 */
import os from "node:os";
import type { DatabaseSync } from "node:sqlite";
import { getDb } from "../db/index.js";
import { logger } from "../utils/logger.js";
import { dailyQuotaScheduler } from "../scheduler/dailyQuotaScheduler.js";
import { quotaStore } from "../providers/quotaStore.js";
import { getResourceSnapshot } from "../utils/resourcePreflight.js";
import { resolveAdaptiveConcurrency } from "../perf/adaptiveConcurrency.js";
import { probeHardware } from "../perf/hardwareProbe.js";
import { getSharedRenderJobManager } from "../perf/sharedRenderManager.js";
import {
  getActiveProducePipelines,
  getProduceWaiters,
} from "../perf/produceConcurrencyGate.js";
import { killAllTracked } from "../utils/childProcessRegistry.js";
import {
  ensureTables as ensureCheckpointTables,
} from "./jobCheckpoints.js";
import {
  ensureTables as ensureHeartbeatTables,
  startHeartbeat,
  listWorkers,
  findStaleWorkers,
  type HeartbeatHandle,
} from "./workerHeartbeat.js";
import { verifySqliteFile, recommendRestore } from "./backupVerify.js";
import { SelfHealingEngine, selfHealingEngine } from "./selfHealingEngine.js";
import {
  OPS_SYSTEM_WORKFLOW_ID,
  listWorkflowEvents,
  recordWorkflowEvent,
} from "./workflowEvents.js";
import { superviseOnce } from "./qualitySupervision.js";

export type OpsAuthorizationRole = "owner" | "admin" | "viewer";

export interface OpsActor {
  id: string;
  role: OpsAuthorizationRole;
}

export interface AutonomousOpsSnapshot {
  timestamp: string;
  emergencyStopped: boolean;
  globalPaused: boolean;
  autoLoopActive: boolean;
  authorizationNote: string;
  hardware: {
    logicalCpus: number;
    cpuModel: string;
    totalMemGb: number;
    freeMemGb: number;
    gpu: unknown;
    probedAt: string;
  };
  resources: ReturnType<typeof getResourceSnapshot>;
  concurrency: ReturnType<typeof resolveAdaptiveConcurrency>;
  produce: { active: number; waiters: number };
  renderQueue: ReturnType<ReturnType<typeof getSharedRenderJobManager>["getQueueStats"]>;
  workers: ReturnType<typeof listWorkers>;
  staleWorkers: ReturnType<typeof findStaleWorkers>;
  scheduler: Awaited<ReturnType<typeof dailyQuotaScheduler.plan>>;
  dbIntegrity: { ok: boolean; result: string; path: string };
  recentOpsEvents: ReturnType<typeof listWorkflowEvents>;
}

const MUTATING_ROLES: OpsAuthorizationRole[] = ["owner", "admin"];

export function assertOpsMutationAllowed(actor?: OpsActor | null): void {
  if (!actor) {
    throw Object.assign(new Error("Forbidden: ops mutation requires authenticated owner/admin"), {
      statusCode: 403,
    });
  }
  if (!MUTATING_ROLES.includes(actor.role)) {
    throw Object.assign(
      new Error(`Forbidden: role '${actor.role}' cannot mutate autonomous ops`),
      { statusCode: 403 }
    );
  }
}

export class AutonomousOperationsCore {
  private db: DatabaseSync;
  private healer: SelfHealingEngine;
  private heartbeat: HeartbeatHandle | null = null;
  private stallTimer: ReturnType<typeof setInterval> | null = null;
  private emergencyStopped = false;
  private started = false;

  constructor(dbPath?: string) {
    this.db = getDb(dbPath || process.env.DATABASE_PATH || "./data/reel_factory.db");
    this.healer = dbPath ? new SelfHealingEngine(dbPath) : selfHealingEngine;
  }

  /** Boot heartbeat + background stall watcher (extends ops; does not produce videos). */
  start(opts?: { stallIntervalMs?: number; heartbeatIntervalMs?: number }): void {
    if (this.started) return;
    this.started = true;
    ensureCheckpointTables(this.db);
    ensureHeartbeatTables(this.db);

    this.heartbeat = startHeartbeat({
      db: this.db,
      intervalMs: opts?.heartbeatIntervalMs ?? 5_000,
      workerId: `api-${os.hostname()}-${process.pid}`,
    });

    const stallMs = Math.max(opts?.stallIntervalMs ?? 60_000, 15_000);
    this.stallTimer = setInterval(() => {
      void this.runStallPass().catch((e) => {
        logger.warn("AutonomousOperations stall pass failed", {
          error: e instanceof Error ? e.message : String(e),
        });
      });
    }, stallMs);
    if (typeof this.stallTimer.unref === "function") this.stallTimer.unref();

    logger.info("AutonomousOperationsCore started", {
      workerId: this.heartbeat.workerId,
      stallIntervalMs: stallMs,
      note: "Extends DailyQuotaScheduler — no competing produce loop",
    });
  }

  stop(): void {
    if (this.stallTimer) {
      clearInterval(this.stallTimer);
      this.stallTimer = null;
    }
    if (this.heartbeat) {
      this.heartbeat.stop();
      this.heartbeat = null;
    }
    this.started = false;
  }

  isEmergencyStopped(): boolean {
    return this.emergencyStopped;
  }

  async runStallPass(): Promise<Record<string, unknown>> {
    if (this.emergencyStopped) {
      return { skipped: true, reason: "emergency_stopped" };
    }
    const stall = await this.healer.heal({ trigger: "stall", db: this.db });
    const workers = await this.healer.heal({ trigger: "worker_stale", db: this.db });
    // Bounded quality supervision — best-effort; never blocks stall/worker heal.
    let quality: Awaited<ReturnType<typeof superviseOnce>> | { error: string } | null = null;
    try {
      quality = await superviseOnce(this.db, this.healer);
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      logger.warn("AutonomousOperations quality supervision skipped", { error: msg });
      quality = { error: msg };
    }
    return { stall, workers, quality };
  }

  async snapshot(): Promise<AutonomousOpsSnapshot> {
    const hw = probeHardware();
    const dbPath = process.env.DATABASE_PATH || "./data/reel_factory.db";
    const integrity = verifySqliteFile(dbPath);
    const plan = await dailyQuotaScheduler.plan();
    return {
      timestamp: new Date().toISOString(),
      emergencyStopped: this.emergencyStopped,
      globalPaused: plan.paused || this.emergencyStopped,
      autoLoopActive: dailyQuotaScheduler.isAutoLoopActive(),
      authorizationNote:
        "Mutations (pause/resume/emergency-stop/maintenance/heal) require owner or admin JWT role",
      hardware: {
        logicalCpus: hw.logicalCpus,
        cpuModel: hw.cpuModel,
        totalMemGb: Number(hw.totalMemGb.toFixed(2)),
        freeMemGb: Number(hw.freeMemGb.toFixed(2)),
        gpu: hw.gpu,
        probedAt: hw.probedAt,
      },
      resources: getResourceSnapshot(dbPath),
      concurrency: resolveAdaptiveConcurrency(),
      produce: {
        active: getActiveProducePipelines(),
        waiters: getProduceWaiters(),
      },
      renderQueue: getSharedRenderJobManager().getQueueStats(),
      workers: listWorkers(this.db),
      staleWorkers: findStaleWorkers(this.db, 30_000),
      scheduler: plan,
      dbIntegrity: integrity,
      recentOpsEvents: listWorkflowEvents(OPS_SYSTEM_WORKFLOW_ID, { limit: 20, db: this.db }),
    };
  }

  async globalPause(actor: OpsActor, reason?: string): Promise<AutonomousOpsSnapshot> {
    assertOpsMutationAllowed(actor);
    quotaStore.setDailyPaused(true);
    dailyQuotaScheduler.stopAutoLoop();
    recordWorkflowEvent({
      db: this.db,
      workflowId: OPS_SYSTEM_WORKFLOW_ID,
      eventType: "global_pause",
      payload: { by: actor.id, role: actor.role, reason: reason ?? null },
    });
    logger.warn("Global pause engaged", { by: actor.id, reason });
    return this.snapshot();
  }

  async globalResume(
    actor: OpsActor,
    opts?: { extendBy?: number; restartAutoLoop?: boolean }
  ): Promise<AutonomousOpsSnapshot> {
    assertOpsMutationAllowed(actor);
    if (this.emergencyStopped) {
      throw Object.assign(
        new Error("Emergency stop is active — clear emergency stop before resume"),
        { statusCode: 409 }
      );
    }
    await dailyQuotaScheduler.resume(
      opts?.extendBy && opts.extendBy > 0 ? { extendBy: opts.extendBy } : undefined
    );
    if (opts?.restartAutoLoop && process.env.COST_MODE !== "paid") {
      dailyQuotaScheduler.startAutoLoop();
    }
    recordWorkflowEvent({
      db: this.db,
      workflowId: OPS_SYSTEM_WORKFLOW_ID,
      eventType: "global_resume",
      payload: {
        by: actor.id,
        role: actor.role,
        extendBy: opts?.extendBy ?? 0,
        restartAutoLoop: !!opts?.restartAutoLoop,
      },
    });
    return this.snapshot();
  }

  /**
   * Emergency stop: pause quota, stop auto-loop, kill tracked children, flag process.
   * Does not delete data. Requires owner/admin.
   */
  async emergencyStop(actor: OpsActor, reason?: string): Promise<AutonomousOpsSnapshot> {
    assertOpsMutationAllowed(actor);
    this.emergencyStopped = true;
    quotaStore.setDailyPaused(true);
    dailyQuotaScheduler.stopAutoLoop();
    let killed = 0;
    try {
      killed = killAllTracked("SIGTERM");
    } catch (e) {
      logger.warn("emergency stop child kill skipped", {
        error: e instanceof Error ? e.message : String(e),
      });
    }
    // Best-effort cancel queued/processing renders from SQLite
    try {
      const mgr = getSharedRenderJobManager();
      const rows = this.db
        .prepare(
          `SELECT id FROM render_jobs WHERE status IN ('queued','processing') LIMIT 100`
        )
        .all() as Array<{ id: string }>;
      for (const row of rows) {
        await mgr.cancelJob(row.id);
      }
    } catch (e) {
      logger.warn("emergency stop render cancel skipped", {
        error: e instanceof Error ? e.message : String(e),
      });
    }
    recordWorkflowEvent({
      db: this.db,
      workflowId: OPS_SYSTEM_WORKFLOW_ID,
      eventType: "emergency_stop",
      payload: { by: actor.id, role: actor.role, reason: reason ?? null, killedChildren: killed },
    });
    logger.error("EMERGENCY STOP engaged", { by: actor.id, reason, killed });
    return this.snapshot();
  }

  async clearEmergencyStop(actor: OpsActor): Promise<AutonomousOpsSnapshot> {
    assertOpsMutationAllowed(actor);
    this.emergencyStopped = false;
    recordWorkflowEvent({
      db: this.db,
      workflowId: OPS_SYSTEM_WORKFLOW_ID,
      eventType: "global_resume",
      payload: { by: actor.id, clearedEmergency: true },
    });
    return this.snapshot();
  }

  async verifyBackup(actor: OpsActor): Promise<{
    integrity: ReturnType<typeof verifySqliteFile>;
    restore: ReturnType<typeof recommendRestore>;
  }> {
    assertOpsMutationAllowed(actor);
    const dbPath = process.env.DATABASE_PATH || "./data/reel_factory.db";
    const integrity = verifySqliteFile(dbPath);
    const restore = recommendRestore(integrity);
    recordWorkflowEvent({
      db: this.db,
      workflowId: OPS_SYSTEM_WORKFLOW_ID,
      eventType: "maintenance",
      payload: {
        by: actor.id,
        action: "backup_verify",
        ok: integrity.ok,
        recommendRestore: restore.recommend,
      },
    });
    return { integrity, restore };
  }

  async heal(
    actor: OpsActor,
    req: Parameters<SelfHealingEngine["heal"]>[0]
  ): Promise<ReturnType<SelfHealingEngine["heal"]>> {
    assertOpsMutationAllowed(actor);
    if (this.emergencyStopped && req.trigger !== "stall" && req.trigger !== "manual") {
      throw Object.assign(new Error("Emergency stop active — limited heal only"), {
        statusCode: 409,
      });
    }
    return this.healer.heal({ ...req, db: req.db ?? this.db });
  }
}

export const autonomousOperationsCore = new AutonomousOperationsCore();
