/**
 * Legacy API Sub-Router — Virtual Studio, Production QA, Creative, Strategy, Continuity, Cinematic & Learning.
 */
import { canAccessResource } from "../../security/ownership.js";
import { virtualStudioNumericBody } from "../../utils/virtualStudioBody.js";
import { probeHardware } from "../../perf/hardwareProbe.js";
import type { LegacyApiRouteContext, LegacyApiSubRouterModule } from "./types.js";

export async function handleStudioCreativeRoutes(ctx: LegacyApiRouteContext): Promise<boolean> {
  const { req, res, path, method, user, getVideoJobOwner } = ctx;

  // ── M15.6V / M19 Virtual Studio ──
  if (path === "/api/virtual-studio/status" && method === "GET") {
    const { assertNoThirteenthAgent, VIRTUAL_PRODUCTION_AGENT_MAP } = await import(
      "../../virtualProduction/agentMapping.js"
    );
    const { listVirtualStudioOutputs } = await import("../../virtualProduction/studio.js");
    const { listScenes } = await import("../../virtualProduction/sceneStudio.js");
    const { probeVpHardware } = await import("../../virtualProduction/hardwareCaps.js");
    try {
      assertNoThirteenthAgent();
    } catch (e) {
      res.status(500).json({ error: e instanceof Error ? e.message : String(e) });
      return true;
    }
    const hardware = probeVpHardware({
      gpuName: process.env.VP_GPU_NAME || "NVIDIA GeForce GTX 1660",
      gpuVramMiB: Number(process.env.VP_GPU_VRAM_MIB) || 6144,
    });
    res.json({
      milestone: "M19",
      modules: [
        "A-world",
        "B-camera",
        "C-plan",
        "D-freellm",
        "E-2.5d",
        "F-true3d",
        "G-timeline",
        "H-ffmpeg",
        "I-ui",
        "J-agents",
        "M19-engines",
        "M19-scene-io",
        "M19-prompt-to-world",
      ],
      engines: [
        "VirtualWorldEngine",
        "VirtualCameraEngine",
        "VirtualLightingEngine",
        "VirtualAssetSystem",
        "VirtualRenderEngine",
        "VirtualAnimationEngine",
      ],
      agentMap: VIRTUAL_PRODUCTION_AGENT_MAP,
      agentCount: (await import("../../agents/agentRegistry.js")).expectedAgentCount(),
      outputs: listVirtualStudioOutputs().slice(0, 20),
      scenes: listScenes().slice(0, 20),
      hardware,
      honesty: {
        offlineRenderer: "cpu_software",
        gpuOffline: "unimplemented",
        interactiveViewport: "real_projection",
        mode25d: "parallax_not_mesh_perspective",
      },
    });
    return true;
  }

  if (path === "/api/virtual-studio/plan" && method === "POST") {
    const { previewCameraPlan } = await import("../../virtualProduction/studio.js");
    try {
      const body = virtualStudioNumericBody(req.body as Record<string, unknown>, {
        defaultDurationSec: 6,
      });
      const plan = await previewCameraPlan({
        topic: body.topic,
        durationSec: body.durationSec,
        mode: body.mode,
        fps: body.fps,
        width: body.width,
        height: body.height,
        script: body.script,
        useFreeLlm: body.useFreeLlm,
      });
      res.json({ plan });
    } catch (e) {
      res.status(400).json({ error: e instanceof Error ? e.message : String(e) });
    }
    return true;
  }

  if (path === "/api/virtual-studio/produce" && method === "POST") {
    const { produceViaVirtualStudio } = await import("../../virtualProduction/pipelineHook.js");
    const { VirtualStudioComposeError } = await import("../../virtualProduction/types.js");
    try {
      const body = virtualStudioNumericBody(req.body as Record<string, unknown>, {
        defaultDurationSec: 4,
      });
      const out = await produceViaVirtualStudio({
        topic: body.topic,
        durationSec: body.durationSec,
        mode: body.mode,
        fps: body.fps,
        width: body.width,
        height: body.height,
        script: body.script,
        useFreeLlm: body.useFreeLlm,
        jobId: body.jobId,
      });
      res.status(201).json({
        ok: true,
        status: "completed",
        jobId: out.result.jobId,
        outputPath: out.result.outputPath,
        mode: out.result.mode,
        durationSec: out.result.durationSec,
        ffprobeDurationSec: out.result.ffprobeDurationSec,
        frameCount: out.result.frameCount,
        plan: out.result.plan,
        storyboardHints: out.storyboardHints,
        videoClips: out.videoGeneratorOutput.data?.clips || [],
        providerHints: out.result.providerHints,
        mappedAgent: "VideoGeneratorAgent",
        gatePassed: out.result.gatePassed !== false,
        spentCents: 0,
      });
    } catch (e) {
      if (e instanceof VirtualStudioComposeError) {
        res.status(422).json({
          ok: false,
          status: "failed",
          error: e.message,
          failReasons: e.failReasons,
          jobId: e.jobId,
          outputPath: e.outputPath,
          spentCents: 0,
        });
        return true;
      }
      res.status(500).json({
        ok: false,
        status: "failed",
        error: e instanceof Error ? e.message : String(e),
      });
    }
    return true;
  }

  if (
    (path === "/api/virtual-studio/outputs" || path === "/api/virtual-studio/list") &&
    method === "GET"
  ) {
    const { listVirtualStudioOutputs } = await import("../../virtualProduction/studio.js");
    res.json({ outputs: listVirtualStudioOutputs() });
    return true;
  }

  if (path.match(/^\/api\/virtual-studio\/video\/[^/]+$/) && method === "GET") {
    const jobId = decodeURIComponent(path.split("/").pop() || "");
    const { resolveVirtualStudioVideoPath } = await import("../../virtualProduction/studio.js");
    const resolved = resolveVirtualStudioVideoPath(jobId);
    if (!resolved) {
      res.status(404).json({ error: "Virtual Studio video not found" });
      return true;
    }
    if (typeof res.sendFile === "function") {
      res.sendFile(resolved, "video/mp4");
    } else {
      res.status(200).json({
        path: resolved,
        note: "sendFile not wired — open path locally",
      });
    }
    return true;
  }

  // ── M19 scene graph / engines ──
  if (path === "/api/virtual-studio/scenes" && method === "GET") {
    const { listScenes } = await import("../../virtualProduction/sceneStudio.js");
    res.json({ scenes: listScenes() });
    return true;
  }

  if (path === "/api/virtual-studio/scene" && method === "POST") {
    const { createAndSaveScene, putScene } = await import("../../virtualProduction/sceneStudio.js");
    try {
      if (req.body?.scene && typeof req.body.scene === "object") {
        const out = putScene(req.body.scene);
        res.status(201).json({ ok: true, scene: out.scene, path: out.path });
        return true;
      }
      const out = createAndSaveScene({
        topic: String(req.body?.topic || "studio"),
        mode: req.body?.mode === "2.5d" ? "2.5d" : "true3d",
        durationSec: Number(req.body?.durationSec) || undefined,
        width: Number(req.body?.width) || undefined,
        height: Number(req.body?.height) || undefined,
        fps: Number(req.body?.fps) || undefined,
        name: req.body?.name ? String(req.body.name) : undefined,
      });
      res.status(201).json({ ok: true, scene: out.scene, path: out.path });
    } catch (e) {
      res.status(400).json({ ok: false, error: e instanceof Error ? e.message : String(e) });
    }
    return true;
  }

  if (path.match(/^\/api\/virtual-studio\/scene\/[^/]+$/) && method === "GET") {
    const id = decodeURIComponent(path.split("/").pop() || "");
    const { getScene } = await import("../../virtualProduction/sceneStudio.js");
    try {
      res.json({ ok: true, scene: getScene(id) });
    } catch (e) {
      res.status(404).json({ ok: false, error: e instanceof Error ? e.message : String(e) });
    }
    return true;
  }

  if (path.match(/^\/api\/virtual-studio\/scene\/[^/]+\/preview-frame$/) && method === "POST") {
    const id = decodeURIComponent(path.split("/")[4] || "");
    const { previewSceneFrame } = await import("../../virtualProduction/sceneStudio.js");
    try {
      const frame = await previewSceneFrame({
        sceneId: id,
        scene: req.body?.scene,
        timeSec: Number(req.body?.timeSec) || 0,
        width: Number(req.body?.width) || undefined,
        height: Number(req.body?.height) || undefined,
      });
      res.json({ ok: true, ...frame });
    } catch (e) {
      res.status(400).json({ ok: false, error: e instanceof Error ? e.message : String(e) });
    }
    return true;
  }

  if (path.match(/^\/api\/virtual-studio\/scene\/[^/]+\/render$/) && method === "POST") {
    const id = decodeURIComponent(path.split("/")[4] || "");
    const { renderSceneJob } = await import("../../virtualProduction/sceneStudio.js");
    const { VirtualStudioComposeError } = await import("../../virtualProduction/types.js");
    try {
      const out = await renderSceneJob({
        sceneId: id,
        scene: req.body?.scene,
        jobId: req.body?.jobId ? String(req.body.jobId) : undefined,
      });
      res.status(201).json({ ok: true, status: "completed", ...out });
    } catch (e) {
      if (e instanceof VirtualStudioComposeError) {
        res.status(422).json({
          ok: false,
          status: "failed",
          error: e.message,
          failReasons: e.failReasons,
          jobId: e.jobId,
          outputPath: e.outputPath,
          spentCents: 0,
        });
        return true;
      }
      res.status(500).json({ ok: false, status: "failed", error: e instanceof Error ? e.message : String(e) });
    }
    return true;
  }

  if (path === "/api/virtual-studio/prompt-to-world" && method === "POST") {
    const { promptToWorld } = await import("../../virtualProduction/promptToWorld.js");
    try {
      const out = await promptToWorld({
        prompt: String(req.body?.prompt || req.body?.topic || ""),
        language: String(req.body?.language || "vi"),
        durationSec: Number(req.body?.durationSec) || 4,
        mode: req.body?.mode === "2.5d" ? "2.5d" : "true3d",
        mock: req.body?.mock !== false,
        persist: req.body?.persist !== false,
      });
      res.status(201).json({ ok: true, ...out, spentCents: 0 });
    } catch (e) {
      res.status(500).json({ ok: false, error: e instanceof Error ? e.message : String(e) });
    }
    return true;
  }

  if (path === "/api/virtual-studio/storyboard-to-scenes" && method === "POST") {
    const { storyboardToScenes } = await import("../../virtualProduction/storyboardToScenes.js");
    try {
      const out = storyboardToScenes({
        topic: String(req.body?.topic || "storyboard"),
        beats: req.body?.beats,
        mode: req.body?.mode === "2.5d" ? "2.5d" : "true3d",
        persist: req.body?.persist !== false,
      });
      res.status(201).json({ ok: true, ...out, spentCents: 0 });
    } catch (e) {
      res.status(500).json({ ok: false, error: e instanceof Error ? e.message : String(e) });
    }
    return true;
  }

  // ── M20 Production Quality Intelligence ──
  if (path === "/api/production-qa/status" && method === "GET") {
    const { listReports } = await import("../../productionQa/store.js");
    const {
      PRODUCTION_QA_ENGINE_VERSION,
      PRODUCTION_QA_RUBRIC_VERSION,
      PRESERVED_M15_ANALYZER_VERSION,
      PRESERVED_M15_RUBRIC_VERSION,
    } = await import("../../productionQa/types.js");
    const { PRODUCTION_QA_AGENT_MAP, PRODUCTION_QA_SUPPORT_AGENTS } = await import(
      "../../productionQa/rubrics.js"
    );
    const { expectedAgentCount } = await import("../../agents/agentRegistry.js");
    res.json({
      milestone: "M20",
      engineVersion: PRODUCTION_QA_ENGINE_VERSION,
      rubricVersion: PRODUCTION_QA_RUBRIC_VERSION,
      preservedM15: {
        analyzerVersion: PRESERVED_M15_ANALYZER_VERSION,
        rubricVersion: PRESERVED_M15_RUBRIC_VERSION,
      },
      agentCount: expectedAgentCount(),
      agentMapping: { ...PRODUCTION_QA_AGENT_MAP, ...PRODUCTION_QA_SUPPORT_AGENTS },
      spendCents: 0,
      features: {
        ffmpegMeasuredFirst: true,
        ocrAsr: "NOT_CONNECTED",
        separateVirtualSceneInspector: true,
        m15CalibrationPreserved: true,
        m18IdempotentSafeFixes: true,
        noThirteenthAgent: true,
        evidenceKinds: ["measured", "heuristic", "subjective", "unavailable", "mocked"],
      },
      recentReports: listReports(20),
    });
    return true;
  }

  if (path === "/api/production-qa/reports" && method === "GET") {
    const { listReports, loadReport } = await import("../../productionQa/store.js");
    const summaries = listReports(40);
    const full = req.query?.full === "1" || req.query?.full === "true";
    if (!full) {
      res.json({ reports: summaries });
      return true;
    }
    res.json({
      reports: summaries.map((s) => loadReport(s.id)).filter(Boolean),
    });
    return true;
  }

  if (path.startsWith("/api/production-qa/reports/") && method === "GET") {
    const { loadReport } = await import("../../productionQa/store.js");
    const id = path.replace("/api/production-qa/reports/", "").split("/")[0];
    const report = loadReport(id);
    if (!report) {
      res.status(404).json({ error: "Production QA report not found" });
      return true;
    }
    res.json({ report });
    return true;
  }

  if (path === "/api/production-qa/run" && method === "POST") {
    const { ProductionQualityIntelligenceCore } = await import(
      "../../productionQa/productionQualityIntelligenceCore.js"
    );
    const videoPath = req.body?.videoPath ? String(req.body.videoPath) : undefined;
    const workDir = req.body?.workDir ? String(req.body.workDir) : undefined;
    const videoJobId = req.body?.videoJobId ? String(req.body.videoJobId) : undefined;
    if (videoJobId && user) {
      const owner = getVideoJobOwner(videoJobId);
      if (owner && canAccessResource(user, owner) === "deny") {
        res.status(404).json({ error: "Video job not found" });
        return true;
      }
    }
    const core = new ProductionQualityIntelligenceCore();
    const report = await core.run({
      videoPath,
      workDir,
      videoJobId,
      subsPath: req.body?.subsPath ? String(req.body.subsPath) : undefined,
      script: req.body?.script ? String(req.body.script) : undefined,
      storyboardJson: req.body?.storyboardJson,
      sceneJsonPath: req.body?.sceneJsonPath ? String(req.body.sceneJsonPath) : undefined,
      virtualStudio: !!req.body?.virtualStudio,
      expectedDurationSec:
        typeof req.body?.expectedDurationSec === "number"
          ? req.body.expectedDurationSec
          : undefined,
      contentFailReasons: Array.isArray(req.body?.contentFailReasons)
        ? req.body.contentFailReasons.map(String)
        : undefined,
      applySafeFixes: !!req.body?.applySafeFixes,
      mocked: !!req.body?.mocked,
      tenantUserId: user?.id,
    });
    res.json({
      report: {
        id: report.id,
        overallStatus: report.overallStatus,
        overallScore: report.overallScore,
        confidence: report.confidence,
        pathKind: report.pathKind,
        corrections: report.corrections,
        limitations: report.limitations,
        mocked: report.mocked,
        createdAt: report.createdAt,
        evidenceRoot: report.evidenceRoot,
        inspectors: report.inspectors.map((i) => ({
          inspectorId: i.inspectorId,
          status: i.status,
          score: i.score,
          confidence: i.confidence,
          findingCount: i.findings.length,
          owningAgent: i.owningAgent,
        })),
      },
      spendCents: 0,
    });
    return true;
  }

  // ── M21 Intelligent Creative Director ──
  if (path === "/api/creative/status" && method === "GET") {
    const { listPackages } = await import("../../creative/store.js");
    const { CREATIVE_ENGINE_VERSION, CREATIVE_PACKAGE_VERSION, MAX_CREATIVE_REVIEW_ROUNDS } =
      await import("../../creative/types.js");
    const { CREATIVE_DIRECTOR_AGENT_MAP, assertCreativeNoThirteenthAgent } = await import(
      "../../creative/agentMapping.js"
    );
    const { SUPPORTED_VP_MOVES } = await import("../../creative/cinematographyDirectorEngine.js");
    const { expectedAgentCount } = await import("../../agents/agentRegistry.js");
    assertCreativeNoThirteenthAgent();
    res.json({
      milestone: "M21",
      engineVersion: CREATIVE_ENGINE_VERSION,
      packageVersion: CREATIVE_PACKAGE_VERSION,
      agentCount: expectedAgentCount(),
      agentMapping: { ...CREATIVE_DIRECTOR_AGENT_MAP },
      maxReviewRounds: MAX_CREATIVE_REVIEW_ROUNDS,
      supportedCameraMoves: [...SUPPORTED_VP_MOVES],
      spendCents: 0,
      features: {
        intelligentCreativeDirector: true,
        adaptiveProductionPlanner: true,
        m17_1PromptIntelligence: true,
        m19CamerasWithFallbacks: true,
        m14AudioDirection: true,
        m20CreativeFeedback: true,
        noFakeEngagement: true,
        noThirteenthAgent: true,
        separateVirtualStudio: true,
      },
      recentPackages: listPackages(20),
    });
    return true;
  }

  if (path === "/api/creative/packages" && method === "GET") {
    const { listPackages, loadPackage } = await import("../../creative/store.js");
    const summaries = listPackages(40);
    const full = req.query?.full === "1" || req.query?.full === "true";
    if (!full) {
      res.json({ packages: summaries });
      return true;
    }
    res.json({
      packages: summaries.map((s) => loadPackage(s.id)).filter(Boolean),
    });
    return true;
  }

  if (path.startsWith("/api/creative/packages/") && method === "GET") {
    const { loadPackage } = await import("../../creative/store.js");
    const id = path.replace("/api/creative/packages/", "").split("/")[0];
    const pkg = loadPackage(id);
    if (!pkg) {
      res.status(404).json({ error: "Creative package not found" });
      return true;
    }
    res.json({ package: pkg });
    return true;
  }

  if (path === "/api/creative/compose" && method === "POST") {
    const { IntelligentCreativeDirector } = await import(
      "../../creative/intelligentCreativeDirector.js"
    );
    const topic = String(req.body?.topic || "").trim();
    if (!topic) {
      res.status(400).json({ error: "topic is required" });
      return true;
    }
    const director = new IntelligentCreativeDirector();
    const pkg = await director.compose({
      topic,
      language: req.body?.language ? String(req.body.language) : undefined,
      durationTargetSec:
        typeof req.body?.durationTargetSec === "number"
          ? req.body.durationTargetSec
          : undefined,
      genreHint: req.body?.genreHint ? String(req.body.genreHint) : undefined,
      audience: req.body?.audience ? String(req.body.audience) : undefined,
      goal: req.body?.goal ? String(req.body.goal) : undefined,
      tone: req.body?.tone ? String(req.body.tone) : undefined,
      brandHints: Array.isArray(req.body?.brandHints)
        ? req.body.brandHints.map(String)
        : undefined,
      scriptOverride: req.body?.scriptOverride
        ? String(req.body.scriptOverride)
        : undefined,
      forceMethod: req.body?.forceMethod,
      preferVp: !!req.body?.preferVp,
      lowResources: !!req.body?.lowResources,
      requestedMoves: Array.isArray(req.body?.requestedMoves)
        ? req.body.requestedMoves.map(String)
        : undefined,
      usePromptIntelligence: req.body?.usePromptIntelligence !== false,
      qaReportId: req.body?.qaReportId ? String(req.body.qaReportId) : undefined,
      persist: req.body?.persist !== false,
    });
    res.json({
      package: {
        id: pkg.id,
        engineVersion: pkg.engineVersion,
        createdAt: pkg.createdAt,
        brief: pkg.brief,
        concept: pkg.concept,
        adaptivePlan: pkg.adaptivePlan,
        cinematography: {
          shotCount: pkg.cinematography.shots.length,
          executableOnVp: pkg.cinematography.executableOnVp,
          unsupportedRequested: pkg.cinematography.unsupportedRequested,
          notes: pkg.cinematography.notes,
        },
        audioDirection: pkg.audioDirection,
        feedback: {
          itemCount: pkg.feedback.items.length,
          qaReportId: pkg.feedback.qaReportId,
          overallFromQa: pkg.feedback.overallFromQa,
          reviewRounds: pkg.feedback.reviewRounds,
          engagementMetrics: pkg.feedback.engagementMetrics,
          honestyNote: pkg.feedback.honestyNote,
        },
        promptHints: {
          used: pkg.promptHints.used,
          source: pkg.promptHints.source,
        },
        agentMapping: pkg.agentMapping,
        limitations: pkg.limitations,
        spendCents: 0,
      },
      spendCents: 0,
    });
    return true;
  }

  // ── M22 Content & Trend Strategy ──
  if (path === "/api/strategy/status" && method === "GET") {
    const { listPackages } = await import("../../strategy/store.js");
    const { STRATEGY_ENGINE_VERSION, STRATEGY_PACKAGE_VERSION } = await import(
      "../../strategy/types.js"
    );
    const { CONTENT_STRATEGY_AGENT_MAP, assertStrategyNoThirteenthAgent } = await import(
      "../../strategy/agentMapping.js"
    );
    const { expectedAgentCount } = await import("../../agents/agentRegistry.js");
    assertStrategyNoThirteenthAgent();
    res.json({
      milestone: "M22",
      engineVersion: STRATEGY_ENGINE_VERSION,
      packageVersion: STRATEGY_PACKAGE_VERSION,
      agentCount: expectedAgentCount(),
      agentMapping: { ...CONTENT_STRATEGY_AGENT_MAP },
      researchDepths: ["QUICK", "STANDARD", "DEEP"],
      evidenceStatuses: [
        "VERIFIED",
        "PARTIALLY_VERIFIED",
        "ESTIMATED",
        "HYPOTHESIS",
        "INSUFFICIENT_EVIDENCE",
        "UNAVAILABLE",
      ],
      spendCents: 0,
      features: {
        contentIntelligenceCore: true,
        trendDiscovery: true,
        audienceIntelligence: true,
        competitorIntelligenceLocalOnly: true,
        trendScoringNoViewForecasts: true,
        contentOpportunity: true,
        contentStrategy: true,
        contentIdea: true,
        contentMemory: true,
        strategyFeedback: true,
        m17_1PromptIntelligence: true,
        m21CreativeBriefFeed: true,
        optionalFreeProduceStage: true,
        noFakeEngagement: true,
        noThirteenthAgent: true,
        noTikTokAutoPublish: true,
      },
      recentPackages: listPackages(20),
    });
    return true;
  }

  if (path === "/api/strategy/packages" && method === "GET") {
    const { listPackages, loadPackage } = await import("../../strategy/store.js");
    const summaries = listPackages(40);
    const full = req.query?.full === "1" || req.query?.full === "true";
    if (!full) {
      res.json({ packages: summaries });
      return true;
    }
    res.json({
      packages: summaries.map((s) => loadPackage(s.id)).filter(Boolean),
    });
    return true;
  }

  if (path.startsWith("/api/strategy/packages/") && method === "GET") {
    const { loadPackage } = await import("../../strategy/store.js");
    const id = path.replace("/api/strategy/packages/", "").split("/")[0];
    const pkg = loadPackage(id);
    if (!pkg) {
      res.status(404).json({ error: "Strategy package not found" });
      return true;
    }
    res.json({ package: pkg });
    return true;
  }

  if (path === "/api/strategy/analyze" && method === "POST") {
    const { ContentIntelligenceCore } = await import(
      "../../strategy/contentIntelligenceCore.js"
    );
    const topic = String(req.body?.topic || "").trim();
    if (!topic) {
      res.status(400).json({ error: "topic is required" });
      return true;
    }
    const depthRaw = String(req.body?.depth || req.body?.researchDepth || "STANDARD")
      .trim()
      .toUpperCase();
    const depth =
      depthRaw === "QUICK" || depthRaw === "DEEP" || depthRaw === "STANDARD"
        ? depthRaw
        : "STANDARD";
    const core = new ContentIntelligenceCore();
    const pkg = await core.analyze({
      topic,
      language: req.body?.language ? String(req.body.language) : undefined,
      category: req.body?.category ? String(req.body.category) : undefined,
      depth,
      brandHints: Array.isArray(req.body?.brandHints)
        ? req.body.brandHints.map(String)
        : undefined,
      allowFreeLlm: !!req.body?.allowFreeLlm,
      usePromptIntelligence: req.body?.usePromptIntelligence !== false,
      qaReportId: req.body?.qaReportId ? String(req.body.qaReportId) : undefined,
      contentPassed:
        typeof req.body?.contentPassed === "boolean" ? req.body.contentPassed : undefined,
      contentScore:
        typeof req.body?.contentScore === "number" ? req.body.contentScore : undefined,
      persist: req.body?.persist !== false,
    });
    res.json({
      package: {
        id: pkg.id,
        engineVersion: pkg.engineVersion,
        createdAt: pkg.createdAt,
        seedTopic: pkg.seedTopic,
        depth: pkg.depth,
        audience: pkg.audience,
        trends: pkg.trends.map((t) => ({
          id: t.id,
          angle: t.angle,
          hookStyle: t.hookStyle,
          status: t.status,
          confidence: t.confidence,
          engagementMetrics: null,
        })),
        scoredTrends: pkg.scoredTrends.map((s) => ({
          trendId: s.trendId,
          topic: s.topic,
          overall: s.overall,
          status: s.status,
          predictedViews: null,
          predictedEngagement: null,
        })),
        opportunities: pkg.opportunities,
        strategy: pkg.strategy,
        ideas: pkg.ideas,
        memory: pkg.memory,
        feedback: {
          itemCount: pkg.feedback.items.length,
          items: pkg.feedback.items,
          qaReportId: pkg.feedback.qaReportId,
          overallFromQa: pkg.feedback.overallFromQa,
          engagementMetrics: null,
          honestyNote: pkg.feedback.honestyNote,
        },
        creativeBriefFeed: pkg.creativeBriefFeed,
        promptHints: {
          used: pkg.promptHints.used,
          source: pkg.promptHints.source,
        },
        agentMapping: pkg.agentMapping,
        limitations: pkg.limitations,
        spendCents: 0,
      },
      spendCents: 0,
    });
    return true;
  }

  if (path === "/api/strategy/to-creative" && method === "POST") {
    const { loadPackage } = await import("../../strategy/store.js");
    const { ContentIntelligenceCore } = await import(
      "../../strategy/contentIntelligenceCore.js"
    );
    const { IntelligentCreativeDirector } = await import(
      "../../creative/intelligentCreativeDirector.js"
    );
    const id = String(req.body?.strategyPackageId || req.body?.id || "").trim();
    if (!id) {
      res.status(400).json({ error: "strategyPackageId is required" });
      return true;
    }
    const strategyPkg = loadPackage(id);
    if (!strategyPkg) {
      res.status(404).json({ error: "Strategy package not found" });
      return true;
    }
    const core = new ContentIntelligenceCore();
    const feed = core.toCreativeDirectorInput(strategyPkg);
    const director = new IntelligentCreativeDirector();
    const creative = await director.compose({
      ...feed,
      durationTargetSec:
        typeof req.body?.durationTargetSec === "number"
          ? req.body.durationTargetSec
          : 22,
      usePromptIntelligence: req.body?.usePromptIntelligence !== false,
      persist: req.body?.persist !== false,
    });
    res.json({
      strategyPackageId: strategyPkg.id,
      creativePackageId: creative.id,
      brief: creative.brief,
      concept: creative.concept,
      spendCents: 0,
    });
    return true;
  }

  // ── M23 Character & World Continuity ──
  if (path === "/api/continuity/status" && method === "GET") {
    const { listPackages } = await import("../../continuity/store.js");
    const { CONTINUITY_ENGINE_VERSION, CONTINUITY_PACKAGE_VERSION } = await import(
      "../../continuity/types.js"
    );
    const { CONTINUITY_AGENT_MAP, assertContinuityNoThirteenthAgent } = await import(
      "../../continuity/agentMapping.js"
    );
    const { expectedAgentCount } = await import("../../agents/agentRegistry.js");
    assertContinuityNoThirteenthAgent();
    res.json({
      milestone: "M23",
      engineVersion: CONTINUITY_ENGINE_VERSION,
      packageVersion: CONTINUITY_PACKAGE_VERSION,
      agentCount: expectedAgentCount(),
      agentMapping: { ...CONTINUITY_AGENT_MAP },
      evidenceStatuses: [
        "VERIFIED",
        "PARTIALLY_VERIFIED",
        "ESTIMATED",
        "HYPOTHESIS",
        "INSUFFICIENT_EVIDENCE",
        "UNAVAILABLE",
      ],
      spendCents: 0,
      features: {
        continuityCore: true,
        characterBible: true,
        worldBible: true,
        locationContinuity: true,
        propAndAssetContinuity: true,
        relationshipGraph: true,
        worldState: true,
        continuityValidation: true,
        continuityCorrection: true,
        referencePipeline: true,
        m13_2dStableIds: true,
        m19_3dSceneBind: true,
        m17_1PromptIntelligence: true,
        m21StyleNotesBridge: true,
        m22BrandHintsBridge: true,
        optionalFreeProduceStage: true,
        visionSimilarity: false,
        fabricatedSimilarityScores: false,
        noThirteenthAgent: true,
        noTikTokAutoPublish: true,
      },
      recentPackages: listPackages(20),
    });
    return true;
  }

  if (path === "/api/continuity/packages" && method === "GET") {
    const { listPackages, loadPackage } = await import("../../continuity/store.js");
    const summaries = listPackages(40);
    const full = req.query?.full === "1" || req.query?.full === "true";
    if (!full) {
      res.json({ packages: summaries });
      return true;
    }
    res.json({
      packages: summaries.map((s) => loadPackage(s.id)).filter(Boolean),
    });
    return true;
  }

  if (path.startsWith("/api/continuity/packages/") && method === "GET") {
    const { loadPackage } = await import("../../continuity/store.js");
    const id = path.replace("/api/continuity/packages/", "").split("/")[0];
    const pkg = loadPackage(id);
    if (!pkg) {
      res.status(404).json({ error: "Continuity package not found" });
      return true;
    }
    res.json({ package: pkg });
    return true;
  }

  if (path === "/api/continuity/resolve" && method === "POST") {
    const { ContinuityCore } = await import("../../continuity/continuityCore.js");
    const topic = String(req.body?.topic || "").trim();
    if (!topic) {
      res.status(400).json({ error: "topic is required" });
      return true;
    }
    const modeRaw = String(req.body?.mode || "2d").trim().toLowerCase();
    const mode =
      modeRaw === "true3d" || modeRaw === "mixed" || modeRaw === "2d" ? modeRaw : "2d";
    const core = new ContinuityCore();
    const pkg = await core.resolve({
      topic,
      language: req.body?.language ? String(req.body.language) : undefined,
      mode,
      faceless: !!req.body?.faceless,
      sceneCount:
        typeof req.body?.sceneCount === "number" ? req.body.sceneCount : undefined,
      characters: Array.isArray(req.body?.characters) ? req.body.characters : undefined,
      brandHints: Array.isArray(req.body?.brandHints)
        ? req.body.brandHints.map(String)
        : undefined,
      styleCharacterNotes: req.body?.styleCharacterNotes
        ? String(req.body.styleCharacterNotes)
        : undefined,
      locationName: req.body?.locationName ? String(req.body.locationName) : undefined,
      theme: req.body?.theme ? String(req.body.theme) : undefined,
      tone: req.body?.tone ? String(req.body.tone) : undefined,
      usePromptIntelligence: req.body?.usePromptIntelligence !== false,
      autoCorrect: req.body?.autoCorrect !== false,
      persist: req.body?.persist !== false,
    });
    res.json({
      package: pkg,
      spendCents: 0,
    });
    return true;
  }

  if (path === "/api/continuity/validate" && method === "POST") {
    const { loadPackage } = await import("../../continuity/store.js");
    const { ContinuityCore } = await import("../../continuity/continuityCore.js");
    const id = String(req.body?.continuityPackageId || req.body?.id || "").trim();
    if (!id) {
      res.status(400).json({ error: "continuityPackageId is required" });
      return true;
    }
    const pkg = loadPackage(id);
    if (!pkg) {
      res.status(404).json({ error: "Continuity package not found" });
      return true;
    }
    const report = new ContinuityCore().validatePackage(pkg);
    res.json({
      continuityPackageId: id,
      validation: {
        ...report,
        appearanceSimilarityScore: null,
        appearanceSimilarityStatus: "UNAVAILABLE",
      },
      spendCents: 0,
    });
    return true;
  }

  if (path === "/api/continuity/correct" && method === "POST") {
    const { loadPackage } = await import("../../continuity/store.js");
    const { ContinuityCore } = await import("../../continuity/continuityCore.js");
    const id = String(req.body?.continuityPackageId || req.body?.id || "").trim();
    if (!id) {
      res.status(400).json({ error: "continuityPackageId is required" });
      return true;
    }
    const pkg = loadPackage(id);
    if (!pkg) {
      res.status(404).json({ error: "Continuity package not found" });
      return true;
    }
    const next = new ContinuityCore().correctPackage(pkg);
    res.json({
      package: next,
      spendCents: 0,
    });
    return true;
  }

  if (path === "/api/continuity/to-character" && method === "POST") {
    const { loadPackage } = await import("../../continuity/store.js");
    const { ContinuityCore } = await import("../../continuity/continuityCore.js");
    const id = String(req.body?.continuityPackageId || req.body?.id || "").trim();
    if (!id) {
      res.status(400).json({ error: "continuityPackageId is required" });
      return true;
    }
    const pkg = loadPackage(id);
    if (!pkg) {
      res.status(404).json({ error: "Continuity package not found" });
      return true;
    }
    const profiles = new ContinuityCore().toCharacterProfiles(pkg);
    res.json({
      continuityPackageId: id,
      characters: profiles,
      spendCents: 0,
    });
    return true;
  }

  if (path === "/api/continuity/bind-scene" && method === "POST") {
    const { loadPackage } = await import("../../continuity/store.js");
    const { ContinuityCore } = await import("../../continuity/continuityCore.js");
    const id = String(req.body?.continuityPackageId || req.body?.id || "").trim();
    if (!id) {
      res.status(400).json({ error: "continuityPackageId is required" });
      return true;
    }
    const pkg = loadPackage(id);
    if (!pkg) {
      res.status(404).json({ error: "Continuity package not found" });
      return true;
    }
    const sceneIndex =
      typeof req.body?.sceneIndex === "number" && Number.isFinite(req.body.sceneIndex)
        ? Math.max(1, Math.floor(req.body.sceneIndex))
        : 1;
    const bind = new ContinuityCore().bindScene(pkg, sceneIndex);
    res.json({
      continuityPackageId: id,
      bind,
      spendCents: 0,
    });
    return true;
  }

  // ── M24 Cinematic Rendering ──────────────────────────────────────────
  if (path === "/api/cinematic/status" && method === "GET") {
    const { listPackages } = await import("../../cinematic/store.js");
    const { CINEMATIC_ENGINE_VERSION, CINEMATIC_PACKAGE_VERSION } = await import(
      "../../cinematic/types.js"
    );
    const { CINEMATIC_AGENT_MAP, assertCinematicNoThirteenthAgent } = await import(
      "../../cinematic/agentMapping.js"
    );
    const { listCinematicPresets } = await import("../../cinematic/presets.js");
    const { effectHonestyCatalog } = await import("../../cinematic/cinematicEffects.js");
    const { expectedAgentCount } = await import("../../agents/agentRegistry.js");
    const { probeHardware } = await import("../../perf/hardwareProbe.js");
    assertCinematicNoThirteenthAgent();
    const hw = probeHardware();
    res.json({
      milestone: "M24",
      engineVersion: CINEMATIC_ENGINE_VERSION,
      packageVersion: CINEMATIC_PACKAGE_VERSION,
      agentCount: expectedAgentCount(),
      agentMapping: { ...CINEMATIC_AGENT_MAP },
      presets: listCinematicPresets().map((p) => ({
        id: p.id,
        width: p.width,
        height: p.height,
        fps: p.fps,
        crf: p.crf,
        description: p.description,
      })),
      effectHonesty: effectHonestyCatalog(),
      hardware: {
        cpuModel: hw.cpuModel,
        logicalCpus: hw.logicalCpus,
        totalMemGb: Math.round(hw.totalMemGb * 100) / 100,
        gpuName: hw.gpu.name,
        gpuVramMiB: hw.gpu.memoryTotalMiB,
        offlineRaster: "cpu_software",
        gpuOffline: "unimplemented",
        dualXeon120GbNarrative: false,
      },
      spendCents: 0,
      features: {
        cinematicRenderCore: true,
        renderStrategyEngine: true,
        cinematicCamera: true,
        cinematicLighting: true,
        cinematicMotion: true,
        cinematicCompositing: true,
        cinematicEffects: true,
        cinematicColor: true,
        renderOptimization: true,
        renderQualityM20: true,
        hybridCompositing: true,
        adaptiveScheduler: true,
        presets: true,
        optionalFreeProduceStage: true,
        noThirteenthAgent: true,
        noTikTokAutoPublish: true,
      },
      recentPackages: listPackages(20),
    });
    return true;
  }

  if (path === "/api/cinematic/packages" && method === "GET") {
    const { listPackages, loadPackage } = await import("../../cinematic/store.js");
    const summaries = listPackages(40);
    const full = req.query?.full === "1" || req.query?.full === "true";
    if (!full) {
      res.json({ packages: summaries });
      return true;
    }
    res.json({
      packages: summaries.map((s) => loadPackage(s.id)).filter(Boolean),
    });
    return true;
  }

  if (path.startsWith("/api/cinematic/packages/") && method === "GET") {
    const { loadPackage } = await import("../../cinematic/store.js");
    const id = path.replace("/api/cinematic/packages/", "").split("/")[0];
    const pkg = loadPackage(id);
    if (!pkg) {
      res.status(404).json({ error: "Cinematic package not found" });
      return true;
    }
    res.json({ package: pkg });
    return true;
  }

  if (path === "/api/cinematic/presets" && method === "GET") {
    const { listCinematicPresets } = await import("../../cinematic/presets.js");
    res.json({ presets: listCinematicPresets() });
    return true;
  }

  if (path === "/api/cinematic/compose" && method === "POST") {
    const { CinematicRenderCore } = await import("../../cinematic/cinematicRenderCore.js");
    const topic = String(req.body?.topic || "").trim();
    if (!topic) {
      res.status(400).json({ error: "topic is required" });
      return true;
    }
    const presetRaw = String(req.body?.preset || "STANDARD").toUpperCase();
    const preset =
      presetRaw === "PREVIEW" ||
      presetRaw === "STANDARD" ||
      presetRaw === "CINEMATIC" ||
      presetRaw === "MAXIMUM"
        ? presetRaw
        : "STANDARD";
    const methodRaw = String(req.body?.method || "").trim();
    const method =
      methodRaw === "vp_25d" ||
      methodRaw === "vp_true3d" ||
      methodRaw === "classic_2d_ffmpeg" ||
      methodRaw === "hybrid"
        ? methodRaw
        : undefined;
    const executeRender = req.body?.executeRender !== false;
    const workDir = req.body?.workDir
      ? String(req.body.workDir)
      : undefined;
    const core = new CinematicRenderCore();
    const pkg = await core.compose({
      topic,
      language: req.body?.language ? String(req.body.language) : undefined,
      preset,
      method,
      cameraMove: req.body?.cameraMove ? String(req.body.cameraMove) : undefined,
      lightingLook: req.body?.lightingLook,
      durationSec:
        typeof req.body?.durationSec === "number" ? req.body.durationSec : undefined,
      workDir,
      executeRender,
      persist: req.body?.persist !== false,
      runM20Quality: req.body?.runM20Quality !== false,
      platePath: req.body?.platePath ? String(req.body.platePath) : undefined,
    });
    res.json({
      package: pkg,
      spendCents: 0,
    });
    return true;
  }

  if (path === "/api/cinematic/plan" && method === "POST") {
    const { RenderStrategyEngine } = await import("../../cinematic/renderStrategyEngine.js");
    const topic = String(req.body?.topic || "").trim();
    if (!topic) {
      res.status(400).json({ error: "topic is required" });
      return true;
    }
    const strategy = new RenderStrategyEngine().plan({
      topic,
      preset: req.body?.preset,
      method: req.body?.method,
      cameraMove: req.body?.cameraMove,
      lightingLook: req.body?.lightingLook,
      platePath: req.body?.platePath,
    });
    res.json({ strategy, spendCents: 0 });
    return true;
  }

  // ── M25 Adaptive Creative Learning ────────────────────────────────────
  if (path === "/api/learning/status" && method === "GET") {
    const { listPackages, loadLearningMemory } = await import("../../learning/store.js");
    const { LEARNING_ENGINE_VERSION, LEARNING_PACKAGE_VERSION } = await import(
      "../../learning/types.js"
    );
    const { LEARNING_AGENT_MAP, assertLearningNoThirteenthAgent } = await import(
      "../../learning/agentMapping.js"
    );
    const { listLearningExperiments } = await import("../../learning/experiments.js");
    const { PromptVersionControl } = await import("../../learning/promptVersionControl.js");
    const { expectedAgentCount } = await import("../../agents/agentRegistry.js");
    assertLearningNoThirteenthAgent();
    const promptVersions = new PromptVersionControl().snapshot();
    res.json({
      milestone: "M25",
      engineVersion: LEARNING_ENGINE_VERSION,
      packageVersion: LEARNING_PACKAGE_VERSION,
      agentCount: expectedAgentCount(),
      agentMapping: { ...LEARNING_AGENT_MAP },
      modes: ["OBSERVE", "RECOMMEND", "GUARDED"],
      promptVersions,
      spendCents: 0,
      modelWeightTraining: false,
      trainingClaim: "none",
      features: {
        adaptiveLearningCore: true,
        productionKnowledge: true,
        creativeLearning: true,
        productionLearning: true,
        audienceLearning: true,
        feedbackInterpretation: true,
        learningEvaluation: true,
        adaptiveOptimization: true,
        learningMemory: true,
        learningGovernance: true,
        experiments: true,
        promptVersionRollback: true,
        m22m24Hooks: true,
        optionalFreeProduceStage: true,
        noThirteenthAgent: true,
        noTikTokAutoPublish: true,
        noFabricatedMetrics: true,
      },
      tikTokAnalyticsDefault: "NOT_CONNECTED",
      memoryCount: loadLearningMemory().length,
      experimentCount: listLearningExperiments().length,
      recentPackages: listPackages(20),
    });
    return true;
  }

  if (path === "/api/learning/packages" && method === "GET") {
    const { listPackages, loadPackage } = await import("../../learning/store.js");
    const summaries = listPackages(40);
    const full = req.query?.full === "1" || req.query?.full === "true";
    if (!full) {
      res.json({ packages: summaries });
      return true;
    }
    res.json({
      packages: summaries.map((s) => loadPackage(s.id)).filter(Boolean),
    });
    return true;
  }

  if (path.startsWith("/api/learning/packages/") && method === "GET") {
    const { loadPackage } = await import("../../learning/store.js");
    const id = path.replace("/api/learning/packages/", "").split("/")[0];
    const pkg = loadPackage(id);
    if (!pkg) {
      res.status(404).json({ error: "Learning package not found" });
      return true;
    }
    res.json({ package: pkg });
    return true;
  }

  if (path === "/api/learning/memory" && method === "GET") {
    const { loadLearningMemory } = await import("../../learning/store.js");
    res.json({ memory: loadLearningMemory().slice(0, 100) });
    return true;
  }

  if (path === "/api/learning/experiments" && method === "GET") {
    const { listLearningExperiments } = await import("../../learning/experiments.js");
    res.json({ experiments: listLearningExperiments() });
    return true;
  }

  if (path === "/api/learning/experiments" && method === "POST") {
    const { createLearningExperiment } = await import("../../learning/experiments.js");
    try {
      const exp = createLearningExperiment({
        name: String(req.body?.name || "Untitled learning experiment"),
        hypothesis: String(req.body?.hypothesis || ""),
        variants: Array.isArray(req.body?.variants) ? req.body.variants : [],
        metricsSource: req.body?.metricsSource === "imported" ? "imported" : "none",
        promptVersion: req.body?.promptVersion ? String(req.body.promptVersion) : undefined,
      });
      res.status(201).json({ experiment: exp, fabricatedResults: false, spendCents: 0 });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : String(err) });
    }
    return true;
  }

  if (path === "/api/learning/prompt-versions" && method === "GET") {
    const { PromptVersionControl } = await import("../../learning/promptVersionControl.js");
    res.json({
      promptVersions: new PromptVersionControl().snapshot(),
      modelWeightTraining: false,
    });
    return true;
  }

  if (path === "/api/learning/prompt-rollback" && method === "POST") {
    const { PromptVersionControl } = await import("../../learning/promptVersionControl.js");
    const version = String(req.body?.version || "").trim();
    if (!version) {
      res.status(400).json({ error: "version is required" });
      return true;
    }
    try {
      const promptVersions = new PromptVersionControl().rollbackTo(
        version,
        String(req.body?.reason || "api_guarded_rollback")
      );
      res.json({
        promptVersions,
        modelWeightTraining: false,
        trainingClaim: "none",
        spendCents: 0,
      });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : String(err) });
    }
    return true;
  }

  if (path === "/api/learning/learn" && method === "POST") {
    const { AdaptiveLearningCore } = await import("../../learning/adaptiveLearningCore.js");
    const topic = String(req.body?.topic || "").trim();
    if (!topic) {
      res.status(400).json({ error: "topic is required" });
      return true;
    }
    const modeRaw = String(req.body?.mode || "OBSERVE").toUpperCase();
    const mode =
      modeRaw === "RECOMMEND" || modeRaw === "GUARDED" || modeRaw === "OBSERVE"
        ? modeRaw
        : "OBSERVE";
    const core = new AdaptiveLearningCore();
    const pkg = await core.learn({
      topic,
      mode,
      jobId: req.body?.jobId ? String(req.body.jobId) : undefined,
      workflowId: req.body?.workflowId ? String(req.body.workflowId) : undefined,
      visualPassed:
        typeof req.body?.visualPassed === "boolean" ? req.body.visualPassed : undefined,
      audioPassed:
        typeof req.body?.audioPassed === "boolean" ? req.body.audioPassed : undefined,
      contentPassed:
        typeof req.body?.contentPassed === "boolean" ? req.body.contentPassed : undefined,
      qaOverall: req.body?.qaOverall != null ? String(req.body.qaOverall) : undefined,
      productionSuccess:
        typeof req.body?.productionSuccess === "boolean"
          ? req.body.productionSuccess
          : undefined,
      creativeFeedbackItems: Array.isArray(req.body?.creativeFeedbackItems)
        ? req.body.creativeFeedbackItems
        : undefined,
      importedAudienceMetrics: req.body?.importedAudienceMetrics || null,
      nicheHints: Array.isArray(req.body?.nicheHints) ? req.body.nicheHints : undefined,
      hooks: req.body?.hooks && typeof req.body.hooks === "object" ? req.body.hooks : undefined,
      createExperiment: req.body?.createExperiment !== false,
      applyGuardedPromptRollback: !!req.body?.applyGuardedPromptRollback,
      guardedPromptTargetVersion: req.body?.guardedPromptTargetVersion
        ? String(req.body.guardedPromptTargetVersion)
        : undefined,
      persist: req.body?.persist !== false,
    });
    res.json({
      package: pkg,
      spendCents: 0,
      modelWeightTraining: false,
      trainingClaim: "none",
    });
    return true;
  }


  return false;
}

export const studioCreativeSubRouter: LegacyApiSubRouterModule = {
  id: "api.routes.studio-creative",
  domain: "virtual_studio_qa_creative_strategy_continuity_cinematic_learning",
  handler: handleStudioCreativeRoutes,
};
