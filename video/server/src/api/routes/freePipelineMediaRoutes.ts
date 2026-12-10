/**
 * Legacy API Sub-Router — Free-Produce Pipeline, Daily Run, Budgets, Brands, Visual, Audio & Content.
 */
import fs from "node:fs";
import nodePath from "node:path";
import { getDb } from "../../db/index.js";
import { logger } from "../../utils/logger.js";
import { finiteOr } from "../../utils/finiteNumber.js";
import type { LegacyApiRouteContext, LegacyApiSubRouterModule } from "./types.js";

export async function handleFreePipelineMediaRoutes(ctx: LegacyApiRouteContext): Promise<boolean> {
  const { db, req, res, path, method, user } = ctx;

  if (path === "/api/pipeline/create-preview" && method === "GET") {
    const { previewCreateVoiceover } = await import("../../content/createPreview.js");
    const { loadPriorProductions } = await import("../../content/priorProductions.js");
    const priors = loadPriorProductions(db);
    const preview = previewCreateVoiceover({
      topic: String(req.query?.topic || ""),
      brandId: String(req.query?.brandId || ""),
      nicheId: req.query?.nicheId != null ? String(req.query.nicheId) : null,
      hookStyle: String(req.query?.hookStyle || ""),
      scriptTemplateId: String(req.query?.scriptTemplateId || ""),
      language: String(req.query?.language || "vi"),
      priorTopics: priors.map((row) => row.topic),
      priorScripts: priors.map((row) => row.script).filter(Boolean),
    });
    res.json(preview);
    return true;
  }

  if (path === "/api/pipeline/free-produce" && method === "POST") {
    const language = String(req.body?.language || "vi");
    const {
      buildBrandStyleHint,
      resolveBrandTopic,
      readBrandPreference,
    } = await import("../../content/brands/index.js");
    const pref = readBrandPreference();
    const brandId = String(req.body?.brandId || pref.brandId || "").trim() || undefined;
    const nicheId =
      req.body?.nicheId != null
        ? String(req.body.nicheId || "").trim() || null
        : pref.nicheId;
    const hookStyle =
      req.body?.hookStyle != null
        ? String(req.body.hookStyle || "").trim() || null
        : pref.hookStyle;
    const scriptTemplateId =
      req.body?.scriptTemplateId != null
        ? String(req.body.scriptTemplateId || "").trim() || null
        : pref.scriptTemplateId;
    let topic = String(req.body?.topic || "").trim();
    let topicAutoPicked = false;
    if (!topic) {
      const fromBrand = resolveBrandTopic({
        brandId,
        nicheId: nicheId || undefined,
      });
      if (fromBrand) {
        topic = fromBrand;
        topicAutoPicked = true;
      } else {
        // Hands-off: scheduler picks next free topic — no human prompt required
        const { dailyQuotaScheduler } = await import("../../scheduler/dailyQuotaScheduler.js");
        topic = dailyQuotaScheduler.pickTopic();
        topicAutoPicked = true;
      }
    }
    let topicRedirectedFrom: string | undefined;
    try {
      const { loadPriorProductions, pickFreshTopic, topicTooClose } = await import(
        "../../content/priorProductions.js"
      );
      const { brandTopicCandidates } = await import("../../content/brands/registry.js");
      const priors = loadPriorProductions(getDb());
      const priorTopics = priors.map((row) => row.topic);
    // Only rotate away from prior topics when the topic was auto-picked (hands-off),
    // never silently hijack a topic explicitly entered or selected by the user.
    if (topicAutoPicked && (!topic || topicTooClose(topic, priorTopics))) {
        const fresh = pickFreshTopic(
          brandTopicCandidates({ brandId, nicheId }),
          priorTopics
        );
        if (fresh && fresh !== topic) {
          topicRedirectedFrom = topic || undefined;
          topic = fresh;
          topicAutoPicked = true;
        }
      }
    } catch (e) {
      logger.warn("Fresh-topic lookup skipped", {
        error: e instanceof Error ? e.message : String(e),
      });
    }
    const brandStyleHint = buildBrandStyleHint({
      brandId,
      nicheId: nicheId || undefined,
      hookStyle: hookStyle || undefined,
      scriptTemplateId: scriptTemplateId || undefined,
    });
    const clientStyleHint = String(req.body?.styleHint || "").trim();
    const gradeNum = Math.round(Number(req.body?.gradeLevel));
    const gradeLevel =
      Number.isFinite(gradeNum) && gradeNum >= 6 && gradeNum <= 12 ? gradeNum : undefined;
    const gradeStyleHint =
      gradeLevel == null
        ? ""
        : language.startsWith("en")
          ? `audience: Vietnamese secondary school grade ${gradeLevel}; clear educational board; age-appropriate pacing`
          : `đối tượng: học sinh phổ thông Việt Nam lớp ${gradeLevel}; bảng giáo dục rõ; nhịp phù hợp lứa tuổi`;
    const styleHint = [brandStyleHint, gradeStyleHint, clientStyleHint]
      .filter((s) => s && s.trim())
      .join("; ");
    const { pickDurationTargetFromBody } = await import("../../pipeline/durationIntegrity.js");
    const durationTargetSec = pickDurationTargetFromBody(
      (req.body || {}) as Record<string, unknown>
    );
    const { FreeProductionPipeline, resolveFreeProduceMode } = await import(
      "../../pipeline/freeProductionPipeline.js"
    );
    const pipeline = new FreeProductionPipeline();
    const owner = user?.id || "free-pipeline";
    const produceMode = resolveFreeProduceMode(
      req.body?.mode != null ? String(req.body.mode) : "cinematic"
    );
    // Default async — sync HTTP waits 3–5+ phút and browsers/proxies time out.
    // Pass async:false for callers that need the full result body.
    const wantAsync = req.body?.async !== false;
    try {
      if (wantAsync) {
        const accepted = await pipeline.produceAsync({
          topic,
          topicAutoPicked,
          language,
          userId: owner,
          mode: produceMode,
          styleHint,
          sceneCount: req.body?.sceneCount,
          durationTargetSec,
          preferPollinations: req.body?.preferPollinations !== false,
          virtualStudioMode: req.body?.virtualStudioMode,
          enableContentStrategy: !!req.body?.enableContentStrategy,
          strategyResearchDepth:
            req.body?.strategyResearchDepth === "QUICK" ||
            req.body?.strategyResearchDepth === "DEEP" ||
            req.body?.strategyResearchDepth === "STANDARD"
              ? req.body.strategyResearchDepth
              : undefined,
          enableContinuity: !!req.body?.enableContinuity,
          continuityPackageId: req.body?.continuityPackageId
            ? String(req.body.continuityPackageId)
            : undefined,
          enableCinematic:
            produceMode === "cinematic"
              ? req.body?.enableCinematic !== false
              : !!req.body?.enableCinematic,
          cinematicPreset:
            req.body?.cinematicPreset === "PREVIEW" ||
            req.body?.cinematicPreset === "STANDARD" ||
            req.body?.cinematicPreset === "CINEMATIC" ||
            req.body?.cinematicPreset === "MAXIMUM"
              ? req.body.cinematicPreset
              : produceMode === "cinematic"
                ? "CINEMATIC"
                : undefined,
          cinematicPackageId: req.body?.cinematicPackageId
            ? String(req.body.cinematicPackageId)
            : undefined,
          enableAdaptiveLearning: !!req.body?.enableAdaptiveLearning,
          learningMode:
            req.body?.learningMode === "RECOMMEND" ||
            req.body?.learningMode === "GUARDED" ||
            req.body?.learningMode === "OBSERVE"
              ? req.body.learningMode
              : undefined,
          learningPackageId: req.body?.learningPackageId
            ? String(req.body.learningPackageId)
            : undefined,
          enableAutonomousStudio: !!req.body?.enableAutonomousStudio,
          studioMode:
            req.body?.studioMode === "MANUAL" ||
            req.body?.studioMode === "ASSISTED" ||
            req.body?.studioMode === "AUTONOMOUS"
              ? req.body.studioMode
              : undefined,
          studioProductionId: req.body?.studioProductionId
            ? String(req.body.studioProductionId)
            : undefined,
        });
        res.status(202).json({
          ...accepted,
          topic,
          topicAutoPicked,
          topicRedirectedFrom: topicRedirectedFrom || null,
          brandId: brandId || null,
          nicheId: nicheId || null,
          hookStyle: hookStyle || null,
          scriptTemplateId: scriptTemplateId || null,
          styleHint,
          auto: true,
        });
        return true;
      }
      const result = await pipeline.produce({
        topic,
        topicAutoPicked,
        language,
        userId: owner,
        mode: produceMode,
        styleHint,
        sceneCount: req.body?.sceneCount,
        durationTargetSec,
        preferPollinations: req.body?.preferPollinations !== false,
        virtualStudioMode: req.body?.virtualStudioMode,
        enableContentStrategy: !!req.body?.enableContentStrategy,
        strategyResearchDepth:
          req.body?.strategyResearchDepth === "QUICK" ||
          req.body?.strategyResearchDepth === "DEEP" ||
          req.body?.strategyResearchDepth === "STANDARD"
            ? req.body.strategyResearchDepth
            : undefined,
        enableContinuity: !!req.body?.enableContinuity,
        continuityPackageId: req.body?.continuityPackageId
          ? String(req.body.continuityPackageId)
          : undefined,
        enableCinematic:
          produceMode === "cinematic"
            ? req.body?.enableCinematic !== false
            : !!req.body?.enableCinematic,
        cinematicPreset:
          req.body?.cinematicPreset === "PREVIEW" ||
          req.body?.cinematicPreset === "STANDARD" ||
          req.body?.cinematicPreset === "CINEMATIC" ||
          req.body?.cinematicPreset === "MAXIMUM"
            ? req.body.cinematicPreset
            : produceMode === "cinematic"
              ? "CINEMATIC"
              : undefined,
        cinematicPackageId: req.body?.cinematicPackageId
          ? String(req.body.cinematicPackageId)
          : undefined,
        enableAdaptiveLearning: !!req.body?.enableAdaptiveLearning,
        learningMode:
          req.body?.learningMode === "RECOMMEND" ||
          req.body?.learningMode === "GUARDED" ||
          req.body?.learningMode === "OBSERVE"
            ? req.body.learningMode
            : undefined,
        learningPackageId: req.body?.learningPackageId
          ? String(req.body.learningPackageId)
          : undefined,
        enableAutonomousStudio: !!req.body?.enableAutonomousStudio,
        studioMode:
          req.body?.studioMode === "MANUAL" ||
          req.body?.studioMode === "ASSISTED" ||
          req.body?.studioMode === "AUTONOMOUS"
            ? req.body.studioMode
            : undefined,
        studioProductionId: req.body?.studioProductionId
          ? String(req.body.studioProductionId)
          : undefined,
      });
      res.status(201).json({
        ...result,
        topic,
        topicAutoPicked,
        topicRedirectedFrom: topicRedirectedFrom || null,
        brandId: brandId || null,
        nicheId: nicheId || null,
        hookStyle: hookStyle || null,
        scriptTemplateId: scriptTemplateId || null,
        styleHint,
        auto: true,
        note: "Free 9-agent pipeline (executePipeline freeOnlyLive); no TikTok publish",
      });
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      if (/paused|target reached|Missing ready/i.test(msg)) {
        res.status(409).json({ error: msg });
        return true;
      }
      throw e;
    }
    return true;
  }

  // One-shot auto batch (hands-off daily produce)
  if (path === "/api/scheduler/daily/run" && method === "POST") {
    const count = Math.min(Math.max(finiteOr(req.body?.count, 1), 1), 5);
    const language = String(req.body?.language || "vi");
    const { dailyQuotaScheduler } = await import("../../scheduler/dailyQuotaScheduler.js");
    try {
      const result = await dailyQuotaScheduler.runBatch(count, language);
      res.status(result.produced.length ? 201 : 409).json({
        ...result,
        auto: true,
        note: "Scheduler auto-picked topics → FreeProduction → 9-agent freeOnlyLive",
      });
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      if (/paused|target reached|Missing ready|exhausted|429/i.test(msg)) {
        res.status(409).json({ error: msg });
        return true;
      }
      throw e;
    }
    return true;
  }

  // Settings - budgets
  if (path === "/api/settings/budgets" && method === "GET") {
    const rows = db
      .prepare("SELECT * FROM budget_policies ORDER BY created_at DESC")
      .all() as Array<Record<string, unknown>>;
    res.json(
      rows.map((r) => {
        const lim = r.limit_cents;
        const warn = r.warning_threshold;
        return {
          ...r,
          limit_cents:
            typeof lim === "number" && Number.isFinite(lim) && lim >= 0 ? lim : null,
          warning_threshold:
            typeof warn === "number" && Number.isFinite(warn) ? warn : null,
        };
      })
    );
    return true;
  }

  // Brand packs — list + detail (no render)
  if (path === "/api/brands" && method === "GET") {
    const { listBrandSummaries } = await import("../../content/brands/index.js");
    res.json({ brands: listBrandSummaries() });
    return true;
  }

  if (path.startsWith("/api/brands/") && method === "GET") {
    const id = decodeURIComponent(path.replace("/api/brands/", "").split("/")[0] || "");
    const { getBrandPack } = await import("../../content/brands/index.js");
    const pack = getBrandPack(id);
    if (!pack) {
      res.status(404).json({ error: `Unknown brand: ${id}` });
      return true;
    }
    res.json({ brand: pack });
    return true;
  }

  // Default brand / niche / hook / template preference (Create + Settings)
  if (path === "/api/settings/brand" && method === "GET") {
    const { readBrandPreference, getBrandPack } = await import("../../content/brands/index.js");
    const preference = readBrandPreference();
    const brand = getBrandPack(preference.brandId);
    res.json({ preference, brand: brand || null });
    return true;
  }

  if (path === "/api/settings/brand" && (method === "PUT" || method === "POST")) {
    const { writeBrandPreference, getBrandPack } = await import("../../content/brands/index.js");
    try {
      const preference = writeBrandPreference({
        brandId: req.body?.brandId,
        nicheId: req.body?.nicheId,
        hookStyle: req.body?.hookStyle,
        scriptTemplateId: req.body?.scriptTemplateId,
      });
      res.json({ preference, brand: getBrandPack(preference.brandId) });
    } catch (e) {
      res.status(400).json({ error: e instanceof Error ? e.message : String(e) });
    }
    return true;
  }

  // Visual Intelligence — asset cache / providers / scene plan preview / quality thresholds
  if (path === "/api/visual/status" && method === "GET") {
    const { VisualIntelligenceEngine } = await import("../../visual/visualEngine.js");
    const { VISUAL_SCORE_PASS } = await import("../../visual/types.js");
    const { isPexelsConfigured } = await import("../../providers/adapters/pexelsAdapter.js");
    const { isPixabayConfigured } = await import("../../providers/adapters/pixabayAdapter.js");
    const engine = new VisualIntelligenceEngine();
    const cacheStats = engine.getCache().stats();
    const recent = engine.getCache().list(20);
    const stockReady = isPexelsConfigured() || isPixabayConfigured();
    const stockN = recent.filter((e) => e.provider === "pexels" || e.provider === "pixabay").length;
    const svgN = recent.filter((e) => e.provider === "local_svg" || e.kind === "svg").length;
    res.json({
      visualScorePass: VISUAL_SCORE_PASS,
      solidColorIsDefault: false,
      providers: {
        pexels: { configured: isPexelsConfigured(), license: "Pexels License", docs: "https://www.pexels.com/api/" },
        pixabay: {
          configured: isPixabayConfigured(),
          license: "Pixabay Content License",
          docs: "https://pixabay.com/api/docs/",
        },
        freellmapi: { configured: !!process.env.FREELLM_API_KEY, license: "upstream ToS" },
        local_svg: { configured: true, license: "Generated locally" },
        ffmpeg_local: { configured: true, license: "FFmpeg LGPL/GPL — last-resort stills only" },
      },
      cache: cacheStats,
      recentAssets: recent.map((e) => ({
        provider: e.provider,
        kind: e.kind,
        bytes: e.bytes,
        createdAt: e.createdAt,
        attribution: e.attribution
          ? { author: e.attribution.author, license: e.attribution.license, sourceUrl: e.attribution.sourceUrl }
          : null,
      })),
      qualityRepair: {
        milestone: "M15.1",
        stockConfigured: stockReady,
        recentStockAssets: stockN,
        recentSvgAssets: svgN,
        stockPreferredOverSvg: true,
        allSvgFailsGate: true,
        transitionsSafe: ["fade"],
        finalMp4Gate: true,
        englishStockQueries: true,
      },
      features: {
        kenBurns: true,
        transitions: ["fade"],
        overlays: true,
        safeZones: true,
        voiceSubSync: true,
        finalMp4Gate: true,
      },
    });
    return true;
  }

  // Audio Intelligence — providers / voice plan / quality thresholds
  if (path === "/api/audio/status" && method === "GET") {
    const { AUDIO_SCORE_PASS } = await import("../../audio/types.js");
    const {
      edgeTtsHealth,
      listVietnameseEdgeVoices,
      getEdgeTtsCircuitSnapshot,
      isEdgeTtsCircuitOpen,
    } = await import("../../providers/adapters/edgeTtsAdapter.js");
    const { isFreeLlmConfigured, freeLlmListModels } = await import(
      "../../providers/adapters/freeLlmApiAdapter.js"
    );
    const { isEpidemicConfigured } = await import("../../audio/epidemicMcp.js");
    const edge = await edgeTtsHealth();
    const circuit = getEdgeTtsCircuitSnapshot();
    const viVoices = edge.ok && !isEdgeTtsCircuitOpen() ? await listVietnameseEdgeVoices() : [];
    let freeLlmSpeech = { configured: isFreeLlmConfigured(), modelsHint: [] as string[] };
    if (isFreeLlmConfigured()) {
      const models = await freeLlmListModels(true);
      freeLlmSpeech.modelsHint = (models.models || [])
        .map((m) => m.id)
        .filter((id) => /audio|speech|tts|omni|music/i.test(id))
        .slice(0, 12);
    }
    const epidemicConfigured = isEpidemicConfigured();
    const epidemicMusicOff =
      String(process.env.EPIDEMIC_MUSIC || "1").trim().toLowerCase() === "0" ||
      String(process.env.EPIDEMIC_MUSIC || "").trim().toLowerCase() === "false";
    const epidemicAllowPreview = !["0", "false", "no"].includes(
      String(process.env.EPIDEMIC_ALLOW_PREVIEW ?? "1").trim().toLowerCase()
    );
    res.json({
      audioScorePass: AUDIO_SCORE_PASS,
      ttsCircuit: circuit,
      features: {
        voiceSelectionByContent: true,
        pacingPauses: true,
        pronunciationExpansion: true,
        wordTimestamps: true,
        moodMusic: true,
        ducking: true,
        loudnorm: true,
        limiter: true,
        subtitleSyncGates: true,
        epidemicMusic: epidemicConfigured && !epidemicMusicOff,
      },
      providers: {
        edge_tts: {
          configured: edge.ok,
          circuitOpen: circuit.open,
          circuit: circuit,
          error: circuit.open
            ? `circuit open until ${circuit.openUntil} (${circuit.reason || "unknown"})`
            : edge.error,
          vietnameseVoices: viVoices,
          license: "Microsoft Edge read-aloud via edge-tts — verify ToS before commercial publish",
        },
        freellmapi: {
          configured: freeLlmSpeech.configured,
          audioRelatedModels: freeLlmSpeech.modelsHint,
          endpoint: "/v1/audio/speech",
          license: "Upstream FreeLLM TTS ToS",
        },
        sapi_tts: {
          configured: process.platform === "win32",
          license: "Windows SAPI local",
        },
        epidemic_sound: {
          configured: epidemicConfigured,
          enabled: !epidemicMusicOff,
          allowPreview: epidemicAllowPreview,
          role: "primary epic BGM for music_only (MCP SearchRecordings → DownloadRecording or LQ preview)",
          docs: "https://www.epidemicsound.com/account/api-keys",
          keyFile: "server/data/.epidemic_mcp_api_key",
          license:
            "Epidemic Sound MCP — HQ needs subscription DownloadRecording; LQ preview is not claimed commercialUse",
        },
        ffmpeg_local: {
          configured: true,
          role: "mood BGM/SFX lavfi beds — fallback after Epidemic / local music",
          license: "Generated locally",
        },
        elevenlabs: {
          configured: false,
          blockedUnderFreeOnly: true,
          note: "Paid/trial — never auto-selected under COST_MODE=free_only",
        },
      },
      discoveredFreeLlmAudio: {
        note: "Models matching audio/speech/tts/omni/music from ready list — speech uses /audio/speech; chat-only models are not claimed as TTS",
        models: freeLlmSpeech.modelsHint,
      },
    });
    return true;
  }

  if (path === "/api/audio/plan" && method === "POST") {
    const { planVoice } = await import("../../audio/voicePlanner.js");
    const topic = String(req.body?.topic || "demo").trim();
    const script = String(req.body?.script || topic).trim();
    const language = String(req.body?.language || "vi");
    const plan = planVoice({
      topic,
      script,
      language,
      styleHint: req.body?.styleHint,
      category: req.body?.category,
    });
    res.json({ topic, language, plan, note: "Preview only — no TTS network call" });
    return true;
  }

  if (path === "/api/visual/plan" && method === "POST") {
    const { planAllScenes } = await import("../../visual/sceneVisualPlanner.js");
    const topic = String(req.body?.topic || "demo topic").trim();
    const language = String(req.body?.language || "vi");
    const scenesIn = Array.isArray(req.body?.scenes)
      ? req.body.scenes
      : [
          { text: topic, role: "hook" },
          { text: `${topic} detail`, role: "visual" },
          { text: "CTA follow", role: "cta" },
        ];
    const plans = planAllScenes(
      scenesIn.map((s: { text?: string; role?: string }, i: number) => ({
        text: String(s?.text || `scene ${i + 1}`),
        role: String(s?.role || (i === 0 ? "hook" : i === scenesIn.length - 1 ? "cta" : "visual")),
      })),
      topic,
      { language, styleHint: req.body?.styleHint }
    );
    res.json({ topic, language, plans, note: "Preview only — no network fetch" });
    return true;
  }

  // Content Intelligence — topic/scripts/hooks/scores/history
  if (path === "/api/content/status" && method === "GET") {
    const { CONTENT_SCORE_PASS } = await import("../../content/types.js");
    const { SCORE_DISCLAIMER } = await import("../../content/contentScore.js");
    const outRoot = nodePath.resolve(process.cwd(), "outputs", "free");
    const history: Array<{ jobId: string; topic?: string; contentPassed?: boolean; overall?: number }> = [];
    if (fs.existsSync(outRoot)) {
      for (const dir of fs.readdirSync(outRoot).slice(-40)) {
        const reportPath = nodePath.join(outRoot, dir, "content_report.json");
        if (!fs.existsSync(reportPath)) continue;
        try {
          const r = JSON.parse(fs.readFileSync(reportPath, "utf8")) as {
            jobId?: string;
            selectedTopic?: { title?: string };
            contentPassed?: boolean;
            scores?: { overall?: number };
          };
          const overallRaw = r.scores?.overall;
          history.push({
            jobId: r.jobId || dir,
            topic: r.selectedTopic?.title,
            contentPassed: r.contentPassed,
            overall:
              typeof overallRaw === "number" && Number.isFinite(overallRaw)
                ? overallRaw
                : undefined,
          });
        } catch {
          /* skip */
        }
      }
    }
    res.json({
      contentScorePass: CONTENT_SCORE_PASS,
      disclaimer: SCORE_DISCLAIMER,
      features: {
        topicIntelligence: true,
        multiScriptAbc: true,
        hookEngine: true,
        storyArchitect: true,
        retentionEngine: true,
        factChecking: true,
        qualityGate: true,
        vietnamese: true,
        noFabricatedTrends: true,
        scoresNotViewPredictors: true,
        listCoverageGate: true,
        ctaDedupe: true,
        safeTopicLabels: true,
      },
      qualityRepair: {
        milestone: "M15.1",
        listCoverageGate: true,
        brokenHookTruncationGate: true,
        duplicatedCtaGate: true,
      },
      history: history.slice(-20).reverse(),
    });
    return true;
  }

  if (path === "/api/content/plan" && method === "POST") {
    const { ContentIntelligenceEngine } = await import("../../content/contentEngine.js");
    const {
      buildBrandStyleHint,
      resolveBrandTopic,
      readBrandPreference,
    } = await import("../../content/brands/index.js");
    const pref = readBrandPreference();
    const brandId = String(req.body?.brandId || pref.brandId || "").trim() || undefined;
    const nicheId =
      req.body?.nicheId != null
        ? String(req.body.nicheId || "").trim() || undefined
        : pref.nicheId || undefined;
    const hookStyle =
      req.body?.hookStyle != null
        ? String(req.body.hookStyle || "").trim() || undefined
        : pref.hookStyle || undefined;
    const scriptTemplateId =
      req.body?.scriptTemplateId != null
        ? String(req.body.scriptTemplateId || "").trim() || undefined
        : pref.scriptTemplateId || undefined;
    let topic = String(req.body?.topic || "").trim();
    if (!topic) {
      topic =
        resolveBrandTopic({ brandId, nicheId }) ||
        "demo topic";
    }
    const styleHint =
      String(req.body?.styleHint || "").trim() ||
      buildBrandStyleHint({ brandId, nicheId, hookStyle, scriptTemplateId });
    const language = String(req.body?.language || "vi");
    const {
      pickDurationTargetFromBody,
      normalizeRequestedDurationSec,
    } = await import("../../pipeline/durationIntegrity.js");
    const durationTargetSec = normalizeRequestedDurationSec(
      pickDurationTargetFromBody(req.body as Record<string, unknown>) ?? 22,
      22
    );
    const workDir = nodePath.join(
      nodePath.resolve(process.cwd(), "outputs", "free", "_content_preview"),
      `preview_${Date.now()}`
    );
    const engine = new ContentIntelligenceEngine();
    const report = await engine.resolveAll({
      jobId: `preview_${Date.now()}`,
      topic,
      language,
      category: req.body?.category || styleHint,
      styleHint,
      brandId,
      nicheId,
      hookStyle,
      scriptTemplateId,
      researchSummary: req.body?.researchSummary,
      durationTargetSec,
      workDir,
    });
    res.json({
      topic,
      language,
      durationTargetSec,
      brandId: brandId || null,
      nicheId: nicheId || null,
      hookStyle: hookStyle || null,
      scriptTemplateId: scriptTemplateId || null,
      styleHint,
      report: {
        selectedTopic: report.selectedTopic,
        topicIdeas: report.topicIdeas,
        scripts: report.scripts,
        selectedScript: report.selectedScript,
        hooks: report.hooks,
        selectedHook: report.selectedHook,
        story: report.story,
        retentionIssues: report.retentionIssues,
        optimizedScript: report.optimizedScript,
        claims: report.claims,
        scores: report.scores,
        contentPassed: report.contentPassed,
        failReasons: report.failReasons,
      },
      note: "Preview plan — FreeLLM enrich optional; no video render",
    });
    return true;
  }


  return false;
}

export const freePipelineMediaSubRouter: LegacyApiSubRouterModule = {
  id: "api.routes.free-pipeline-media",
  domain: "free_produce_brands_visual_audio_content",
  handler: handleFreePipelineMediaRoutes,
};
