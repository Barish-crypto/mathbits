import fs from "node:fs";
import path from "node:path";
import { randomUUID } from "node:crypto";
import { getDb } from "../db/index.js";
import { QuotaStore, quotaStore } from "../providers/quotaStore.js";
import { logger } from "../utils/logger.js";
import { WorkflowEngine } from "../workflows/engine.js";
import type { AgentStageLog, PipelineExecuteResult } from "../workflows/pipelineTypes.js";

export interface FreeProduceInput {
  topic: string;
  language?: string; // vi | en
  userId?: string;
  styleHint?: string;
  sceneCount?: number;
  /** Target total length (seconds); free path clamps to 15–120 (M15.4). */
  durationTargetSec?: number;
  dbPath?: string;
  /** Prefer Pollinations first for this job (free_only). Default true. */
  preferPollinations?: boolean;
}

export interface FreeProduceResult {
  jobId: string;
  workflowId: string;
  renderJobId?: string;
  outputPath: string;
  script: string;
  providersUsed: Record<string, string>;
  qualityScore?: number;
  visualScore?: number;
  visualPassed?: boolean;
  audioScore?: number;
  audioPassed?: boolean;
  contentScore?: number;
  contentPassed?: boolean;
  productionSuccess?: boolean;
  ffprobe?: Record<string, unknown>;
  voiceDurationSec?: number;
  sceneDurationsSec?: number[];
  /** Per-agent ran/skipped log from WorkflowEngine.executePipeline */
  agents: AgentStageLog[];
  spentCents: 0;
  live: true;
}

/**
 * Free production entry — creates a video job + workflow, then runs the full
 * 12-agent chain via WorkflowEngine.executePipeline({ freeOnlyLive: true }).
 * Batch / quality-loop / scheduler / API all flow through this path.
 */
export class FreeProductionPipeline {
  private quotas: QuotaStore;
  private dbPath?: string;

  constructor(dbPath?: string) {
    this.dbPath = dbPath;
    this.quotas = dbPath ? new QuotaStore(dbPath) : quotaStore;
  }

  async produce(input: FreeProduceInput): Promise<FreeProduceResult> {
    this.quotas.assertZeroSpend();
    // Reserve slot up front so concurrent free-produce / scheduler cannot overshoot daily target.
    this.quotas.beginProduceAttempt();
    try {
      return await this.produceReserved(input);
    } finally {
      this.quotas.endProduceAttempt();
    }
  }

  private async produceReserved(input: FreeProduceInput): Promise<FreeProduceResult> {
    const language = (input.language || "vi").toLowerCase();
    const userId = input.userId || "free-pipeline";
    const sceneCount = Math.min(Math.max(input.sceneCount || 3, 2), 6);
    const preferPollinations = input.preferPollinations !== false;
    const jobId = `job-free-${Date.now()}`;
    const workDir = path.resolve(process.cwd(), "outputs", "free", jobId);
    fs.mkdirSync(workDir, { recursive: true });

    const dbPath = this.dbPath || process.env.DATABASE_PATH || "./data/reel_factory.db";
    const db = getDb(dbPath);
    db.prepare(`INSERT OR IGNORE INTO users (id, email, name, role) VALUES (?, ?, ?, ?)`).run(
      userId,
      `${userId}@local.demo`,
      "Free Pipeline",
      "owner"
    );
    const { normalizeRequestedDurationSec } = await import("./durationIntegrity.js");
    // Always persist normalized target (default 30) so jobs UI / integrity match pipeline.
    const durationTargetSec = normalizeRequestedDurationSec(
      input.durationTargetSec != null ? input.durationTargetSec : 30
    );
    db.prepare(
      `INSERT INTO video_jobs (id, user_id, topic, status, mode, language, duration_target) VALUES (?, ?, ?, ?, ?, ?, ?)`
    ).run(jobId, userId, input.topic, "scripting", "faceless", language, durationTargetSec);

    const engine = new WorkflowEngine(dbPath);
    const workflowId = await engine.createWorkflow(
      jobId,
      userId,
      input.topic,
      "faceless",
      language
    );

    logger.info("Free production → executePipeline (freeOnlyLive)", {
      jobId,
      workflowId,
      topic: input.topic,
      costMode: process.env.COST_MODE || "free_only",
    });

    // Daily counter is incremented inside freeLivePipeline after successful render.
    // Slot reservation above only gates concurrency; do not double-increment here.
    const pipelineResult = (await engine.executePipeline(workflowId, userId, {
      freeOnlyLive: true,
      skipPublish: true,
      styleHint: input.styleHint,
      sceneCount,
      durationTargetSec: durationTargetSec ?? undefined,
      preferPollinations,
      workDir,
      dbPath,
    })) as PipelineExecuteResult;

    if (!pipelineResult?.outputPath || !fs.existsSync(pipelineResult.outputPath)) {
      throw new Error(
        `Free pipeline completed without output: ${pipelineResult?.outputPath || "(none)"}`
      );
    }

    const agents = pipelineResult.agents || [];
    const ran = agents.filter((a) => a.status === "ran").map((a) => a.agent);
    const skipped = agents.filter((a) => a.status === "skipped").map((a) => `${a.agent} (${a.reason})`);

    logger.info("Free production complete via 12-agent pipeline", {
      jobId,
      workflowId,
      outputPath: pipelineResult.outputPath,
      providersUsed: pipelineResult.providersUsed,
      agentsRan: ran,
      agentsSkipped: skipped,
      id: randomUUID(),
    });

    // Surface renderJobId from workflow state if present
    const wf = await engine.getWorkflow(workflowId);
    const renderJobId =
      typeof (wf?.data as { renderJobId?: string } | undefined)?.renderJobId === "string"
        ? (wf!.data as { renderJobId: string }).renderJobId
        : undefined;

    return {
      jobId,
      workflowId,
      renderJobId,
      outputPath: pipelineResult.outputPath,
      script: pipelineResult.script || "",
      providersUsed: pipelineResult.providersUsed || {},
      qualityScore: pipelineResult.qualityScore,
      visualScore: pipelineResult.visualScore,
      visualPassed: pipelineResult.visualPassed,
      audioScore: pipelineResult.audioScore,
      audioPassed: pipelineResult.audioPassed,
      contentScore: pipelineResult.contentScore,
      contentPassed: pipelineResult.contentPassed,
      productionSuccess: pipelineResult.productionSuccess,
      voiceDurationSec: pipelineResult.voiceDurationSec,
      sceneDurationsSec: pipelineResult.sceneDurationsSec,
      agents,
      spentCents: 0,
      live: true,
    };
  }
}

export const freeProductionPipeline = new FreeProductionPipeline();
