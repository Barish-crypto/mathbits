/**
 * Free-only live path through the 9-agent pipeline spine.
 * Uses ProviderManager (COST_MODE=free_only) + FFmpeg compose.
 * Non-applicable agents are skipped with explicit logs (no silent no-ops).
 */
import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { ProviderManager } from "../providers/providerManager.js";
import { QuotaStore } from "../providers/quotaStore.js";
import { QualityChecker } from "../rendering/qualityChecker.js";
import { getFFprobeCommand } from "../utils/platform.js";
import { parsePositiveDurationSec } from "../utils/finiteNumber.js";
import { formatSrtTimestamp } from "../utils/srtTime.js";
import { logger } from "../utils/logger.js";
import { getDb } from "../db/index.js";
import type { RenderScene } from "../rendering/types.js";
import type { AgentContext } from "../agents/types.js";
import {
  allocateSceneDurations,
  buildSceneImagePrompt,
  sceneRoleForIndex,
} from "../pipeline/sceneTiming.js";
import {
  DURATION_MATCH_TOLERANCE_SEC,
  classifyVoiceDurationGap,
  appendSpokenWords,
  computeBoostWordCount,
  durationMismatchReason,
  ensureSpokenWordBudget,
  findFirstDurationDivergence,
  normalizeRequestedDurationSec,
  pickBestVoiceCandidate,
  resolveRenderDurationSec,
  shouldAcceptVoiceDurationRetry,
  severeVoiceOvershootSec,
  trimSpokenToWordBudget,
  VOICE_OVERSHOOT_RENDER_ALLOWANCE_SEC,
  type DurationStageTrace,
} from "../pipeline/durationIntegrity.js";
import {
  buildVoiceSyncedSubtitles,
  clampSubtitleCuesToMediaCap,
} from "../pipeline/subtitleTiming.js";
import type {
  AgentStageLog,
  PipelineExecuteOptions,
  PipelineExecuteResult,
} from "./pipelineTypes.js";
import { pickAngledTopic, isFacelessFreeProduceMode } from "./freePipelinePolicy.js";
import type { WorkflowEngine, WorkflowState } from "./engine.js";

/** Split voiceover into N scenes — Infinity/≤0 count must not Array.from({length:Infinity}). */
export function splitScriptToScenes(script: string, count: number): string[] {
  const n =
    typeof count === "number" && Number.isFinite(count) && count > 0 ? Math.floor(count) : 3;
  const sentences = script
    .replace(/\s+/g, " ")
    .split(/(?<=[.!?…])\s+/)
    .map((s) => s.trim())
    .filter(Boolean);
  if (sentences.length === 0) return Array.from({ length: n }, (_, i) => `Scene ${i + 1}`);
  if (sentences.length <= n) {
    while (sentences.length < n) sentences.push(sentences[sentences.length - 1]);
    return sentences.slice(0, n);
  }
  const chunk = Math.ceil(sentences.length / n);
  const scenes: string[] = [];
  for (let i = 0; i < n; i++) {
    scenes.push(sentences.slice(i * chunk, (i + 1) * chunk).join(" "));
  }
  return scenes;
}

function probeAudioDurationSec(mediaPath: string): number {
  try {
    const out = execFileSync(
      getFFprobeCommand(),
      [
        "-v",
        "error",
        "-show_entries",
        "format=duration",
        "-of",
        "default=noprint_wrappers=1:nokey=1",
        mediaPath,
      ],
      { encoding: "utf8" }
    ).trim();
    return parsePositiveDurationSec(out);
  } catch {
    return 0;
  }
}

function logAgent(
  agents: AgentStageLog[],
  ctx: AgentContext,
  entry: AgentStageLog
): void {
  agents.push(entry);
  const meta: Record<string, unknown> = {
    stage: entry.stage,
    agent: entry.agent,
    status: entry.status,
    reason: entry.reason,
    providers: entry.providerHints,
  };
  if (entry.promptSourceUsed) meta.promptSourceUsed = entry.promptSourceUsed;
  if (entry.status === "skipped") {
    ctx.logger("info", `Agent SKIPPED: ${entry.agent}`, meta);
    logger.info("Pipeline agent skipped", meta);
  } else {
    ctx.logger("info", `Agent RAN: ${entry.agent}`, meta);
    logger.info("Pipeline agent ran", meta);
  }
}

export async function executeFreeLivePipeline(
  engine: WorkflowEngine,
  workflowId: string,
  userId: string,
  options: PipelineExecuteOptions,
  buildContext: (state: WorkflowState, userId: string) => AgentContext,
  assertSuccess: <T>(stage: string, result: { success: boolean; data?: T; error?: string }) => T
): Promise<PipelineExecuteResult> {
  let state = await engine.getWorkflow(workflowId);
  if (!state) throw new Error("Workflow not found");
  if (state.cancelled) throw new Error("Workflow cancelled");

  const mode = String(state.data.mode || "faceless");
  const language = String(state.data.language || "vi");
  const ctx = buildContext(state, userId);
  const agents: AgentStageLog[] = [];
  const providersUsed: Record<string, string> = {};

  const dbPath = options.dbPath || process.env.DATABASE_PATH || "./data/reel_factory.db";
  const managers = new ProviderManager(dbPath);
  const quotas = new QuotaStore(dbPath);
  quotas.assertZeroSpend();

  if (managers.costMode !== "free_only") {
    logger.warn("freeLivePipeline expected free_only; continuing with current cost mode", {
      costMode: managers.costMode,
    });
  }

  const {
    isAlgorithmVisualBrief,
  } = await import("../direction/visualConcepts.js");
  const {
    preferredAlgorithmDurationSec,
    sanitizeMathBitsTopic,
    sanitizeMathBitsDurationClaims,
  } = await import("../direction/algorithmViz.js");

  // Source-of-truth: never keep legacy "15 giây" bait on MathBits free produce.
  const rawTopic = String(state.data.topic || "untitled");
  const topic = sanitizeMathBitsTopic(rawTopic) || rawTopic;
  if (topic !== rawTopic) {
    try {
      getDb(dbPath)
        .prepare("UPDATE video_jobs SET topic = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?")
        .run(topic, state.jobId);
      state.data.topic = topic;
    } catch (e) {
      logger.warn("Could not persist sanitized MathBits topic", {
        jobId: state.jobId,
        error: e instanceof Error ? e.message : String(e),
      });
    }
  }

  let requestedDurationSecEarly = normalizeRequestedDurationSec(
    options.durationTargetSec ?? 30,
    30
  );
  {
    if (isAlgorithmVisualBrief({ topic })) {
      requestedDurationSecEarly = preferredAlgorithmDurationSec(12, requestedDurationSecEarly);
    }
  }
  const rawScenes =
    typeof options.sceneCount === "number" &&
    Number.isFinite(options.sceneCount) &&
    options.sceneCount > 0
      ? Math.floor(options.sceneCount)
      : 3;
  // VP-90: short reels cannot carry 5–6 beats without flash cuts / dense VO
  const maxScenesByDuration =
    requestedDurationSecEarly <= 20 ? 3 : requestedDurationSecEarly <= 40 ? 4 : 6;
  const sceneCount = Math.min(Math.max(rawScenes, 2), maxScenesByDuration);
  const preferPollinations = options.preferPollinations !== false;
  const workDir =
    options.workDir ||
    path.resolve(process.cwd(), "outputs", "free", state.jobId);
  fs.mkdirSync(workDir, { recursive: true });

  const ensureActive = async () => {
    state = (await engine.getWorkflow(workflowId))!;
    if (state.cancelled) throw new Error("Workflow cancelled");
    if (state.paused) throw new Error("Workflow paused");
  };

  const { ManagerAgent } = await import("../agents/manager.js");
  const { TrendHunterAgent } = await import("../agents/trendHunter.js");
  const { ResearchAgent } = await import("../agents/research.js");
  const { ScriptwriterAgent } = await import("../agents/scriptwriter.js");
  const { StoryboardAgent } = await import("../agents/storyboard.js");
  const { VisualGeneratorAgent } = await import("../agents/visualGenerator.js");
  const { VideoGeneratorAgent } = await import("../agents/videoGenerator.js");
  const { QAInspectorAgent } = await import("../agents/qaInspector.js");
  const { GrowthOptimizerAgent } = await import("../agents/growthOptimizer.js");
  const { beginOrchestration, markStageReady, applySelfImproveFromQa } = await import(
    "../agents/orchestration.js"
  );
  const orch = beginOrchestration({
    jobId: state.jobId,
    workflowId,
    topic,
    language,
    mode,
    durationTargetSec: requestedDurationSecEarly,
  });

  // ── 1. Manager ──
  await ensureActive();
  const managerOut = assertSuccess(
    "manager",
    await new ManagerAgent().execute(
      {
        jobId: state.jobId,
        userId,
        topic,
        mode,
        language,
        durationTargetSec: requestedDurationSecEarly,
      },
      ctx
    )
  );
  markStageReady(orch.collab, {
    fromAgent: "ManagerAgent",
    toAgent: "TrendHunterAgent",
    key: "plan",
    payload: managerOut.plan,
  });
  await engine.updateStage(workflowId, "manager", {
    manager: managerOut,
    costMode: "free_only",
    modelRoutes: orch.routes,
    agentCount: orch.agentCount,
  });
  logAgent(agents, ctx, { stage: "manager", agent: "ManagerAgent", status: "ran" });

  // ── 2. TrendHunt (free LLM angles when available) ──
  await ensureActive();
  const trendsOut = assertSuccess(
    "trend_hunt",
    await new TrendHunterAgent().execute({ topic, language }, ctx)
  );
  // Prefer a sharper angle only for generic seeds (keeps specific user topics intact)
  let angledTopic = pickAngledTopic(topic, trendsOut.trends);
  const { loadPriorProductions, pickFreshTopic, topicTooClose } = await import(
    "../content/priorProductions.js"
  );
  const { brandTopicCandidates, parseBrandHintTokens } = await import(
    "../content/brands/registry.js"
  );
  const priorRows = loadPriorProductions(getDb(dbPath), { excludeJobId: state.jobId });
  const priorTopics = priorRows.map((row) => row.topic);
  const priorScripts = priorRows.map((row) => row.script).filter(Boolean);
  if (options.topicAutoPicked && topicTooClose(angledTopic, priorTopics)) {
    const hint = parseBrandHintTokens(options.styleHint);
    const fresh = pickFreshTopic(
      brandTopicCandidates({ brandId: hint.brandId || undefined, nicheId: hint.nicheId }),
      priorTopics
    );
    if (fresh && fresh !== angledTopic) {
      logger.info("Replacing topic already used by a recent video", {
        jobId: state.jobId,
        from: angledTopic,
        to: fresh,
      });
      angledTopic = fresh;
      try {
        getDb(dbPath).prepare("UPDATE video_jobs SET topic = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?").run(
          fresh,
          state.jobId
        );
      } catch (e) {
        logger.warn("Could not store replacement topic", {
          jobId: state.jobId,
          error: e instanceof Error ? e.message : String(e),
        });
      }
    }
  }
  await engine.updateStage(workflowId, "trend_hunt", { trends: trendsOut, angledTopic });
  logAgent(agents, ctx, {
    stage: "trend_hunt",
    agent: "TrendHunterAgent",
    status: "ran",
    providerHints: [(process.env.AGENT_LLM || "") === "off" ? "template" : "freellmapi_or_template"],
  });

  // ── 2b. Prompt Intelligence Core (M17.1) — before research / creative stages ──
  await ensureActive();
  const mcpMode = (process.env.PROMPTS_MCP_MODE || "").toLowerCase();
  const forcePromptMock = mcpMode === "mock" || mcpMode === "offline";
  const { getPromptIntelligenceCore } = await import("../prompts/promptIntelligenceCore.js");
  const promptPack = await getPromptIntelligenceCore().resolveForPipeline({
    topic: angledTopic,
    language,
    forceMock: forcePromptMock || undefined,
  });
  const promptHints = promptPack.hints;
  const promptSourceUsed = promptPack.provenance.sourceUsed;
  providersUsed.prompt_intelligence = promptSourceUsed;
  await engine.updateStage(workflowId, "prompt_intelligence", {
    promptIntelligence: promptPack.provenance,
    hints: {
      hasScript: Boolean(promptHints.scriptHint),
      hasResearch: Boolean(promptHints.researchHint),
      hasVisual: Boolean(promptHints.visualHint),
      hasAudio: Boolean(promptHints.audioHint),
      hasGrowth: Boolean(promptHints.growthHint),
      hasVsCamera: Boolean(promptHints.vsCameraHint),
    },
    evaluation: promptPack.evaluation,
  });
  logAgent(agents, ctx, {
    stage: "prompt_intelligence",
    agent: "PromptIntelligenceCore",
    status: "ran",
    providerHints: [promptSourceUsed, promptPack.provenance.coreVersion],
    promptSourceUsed,
  });

  // ── 2c. Optional M22 Content & Trend Strategy (ContentIntelligenceCore) ──
  // Outside PIPELINE_STAGES resume list (same pattern as prompt_intelligence) — M18-safe.
  let strategyPackageId: string | undefined;
  if (options.enableContentStrategy) {
    await ensureActive();
    const depthRaw = String(options.strategyResearchDepth || "STANDARD").toUpperCase();
    const strategyDepth =
      depthRaw === "QUICK" || depthRaw === "DEEP" || depthRaw === "STANDARD"
        ? depthRaw
        : "STANDARD";
    const { ContentIntelligenceCore } = await import("../strategy/contentIntelligenceCore.js");
    const strategyPkg = await new ContentIntelligenceCore().analyze({
      topic: angledTopic,
      language,
      category: options.styleHint,
      depth: strategyDepth,
      hunterTrends: trendsOut.trends,
      allowFreeLlm: false,
      usePromptIntelligence: true,
      promptHints: {
        used: true,
        source: promptSourceUsed,
        researchHint: promptHints.researchHint,
        scriptHint: promptHints.scriptHint,
        growthHint: promptHints.growthHint,
      },
      persist: true,
    });
    strategyPackageId = strategyPkg.id;
    // Prefer strategy primary idea title when it still overlaps the seed (policy-safe).
    const ideaTitle = strategyPkg.creativeBriefFeed.topic?.trim();
    if (ideaTitle && ideaTitle.length >= 12) {
      angledTopic = pickAngledTopic(topic, [
        ...trendsOut.trends,
        {
          topic: ideaTitle,
          source: "content_strategy",
          confidence: 0.78,
          metadata: { fromStrategyPackageId: strategyPackageId },
        },
      ]);
    }
    providersUsed.content_strategy = `${strategyPkg.engineVersion}:${strategyPackageId}`;
    await engine.updateStage(workflowId, "content_strategy", {
      strategyPackageId,
      depth: strategyPkg.depth,
      ideaCount: strategyPkg.ideas.length,
      creativeBriefFeed: strategyPkg.creativeBriefFeed,
      evidenceNote: "M22 strategy — no fabricated views/engagement",
    });
    logAgent(agents, ctx, {
      stage: "content_strategy",
      agent: "ContentIntelligenceCore",
      status: "ran",
      providerHints: [strategyPkg.engineVersion, strategyPkg.depth],
      promptSourceUsed,
    });
  }

  // ── 3. Research ──
  await ensureActive();
  const researchOut = assertSuccess(
    "research",
    await new ResearchAgent().execute(
      { topic: angledTopic, language, promptHints },
      ctx
    )
  );
  await engine.updateStage(workflowId, "research", { research: researchOut });
  logAgent(agents, ctx, {
    stage: "research",
    agent: "ResearchAgent",
    status: "ran",
    providerHints: ["freellmapi_or_template"],
    promptSourceUsed,
  });

  // ── 4. Content Intelligence (topics → 3 scripts → hook → story → facts → gate) ──
  await ensureActive();
  const requestedDurationSec = requestedDurationSecEarly;
  const durationTrace: DurationStageTrace = { requestedDurationSec };
  // Force prior QA self-improve lessons into next Scriptwriter / Content prompts (P2 loop).
  const { loadLessons, promptPatchesFromLessons } = await import("../agents/selfImprove.js");
  const priorLessons = loadLessons();
  const lessonPatches = [
    ...promptPatchesFromLessons(priorLessons, "ScriptwriterAgent"),
    ...promptPatchesFromLessons(priorLessons, "StoryboardAgent"),
  ];
  const uniqueLessonPatches = [...new Set(lessonPatches)].slice(0, 8);
  if (uniqueLessonPatches.length) {
    orch.collab.lessons = uniqueLessonPatches;
    ctx.logger("info", "Injecting prior QA lessons into script stage", {
      count: uniqueLessonPatches.length,
    });
  }
  const { ContentIntelligenceEngine } = await import("../content/contentEngine.js");
  const contentEngine = new ContentIntelligenceEngine();
  const contentReport = await contentEngine.resolveAll({
    jobId: state.jobId,
    topic: angledTopic,
    language,
    category: options.styleHint,
    styleHint: options.styleHint,
    researchSummary: researchOut.summary,
    researchClaims: researchOut.claims,
    durationTargetSec: requestedDurationSec,
    workDir,
    lessonPatches: uniqueLessonPatches,
    promptHints,
    historyTitles: priorTopics,
    priorScripts,
  });
  durationTrace.contentPlanDurationSec = contentReport.story.reduce((a, b) => {
    const t = b.targetSec;
    return a + (typeof t === "number" && Number.isFinite(t) && t > 0 ? t : 0);
  }, 0);
  // Keep ScriptwriterAgent for stage compatibility / enrichment log
  const scriptOut = assertSuccess(
    "script",
    await new ScriptwriterAgent().execute(
      {
        topic: contentReport.selectedTopic.title,
        research: researchOut.summary,
        language,
        mode,
        durationTargetSec: requestedDurationSec,
        lessonPatches: uniqueLessonPatches,
        promptHints,
      },
      ctx
    )
  );
  providersUsed.script = "content_intelligence";
  providersUsed.content_style = contentReport.selectedScript.style;
  const scriptText = sanitizeMathBitsDurationClaims(contentReport.optimizedScript);
  const liveScript = {
    hook: sanitizeMathBitsDurationClaims(contentReport.selectedHook.text),
    body: sanitizeMathBitsDurationClaims(contentReport.selectedScript.body),
    cta: contentReport.selectedScript.cta,
    variants: contentReport.hooks.slice(0, 3).map((h) => sanitizeMathBitsDurationClaims(h.text)),
    language,
    style: contentReport.selectedScript.style,
    contentScore: contentReport.scores.overall,
  };
  await engine.updateStage(workflowId, "script", {
    script: { script: liveScript },
    scriptLive: scriptText,
    scriptProvider: "content_intelligence",
    angledTopic: contentReport.selectedTopic.title,
    contentReport: {
      selectedTopic: contentReport.selectedTopic,
      selectedStyle: contentReport.selectedScript.style,
      scores: contentReport.scores,
      contentPassed: contentReport.contentPassed,
      failReasons: contentReport.failReasons,
      unsupportedClaims: contentReport.claims.filter((c) => c.unsupported).length,
    },
    mockScript: scriptOut,
  });
  logAgent(agents, ctx, {
    stage: "script",
    agent: "ContentIntelligenceEngine",
    status: "ran",
    providerHints: ["content_intelligence", contentReport.selectedScript.style],
    promptSourceUsed,
  });

  // Prefer story beats as scene texts when available (drives M13 visuals)
  const beatTexts = contentReport.story
    .filter((b) => ["hook", "main", "example", "insight", "cta"].includes(b.role))
    .map((b) => b.text);
  const sceneTexts =
    beatTexts.length >= 2 ? beatTexts.slice(0, sceneCount) : splitScriptToScenes(scriptText, sceneCount);
  // Prefer content-selected topic for downstream visual/audio
  angledTopic = contentReport.selectedTopic.title || angledTopic;

  // ── 5. Storyboard (LLM visual prompts when available) ──
  await ensureActive();
  const durationHint = requestedDurationSec;
  const storyboardOut = assertSuccess(
    "storyboard",
    await new StoryboardAgent().execute(
      {
        script: scriptText,
        durationTarget: durationHint,
        topic: angledTopic,
        language,
        sceneCount,
        lessonPatches: uniqueLessonPatches,
        promptHints,
      },
      ctx
    )
  );
  const boardScenes = storyboardOut.storyboard.scenes;
  const alignedScenes = sceneTexts.map((text, i) => {
    const board = boardScenes[i] || boardScenes[boardScenes.length - 1];
    const role = sceneRoleForIndex(i, sceneTexts.length);
    return {
      sceneNumber: i + 1,
      description: board?.description || text,
      shotType: board?.shotType || "medium",
      durationSec:
        Number.isFinite(durationHint) && durationHint > 0
          ? durationHint / Math.max(1, sceneTexts.length)
          : 3,
      visualPrompt: buildSceneImagePrompt({
        topic: angledTopic,
        sceneText: text,
        role,
        styleHint: options.styleHint,
        language,
        visualPrompt: board?.visualPrompt,
      }),
      audioCue: board?.audioCue || text,
    };
  });
  durationTrace.storyboardTotalDurationSec = durationHint;
  await engine.updateStage(workflowId, "storyboard", {
    storyboard: {
      storyboard: { scenes: alignedScenes, totalDurationSec: durationHint },
    },
    durationTrace,
  });
  logAgent(agents, ctx, {
    stage: "storyboard",
    agent: "StoryboardAgent",
    status: "ran",
    providerHints: ["freellmapi_or_template"],
    promptSourceUsed,
  });

  const facelessProduce = isFacelessFreeProduceMode(mode);

  // ── Optional M23 Continuity (ContinuityCore) — after storyboard ──
  // Outside PIPELINE_STAGES resume list (same pattern as prompt_intelligence / content_strategy).
  let continuityPackageId: string | undefined = options.continuityPackageId
    ? String(options.continuityPackageId)
    : undefined;
  if (options.enableContinuity) {
    await ensureActive();
    const { ContinuityCore } = await import("../continuity/continuityCore.js");
    const { loadPackage } = await import("../continuity/store.js");
    let continuityPkg = continuityPackageId ? loadPackage(continuityPackageId) : null;
    if (!continuityPkg) {
      const vsMode = options.virtualStudioMode;
      const continuityMode =
        vsMode === "true3d" || vsMode === true
          ? "true3d"
          : vsMode === "2.5d"
            ? "mixed"
            : "2d";
      continuityPkg = await new ContinuityCore().resolve({
        topic: angledTopic,
        language,
        mode: continuityMode,
        faceless: facelessProduce,
        sceneCount: options.sceneCount,
        brandHints: options.styleHint ? [String(options.styleHint)] : undefined,
        usePromptIntelligence: true,
        promptHints: {
          used: true,
          source: promptSourceUsed,
          visualHint: promptHints.visualHint,
          storyboardHint: promptHints.storyboardHint,
          characterHint: promptHints.visualHint,
        },
        autoCorrect: true,
        persist: true,
      });
      continuityPackageId = continuityPkg.id;
    }
    providersUsed.continuity = `${continuityPkg.engineVersion}:${continuityPackageId}`;
    await engine.updateStage(workflowId, "continuity", {
      continuityPackageId,
      mode: continuityPkg.mode,
      characterCount: continuityPkg.characters.length,
      validationOk: continuityPkg.validation.ok,
      appearanceSimilarityStatus: "UNAVAILABLE",
      appearanceSimilarityScore: null,
      evidenceNote: "M23 continuity — no fabricated visual similarity; 2D≠3D proof",
    });
    logAgent(agents, ctx, {
      stage: "continuity",
      agent: "ContinuityCore",
      status: "ran",
      providerHints: [continuityPkg.engineVersion, continuityPkg.mode],
      promptSourceUsed,
    });
  }

  // ── Optional M24 Cinematic (CinematicRenderCore) — plan-only in free-produce path ──
  // Outside PIPELINE_STAGES resume list (M18-safe). Full encode available via /api/cinematic/compose.
  let cinematicPackageId: string | undefined = options.cinematicPackageId
    ? String(options.cinematicPackageId)
    : undefined;
  if (options.enableCinematic) {
    await ensureActive();
    const { CinematicRenderCore } = await import("../cinematic/cinematicRenderCore.js");
    const { loadPackage } = await import("../cinematic/store.js");
    let cinematicPkg = cinematicPackageId ? loadPackage(cinematicPackageId) : null;
    if (!cinematicPkg) {
      const vsMode = options.virtualStudioMode;
      const method =
        vsMode === "true3d" || vsMode === true
          ? "vp_true3d"
          : vsMode === "2.5d"
            ? "vp_25d"
            : "vp_true3d";
      cinematicPkg = await new CinematicRenderCore().compose({
        topic: angledTopic,
        language,
        preset: options.cinematicPreset || "PREVIEW",
        method,
        cameraMove: "dolly_in",
        executeRender: false,
        persist: true,
        runM20Quality: false,
      });
      cinematicPackageId = cinematicPkg.id;
    }
    providersUsed.cinematic = `${cinematicPkg.engineVersion}:${cinematicPackageId}`;
    await engine.updateStage(workflowId, "cinematic", {
      cinematicPackageId,
      preset: cinematicPkg.strategy.preset.id,
      method: cinematicPkg.strategy.method,
      offlineRaster: "cpu_software",
      gpuOffline: "unimplemented",
      encodeClaim: cinematicPkg.hardware.encodeClaim,
      evidenceNote:
        "M24 cinematic plan stage — offline raster cpu_software; full encode via /api/cinematic/compose",
    });
    logAgent(agents, ctx, {
      stage: "cinematic",
      agent: "CinematicRenderCore",
      status: "ran",
      providerHints: [
        cinematicPkg.engineVersion,
        cinematicPkg.strategy.preset.id,
        "cpu_software",
      ],
      promptSourceUsed,
    });
  }

  // ── Optional M26 Autonomous Studio (MasterOrchestrator) — plan/dispatch groups ──
  // Outside PIPELINE_STAGES resume list (M18-safe). Full control via /api/studio/*.
  let studioProductionId: string | undefined = options.studioProductionId
    ? String(options.studioProductionId)
    : undefined;
  if (options.enableAutonomousStudio) {
    await ensureActive();
    const { MasterOrchestrator } = await import("../studio/masterOrchestrator.js");
    const { loadProduction: loadStudioProduction } = await import("../studio/store.js");
    let studioProd = studioProductionId ? loadStudioProduction(studioProductionId) : null;
    if (!studioProd) {
      const studioModeRaw = String(options.studioMode || "MANUAL").toUpperCase();
      const studioMode =
        studioModeRaw === "ASSISTED" || studioModeRaw === "AUTONOMOUS" || studioModeRaw === "MANUAL"
          ? studioModeRaw
          : "MANUAL";
      const orchestrated = await new MasterOrchestrator().orchestrate({
        brief: {
          topic: angledTopic,
          language,
          durationTargetSec: requestedDurationSec,
          goal: "free_produce_verified",
        },
        mode: studioMode,
        // Free-produce default MANUAL — plans DAG without blocking the encode path.
        approve: studioMode === "AUTONOMOUS",
        dispatch: studioMode === "AUTONOMOUS" ? { dryRun: false } : undefined,
        jobId: state.jobId,
        persist: true,
      });
      if ("productions" in orchestrated) {
        studioProd = orchestrated.productions[0] || null;
      } else {
        studioProd = orchestrated;
      }
      studioProductionId = studioProd?.id;
    }
    if (studioProd && studioProductionId) {
      providersUsed.autonomous_studio = `${studioProd.engineVersion}:${studioProductionId}`;
      await engine.updateStage(workflowId, "autonomous_studio", {
        studioProductionId,
        mode: studioProd.mode,
        status: studioProd.status,
        verifiedPipeline: studioProd.completion?.verifiedPipeline ?? false,
        spendCents: 0,
        tikTokAutoPublish: false,
        fabricatedStatus: false,
        evidenceNote:
          "M26 autonomous studio stage — maps onto 9 pipeline agents; no fabricated status; no TikTok auto-publish",
      });
      logAgent(agents, ctx, {
        stage: "autonomous_studio",
        agent: "MasterOrchestrator",
        status: "ran",
        providerHints: [studioProd.engineVersion, studioProd.mode, studioProd.status],
        promptSourceUsed,
      });
    }
  }

  // ── Optional M25 Adaptive Learning (AdaptiveLearningCore) — OBSERVE by default ──
  // Outside PIPELINE_STAGES resume list (M18-safe). Full cycles via /api/learning/learn.
  let learningPackageId: string | undefined = options.learningPackageId
    ? String(options.learningPackageId)
    : undefined;
  if (options.enableAdaptiveLearning) {
    await ensureActive();
    const { AdaptiveLearningCore } = await import("../learning/adaptiveLearningCore.js");
    const { loadPackage: loadLearningPackage } = await import("../learning/store.js");
    let learningPkg = learningPackageId ? loadLearningPackage(learningPackageId) : null;
    if (!learningPkg) {
      const mode =
        options.learningMode === "RECOMMEND" || options.learningMode === "GUARDED"
          ? options.learningMode
          : "OBSERVE";
      learningPkg = await new AdaptiveLearningCore().learn({
        topic: angledTopic,
        mode,
        jobId: state.jobId,
        workflowId,
        hooks: {
          cinematicPackageId,
          cinematicPreset: options.cinematicPreset,
          continuityPackageId: continuityPackageId || undefined,
          promptSourceUsed: promptSourceUsed ? String(promptSourceUsed) : undefined,
        },
        createExperiment: false,
        applyGuardedPromptRollback: false,
        persist: true,
      });
      learningPackageId = learningPkg.id;
    }
    providersUsed.adaptive_learning = `${learningPkg.engineVersion}:${learningPackageId}`;
    await engine.updateStage(workflowId, "adaptive_learning", {
      learningPackageId,
      mode: learningPkg.mode,
      modelWeightTraining: false,
      trainingClaim: "none",
      tikTokAnalytics: learningPkg.audience.tikTokAnalytics,
      spendCents: 0,
      evidenceNote:
        "M25 adaptive learning stage — real events only; no weight training; TikTok analytics honesty preserved",
    });
    logAgent(agents, ctx, {
      stage: "adaptive_learning",
      agent: "AdaptiveLearningCore",
      status: "ran",
      providerHints: [learningPkg.engineVersion, learningPkg.mode, "no_weight_training"],
      promptSourceUsed,
    });
  }

  // ── Voice first (for TTS↔scene sync), then visuals — stages recorded in pipeline order ──
  await ensureActive();
  const db = getDb(dbPath);
  db.prepare(`UPDATE video_jobs SET status = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?`).run(
    "generating_assets",
    state.jobId
  );

  // Prefer cleaned spoken lines for captions (and TTS only when audioMode=voice)
  const { sanitizeSpokenScript, formatBurnInCaption } = await import("../pipeline/subtitleTiming.js");
  let spokenText = sanitizeSpokenScript(scriptText) || scriptText;
  const fullSpokenSource = spokenText;
  const { resolveFreeAudioMode } = await import("../audio/musicLibrary.js");
  const audioMode = resolveFreeAudioMode(options.audioMode);
  // M15.4: expand speakable copy for TTS; music_only = epic bed only (no voice, no burn-in lời).
  if (audioMode === "voice") {
    spokenText = ensureSpokenWordBudget(spokenText, requestedDurationSec, {
      language,
      topic: angledTopic,
    });
  }

  // ── Audio Intelligence (default: music_only epic bed; optional voice TTS) ──
  const { AudioIntelligenceEngine } = await import("../audio/audioEngine.js");
  const audioEngine = new AudioIntelligenceEngine({ dbPath });
  const audioStyleHint = [options.styleHint, promptHints.audioHint]
    .map((s) => String(s || "").trim())
    .filter(Boolean)
    .join(" | ");
  const priorMusicTracks = priorRows
    .map((row) => row.musicTrack)
    .filter((t): t is string => Boolean(t));
  let audioReport = await audioEngine.resolveAll({
    jobId: state.jobId,
    topic: angledTopic,
    script: spokenText,
    language,
    styleHint: audioStyleHint || options.styleHint,
    workDir,
    dbPath,
    videoDurationSec: requestedDurationSec,
    audioMode,
    excludeMusicTracks: priorMusicTracks,
  });
  const chosenMusicTrack = audioReport.music?.attribution?.title || "";
  if (chosenMusicTrack) {
    state.data.musicTrack = chosenMusicTrack;
  }
  let voice = {
    localPath: audioReport.voice?.localPath || "",
    provider: audioReport.voice?.provider || "none",
  };
  if (audioMode === "voice") {
    if (!audioReport.voice?.localPath || !fs.existsSync(audioReport.voice.localPath)) {
      throw new Error("AudioIntelligenceEngine failed to produce voice");
    }
    providersUsed.tts = voice.provider;
    providersUsed.tts_voice = audioReport.voice.voiceId;
  } else {
    providersUsed.tts = "skipped_music_only";
    if (!audioReport.music?.localPath || !fs.existsSync(audioReport.music.localPath)) {
      throw new Error("AudioIntelligenceEngine failed to produce music");
    }
  }
  if (audioReport.music?.localPath) providersUsed.music = audioReport.music.provider;
  const pickVoiceDur = (reported: unknown, mediaPath: string): number => {
    if (typeof reported === "number" && Number.isFinite(reported) && reported > 0) return reported;
    return mediaPath && fs.existsSync(mediaPath) ? probeAudioDurationSec(mediaPath) : 0;
  };
  let voiceDurationSec =
    audioMode === "music_only"
      ? requestedDurationSec
      : pickVoiceDur(audioReport.voice?.durationSec, voice.localPath);

  // Prefer slight TTS overshoot over undershoot:
  // render is capped at requested (±1s gate) and burn-in cues are clipped.
  // Aggressive trim↔boost oscillation left ~53–56s (qa_failed). Only trim when
  // voice is severely long; always boost until within ±1s short of target.
  // Do NOT double the script — sanitizeSpokenScript drops duplicate sentences.
  // severeVoiceOvershootSec floors at ~4s (not 15) so 15s reels still reject ~25s voice.
  const severeOvershootSec = severeVoiceOvershootSec(requestedDurationSec);
  // Best-of-attempts: every measured voice is a candidate (with the script that made
  // it). A rejected/overshooting retry must never replace a closer voice, and the
  // final pick is by distance to target (tie → slightly longer; overshoot is soft-trimmed).
  type VoiceCandidate = {
    audioReport: typeof audioReport;
    voice: { localPath: string; provider: typeof voice.provider };
    durationSec: number;
    spokenText: string;
    label: string;
  };
  const voiceCandidates: VoiceCandidate[] = [];
  if (audioMode === "voice" && Number.isFinite(voiceDurationSec) && voiceDurationSec > 0) {
    voiceCandidates.push({
      audioReport,
      voice,
      durationSec: voiceDurationSec,
      spokenText,
      label: "initial",
    });
  }
  let lastRetryOvershot = false;
  for (let attempt = 0; audioMode === "voice" && attempt < 3; attempt++) {
    if (!(Number.isFinite(voiceDurationSec) && voiceDurationSec > 0)) break;
    const gap = classifyVoiceDurationGap(voiceDurationSec, requestedDurationSec);
    if (gap === "ok") break;
    const short = gap === "short";
    // Continue from the script that produced the currently-kept voice (not a rejected one).
    const baseText = voiceCandidates.find((c) => c.audioReport === audioReport)?.spokenText ?? spokenText;
    spokenText = baseText;

    let label: string;
    if (short) {
      // Word-count step from measured words/sec, appended as whole short sentences
      // (ensureSpokenWordBudget lines are ~20 words ≈ 7s — 12s voice leapt to 20s+).
      const curWords = spokenText.split(/\s+/).filter(Boolean).length;
      const addWords = computeBoostWordCount({
        voiceDurationSec,
        requestedDurationSec,
        currentWords: curWords,
        attempt,
        damp: lastRetryOvershot ? 0.5 : 1,
      });
      spokenText = appendSpokenWords(spokenText, addWords, {
        language,
        sourceScript: fullSpokenSource,
      });
      if (spokenText === baseText) break;
      label = `tts_retry_${attempt}`;
    } else {
      const ratio = requestedDurationSec / voiceDurationSec;
      const curWords = spokenText.split(/\s+/).filter(Boolean).length;
      const keep = Math.max(40, Math.floor(curWords * ratio * 1.02));
      spokenText = trimSpokenToWordBudget(
        spokenText.split(/\s+/).filter(Boolean).slice(0, keep).join(" "),
        requestedDurationSec,
        { maxRatio: 1.12 }
      );
      label = `tts_trim_${attempt}`;
    }

    const retryDir = path.join(workDir, label);
    fs.mkdirSync(retryDir, { recursive: true });
    const retry = await audioEngine.resolveAll({
      jobId: `${state.jobId}-dur-fit-${attempt}`,
      topic: angledTopic,
      script: spokenText,
      language,
      styleHint: audioStyleHint || options.styleHint,
      workDir: retryDir,
      dbPath,
    });
    if (!(retry.voice?.localPath && fs.existsSync(retry.voice.localPath))) continue;
    const retryDur = pickVoiceDur(retry.voice.durationSec, retry.voice.localPath);
    voiceCandidates.push({
      audioReport: retry,
      voice: { localPath: retry.voice.localPath, provider: retry.voice.provider },
      durationSec: retryDur,
      spokenText,
      label,
    });
    if (
      !shouldAcceptVoiceDurationRetry({
        kind: short ? "short" : "severe_long",
        prevDur: voiceDurationSec,
        retryDur,
        requestedDurationSec,
      })
    ) {
      lastRetryOvershot = short && retryDur > requestedDurationSec;
      logger.info("Voice duration retry rejected (kept for best-of)", {
        jobId: state.jobId,
        attempt,
        label,
        retryDur,
        keptDurationSec: voiceDurationSec,
        requestedDurationSec,
      });
      continue;
    }
    lastRetryOvershot = false;
    audioReport = retry;
    voice = { localPath: retry.voice.localPath, provider: retry.voice.provider };
    voiceDurationSec = retryDur;
    logger.info("Voice duration converge step", {
      jobId: state.jobId,
      attempt,
      label,
      voiceDurationSec,
      requestedDurationSec,
      severeOvershootSec,
    });
  }

  // Final selection: closest to target across all attempts (tie → slightly longer).
  if (audioMode === "voice") {
    const bestVoice = pickBestVoiceCandidate(voiceCandidates, requestedDurationSec);
    if (bestVoice) {
      if (bestVoice.audioReport !== audioReport) {
        logger.info("Voice best-of-attempts selection", {
          jobId: state.jobId,
          picked: bestVoice.label,
          pickedDurationSec: bestVoice.durationSec,
          keptDurationSec: voiceDurationSec,
          requestedDurationSec,
        });
      }
      audioReport = bestVoice.audioReport;
      voice = bestVoice.voice;
      voiceDurationSec = bestVoice.durationSec;
      spokenText = bestVoice.spokenText;
    }
    providersUsed.tts = voice.provider;
    if (audioReport.voice?.voiceId) providersUsed.tts_voice = audioReport.voice.voiceId;
  }
  if (audioReport.music?.localPath) providersUsed.music = audioReport.music.provider;

  // A voice past the render cap lost its last words (16.92s voice in a 15.8s reel):
  // speed it up ≤12% and rescale the timestamps so captions and cuts stay in sync.
  const renderCapSec = requestedDurationSec + VOICE_OVERSHOOT_RENDER_ALLOWANCE_SEC;
  const { voiceTempoForFit, applyVoiceTempo, scaleVoiceTimings } = await import("../audio/voiceFit.js");
  const tempo =
    audioMode === "voice" ? voiceTempoForFit(voiceDurationSec, renderCapSec - 0.05) : null;
  if (tempo && audioReport.voice) {
    const fittedPath = path.join(workDir, "voice_fit.mp3");
    try {
      await applyVoiceTempo(voice.localPath, fittedPath, tempo);
      const fittedSec = probeAudioDurationSec(fittedPath);
      if (Number.isFinite(fittedSec) && fittedSec > 0) {
        logger.info("Voice tempo-fitted to the render timeline", {
          jobId: state.jobId,
          tempo,
          fromSec: voiceDurationSec,
          toSec: fittedSec,
          renderCapSec,
        });
        audioReport = {
          ...audioReport,
          voice: { ...scaleVoiceTimings(audioReport.voice, tempo), localPath: fittedPath, durationSec: fittedSec },
        };
        voice = { ...voice, localPath: fittedPath };
        voiceDurationSec = fittedSec;
        providersUsed.voice_tempo = String(tempo);
      }
    } catch (err) {
      logger.warn("Voice tempo fit failed; keeping the original voice", { jobId: state.jobId, error: String(err) });
    }
  }

  durationTrace.voiceDurationSec = voiceDurationSec;
  // music_only: timeline = requested duration. voice mode: follow measured voice (±allowance).
  const targetDur =
    audioMode === "music_only"
      ? requestedDurationSec
      : resolveRenderDurationSec({
          voiceDurationSec:
            Number.isFinite(voiceDurationSec) && voiceDurationSec > 0
              ? voiceDurationSec
              : requestedDurationSec,
          requestedDurationSec,
          maxSec: requestedDurationSec + VOICE_OVERSHOOT_RENDER_ALLOWANCE_SEC,
        });
  durationTrace.sceneAllocDurationSec = targetDur;
  const minPerScene = targetDur <= 20 ? 3.5 : targetDur <= 40 ? 3 : 2.8;
  const sceneDurations = allocateSceneDurations(sceneTexts, targetDur, minPerScene);

  // ── 7. Visual Intelligence (plan → free stock/AI/SVG → match/cache) ──
  // M30.1: the cinematic director plans shots and retrieves one asset per shot;
  // CINEMATIC_DIRECTOR=0 (or Virtual Studio mode) keeps the legacy per-scene engine.
  const direction = await import("../direction/pipelineIntegration.js");
  const useDirector = !options.virtualStudioMode && direction.cinematicDirectorEnabled();
  const generateShotImage = (prompt: string, outPath: string) =>
    managers.generateSceneImage(prompt, outPath, { preferPollinations });
  let directed: Awaited<ReturnType<typeof direction.planCinematicProduction>> | null = null;
  let visualReport: import("../visual/types.js").VisualJobReport;
  if (useDirector) {
    const { agentLogEntriesFor } = await import("../direction/agentRoles.js");
    const brandHint = (await import("../content/brands/registry.js")).parseBrandHintTokens(options.styleHint);
    directed = await direction.planCinematicProduction({
      brief: {
        topic: angledTopic,
        language,
        brandId: brandHint.brandId || undefined,
        nicheId: brandHint.nicheId || undefined,
        styleHint: options.styleHint,
        durationSec: targetDur,
        spokenText,
        phrases: audioReport.voice?.phrases,
        words: audioReport.voice?.words,
        storyboard: alignedScenes.map((s) => ({
          sceneNumber: s.sceneNumber,
          shotType: s.shotType,
          visualPrompt: s.visualPrompt,
          text: sceneTexts[s.sceneNumber - 1],
        })),
      },
      jobId: state.jobId,
      workDir,
      fps: 30,
      generateImage: generateShotImage,
    });
    visualReport = directed.visualReport;
    await engine.updateStage(workflowId, "cinematic_direction", {
      shotPlan: direction.cinematicStageSummary(directed),
    });
    for (const phase of ["plan", "assets"] as const) {
      for (const entry of agentLogEntriesFor(directed.sequence, phase)) logAgent(agents, ctx, entry);
    }
  } else {
    const { VisualIntelligenceEngine } = await import("../visual/visualEngine.js");
    const visualEngine = new VisualIntelligenceEngine({ dbPath });
    visualReport = await visualEngine.resolveAll({
      jobId: state.jobId,
      topic: angledTopic,
      language,
      styleHint: options.styleHint,
      scenes: sceneTexts.map((text, i) => ({
        text,
        role: sceneRoleForIndex(i, sceneTexts.length),
      })),
      workDir,
      preferPollinations,
      dbPath,
    });
  }
  const directedShots = directed?.sequence.shots;

  const sceneAssets: Array<{
    text: string;
    imagePath: string;
    durationSec: number;
    role: string;
    prompt: string;
    kenBurns: (typeof visualReport.scenes)[0]["motion"];
    transitionIn: (typeof visualReport.scenes)[0]["transitionIn"];
    overlayText?: string;
    overlayStyle: (typeof visualReport.scenes)[0]["overlayStyle"];
    safeZone: (typeof visualReport.scenes)[0]["safeZone"];
    assetKind: string;
  }> = visualReport.scenes.map((vs, i) => {
    providersUsed[`image_${i + 1}`] = vs.asset.provider;
    const shot = directedShots?.[i];
    const sceneRole = sceneRoleForIndex(i, sceneTexts.length);
    const role: string = shot ? shot.narrativePurpose : sceneRole;
    const prompt = shot
      ? shot.visualAssets[0]?.query || vs.plan.visualIntent
      : alignedScenes[i]?.visualPrompt ||
        buildSceneImagePrompt({
          topic: angledTopic,
          sceneText: sceneTexts[i],
          role: sceneRole,
          styleHint: options.styleHint,
          language,
        });
    return {
      text: shot ? shot.narrationSegment : sceneTexts[i],
      imagePath: vs.asset.localPath,
      durationSec: shot ? shot.durationSec : sceneDurations[i],
      role,
      prompt,
      kenBurns: vs.motion,
      transitionIn: vs.transitionIn,
      overlayText: vs.overlayText,
      overlayStyle: vs.overlayStyle,
      safeZone: vs.safeZone,
      assetKind: vs.asset.kind,
    };
  });

  const liveAssets = sceneAssets.map((s, i) => ({
    sceneNumber: i + 1,
    url: `file://${s.imagePath}`,
    prompt: s.prompt,
    provider: providersUsed[`image_${i + 1}`],
    kind: s.assetKind,
    motion: s.kenBurns,
    attribution: visualReport.scenes[i]?.asset.attribution,
  }));
  const visualOut = assertSuccess(
    "visual_generation",
    await new VisualGeneratorAgent().execute(
      {
        scenes: sceneAssets.map((s, i) => ({
          sceneNumber: i + 1,
          visualPrompt: s.prompt,
          role: s.role,
        })),
        topic: angledTopic,
        language,
        workDir,
        liveAssets: liveAssets.map((a) => ({
          sceneNumber: a.sceneNumber,
          url: a.url,
          prompt: a.prompt,
        })),
        promptHints,
      },
      ctx
    )
  );
  await engine.updateStage(workflowId, "visual_generation", {
    visuals: { assets: liveAssets },
    visualReport: {
      visualScore: visualReport.visualScore,
      visualPassed: visualReport.visualPassed,
      solidFallbackCount: visualReport.solidFallbackCount,
      stockCount: visualReport.stockCount,
      svgCount: visualReport.svgCount,
      aiCount: visualReport.aiCount,
      failReasons: visualReport.failReasons,
      attributions: visualReport.attributions,
    },
    agentVisuals: visualOut,
  });
  logAgent(agents, ctx, {
    stage: "visual_generation",
    agent: "VisualGeneratorAgent",
    status: "ran",
    providerHints: sceneAssets.map((_, i) => providersUsed[`image_${i + 1}`]),
    promptSourceUsed,
  });

  // Background music from Audio Intelligence (mood-matched); fallback procedural
  const totalDur = sceneAssets.reduce((a, s) => {
    const d =
      typeof s.durationSec === "number" && Number.isFinite(s.durationSec) && s.durationSec > 0
        ? s.durationSec
        : 0;
    return a + d;
  }, 0);
  let musicPath = audioReport.music?.localPath || path.join(workDir, "bed.mp3");
  if (!musicPath || !fs.existsSync(musicPath)) {
    const { resolveTrendEpicMusic } = await import("../audio/musicLibrary.js");
    const music = await resolveTrendEpicMusic(
      path.join(workDir, "bed.mp3"),
      Math.max(totalDur, targetDur)
    );
    musicPath = music.localPath;
    providersUsed.music = music.provider;
    audioReport = { ...audioReport, music };
  }
  // music_only: align BGM energy peaks to shot / motion accents (visualize + music, no voice).
  if (audioMode === "music_only" && musicPath && fs.existsSync(musicPath)) {
    try {
      const { motionAccentTimes, renderMotionSyncedMusic } = await import(
        "../audio/musicMotionSync.js"
      );
      const bedDur = Math.max(totalDur, targetDur);
      const accents = motionAccentTimes(
        sceneAssets.map((s) =>
          typeof s.durationSec === "number" && Number.isFinite(s.durationSec) && s.durationSec > 0
            ? s.durationSec
            : 0
        ),
        bedDur
      );
      const syncedPath = path.join(workDir, "bed_motion_synced.mp3");
      const synced = await renderMotionSyncedMusic(musicPath, syncedPath, bedDur, accents);
      musicPath = synced.localPath;
      fs.writeFileSync(
        path.join(workDir, "music_motion_sync.json"),
        JSON.stringify(
          {
            audioMode: "music_only",
            sourceMusic: audioReport.music?.localPath || null,
            provider: audioReport.music?.provider || providersUsed.music || null,
            plan: synced.plan,
          },
          null,
          2
        ),
        "utf8"
      );
      if (audioReport.music) {
        audioReport = {
          ...audioReport,
          music: { ...audioReport.music, localPath: musicPath, durationSec: bedDur },
        };
      }
    } catch (e) {
      logger.warn("music↔motion sync skipped", {
        jobId: state.jobId,
        error: e instanceof Error ? e.message : String(e),
      });
    }
  }

  // Captions: prefer phrase timestamps from TTS; always VN-format for burn-in.
  // Clip to render timeline so Analysis never sees cues past media when voice overshot.
  // VP-90: longer maxChars + min dwell so short reels stay readable.
  const {
    enforceMinCueDwell,
    limitCueLines,
    SUBTITLE_BURN_IN_LINE_CHARS,
    SUBTITLE_DEFAULT_MAX_CHARS,
    SUBTITLE_DEFAULT_MIN_CUE_SEC,
    SUBTITLE_DEFAULT_MAX_CUE_SEC,
  } = await import("../pipeline/subtitleTiming.js");
  const mediaCapSec = targetDur;
  const voiceSyncedSubsRaw =
    audioReport.voice?.phrases?.length
      ? enforceMinCueDwell(
          audioReport.voice.phrases.map((p) => ({
            text: formatBurnInCaption(p.text, SUBTITLE_DEFAULT_MAX_CHARS),
            startSec: p.startSec,
            endSec: p.endSec,
          })),
          SUBTITLE_DEFAULT_MIN_CUE_SEC,
          SUBTITLE_DEFAULT_MAX_CHARS
        )
      : buildVoiceSyncedSubtitles(
          spokenText,
          Math.min(
            Number.isFinite(voiceDurationSec) && voiceDurationSec > 0 ? voiceDurationSec : targetDur,
            mediaCapSec
          ),
          {
            maxChars: SUBTITLE_DEFAULT_MAX_CHARS,
            minCueSec: SUBTITLE_DEFAULT_MIN_CUE_SEC,
            maxCueSec: SUBTITLE_DEFAULT_MAX_CUE_SEC,
          }
        );
  // Clamp first, then re-merge so a media-cap'd stub cue (<min dwell) is not left flashing;
  // last, re-wrap to the burn-in line width (≤2 lines per cue).
  const voiceSyncedSubsBuilt = limitCueLines(
    enforceMinCueDwell(
      clampSubtitleCuesToMediaCap(voiceSyncedSubsRaw, mediaCapSec),
      SUBTITLE_DEFAULT_MIN_CUE_SEC,
      SUBTITLE_DEFAULT_MAX_CHARS
    ),
    SUBTITLE_BURN_IN_LINE_CHARS,
    SUBTITLE_DEFAULT_MIN_CUE_SEC
  );
  // music_only: no narration burn-in — algorithm motion + epic bed carry the reel.
  const voiceSyncedSubs = audioMode === "music_only" ? [] : voiceSyncedSubsBuilt;
  const srtPath = path.join(workDir, "subs.srt");
  {
    const lines: string[] = [];
    voiceSyncedSubs.forEach((c, i) => {
      lines.push(String(i + 1));
      lines.push(`${formatSrtTimestamp(c.startSec)} --> ${formatSrtTimestamp(c.endSec)}`);
      lines.push(c.text);
      lines.push("");
    });
    fs.writeFileSync(srtPath, lines.join("\n"), "utf8");
  }
  durationTrace.subtitleEndSec = voiceSyncedSubs.reduce((m, c) => {
    const e = c.endSec;
    const end = typeof e === "number" && Number.isFinite(e) && e > 0 ? e : 0;
    return Math.max(m, end);
  }, 0);
  // Word-level highlight track (JSON) for dashboard / future ASS karaoke
  if (audioReport.voice?.words?.length) {
    fs.writeFileSync(
      path.join(workDir, "words.json"),
      JSON.stringify(audioReport.voice.words, null, 2),
      "utf8"
    );
  }

  // ── 8. Video generation (FFmpeg compose — free local, or M15.6V Virtual Studio) ──
  await ensureActive();
  db.prepare(`UPDATE video_jobs SET status = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?`).run(
    "generating_video",
    state.jobId
  );

  const outputPath = path.join(workDir, "final.mp4");
  const mixHints = AudioIntelligenceEngine.mixFilterFor(audioReport);

  let renderJobId = `vp-${state.jobId}`;
  let videoComposeProvider = "ffmpeg_local";

  if (options.virtualStudioMode) {
    const vpMode =
      options.virtualStudioMode === "true3d"
        ? "true3d"
        : options.virtualStudioMode === "2.5d"
          ? "2.5d"
          : "2.5d";
    const { produceViaVirtualStudio } = await import("../virtualProduction/pipelineHook.js");
    const { muxAudioOntoVideo } = await import("../virtualProduction/framesToMp4.js");
    const vpDur = Math.min(Math.max(4, Math.round(requestedDurationSec)), 12);
    const vp = await produceViaVirtualStudio(
      {
        topic: angledTopic,
        durationSec: vpDur,
        mode: vpMode,
        script: spokenText,
        jobId: `vp-${state.jobId}`,
        useFreeLlm: true,
        promptCraftHint: promptPack.hints.vsCameraHint,
      },
      ctx
    );
    durationTrace.renderTimelineSec =
      typeof vp.result.plan.durationSec === "number" && Number.isFinite(vp.result.plan.durationSec)
        ? vp.result.plan.durationSec
        : vpDur;
    await muxAudioOntoVideo({
      videoPath: vp.result.outputPath,
      outputPath,
      voicePath: audioMode === "voice" && voice.localPath ? voice.localPath : undefined,
      musicPath,
      musicVolume: mixHints.musicVolume,
    });
    renderJobId = vp.result.jobId;
    videoComposeProvider = "virtual_studio_ffmpeg";
    providersUsed.virtualStudio = vpMode;
    markStageReady(orch.collab, {
      fromAgent: "StoryboardAgent",
      toAgent: "VideoGeneratorAgent",
      key: "cameraPlanHints",
      payload: vp.storyboardHints,
    });
  } else {
    const scenes: RenderScene[] = sceneAssets.map((s, idx) => ({
      sceneNumber: idx + 1,
      type: "image" as const,
      mediaPath: s.imagePath,
      durationSec: s.durationSec,
      transition: s.transitionIn || (idx === 0 ? "none" : "fade"),
      kenBurns: s.kenBurns,
      overlayText: s.overlayText,
      overlayStyle: s.overlayStyle,
      safeZone: s.safeZone,
    }));
    durationTrace.renderTimelineSec = scenes.reduce((a, s) => {
      const d =
        typeof s.durationSec === "number" && Number.isFinite(s.durationSec) && s.durationSec > 0
          ? s.durationSec
          : 0;
      return a + d;
    }, 0);

    // M17: share one RenderJobManager with API (unified adaptive concurrency queue).
    const { getSharedRenderJobManager } = await import("../perf/sharedRenderManager.js");
    const { resolveAdaptiveConcurrency } = await import("../perf/adaptiveConcurrency.js");
    const renders = getSharedRenderJobManager();
    renderJobId = await renders.createJob(state.jobId, {
      width: 1080,
      height: 1920,
      fps: 30,
      scenes,
      audio: {
        voiceoverPath:
          audioMode === "voice" && voice.localPath && fs.existsSync(voice.localPath)
            ? voice.localPath
            : undefined,
        musicPath,
        musicVolume: mixHints.musicVolume,
        duckUnderVoice: audioMode === "voice" ? mixHints.duckUnderVoice : false,
        voiceDurationSec: audioMode === "voice" ? voiceDurationSec : undefined,
        timelineSec: targetDur,
        advancedMix: audioMode === "voice",
      },
      subtitles: voiceSyncedSubs,
      outputPath,
      ...(directed ? { directed: { sequence: directed.sequence, workDir } } : {}),
    });
    if (directed) videoComposeProvider = "cinematic_director_ffmpeg";

    const pollMs = resolveAdaptiveConcurrency().renderPollDeadlineMs;
    const deadline = Date.now() + pollMs;
    let status = "queued";
    while (Date.now() < deadline) {
      const row = db
        .prepare(`SELECT status, error, output_url FROM render_jobs WHERE id = ?`)
        .get(renderJobId) as { status: string; error: string | null; output_url: string | null } | undefined;
      status = row?.status || "missing";
      if (status === "completed") break;
      if (status === "failed" || status === "cancelled") {
        throw new Error(`Render failed: ${row?.error || status}`);
      }
      await new Promise((r) => setTimeout(r, 1000));
    }
    if (status !== "completed") throw new Error(`Render timeout status=${status}`);
  }

  if (!fs.existsSync(outputPath)) {
    throw new Error(`Output MP4 missing at ${outputPath}`);
  }

  // M30.1: inspect the real final MP4; targeted shot revisions (≤2 rounds) before legacy QA.
  let cinematicQa: Awaited<ReturnType<typeof direction.runCinematicQaLoop>> | null = null;
  if (directed) {
    const { agentLogEntriesFor } = await import("../direction/agentRoles.js");
    for (const entry of agentLogEntriesFor(directed.sequence, "render")) logAgent(agents, ctx, entry);
    await ensureActive();
    try {
      cinematicQa = await direction.runCinematicQaLoop({
        sequence: directed.sequence,
        outputPath,
        workDir,
        targetDurationSec: requestedDurationSec,
        generateImage: generateShotImage,
        render: {
          audio: {
            voiceoverPath:
              audioMode === "voice" && voice.localPath && fs.existsSync(voice.localPath)
                ? voice.localPath
                : undefined,
            musicPath,
            musicVolume: mixHints.musicVolume,
            duckUnderVoice: audioMode === "voice" ? mixHints.duckUnderVoice : false,
            voiceDurationSec: audioMode === "voice" ? voiceDurationSec : undefined,
            timelineSec: targetDur,
            advancedMix: audioMode === "voice",
          },
          subtitles: voiceSyncedSubs,
          width: 1080,
          height: 1920,
          fps: 30,
        },
      });
      directed = { ...directed, sequence: cinematicQa.sequence };
    } catch (e) {
      logger.warn("cinematic QA unavailable", { jobId: state.jobId, error: e instanceof Error ? e.message : String(e) });
    }
    await engine.updateStage(workflowId, "cinematic_qa", {
      cinematicQa: cinematicQa ? direction.cinematicQaStageSummary(cinematicQa) : { available: false },
    });
    for (const entry of agentLogEntriesFor(directed.sequence, "qa")) logAgent(agents, ctx, entry);
  }

  const videoOut = assertSuccess(
    "video_generation",
    await new VideoGeneratorAgent().execute(
      {
        assets: liveAssets.map((a) => ({ sceneNumber: a.sceneNumber, url: a.url })),
        composedOutput: {
          path: outputPath,
          provider: videoComposeProvider,
          jobId: renderJobId,
        },
        liveClips: [
          {
            sceneNumber: 1,
            clipUrl: `file://${outputPath}`,
            provider: videoComposeProvider,
            jobId: renderJobId,
          },
        ],
      },
      ctx
    )
  );
  markStageReady(orch.collab, {
    fromAgent: "VideoGeneratorAgent",
    toAgent: "QAInspectorAgent",
    key: "clips",
    payload: videoOut.clips,
  });
  const leadAudioPath =
    audioMode === "music_only"
      ? musicPath
      : voice.localPath && fs.existsSync(voice.localPath)
        ? voice.localPath
        : musicPath;
  const leadDurationSec =
    audioMode === "music_only"
      ? targetDur
      : Number.isFinite(voiceDurationSec) && voiceDurationSec > 0
        ? voiceDurationSec
        : targetDur;
  await engine.updateStage(workflowId, "video_generation", {
    clips: {
      clips: videoOut.clips,
    },
    renderJobId,
    outputPath,
    voice: {
      voice: {
        audioUrl: `file://${leadAudioPath}`,
        subtitleUrl: `file://${srtPath}`,
        durationSec: leadDurationSec,
        voiceId: audioMode === "music_only" ? "music_only_epic_trend" : audioReport.voice?.voiceId,
      },
    },
    audioMode,
    audioReport: {
      audioScore: audioReport.audioScore,
      audioPassed: audioReport.audioPassed,
      mix: audioReport.mix,
      attributions: audioReport.attributions,
    },
    voiceProvider: audioMode === "music_only" ? providersUsed.music || "ffmpeg_local" : voice.provider,
    audioEngine: "AudioIntelligenceEngine",
  });
  logAgent(agents, ctx, {
    stage: "video_generation",
    agent: "VideoGeneratorAgent",
    status: "ran",
    providerHints: [
      videoComposeProvider,
      providersUsed.virtualStudio || providersUsed.music || "ffmpeg_local",
      audioMode === "music_only" ? "music_only" : voice.provider,
    ],
  });

  // ── 8. QA (technical + visual + audio + content gates — fail ≠ success) ──
  await ensureActive();
  // Re-score audio against final MP4 duration
  const { runAudioGates } = await import("../audio/audioScore.js");
  const finalAudioGates = await runAudioGates(
    audioMode === "music_only"
      ? {
          musicPath,
          mixedPath: outputPath,
          musicDurationSec: probeAudioDurationSec(musicPath) || targetDur,
          videoDurationSec: probeAudioDurationSec(outputPath) || undefined,
          musicOnly: true,
        }
      : {
          voicePath: voice.localPath,
          mixedPath: outputPath,
          voiceDurationSec,
          videoDurationSec: probeAudioDurationSec(outputPath) || undefined,
          phrases: audioReport.voice?.phrases,
        }
  );
  audioReport.gates = finalAudioGates.gates;
  audioReport.audioScore = finalAudioGates.audioScore;
  audioReport.audioPassed = finalAudioGates.audioPassed;
  audioReport.failReasons = finalAudioGates.failReasons;
  fs.writeFileSync(
    path.join(workDir, "audio_report.json"),
    JSON.stringify(audioReport, null, 2),
    "utf8"
  );

  let qualityScore: number | undefined;
  let productionSuccess = false;
  let qaResults: Array<{ checkType: string; passed: boolean; details: string }> = [];
  try {
    const { evaluateFinalMp4Gate } = await import("../rendering/finalMp4Gate.js");
    const finalGate = await evaluateFinalMp4Gate({
      videoPath: outputPath,
      visualScore: visualReport.visualScore,
      visualPassed: visualReport.visualPassed,
      stockCount: visualReport.stockCount,
      svgCount: visualReport.svgCount,
      solidFallbackCount: visualReport.solidFallbackCount,
      sceneCount: visualReport.scenes.length,
      failReasons: visualReport.failReasons,
      // M15.4: absolute window + exact user-target match (±1s) — no silent short success
      minDurationSec: Math.max(8, requestedDurationSec - DURATION_MATCH_TOLERANCE_SEC),
      maxDurationSec: Math.min(180, requestedDurationSec + DURATION_MATCH_TOLERANCE_SEC),
      targetDurationSec: requestedDurationSec,
      durationToleranceSec: DURATION_MATCH_TOLERANCE_SEC,
    });
    durationTrace.ffprobeDurationSec = finalGate.durationSec;
    const traced = findFirstDurationDivergence(durationTrace);
    Object.assign(durationTrace, traced);
    fs.writeFileSync(
      path.join(workDir, "duration_trace.json"),
      JSON.stringify(durationTrace, null, 2),
      "utf8"
    );
    const mismatch = durationMismatchReason(finalGate.durationSec, requestedDurationSec);
    const gateFails = [...finalGate.failReasons];
    if (mismatch && !gateFails.some((r) => r.startsWith("duration_target_mismatch"))) {
      gateFails.push(mismatch);
    }
    const durationOk = !mismatch;
    const qc = new QualityChecker();
    const report = await qc.check(outputPath, {
      visualScore: visualReport.visualScore,
      visualPassed: visualReport.visualPassed,
      solidFallbackCount: visualReport.solidFallbackCount,
      stockCount: visualReport.stockCount,
      svgCount: visualReport.svgCount,
      sceneCount: visualReport.scenes.length,
      failReasons: visualReport.failReasons,
      audioScore: audioReport.audioScore,
      audioPassed: audioReport.audioPassed,
      audioFailReasons: audioReport.failReasons,
      contentScore: contentReport.scores.overall,
      contentPassed: contentReport.contentPassed,
      contentFailReasons: contentReport.failReasons,
      finalMp4Passed: finalGate.passed && durationOk,
      finalMp4FailReasons: gateFails,
    });
    qualityScore =
      typeof report.overallScore === "number" && Number.isFinite(report.overallScore)
        ? report.overallScore
        : undefined;
    productionSuccess =
      report.productionSuccess === true &&
      visualReport.visualPassed &&
      audioReport.audioPassed &&
      contentReport.contentPassed &&
      finalGate.passed &&
      durationOk &&
      (!directed || cinematicQa?.report.passed === true);
    qaResults = (report.results || []).map((c) => ({
      checkType: c.checkId || c.checkType || "check",
      passed: c.passed !== false,
      details: c.details || `${c.category}:${c.severity}`,
    }));
    if (directed) qaResults.push(direction.cinematicQaCheck(cinematicQa?.report ?? null));
  } catch (e) {
    logger.warn("Quality check soft-failed", {
      error: e instanceof Error ? e.message : String(e),
    });
    productionSuccess = false;
    qaResults = [
      {
        checkType: "file_exists",
        passed: fs.existsSync(outputPath),
        details: "QualityChecker unavailable; file presence alone is NOT success",
      },
      {
        checkType: "visual_score_gate",
        passed: visualReport.visualPassed,
        details: `visualScore=${visualReport.visualScore}`,
      },
      {
        checkType: "audio_score_gate",
        passed: audioReport.audioPassed,
        details: `audioScore=${audioReport.audioScore}`,
      },
      {
        checkType: "content_score_gate",
        passed: contentReport.contentPassed,
        details: `contentScore=${contentReport.scores.overall}`,
      },
    ];
  }
  const qaAgentOut = assertSuccess(
    "qa",
    await new QAInspectorAgent().execute(
      {
        videoJobId: state.jobId,
        checks: [
          "resolution",
          "fps",
          "audio",
          "duration",
          "black_frames",
          "visual_score",
          "audio_score",
          "content_score",
        ],
        videoPath: outputPath,
        expectedDurationSec: requestedDurationSec,
        actualDurationSec: durationTrace.ffprobeDurationSec ?? voiceDurationSec,
        liveResults: qaResults,
        productionSuccess,
        visualPassed: visualReport.visualPassed,
        audioPassed: audioReport.audioPassed,
        contentPassed: contentReport.contentPassed,
        subtitleEndSec: durationTrace.subtitleEndSec,
        mediaDurationSec: durationTrace.ffprobeDurationSec ?? voiceDurationSec,
      },
      ctx
    )
  );
  const qaPassed =
    productionSuccess &&
    qaAgentOut.passed &&
    (qaResults.length ? qaResults.every((r) => r.passed) : true);
  const selfImprove = applySelfImproveFromQa({
    jobId: state.jobId,
    qaPassed,
    results: qaResults.length ? qaResults : qaAgentOut.results,
  });
  if (selfImprove) {
    orch.collab.lessons = selfImprove.promptPatches;
    markStageReady(orch.collab, {
      fromAgent: "QAInspectorAgent",
      toAgent: "ScriptwriterAgent",
      key: "lessons",
      payload: selfImprove,
      note: "self-improve patches from QA fails",
    });
  }
  markStageReady(orch.collab, {
    fromAgent: "QAInspectorAgent",
    toAgent: "GrowthOptimizerAgent",
    key: "qa",
    payload: { passed: qaPassed, qualityScore },
  });
  await engine.updateStage(workflowId, "qa", {
    qa: {
      results: qaResults.length ? qaResults : qaAgentOut.results,
      passed: qaPassed,
      qualityScore,
      visualScore: visualReport.visualScore,
      visualPassed: visualReport.visualPassed,
      audioScore: audioReport.audioScore,
      audioPassed: audioReport.audioPassed,
      contentScore: contentReport.scores.overall,
      contentPassed: contentReport.contentPassed,
      productionSuccess,
      selfImprove,
    },
  });
  logAgent(agents, ctx, {
    stage: "qa",
    agent: "QAInspectorAgent",
    status: "ran",
    providerHints: ["ffmpeg_ffprobe", "visual_score", "audio_score", "content_score"],
  });

  // ── 9. Metadata / Growth ──
  await ensureActive();
  const metaOut = assertSuccess(
    "metadata",
    await new GrowthOptimizerAgent().execute(
      { topic: angledTopic, script: scriptText, platform: "tiktok", language, promptHints },
      ctx
    )
  );
  markStageReady(orch.collab, {
    fromAgent: "GrowthOptimizerAgent",
    toAgent: "AnalyticsMarker",
    key: "metadata",
    payload: metaOut,
  });
  await engine.updateStage(workflowId, "metadata", { metadata: metaOut });
  logAgent(agents, ctx, {
    stage: "metadata",
    agent: "GrowthOptimizerAgent",
    status: "ran",
    providerHints: ["free_local"],
    promptSourceUsed,
  });

  // ── Analytics marker (social publish is /api/publish + publishing/, not pipeline agents) ──
  await engine.updateStage(workflowId, "analytics", {
    analytics: { queued: true, note: "Growth capture deferred to analytics service" },
    agentLog: agents,
    providersUsed,
    outputPath,
    collaboration: {
      handoffCount: orch.collab.handoffs.length,
      lessons: orch.collab.lessons || [],
      durationTargetSec: orch.collab.durationTargetSec,
    },
  });
  logAgent(agents, ctx, {
    stage: "analytics",
    agent: "AnalyticsMarker",
    status: "ran",
  });

  quotas.assertZeroSpend();
  // Visual/quality fail = not success (MP4 may exist for inspection, status reflects gate)
  const finalStatus = productionSuccess ? "completed" : "qa_failed";
  if (productionSuccess) {
    quotas.incrementDailyProduced();
  }
  db.prepare(`UPDATE video_jobs SET status = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?`).run(
    finalStatus,
    state.jobId
  );

  fs.writeFileSync(
    path.join(workDir, "manifest.json"),
    JSON.stringify(
      {
        jobId: state.jobId,
        workflowId,
        renderJobId,
        topic,
        language,
        mode,
        script: scriptText,
        providersUsed,
        promptIntelligence: promptPack.provenance,
        outputPath,
        qualityScore,
        visualScore: visualReport.visualScore,
        visualPassed: visualReport.visualPassed,
        audioScore: audioReport.audioScore,
        audioPassed: audioReport.audioPassed,
        contentScore: contentReport.scores.overall,
        contentPassed: contentReport.contentPassed,
        contentStyle: contentReport.selectedScript.style,
        productionSuccess,
        solidFallbackCount: visualReport.solidFallbackCount,
        attributions: [...visualReport.attributions, ...audioReport.attributions],
        voiceId: audioReport.voice?.voiceId,
        voiceDurationSec,
        sceneDurationsSec: directed ? directed.sequence.shots.map((s) => s.durationSec) : sceneDurations,
        requestedDurationSec,
        durationTrace,
        renderEngine: directed ? "cinematic_director_m30.1" : options.virtualStudioMode ? "virtual_studio" : "legacy_scenes",
        cinematic: directed
          ? {
              plan: direction.cinematicStageSummary(directed),
              qa: cinematicQa ? direction.cinematicQaStageSummary(cinematicQa) : null,
            }
          : undefined,
        agentLog: agents,
        spentCents: 0,
        freeOnlyLive: true,
        createdAt: new Date().toISOString(),
      },
      null,
      2
    ),
    "utf8"
  );

  logger.info("Free live pipeline finished", {
    workflowId,
    jobId: state.jobId,
    outputPath,
    productionSuccess,
    visualScore: visualReport.visualScore,
    audioScore: audioReport.audioScore,
    contentScore: contentReport.scores.overall,
    status: finalStatus,
    agents: agents.map((a) => `${a.agent}:${a.status}`),
    providersUsed,
  });

  return {
    workflowId,
    jobId: state.jobId,
    agents,
    outputPath,
    providersUsed,
    qualityScore,
    visualScore: visualReport.visualScore,
    visualPassed: visualReport.visualPassed,
    audioScore: audioReport.audioScore,
    audioPassed: audioReport.audioPassed,
    contentScore: contentReport.scores.overall,
    contentPassed: contentReport.contentPassed,
    productionSuccess,
    script: scriptText,
    spentCents: 0,
    voiceDurationSec,
    sceneDurationsSec: sceneDurations,
    promptIntelligence: promptPack.provenance,
  };
}
