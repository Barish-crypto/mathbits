import { getDb } from "../db/index.js";
import { randomUUID } from "node:crypto";
import { DatabaseSync } from "node:sqlite";
import { logger } from "../utils/logger.js";
import type { AgentContext, AgentResult } from "../agents/types.js";

export interface WorkflowState {
  jobId: string;
  workflowId: string;
  currentStage: string;
  completedStages: string[];
  data: Record<string, unknown>;
  paused: boolean;
  cancelled: boolean;
}

export const PIPELINE_STAGES = [
  "manager",
  "trend_hunt",
  "research",
  "script",
  "storyboard",
  "character_design",
  "visual_generation",
  "video_generation",
  "voice_generation",
  "qa",
  "metadata",
  "publishing",
  "analytics",
] as const;

export class WorkflowEngine {
  private db: DatabaseSync;

  constructor(dbPath?: string) {
    this.db = getDb(dbPath || process.env.DATABASE_PATH || "./data/reel_factory.db");
  }

  async createWorkflow(jobId: string, userId: string, topic: string, mode: string, language: string): Promise<string> {
    const workflowId = randomUUID();
    const stmt = this.db.prepare(
      "INSERT INTO workflows (id, video_job_id, current_stage, state_json) VALUES (?, ?, ?, ?)"
    );
    stmt.run(
      workflowId,
      jobId,
      "created",
      JSON.stringify({ completedStages: [], data: { topic, mode, language, userId } })
    );
    return workflowId;
  }

  async getWorkflow(workflowId: string): Promise<WorkflowState | null> {
    const stmt = this.db.prepare("SELECT * FROM workflows WHERE id = ?");
    const row = stmt.get(workflowId) as any;
    if (!row) return null;
    const state = JSON.parse(row.state_json);
    return {
      jobId: row.video_job_id,
      workflowId: row.id,
      currentStage: row.current_stage,
      completedStages: state.completedStages || [],
      data: state.data || {},
      paused: !!row.paused,
      cancelled: !!row.cancelled,
    };
  }

  async updateStage(workflowId: string, stage: string, stateData: Record<string, unknown>): Promise<void> {
    const current = await this.getWorkflow(workflowId);
    if (!current) throw new Error("Workflow not found");
    const completed = [...current.completedStages];
    if (!completed.includes(stage)) completed.push(stage);
    const newState = { completedStages: completed, data: { ...current.data, ...stateData } };
    const stmt = this.db.prepare(
      "UPDATE workflows SET current_stage = ?, state_json = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?"
    );
    stmt.run(stage, JSON.stringify(newState), workflowId);
  }

  async pause(workflowId: string): Promise<void> {
    const stmt = this.db.prepare("UPDATE workflows SET paused = 1, updated_at = CURRENT_TIMESTAMP WHERE id = ?");
    stmt.run(workflowId);
  }

  async resume(workflowId: string): Promise<void> {
    const stmt = this.db.prepare("UPDATE workflows SET paused = 0, updated_at = CURRENT_TIMESTAMP WHERE id = ?");
    stmt.run(workflowId);
  }

  async cancel(workflowId: string): Promise<void> {
    const stmt = this.db.prepare("UPDATE workflows SET cancelled = 1, updated_at = CURRENT_TIMESTAMP WHERE id = ?");
    stmt.run(workflowId);
  }

  private buildContext(state: WorkflowState, userId: string): AgentContext {
    return {
      jobId: state.jobId,
      workflowId: state.workflowId,
      userId,
      budgetCents: 10000,
      spentCents: 0,
      logger: (level: string, msg: string, meta?: Record<string, unknown>) => {
        if (level === "info") logger.info(msg, meta);
        else if (level === "warn") logger.warn(msg, meta);
        else if (level === "error") logger.error(msg, meta);
        else logger.debug(msg, meta);
      },
    };
  }

  private assertSuccess<T>(stage: string, result: AgentResult<T>): T {
    if (!result.success || result.data === undefined) {
      throw new Error(`Pipeline stage "${stage}" failed: ${result.error || "unknown error"}`);
    }
    return result.data;
  }

  /**
   * Full multi-agent chain (H3): Manager → TrendHunter → Research → Script → Storyboard →
   * Character → Visual → Video → Voice → QA → Growth metadata → Publisher → Analytics marker.
   * Respects pause/cancel between stages. Creative agents may still return structured mocks
   * until live providers are wired into each agent.
   */
  async executePipeline(workflowId: string, userId: string): Promise<void> {
    let state = await this.getWorkflow(workflowId);
    if (!state) throw new Error("Workflow not found");
    if (state.cancelled) throw new Error("Workflow cancelled");

    const topic = String(state.data.topic || "untitled");
    const mode = String(state.data.mode || "faceless");
    const language = String(state.data.language || "en");
    const ctx = this.buildContext(state, userId);

    const { ManagerAgent } = await import("../agents/manager.js");
    const { TrendHunterAgent } = await import("../agents/trendHunter.js");
    const { ResearchAgent } = await import("../agents/research.js");
    const { ScriptwriterAgent } = await import("../agents/scriptwriter.js");
    const { StoryboardAgent } = await import("../agents/storyboard.js");
    const { CharacterDesignerAgent } = await import("../agents/characterDesigner.js");
    const { VisualGeneratorAgent } = await import("../agents/visualGenerator.js");
    const { VideoGeneratorAgent } = await import("../agents/videoGenerator.js");
    const { VoiceEditorAgent } = await import("../agents/voiceEditor.js");
    const { QAInspectorAgent } = await import("../agents/qaInspector.js");
    const { GrowthOptimizerAgent } = await import("../agents/growthOptimizer.js");
    const { PublisherAgent } = await import("../agents/publisher.js");

    const ensureActive = async () => {
      state = (await this.getWorkflow(workflowId))!;
      if (state.cancelled) throw new Error("Workflow cancelled");
      if (state.paused) throw new Error("Workflow paused");
    };

    await ensureActive();
    const managerOut = this.assertSuccess(
      "manager",
      await new ManagerAgent().execute({ jobId: state.jobId, userId, topic, mode, language }, ctx)
    );
    await this.updateStage(workflowId, "manager", { manager: managerOut });

    await ensureActive();
    const trendsOut = this.assertSuccess(
      "trend_hunt",
      await new TrendHunterAgent().execute({ topic, language }, ctx)
    );
    await this.updateStage(workflowId, "trend_hunt", { trends: trendsOut });

    await ensureActive();
    const researchOut = this.assertSuccess(
      "research",
      await new ResearchAgent().execute({ topic, language }, ctx)
    );
    await this.updateStage(workflowId, "research", { research: researchOut });

    await ensureActive();
    const scriptOut = this.assertSuccess(
      "script",
      await new ScriptwriterAgent().execute(
        {
          topic,
          research: researchOut.summary,
          language,
          mode,
        },
        ctx
      )
    );
    await this.updateStage(workflowId, "script", { script: scriptOut });

    const scriptText = [scriptOut.script.hook, scriptOut.script.body, scriptOut.script.cta].join("\n");

    await ensureActive();
    const storyboardOut = this.assertSuccess(
      "storyboard",
      await new StoryboardAgent().execute({ script: scriptText, durationTarget: 30 }, ctx)
    );
    await this.updateStage(workflowId, "storyboard", { storyboard: storyboardOut });

    await ensureActive();
    const characterOut = this.assertSuccess(
      "character_design",
      await new CharacterDesignerAgent().execute({ userId, mode, topic }, ctx)
    );
    await this.updateStage(workflowId, "character_design", { characters: characterOut });

    await ensureActive();
    const visualOut = this.assertSuccess(
      "visual_generation",
      await new VisualGeneratorAgent().execute(
        {
          scenes: storyboardOut.storyboard.scenes.map((s) => ({
            sceneNumber: s.sceneNumber,
            visualPrompt: s.visualPrompt,
          })),
        },
        ctx
      )
    );
    await this.updateStage(workflowId, "visual_generation", { visuals: visualOut });

    await ensureActive();
    const videoOut = this.assertSuccess(
      "video_generation",
      await new VideoGeneratorAgent().execute(
        {
          assets: visualOut.assets.map((a) => ({ sceneNumber: a.sceneNumber, url: a.url })),
        },
        ctx
      )
    );
    await this.updateStage(workflowId, "video_generation", { clips: videoOut });

    await ensureActive();
    const voiceOut = this.assertSuccess(
      "voice_generation",
      await new VoiceEditorAgent().execute({ script: scriptText, language }, ctx)
    );
    await this.updateStage(workflowId, "voice_generation", { voice: voiceOut });

    await ensureActive();
    const qaOut = this.assertSuccess(
      "qa",
      await new QAInspectorAgent().execute(
        {
          videoJobId: state.jobId,
          checks: ["resolution", "fps", "audio", "duration", "black_frames"],
        },
        ctx
      )
    );
    await this.updateStage(workflowId, "qa", { qa: qaOut });

    await ensureActive();
    const metaOut = this.assertSuccess(
      "metadata",
      await new GrowthOptimizerAgent().execute(
        { topic, script: scriptText, platform: "tiktok" },
        ctx
      )
    );
    await this.updateStage(workflowId, "metadata", { metadata: metaOut });

    // Publishing agent stays mock-aware: records intent; live social needs OAuth (H4/H5).
    const publishEnabled = (process.env.PIPELINE_AUTO_PUBLISH || "").toLowerCase() === "true";
    if (publishEnabled) {
      await ensureActive();
      const publishOut = this.assertSuccess(
        "publishing",
        await new PublisherAgent().execute(
          {
            videoJobId: state.jobId,
            platform: "tiktok",
            metadata: {
              title: metaOut.metadata.title,
              description: metaOut.metadata.description,
              hashtags: metaOut.metadata.hashtags,
            },
            videoUrl: videoOut.clips[0]?.clipUrl || `file://outputs/${state.jobId}/final.mp4`,
          },
          ctx
        )
      );
      await this.updateStage(workflowId, "publishing", { publish: publishOut });
    } else {
      await this.updateStage(workflowId, "publishing", {
        publish: { skipped: true, reason: "PIPELINE_AUTO_PUBLISH not enabled" },
      });
    }

    await this.updateStage(workflowId, "analytics", {
      analytics: { queued: true, note: "Growth capture deferred to analytics service" },
    });

    logger.info("Pipeline completed", {
      workflowId,
      stages: PIPELINE_STAGES.length,
      jobId: state.jobId,
    });
  }
}

let _workflowEngine: WorkflowEngine | undefined;
export function getWorkflowEngine(dbPath?: string): WorkflowEngine {
  if (dbPath) return new WorkflowEngine(dbPath);
  if (!_workflowEngine) _workflowEngine = new WorkflowEngine();
  return _workflowEngine;
}
/** @deprecated prefer getWorkflowEngine() — kept for existing imports */
export const workflowEngine = {
  createWorkflow: (...args: Parameters<WorkflowEngine["createWorkflow"]>) =>
    getWorkflowEngine().createWorkflow(...args),
  getWorkflow: (...args: Parameters<WorkflowEngine["getWorkflow"]>) =>
    getWorkflowEngine().getWorkflow(...args),
  updateStage: (...args: Parameters<WorkflowEngine["updateStage"]>) =>
    getWorkflowEngine().updateStage(...args),
  pause: (...args: Parameters<WorkflowEngine["pause"]>) => getWorkflowEngine().pause(...args),
  resume: (...args: Parameters<WorkflowEngine["resume"]>) => getWorkflowEngine().resume(...args),
  cancel: (...args: Parameters<WorkflowEngine["cancel"]>) => getWorkflowEngine().cancel(...args),
  executePipeline: (...args: Parameters<WorkflowEngine["executePipeline"]>) =>
    getWorkflowEngine().executePipeline(...args),
};
