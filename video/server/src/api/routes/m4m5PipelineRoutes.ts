/**
 * Legacy API Sub-Router — M4.3, M4.5 & M5 Educational Video Orchestration Pipelines.
 */
import fs from "node:fs";
import { finiteOr } from "../../utils/finiteNumber.js";
import type { LegacyApiRouteContext, LegacyApiSubRouterModule } from "./types.js";

export async function handleM4M5PipelineRoutes(ctx: LegacyApiRouteContext): Promise<boolean> {
  const { req, res, path, method, user } = ctx;

  // ── M4.3 Universal Topic-to-Video Orchestrator API ──
  if (path === "/api/m43/domains" && method === "GET") {
    const { listM43DomainCapabilities } = await import("../../m43/domainAdapter.js");
    res.json({ domains: listM43DomainCapabilities() });
    return true;
  }

  if (path === "/api/m43/jobs" && method === "GET") {
    const { m43Orchestrator } = await import("../../m43/orchestrator.js");
    const limit = finiteOr(req.query?.limit, 30);
    res.json({ items: m43Orchestrator.listJobs(limit) });
    return true;
  }

  if (path === "/api/m43/jobs" && method === "POST") {
    try {
      const { m43Orchestrator } = await import("../../m43/orchestrator.js");
      const topic = String(req.body?.topic || "").trim();
      if (!topic) {
        res.status(400).json({ error: "topic is required" });
        return true;
      }
      const job = m43Orchestrator.createJob({
        topic,
        language: req.body?.language ? String(req.body.language) : "vi",
        targetAudience: req.body?.targetAudience ? String(req.body.targetAudience) : undefined,
        orientation:
          req.body?.orientation === "landscape_16x9" ? "landscape_16x9" : "vertical_9x16",
        targetDurationSec:
          req.body?.targetDurationSec != null ? Number(req.body.targetDurationSec) : 55,
        config: {
          executionMode:
            req.body?.executionMode === "sequential" ? "sequential" : "parallel_safe",
          audioMode:
            req.body?.audioMode === "music_only" ? "music_only" : "voice_and_music",
          runMediaRender: req.body?.runMediaRender !== false,
        },
      });
      if (req.body?.startImmediately === true) {
        void m43Orchestrator.runJob(job.jobId).catch(() => {});
      }
      res.status(201).json(job);
    } catch (e) {
      res.status(400).json({ error: e instanceof Error ? e.message : String(e) });
    }
    return true;
  }

  const m43JobMatch = /^\/api\/m43\/jobs\/([^/]+)(?:\/(start|cancel|resume|artifacts|reports|video))?$/.exec(path);
  if (m43JobMatch) {
    const jobId = decodeURIComponent(m43JobMatch[1]!);
    const sub = m43JobMatch[2] || "";
    const { m43Orchestrator } = await import("../../m43/orchestrator.js");
    const { verifyArtifactIntegrity } = await import("../../m43/jobStore.js");
    const job = m43Orchestrator.getJob(jobId);
    if (!job) {
      res.status(404).json({ error: `M4.3 job not found: ${jobId}` });
      return true;
    }

    if (!sub && method === "GET") {
      res.json(job);
      return true;
    }
    if (sub === "start" && method === "POST") {
      if (req.body?.awaitCompletion === true) {
        const done = await m43Orchestrator.runJob(jobId);
        res.json(done);
      } else {
        void m43Orchestrator.runJob(jobId).catch(() => {});
        res.status(202).json({ accepted: true, jobId, status: "RUNNING" });
      }
      return true;
    }
    if (sub === "resume" && method === "POST") {
      if (job.cancelRequested) {
        m43Orchestrator.store.updateJob(jobId, { cancelRequested: false });
      }
      if (req.body?.awaitCompletion === true) {
        const done = await m43Orchestrator.runJob(jobId);
        res.json(done);
      } else {
        void m43Orchestrator.runJob(jobId).catch(() => {});
        res.status(202).json({ accepted: true, resumed: true, jobId, status: "RUNNING" });
      }
      return true;
    }
    if (sub === "cancel" && method === "POST") {
      const updated = m43Orchestrator.cancelJob(jobId);
      res.json(updated);
      return true;
    }
    if (sub === "artifacts" && method === "GET") {
      const artifacts = m43Orchestrator.store.listArtifacts(jobId).map((a) => ({
        ...a,
        integrity: verifyArtifactIntegrity(a),
      }));
      res.json({ jobId, artifacts });
      return true;
    }
    if (sub === "reports" && method === "GET") {
      const readLatestJson = (artId: string) => {
        const a = m43Orchestrator.store.getLatestArtifact(jobId, artId);
        if (!a || !fs.existsSync(a.filePath)) return null;
        try {
          return JSON.parse(fs.readFileSync(a.filePath, "utf-8"));
        } catch {
          return null;
        }
      };
      res.json({
        jobId,
        qcReport: readLatestJson("qc_report"),
        traceability: readLatestJson("traceability_manifest"),
        scientificClaims: readLatestJson("scientific_claims"),
        timeline: readLatestJson("timeline"),
      });
      return true;
    }
    if (sub === "video" && method === "GET") {
      const mp4Path = job.finalVideo?.mp4Path || m43Orchestrator.store.getLatestArtifact(jobId, "final_mp4")?.filePath;
      if (!mp4Path || !fs.existsSync(mp4Path)) {
        res.status(404).json({ error: "Final MP4 not available yet" });
        return true;
      }
      if (typeof res.sendFile === "function") {
        res.sendFile(mp4Path, "video/mp4");
      } else {
        res.json({ mp4Path, note: "sendFile not wired — open path locally" });
      }
      return true;
    }
  }

  // ── M4.5 AI Director & Adaptive Video Intelligence Engine ──
  if (path === "/api/m45/plan" && method === "POST") {
    const { M45AIDirector } = await import("../../m45/index.js");
    const director = new M45AIDirector();
    try {
      const body = (req.body || {}) as Record<string, unknown>;
      const topic = String(body.topic || "").trim();
      if (!topic) {
        res.status(400).json({ error: "topic is required" });
        return true;
      }
      const planRes = director.createDirectorPlan({
        topic,
        language: body.language ? String(body.language) : "vi",
        orientation: body.orientation === "landscape_16x9" ? "landscape_16x9" : "vertical_9x16",
        targetDurationSec: body.targetDurationSec ? Number(body.targetDurationSec) : 52,
        variantTypes: Array.isArray(body.variantTypes) ? (body.variantTypes as ("scientific" | "cinematic" | "conceptual" | "technical" | "documentary")[]) : undefined,
      });
      if (!planRes.ok) {
        res.status(planRes.unsupportedDomain ? 422 : 400).json(planRes);
        return true;
      }
      res.json(planRes);
    } finally {
      director.close();
    }
    return true;
  }

  if (path === "/api/m45/jobs" && method === "GET") {
    const { M45AIDirector } = await import("../../m45/index.js");
    const director = new M45AIDirector();
    try {
      res.json({ items: director.listJobs() });
    } finally {
      director.close();
    }
    return true;
  }

  if (path === "/api/m45/jobs" && method === "POST") {
    const { M45AIDirector } = await import("../../m45/index.js");
    const body = (req.body || {}) as Record<string, unknown>;
    const topic = String(body.topic || "").trim();
    if (!topic) {
      res.status(400).json({ error: "topic is required" });
      return true;
    }
    const director = new M45AIDirector();
    const input = {
      topic,
      language: body.language ? String(body.language) : "vi",
      orientation: (body.orientation === "landscape_16x9" ? "landscape_16x9" : "vertical_9x16") as "vertical_9x16" | "landscape_16x9",
      targetDurationSec: body.targetDurationSec ? Number(body.targetDurationSec) : 52,
      variantTypes: Array.isArray(body.variantTypes)
        ? (body.variantTypes as ("scientific" | "cinematic" | "conceptual" | "technical" | "documentary")[])
        : (["scientific", "cinematic"] as ("scientific" | "cinematic")[]),
      enableRefinement: body.enableRefinement !== false,
      runMediaRender: body.runMediaRender !== false,
    };
    const runAsync = Boolean(body.async);
    if (runAsync) {
      const planCheck = director.createDirectorPlan(input);
      if (!planCheck.ok) {
        director.close();
        res.status(planCheck.unsupportedDomain ? 422 : 400).json(planCheck);
        return true;
      }
      const runPromise = director.runProduction(input).finally(() => director.close());
      void runPromise.catch(() => {});
      res.status(202).json({ accepted: true, topic, plannedVariants: planCheck.plan?.plannedVariants.map((v) => v.variantType) });
      return true;
    }
    try {
      const job = await director.runProduction(input);
      res.status(job.status === "UNSUPPORTED" ? 422 : 201).json(job);
    } finally {
      director.close();
    }
    return true;
  }

  const m45JobMatch = path.match(/^\/api\/m45\/jobs\/([^/]+)(?:\/(refine|compare|video))?$/);
  if (m45JobMatch) {
    const directorJobId = decodeURIComponent(m45JobMatch[1]!);
    const sub = m45JobMatch[2];
    const { M45AIDirector } = await import("../../m45/index.js");
    const director = new M45AIDirector();
    try {
      const job = director.getJob(directorJobId);
      if (!job) {
        res.status(404).json({ error: `M4.5 Director job not found: ${directorJobId}` });
        return true;
      }
      if (!sub && method === "GET") {
        res.json(job);
        return true;
      }
      if (sub === "compare" && method === "GET") {
        res.json({ directorJobId, comparison: job.comparison, selectedVariantId: job.selectedVariantId });
        return true;
      }
      if (sub === "refine" && method === "POST") {
        const body = (req.body || {}) as Record<string, unknown>;
        const updated = await director.triggerVariantRefinement(
          directorJobId,
          body.variantId ? String(body.variantId) : undefined
        );
        res.json(updated);
        return true;
      }
      if (sub === "video" && method === "GET") {
        const variantId = req.query?.variantId ? String(req.query.variantId) : null;
        const targetVar = variantId
          ? job.variants.find((v) => v.variantId === variantId)
          : job.variants.find((v) => v.variantId === job.selectedVariantId) ?? job.variants[0];
        const mp4Path = targetVar?.finalVideo?.mp4Path ?? job.finalVideo?.mp4Path;
        if (!mp4Path || !fs.existsSync(mp4Path)) {
          res.status(404).json({ error: "Rendered MP4 not available yet" });
          return true;
        }
        if (typeof res.sendFile === "function") {
          res.sendFile(mp4Path, "video/mp4");
        } else {
          res.json({ mp4Path });
        }
        return true;
      }
    } finally {
      director.close();
    }
  }

  // ── M5: Autonomous Educational Video Intelligence System ─────────────
  if (path === "/api/m5/status" && method === "GET") {
    const { M5AutonomousIntelligenceSystem } = await import("../../m5/index.js");
    const sys = new M5AutonomousIntelligenceSystem();
    try {
      const allStrategies = [
        ...sys.strategyRegistry.listProductionHistory(),
        ...sys.strategyRegistry.listExperimentalStrategies(),
      ];
      res.json({
        version: "m5.0",
        profile: "FREE_LOCAL_FIRST",
        paidApisAllowed: false,
        intelligence: sys.getProductionIntelligence(),
        strategies: allStrategies,
        activeProductionStrategy: sys.strategyRegistry.getActiveProductionStrategy(),
        experiments: sys.strategyRegistry.listExperiments(),
        memoryCount: sys.memory.listAll().length,
        knownFailurePatterns: sys.memory.getKnownFailurePatterns(),
        auditIntegrity: sys.auditLog.verifyHashChain(),
      });
    } finally {
      sys.close();
    }
    return true;
  }

  if (path === "/api/m5/intelligence" && method === "GET") {
    const { M5AutonomousIntelligenceSystem } = await import("../../m5/index.js");
    const sys = new M5AutonomousIntelligenceSystem();
    try {
      res.json(sys.getProductionIntelligence());
    } finally {
      sys.close();
    }
    return true;
  }

  if (path === "/api/m5/memory" && method === "GET") {
    const { M5AutonomousIntelligenceSystem } = await import("../../m5/index.js");
    const sys = new M5AutonomousIntelligenceSystem();
    try {
      const topicContains = req.query?.q ? String(req.query.q) : undefined;
      res.json({
        records: topicContains ? sys.memory.search({ topicContains }) : sys.memory.listAll(),
        knownFailurePatterns: sys.memory.getKnownFailurePatterns(),
      });
    } finally {
      sys.close();
    }
    return true;
  }

  if (path === "/api/m5/strategies" && method === "GET") {
    const { M5AutonomousIntelligenceSystem } = await import("../../m5/index.js");
    const sys = new M5AutonomousIntelligenceSystem();
    try {
      res.json({
        activeProduction: sys.strategyRegistry.getActiveProductionStrategy(),
        strategies: [
          ...sys.strategyRegistry.listProductionHistory(),
          ...sys.strategyRegistry.listExperimentalStrategies(),
        ],
        experiments: sys.strategyRegistry.listExperiments(),
      });
    } finally {
      sys.close();
    }
    return true;
  }

  if (path === "/api/m5/jobs" && method === "GET") {
    const { M5AutonomousIntelligenceSystem } = await import("../../m5/index.js");
    const sys = new M5AutonomousIntelligenceSystem();
    try {
      res.json({ jobs: sys.listRuns() });
    } finally {
      sys.close();
    }
    return true;
  }

  if (path === "/api/m5/jobs" && method === "POST") {
    const body = (req.body || {}) as Record<string, unknown>;
    const topic = String(body.topic ?? "").trim();
    if (topic.length < 3 || topic.length > 240) {
      res.status(400).json({ error: "topic is required (3–240 characters)" });
      return true;
    }
    const { M5AutonomousIntelligenceSystem } = await import("../../m5/index.js");
    const sys = new M5AutonomousIntelligenceSystem();
    try {
      const allowedVariants = new Set(["scientific", "cinematic", "conceptual", "technical", "documentary"]);
      const variantTypes = Array.isArray(body.variantTypes)
        ? (body.variantTypes.map(String).filter((v) => allowedVariants.has(v)) as ("scientific" | "cinematic" | "conceptual" | "technical" | "documentary")[])
        : undefined;
      const run = await sys.runAutonomousWorkflow({
        topic,
        language: body.language ? String(body.language) : "vi",
        orientation: body.orientation === "landscape_16x9" ? "landscape_16x9" : "vertical_9x16",
        targetDurationSec: Number.isFinite(Number(body.targetDurationSec)) ? Math.max(45, Math.min(60, Number(body.targetDurationSec))) : 52,
        variantTypes,
        runMediaRender: body.runMediaRender !== false,
        enableRefinement: body.enableRefinement !== false,
      });
      res.status(run.status === "BLOCKED" ? 422 : 201).json(run);
    } finally {
      sys.close();
    }
    return true;
  }

  const m5JobMatch = path.match(/^\/api\/m5\/jobs\/([^/]+)(?:\/(action|video))?$/);
  if (m5JobMatch) {
    const m5JobId = decodeURIComponent(m5JobMatch[1]!);
    const sub = m5JobMatch[2];
    const { M5AutonomousIntelligenceSystem } = await import("../../m5/index.js");
    const sys = new M5AutonomousIntelligenceSystem();
    try {
      const run = sys.getRun(m5JobId);
      if (!run) {
        res.status(404).json({ error: `M5 job not found: ${m5JobId}` });
        return true;
      }
      if (!sub && method === "GET") {
        res.json(run);
        return true;
      }
      if (sub === "action" && method === "POST") {
        const action = String((req.body as Record<string, unknown>)?.action ?? "");
        if (action === "cancel") {
          res.json(sys.requestCancel(m5JobId));
          return true;
        }
        if (action === "resume" || action === "retry") {
          const resumed = await sys.runAutonomousWorkflow(
            { topic: run.topic, runMediaRender: Boolean(run.finalVideo) },
            m5JobId
          );
          res.json(resumed);
          return true;
        }
        res.status(400).json({ error: "action must be cancel, resume, or retry" });
        return true;
      }
      if (sub === "video" && method === "GET") {
        const mp4Path = run.finalVideo?.mp4Path;
        if (!mp4Path || !fs.existsSync(mp4Path)) {
          res.status(404).json({ error: "Rendered MP4 not available for this M5 job" });
          return true;
        }
        if (typeof res.sendFile === "function") {
          res.sendFile(mp4Path, "video/mp4");
        } else {
          res.json({ mp4Path });
        }
        return true;
      }
    } finally {
      sys.close();
    }
  }


  return false;
}

export const m4m5PipelineSubRouter: LegacyApiSubRouterModule = {
  id: "api.routes.m4-m5-pipelines",
  domain: "m43_m45_m5_pipelines",
  handler: handleM4M5PipelineRoutes,
};
