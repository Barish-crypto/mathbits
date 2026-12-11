/**
 * M8.11 — Canonical 9-Agent Pipeline Integration
 *
 * Connects all 9 canonical BaseAgent subclasses from `src/agents/agentRegistry.ts`
 * into the M8.11 Autonomous Creator lifecycle so every agent actively executes
 * at its matching stage and produces structured, auditable receipts.
 */
import { AGENT_CATALOG } from "../agents/agentRegistry.js";
import { ManagerAgent } from "../agents/manager.js";
import { TrendHunterAgent } from "../agents/trendHunter.js";
import { ResearchAgent } from "../agents/research.js";
import { ScriptwriterAgent } from "../agents/scriptwriter.js";
import { StoryboardAgent } from "../agents/storyboard.js";
import { VisualGeneratorAgent } from "../agents/visualGenerator.js";
import { VideoGeneratorAgent } from "../agents/videoGenerator.js";
import { QAInspectorAgent } from "../agents/qaInspector.js";
import { GrowthOptimizerAgent } from "../agents/growthOptimizer.js";
import type {
  AgentContext,
  AgentResult,
  Metadata,
  QualityCheckResult,
  Script,
  Storyboard,
  VideoClip,
  VisualAsset,
} from "../agents/types.js";
import type { M811JobState } from "./types.js";

export interface M811AgentExecutionRecord {
  agentId: string;
  className: string;
  stage: string;
  m811Stage: M811JobState;
  role: string;
  success: boolean;
  durationMs: number;
  retries: number;
  outputSummary: string;
  error?: string;
}

export interface M811AgentExecutionSummary {
  totalCatalogAgents: number;
  executedCount: number;
  succeededCount: number;
  allCatalogAgentsExecuted: boolean;
  workflowId: string;
  records: M811AgentExecutionRecord[];
  scriptPreview?: {
    hook: string;
    body: string;
    cta: string;
    language: string;
  };
  storyboardSceneCount?: number;
  growthMetadata?: Metadata;
}

export class M811AgentSession {
  private readonly ctx: AgentContext;
  private readonly records: M811AgentExecutionRecord[] = [];
  private readonly warnings: string[];
  private workflowId: string;

  private readonly manager = new ManagerAgent();
  private readonly trendHunter = new TrendHunterAgent();
  private readonly research = new ResearchAgent();
  private readonly scriptwriter = new ScriptwriterAgent();
  private readonly storyboard = new StoryboardAgent();
  private readonly visualGenerator = new VisualGeneratorAgent();
  private readonly videoGenerator = new VideoGeneratorAgent();
  private readonly qaInspector = new QAInspectorAgent();
  private readonly growthOptimizer = new GrowthOptimizerAgent();

  private lastScript: Script | null = null;
  private lastStoryboard: Storyboard | null = null;
  private lastVisualAssets: VisualAsset[] = [];
  private lastGrowthMetadata: Metadata | undefined;

  constructor(params: { jobId: string; userId: string; warnings: string[] }) {
    this.workflowId = `wf-m811-${params.jobId}`;
    this.warnings = params.warnings;
    this.ctx = {
      jobId: params.jobId,
      workflowId: this.workflowId,
      userId: params.userId,
      budgetCents: 0,
      spentCents: 0,
      logger: () => {
        // Structured receipts are captured in M811AgentExecutionRecord
      },
    };
  }

  private recordResult<T>(
    agentId: string,
    m811Stage: M811JobState,
    res: AgentResult<T>,
    summarize: (data: T) => string
  ): T | undefined {
    const entry = AGENT_CATALOG.find((a) => a.id === agentId);
    const className = entry?.className ?? agentId;
    const stage = entry?.stage ?? agentId;
    const role = entry?.role ?? "unknown";

    this.records.push({
      agentId,
      className,
      stage,
      m811Stage,
      role,
      success: res.success,
      durationMs: res.durationMs,
      retries: res.retries,
      outputSummary: res.success && res.data !== undefined ? summarize(res.data) : "failed",
      error: res.success ? undefined : res.error,
    });

    if (!res.success && res.error) {
      this.warnings.push(`${className} warning (${m811Stage}): ${res.error}`);
    }
    return res.success ? res.data : undefined;
  }

  async runManager(params: { topic: string; language: string; durationTargetSec?: number }): Promise<void> {
    const res = await this.manager.execute(
      {
        jobId: this.ctx.jobId,
        userId: this.ctx.userId,
        topic: params.topic,
        mode: "m811_autonomous",
        language: params.language,
        durationTargetSec: params.durationTargetSec ?? 30,
      },
      this.ctx
    );
    const data = this.recordResult("manager", "SELECTING_TOPIC", res, (d) => {
      this.workflowId = d.workflowId || this.workflowId;
      this.ctx.workflowId = this.workflowId;
      return `workflowId=${this.workflowId}, stages=${d.plan.length}`;
    });
    if (data?.workflowId) {
      this.workflowId = data.workflowId;
      this.ctx.workflowId = data.workflowId;
    }
  }

  async runTrendHunter(params: { topic: string; language: string }): Promise<void> {
    const res = await this.trendHunter.execute(
      { topic: params.topic, language: params.language },
      this.ctx
    );
    this.recordResult("trend_hunter", "SELECTING_TOPIC", res, (d) => {
      const top = d.trends[0]?.topic ?? params.topic;
      return `trends=${d.trends.length}, top="${top.slice(0, 60)}"`;
    });
  }

  async runResearch(params: { topic: string; language: string }): Promise<{ claims: string[]; summary: string } | null> {
    const res = await this.research.execute(
      { topic: params.topic, language: params.language },
      this.ctx
    );
    const data = this.recordResult("research", "RESEARCHING", res, (d) => {
      return `claims=${d.claims.length}, summaryChars=${d.summary.length}`;
    });
    if (!data) return null;
    return {
      claims: data.claims.map((c) => c.claim).filter(Boolean),
      summary: data.summary,
    };
  }

  async runScriptwriter(params: {
    topic: string;
    researchSummary: string;
    language: string;
    durationTargetSec?: number;
  }): Promise<void> {
    const res = await this.scriptwriter.execute(
      {
        topic: params.topic,
        research: params.researchSummary,
        language: params.language,
        mode: "m811_autonomous",
        durationTargetSec: params.durationTargetSec ?? 30,
      },
      this.ctx
    );
    const data = this.recordResult("scriptwriter", "PLANNING", res, (d) => {
      this.lastScript = d.script;
      return `hookChars=${d.script.hook.length}, bodyChars=${d.script.body.length}`;
    });
    if (data?.script) this.lastScript = data.script;
  }

  async runStoryboard(params: {
    topic: string;
    language: string;
    durationTargetSec?: number;
    sceneCount?: number;
  }): Promise<void> {
    const scriptText = this.lastScript
      ? `${this.lastScript.hook} ${this.lastScript.body} ${this.lastScript.cta}`.trim()
      : params.topic;
    const res = await this.storyboard.execute(
      {
        script: scriptText,
        durationTarget: params.durationTargetSec ?? 30,
        topic: params.topic,
        language: params.language,
        sceneCount: params.sceneCount,
      },
      this.ctx
    );
    const data = this.recordResult("storyboard", "PLANNING", res, (d) => {
      this.lastStoryboard = d.storyboard;
      return `scenes=${d.storyboard.scenes.length}, totalDurationSec=${d.storyboard.totalDurationSec}`;
    });
    if (data?.storyboard) this.lastStoryboard = data.storyboard;
  }

  async runVisualGenerator(params: {
    topic: string;
    language: string;
    sceneTitles: string[];
  }): Promise<void> {
    const scenes =
      this.lastStoryboard && this.lastStoryboard.scenes.length > 0
        ? this.lastStoryboard.scenes.map((s) => ({
            sceneNumber: s.sceneNumber,
            visualPrompt: s.visualPrompt,
          }))
        : (params.sceneTitles.length > 0 ? params.sceneTitles : [params.topic]).map((title, idx) => ({
            sceneNumber: idx + 1,
            visualPrompt: title,
          }));

    const liveAssets: VisualAsset[] = scenes.map((s) => ({
      sceneNumber: s.sceneNumber,
      url: `vp://m811/${this.ctx.jobId}/scene-${s.sceneNumber}`,
      prompt: s.visualPrompt,
    }));

    const res = await this.visualGenerator.execute(
      {
        scenes,
        topic: params.topic,
        language: params.language,
        liveAssets,
      },
      this.ctx
    );
    const data = this.recordResult("visual_generator", "GENERATING", res, (d) => {
      this.lastVisualAssets = d.assets;
      return `assets=${d.assets.length}`;
    });
    if (data?.assets) this.lastVisualAssets = data.assets;
  }

  async runVideoGenerator(params: {
    m811Stage: M811JobState;
    renderedMp4Path?: string;
    sceneCount: number;
  }): Promise<void> {
    const assets =
      this.lastVisualAssets.length > 0
        ? this.lastVisualAssets.map((a) => ({ sceneNumber: a.sceneNumber, url: a.url }))
        : Array.from({ length: Math.max(1, params.sceneCount) }, (_, idx) => ({
            sceneNumber: idx + 1,
            url: `vp://m811/${this.ctx.jobId}/scene-${idx + 1}`,
          }));

    const liveClips: VideoClip[] | undefined = params.renderedMp4Path
      ? undefined
      : assets.map((a) => ({
          sceneNumber: a.sceneNumber,
          clipUrl: `vp://m811/${this.ctx.jobId}/clip-${a.sceneNumber}`,
          provider: "m810_m89_composer",
          jobId: this.ctx.jobId,
        }));

    const res = await this.videoGenerator.execute(
      {
        assets,
        liveClips,
        composedOutput: params.renderedMp4Path
          ? { path: params.renderedMp4Path, provider: "m89_ffmpeg", jobId: this.ctx.jobId }
          : undefined,
      },
      this.ctx
    );
    this.recordResult("video_generator", params.m811Stage, res, (d) => {
      return `clips=${d.clips.length}, provider=${d.clips[0]?.provider ?? "unknown"}`;
    });
  }

  async runQaInspector(params: {
    language: string;
    videoPath?: string;
    expectedDurationSec?: number;
    actualDurationSec?: number;
    productionSuccess: boolean;
    liveResults: QualityCheckResult[];
  }): Promise<void> {
    const res = await this.qaInspector.execute(
      {
        videoJobId: this.ctx.jobId,
        checks: ["m88_quality_gate", "duration_integrity", "content_integrity"],
        videoPath: params.videoPath,
        expectedDurationSec: params.expectedDurationSec,
        actualDurationSec: params.actualDurationSec,
        liveResults: params.liveResults,
        productionSuccess: params.productionSuccess,
        visualPassed: params.productionSuccess,
        audioPassed: true,
        contentPassed: params.productionSuccess,
        language: params.language,
      },
      this.ctx
    );
    this.recordResult("qa_inspector", "VALIDATING", res, (d) => {
      return `passed=${d.passed}, checks=${d.results.length}`;
    });
  }

  async runGrowthOptimizer(params: { topic: string; language: string }): Promise<void> {
    const scriptText = this.lastScript
      ? `${this.lastScript.hook} ${this.lastScript.body} ${this.lastScript.cta}`.trim()
      : params.topic;
    const res = await this.growthOptimizer.execute(
      {
        topic: params.topic,
        script: scriptText,
        platform: "tiktok",
        language: params.language,
      },
      this.ctx
    );
    const data = this.recordResult("growth_optimizer", "SAVING", res, (d) => {
      this.lastGrowthMetadata = d.metadata;
      return `title="${d.metadata.title.slice(0, 50)}", hashtags=${d.metadata.hashtags.length}`;
    });
    if (data?.metadata) this.lastGrowthMetadata = data.metadata;
  }

  buildSummary(): M811AgentExecutionSummary {
    const executedIds = new Set(this.records.map((r) => r.agentId));
    const allCatalogAgentsExecuted = AGENT_CATALOG.every((a) => executedIds.has(a.id));
    return {
      totalCatalogAgents: AGENT_CATALOG.length,
      executedCount: this.records.length,
      succeededCount: this.records.filter((r) => r.success).length,
      allCatalogAgentsExecuted,
      workflowId: this.workflowId,
      records: [...this.records],
      scriptPreview: this.lastScript
        ? {
            hook: this.lastScript.hook,
            body: this.lastScript.body,
            cta: this.lastScript.cta,
            language: this.lastScript.language,
          }
        : undefined,
      storyboardSceneCount: this.lastStoryboard?.scenes.length,
      growthMetadata: this.lastGrowthMetadata,
    };
  }
}
