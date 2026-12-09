import fs from "node:fs";
import path from "node:path";
import { randomUUID } from "node:crypto";
import { getDb } from "../db/index.js";
import { QuotaStore, quotaStore } from "../providers/quotaStore.js";
import { logger } from "../utils/logger.js";
import { WorkflowEngine } from "../workflows/engine.js";
import type { AgentStageLog, PipelineExecuteResult } from "../workflows/pipelineTypes.js";

/** Product default: cinematic directed free-produce (faceless B-roll, filmic shots). */
export type FreeProduceMode = "cinematic" | "faceless";

export function resolveFreeProduceMode(raw?: string | null): FreeProduceMode {
  const m = String(raw || "cinematic").trim().toLowerCase();
  if (m === "faceless" || m === "faceless_free") return "faceless";
  return "cinematic";
}

const CINEMATIC_STYLE_SUFFIX =
  "cinematic vertical algorithm diagram lighting, deliberate camera move, high contrast grade, teal board, no faces no portrait";

export function withCinematicStyleHint(styleHint?: string, mode?: FreeProduceMode): string {
  const base = String(styleHint || "").trim();
  if ((mode || "cinematic") !== "cinematic") return base || "faceless vertical bright";
  if (!base) return CINEMATIC_STYLE_SUFFIX;
  if (/cinematic/i.test(base)) return base;
  return `${base} ${CINEMATIC_STYLE_SUFFIX}`;
}

export interface FreeProduceInput {
  topic: string;
  language?: string; // vi | en
  userId?: string;
  /** Job mode persisted on video_jobs / workflow. Default cinematic. */
  mode?: string;
  styleHint?: string;
  sceneCount?: number;
  /** Target total length (seconds); free path clamps to 15–120 (M15.4). */
  durationTargetSec?: number;
  dbPath?: string;
  /** Prefer Pollinations first for this job (free_only). Default true. */
  preferPollinations?: boolean;
  /** True when topic was auto-picked (hands-off), allowing fresh-topic rotation. */
  topicAutoPicked?: boolean;
  /** M15.6V Virtual Studio compose (2.5d | true3d | true). */
  virtualStudioMode?: boolean | "2.5d" | "true3d";
  /** M22 optional Content & Trend Strategy stage. */
  enableContentStrategy?: boolean;
  strategyResearchDepth?: "QUICK" | "STANDARD" | "DEEP";
  /** M23 optional Character & World Continuity stage. */
  enableContinuity?: boolean;
  continuityPackageId?: string;
  /** M24 optional Cinematic Rendering stage. Default on when mode=cinematic. */
  enableCinematic?: boolean;
  cinematicPreset?: "PREVIEW" | "STANDARD" | "CINEMATIC" | "MAXIMUM";
  cinematicPackageId?: string;
  /** M25 optional Adaptive Learning stage. */
  enableAdaptiveLearning?: boolean;
  learningMode?: "OBSERVE" | "RECOMMEND" | "GUARDED";
  learningPackageId?: string;
  /** M26 optional Autonomous Studio stage. */
  enableAutonomousStudio?: boolean;
  studioMode?: "MANUAL" | "ASSISTED" | "AUTONOMOUS";
  studioProductionId?: string;
}

/** Free-path scene count — NaN/≤0 → 3, clamped to [2, 6]. */
export function clampFreeSceneCount(raw: unknown): number {
  const n =
    typeof raw === "number" && Number.isFinite(raw) && raw > 0 ? Math.floor(raw) : 3;
  return Math.min(Math.max(n, 2), 6);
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

/** Immediate ack for async free-produce (HTTP 202) — poll GET /api/jobs/:id. */
export interface FreeProduceAccepted {
  jobId: string;
  workflowId: string;
  status: "scripting";
  async: true;
  topic: string;
  durationTargetSec: number;
  note: string;
}

/**
 * Free production entry — creates a video job + workflow, then runs the full
 * 9-agent spine via WorkflowEngine.executePipeline({ freeOnlyLive: true }).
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
    // M17: cap parallel running pipelines (adaptive) before daily-target slot.
    const { acquireProduceSlot, releaseProduceSlot } = await import(
      "../perf/produceConcurrencyGate.js"
    );
    await acquireProduceSlot();
    try {
      // Reserve slot up front so concurrent free-produce / scheduler cannot overshoot daily target.
      this.quotas.beginProduceAttempt();
      try {
        const started = await this.createJobAndWorkflow(input);
        return await this.runPipeline(started);
      } finally {
        this.quotas.endProduceAttempt();
      }
    } finally {
      releaseProduceSlot();
    }
  }

  /**
   * Create job+workflow immediately, continue pipeline in background.
   * Avoids browser/proxy ~30–120s timeouts on the sync free-produce path (3–5+ phút).
   */
  async produceAsync(input: FreeProduceInput): Promise<FreeProduceAccepted> {
    this.quotas.assertZeroSpend();
    const { acquireProduceSlot, releaseProduceSlot } = await import(
      "../perf/produceConcurrencyGate.js"
    );
    // Hold produce concurrency for the whole background run (queued waiting ≠ running).
    await acquireProduceSlot();
    this.quotas.beginProduceAttempt();
    let started: Awaited<ReturnType<FreeProductionPipeline["createJobAndWorkflow"]>>;
    try {
      started = await this.createJobAndWorkflow(input);
    } catch (e) {
      this.quotas.endProduceAttempt();
      releaseProduceSlot();
      throw e;
    }

    void this.runPipeline(started)
      .catch((e) => {
        const msg = e instanceof Error ? e.message : String(e);
        logger.error("Async free-produce failed", { jobId: started.jobId, error: msg });
        try {
          fs.mkdirSync(started.workDir, { recursive: true });
          fs.writeFileSync(
            path.join(started.workDir, "error.json"),
            JSON.stringify(
              {
                jobId: started.jobId,
                workflowId: started.workflowId,
                error: msg,
                failedAt: new Date().toISOString(),
              },
              null,
              2
            ),
            "utf8"
          );
        } catch {
          // best-effort diagnostics artifact
        }
        try {
          const db = getDb(started.dbPath);
          db.prepare(
            `UPDATE video_jobs SET status = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ? AND status NOT IN ('completed','qa_failed')`
          ).run("failed", started.jobId);
          const wfRow = db
            .prepare(`SELECT state_json FROM workflows WHERE id = ?`)
            .get(started.workflowId) as { state_json?: string } | undefined;
          if (wfRow?.state_json) {
            try {
              const parsed = JSON.parse(wfRow.state_json) as {
                data?: Record<string, unknown>;
                [k: string]: unknown;
              };
              parsed.data = { ...(parsed.data || {}), error: msg };
              db.prepare(
                `UPDATE workflows SET status = 'failed', state_json = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?`
              ).run(JSON.stringify(parsed), started.workflowId);
            } catch {
              db.prepare(
                `UPDATE workflows SET status = 'failed', updated_at = CURRENT_TIMESTAMP WHERE id = ?`
              ).run(started.workflowId);
            }
          }
        } catch (dbErr) {
          logger.warn("Failed to mark async job failed", {
            jobId: started.jobId,
            error: dbErr instanceof Error ? dbErr.message : String(dbErr),
          });
        }
      })
      .finally(() => {
        this.quotas.endProduceAttempt();
        releaseProduceSlot();
      });

    return {
      jobId: started.jobId,
      workflowId: started.workflowId,
      status: "scripting",
      async: true,
      topic: input.topic,
      durationTargetSec: started.durationTargetSec,
      note: "Pipeline running in background — poll GET /api/jobs/:jobId (scripting → generating_* → completed|qa_failed)",
    };
  }

  private async createJobAndWorkflow(input: FreeProduceInput): Promise<{
    jobId: string;
    workflowId: string;
    userId: string;
    language: string;
    sceneCount: number;
    preferPollinations: boolean;
    durationTargetSec: number;
    styleHint?: string;
    topicAutoPicked?: boolean;
    virtualStudioMode?: boolean | "2.5d" | "true3d";
    enableContentStrategy?: boolean;
    strategyResearchDepth?: "QUICK" | "STANDARD" | "DEEP";
    enableContinuity?: boolean;
    continuityPackageId?: string;
    enableCinematic?: boolean;
    cinematicPreset?: "PREVIEW" | "STANDARD" | "CINEMATIC" | "MAXIMUM";
    cinematicPackageId?: string;
    enableAdaptiveLearning?: boolean;
    learningMode?: "OBSERVE" | "RECOMMEND" | "GUARDED";
    learningPackageId?: string;
    enableAutonomousStudio?: boolean;
    studioMode?: "MANUAL" | "ASSISTED" | "AUTONOMOUS";
    studioProductionId?: string;
    workDir: string;
    dbPath: string;
    engine: WorkflowEngine;
  }> {
    const language = (input.language || "vi").toLowerCase();
    const userId = input.userId || "free-pipeline";
    const mode = resolveFreeProduceMode(input.mode);
    const sceneCount = clampFreeSceneCount(input.sceneCount);
    const preferPollinations = input.preferPollinations !== false;
    const styleHint = withCinematicStyleHint(input.styleHint, mode);
    const enableCinematic =
      mode === "cinematic" ? input.enableCinematic !== false : !!input.enableCinematic;
    const cinematicPreset =
      input.cinematicPreset || (enableCinematic ? "CINEMATIC" : undefined);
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
    const { preferredAlgorithmDurationSec } = await import("../direction/algorithmViz.js");
    const { isAlgorithmVisualBrief } = await import("../direction/visualConcepts.js");
    // Always persist normalized target (default 30) so jobs UI / integrity match pipeline.
    let durationTargetSec = normalizeRequestedDurationSec(
      input.durationTargetSec != null ? input.durationTargetSec : 30
    );
    // Algorithm boards: ~20–25s readable pace (compare/swap must linger).
    if (isAlgorithmVisualBrief({ topic: input.topic })) {
      durationTargetSec = preferredAlgorithmDurationSec(12, durationTargetSec);
    }
    db.prepare(
      `INSERT INTO video_jobs (id, user_id, topic, status, mode, language, duration_target) VALUES (?, ?, ?, ?, ?, ?, ?)`
    ).run(jobId, userId, input.topic, "scripting", mode, language, durationTargetSec);

    const engine = new WorkflowEngine(dbPath);
    const workflowId = await engine.createWorkflow(
      jobId,
      userId,
      input.topic,
      mode,
      language
    );

    logger.info("Free production → executePipeline (freeOnlyLive)", {
      jobId,
      workflowId,
      topic: input.topic,
      mode,
      enableCinematic,
      cinematicPreset,
      costMode: process.env.COST_MODE || "free_only",
    });

    return {
      jobId,
      workflowId,
      userId,
      language,
      sceneCount,
      preferPollinations,
      durationTargetSec,
      styleHint,
      topicAutoPicked: !!input.topicAutoPicked,
      virtualStudioMode: input.virtualStudioMode,
      enableContentStrategy: input.enableContentStrategy,
      strategyResearchDepth: input.strategyResearchDepth,
      enableContinuity: input.enableContinuity,
      continuityPackageId: input.continuityPackageId,
      enableCinematic,
      cinematicPreset,
      cinematicPackageId: input.cinematicPackageId,
      enableAdaptiveLearning: input.enableAdaptiveLearning,
      learningMode: input.learningMode,
      learningPackageId: input.learningPackageId,
      enableAutonomousStudio: input.enableAutonomousStudio,
      studioMode: input.studioMode,
      studioProductionId: input.studioProductionId,
      workDir,
      dbPath,
      engine,
    };
  }

  private async runPipeline(started: {
    jobId: string;
    workflowId: string;
    userId: string;
    sceneCount: number;
    preferPollinations: boolean;
    durationTargetSec: number;
    styleHint?: string;
    topicAutoPicked?: boolean;
    virtualStudioMode?: boolean | "2.5d" | "true3d";
    enableContentStrategy?: boolean;
    strategyResearchDepth?: "QUICK" | "STANDARD" | "DEEP";
    enableContinuity?: boolean;
    continuityPackageId?: string;
    enableCinematic?: boolean;
    cinematicPreset?: "PREVIEW" | "STANDARD" | "CINEMATIC" | "MAXIMUM";
    cinematicPackageId?: string;
    enableAdaptiveLearning?: boolean;
    learningMode?: "OBSERVE" | "RECOMMEND" | "GUARDED";
    learningPackageId?: string;
    enableAutonomousStudio?: boolean;
    studioMode?: "MANUAL" | "ASSISTED" | "AUTONOMOUS";
    studioProductionId?: string;
    workDir: string;
    dbPath: string;
    engine: WorkflowEngine;
  }): Promise<FreeProduceResult> {
    // Daily counter is incremented inside freeLivePipeline after successful render.
    // Slot reservation above only gates concurrency; do not double-increment here.
    const pipelineResult = (await started.engine.executePipeline(
      started.workflowId,
      started.userId,
      {
        freeOnlyLive: true,
        skipPublish: true,
        styleHint: started.styleHint,
        topicAutoPicked: started.topicAutoPicked,
        sceneCount: started.sceneCount,
        durationTargetSec: started.durationTargetSec,
        preferPollinations: started.preferPollinations,
        workDir: started.workDir,
        dbPath: started.dbPath,
        virtualStudioMode: started.virtualStudioMode,
        enableContentStrategy: started.enableContentStrategy,
        strategyResearchDepth: started.strategyResearchDepth,
        enableContinuity: started.enableContinuity,
        continuityPackageId: started.continuityPackageId,
        enableCinematic: started.enableCinematic,
        cinematicPreset: started.cinematicPreset,
        cinematicPackageId: started.cinematicPackageId,
        enableAdaptiveLearning: started.enableAdaptiveLearning,
        learningMode: started.learningMode,
        learningPackageId: started.learningPackageId,
        enableAutonomousStudio: started.enableAutonomousStudio,
        studioMode: started.studioMode,
        studioProductionId: started.studioProductionId,
        // Default music_only (FREE_AUDIO_MODE); no TTS unless explicitly voice.
        audioMode: "music_only",
      }
    )) as PipelineExecuteResult;

    if (!pipelineResult?.outputPath || !fs.existsSync(pipelineResult.outputPath)) {
      throw new Error(
        `Free pipeline completed without output: ${pipelineResult?.outputPath || "(none)"}`
      );
    }

    const agents = pipelineResult.agents || [];
    const ran = agents.filter((a) => a.status === "ran").map((a) => a.agent);
    const skipped = agents.filter((a) => a.status === "skipped").map((a) => `${a.agent} (${a.reason})`);

    logger.info("Free production complete via pipeline", {
      jobId: started.jobId,
      workflowId: started.workflowId,
      outputPath: pipelineResult.outputPath,
      providersUsed: pipelineResult.providersUsed,
      agentsRan: ran,
      agentsSkipped: skipped,
      id: randomUUID(),
    });

    // Surface renderJobId from workflow state if present
    const wf = await started.engine.getWorkflow(started.workflowId);
    const renderJobId =
      typeof (wf?.data as { renderJobId?: string } | undefined)?.renderJobId === "string"
        ? (wf!.data as { renderJobId: string }).renderJobId
        : undefined;

    return {
      jobId: started.jobId,
      workflowId: started.workflowId,
      renderJobId,
      outputPath: pipelineResult.outputPath,
      script: pipelineResult.script || "",
      providersUsed: pipelineResult.providersUsed || {},
      qualityScore:
        typeof pipelineResult.qualityScore === "number" &&
        Number.isFinite(pipelineResult.qualityScore)
          ? pipelineResult.qualityScore
          : undefined,
      visualScore:
        typeof pipelineResult.visualScore === "number" &&
        Number.isFinite(pipelineResult.visualScore)
          ? pipelineResult.visualScore
          : undefined,
      visualPassed: pipelineResult.visualPassed,
      audioScore:
        typeof pipelineResult.audioScore === "number" && Number.isFinite(pipelineResult.audioScore)
          ? pipelineResult.audioScore
          : undefined,
      audioPassed: pipelineResult.audioPassed,
      contentScore:
        typeof pipelineResult.contentScore === "number" &&
        Number.isFinite(pipelineResult.contentScore)
          ? pipelineResult.contentScore
          : undefined,
      contentPassed: pipelineResult.contentPassed,
      productionSuccess: pipelineResult.productionSuccess,
      voiceDurationSec:
        typeof pipelineResult.voiceDurationSec === "number" &&
        Number.isFinite(pipelineResult.voiceDurationSec)
          ? pipelineResult.voiceDurationSec
          : undefined,
      sceneDurationsSec: Array.isArray(pipelineResult.sceneDurationsSec)
        ? pipelineResult.sceneDurationsSec.filter(
            (n) => typeof n === "number" && Number.isFinite(n) && n > 0
          )
        : undefined,
      agents,
      spentCents: 0,
      live: true,
    };
  }
}

export const freeProductionPipeline = new FreeProductionPipeline();
