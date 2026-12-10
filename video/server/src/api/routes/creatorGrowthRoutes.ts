/**
 * Legacy API Sub-Router — Autonomous Studio, Creator Studio, Distribution, Business Intelligence & Autopilot.
 */
import fs from "node:fs";
import { canAccessResource, scopedUserFilter } from "../../security/ownership.js";
import {
  videoJobCompletedSqlList,
  videoJobFailedSqlList,
  videoJobInProgressSqlList,
} from "../../utils/videoJobStatuses.js";
import {
  httpStatusFromError,
  type LegacyApiRouteContext,
  type LegacyApiSubRouterModule,
} from "./types.js";

export async function handleCreatorGrowthRoutes(ctx: LegacyApiRouteContext): Promise<boolean> {
  const { db, req, res, path, method, user } = ctx;

  // ── M26 Autonomous Studio (MasterOrchestrator) ─────────────────────────
  if (path === "/api/studio/status" && method === "GET") {
    const { listProductions, loadReliability } = await import("../../studio/store.js");
    const { STUDIO_ENGINE_VERSION, STUDIO_PACKAGE_VERSION } = await import("../../studio/types.js");
    const { STUDIO_AGENT_MAP, assertStudioNoThirteenthAgent } = await import(
      "../../studio/agentMapping.js"
    );
    const { expectedAgentCount } = await import("../../agents/agentRegistry.js");
    assertStudioNoThirteenthAgent();
    res.json({
      milestone: "M26",
      engineVersion: STUDIO_ENGINE_VERSION,
      packageVersion: STUDIO_PACKAGE_VERSION,
      agentCount: expectedAgentCount(),
      agentMapping: { ...STUDIO_AGENT_MAP },
      modes: ["MANUAL", "ASSISTED", "AUTONOMOUS", "BATCH", "SERIES"],
      spendCents: 0,
      tikTokAutoPublish: false,
      fabricatedStatus: false,
      features: {
        masterOrchestrator: true,
        requestUnderstanding: true,
        productionPlanning: true,
        persistentDag: true,
        agentRegistry: true,
        agentDispatcher: true,
        communicationBus: true,
        agentMemoryContext: true,
        resultValidation: true,
        conflictResolution: true,
        productionCompletion: true,
        agentReliability: true,
        m18RecoveryHooks: true,
        m25LearningFeedbackHooks: true,
        optionalFreeProduceStage: true,
        noThirteenthAgent: true,
        noTikTokAutoPublish: true,
        jobsRemainsMonitor: true,
        virtualStudioSeparate: true,
      },
      reliability: loadReliability(),
      recentProductions: listProductions(20),
    });
    return true;
  }

  if (path === "/api/studio/productions" && method === "GET") {
    const { listProductions, loadProduction } = await import("../../studio/store.js");
    const summaries = listProductions(40);
    const full = req.query?.full === "1" || req.query?.full === "true";
    if (!full) {
      res.json({ productions: summaries });
      return true;
    }
    res.json({
      productions: summaries.map((s) => loadProduction(s.id)).filter(Boolean),
    });
    return true;
  }

  if (path.startsWith("/api/studio/productions/") && method === "GET") {
    const { loadProduction } = await import("../../studio/store.js");
    const id = path.replace("/api/studio/productions/", "").split("/")[0];
    const prod = loadProduction(id);
    if (!prod) {
      res.status(404).json({ error: "Studio production not found" });
      return true;
    }
    res.json({ production: prod });
    return true;
  }

  if (path === "/api/studio/reliability" && method === "GET") {
    const { loadReliability } = await import("../../studio/store.js");
    res.json({ reliability: loadReliability(), fabricated: false });
    return true;
  }

  if (path === "/api/studio/orchestrate" && method === "POST") {
    const { MasterOrchestrator } = await import("../../studio/masterOrchestrator.js");
    const topic = String(req.body?.topic || req.body?.brief?.topic || "").trim();
    if (!topic && !req.body?.productionId) {
      res.status(400).json({ error: "topic (or brief.topic) is required unless resuming productionId" });
      return true;
    }
    try {
      const orch = new MasterOrchestrator();
      const result = await orch.orchestrate({
        brief: {
          topic: topic || "resume",
          niche: req.body?.niche || req.body?.brief?.niche,
          goal: req.body?.goal || req.body?.brief?.goal,
          count: req.body?.count ?? req.body?.brief?.count,
          language: req.body?.language || req.body?.brief?.language,
          durationTargetSec:
            req.body?.durationTargetSec ?? req.body?.brief?.durationTargetSec,
          seriesTitle: req.body?.seriesTitle || req.body?.brief?.seriesTitle,
          notes: req.body?.notes || req.body?.brief?.notes,
        },
        mode: req.body?.mode,
        approve: !!req.body?.approve,
        productionId: req.body?.productionId ? String(req.body.productionId) : undefined,
        dispatch: req.body?.dryRun ? { dryRun: true } : undefined,
        jobId: req.body?.jobId ? String(req.body.jobId) : undefined,
        tryHeal: !!req.body?.tryHeal,
        persist: req.body?.persist !== false,
        briefs: Array.isArray(req.body?.briefs) ? req.body.briefs : undefined,
      });
      if ("productions" in result) {
        res.json({
          batch: result,
          spendCents: 0,
          tikTokAutoPublish: false,
          fabricatedStatus: false,
        });
      } else {
        res.json({
          production: result,
          spendCents: 0,
          tikTokAutoPublish: false,
          fabricatedStatus: false,
        });
      }
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : String(err) });
    }
    return true;
  }

  // ── M27 Creator Studio (aggregation over M17–M26; not a new engine) ─────
  if (path === "/api/creator-studio/status" && method === "GET") {
    const { creatorStudioCore } = await import("../../creatorStudio/creatorStudioCore.js");
    res.json(creatorStudioCore.status());
    return true;
  }

  if (path === "/api/creator-studio/dashboard" && method === "GET") {
    const { creatorStudioCore } = await import("../../creatorStudio/creatorStudioCore.js");
    const scope = scopedUserFilter(user);
    const whereUser = scope.admin ? "" : " WHERE user_id = ?";
    const params = scope.admin ? [] : [scope.userId!];
    const andOrWhere = whereUser ? `${whereUser} AND` : " WHERE";
    const total = (
      db.prepare(`SELECT COUNT(*) AS c FROM video_jobs${whereUser}`).get(...params) as {
        c: number;
      }
    ).c;
    const inProgress = (
      db
        .prepare(
          `SELECT COUNT(*) AS c FROM video_jobs${andOrWhere} status IN (
             ${videoJobInProgressSqlList()}
           )`
        )
        .get(...params) as { c: number }
    ).c;
    const completed = (
      db
        .prepare(
          `SELECT COUNT(*) AS c FROM video_jobs${andOrWhere} status IN (${videoJobCompletedSqlList()})`
        )
        .get(...params) as { c: number }
    ).c;
    const failed = (
      db
        .prepare(
          `SELECT COUNT(*) AS c FROM video_jobs${andOrWhere} status IN (${videoJobFailedSqlList()})`
        )
        .get(...params) as { c: number }
    ).c;
    const dashboard = await creatorStudioCore.buildDashboard({
      totalVideos: total,
      inProgress,
      completed,
      failed,
      source: "video_jobs",
    });
    res.json(dashboard);
    return true;
  }

  if (path === "/api/creator-studio/projects" && method === "GET") {
    const { creatorStudioCore } = await import("../../creatorStudio/creatorStudioCore.js");
    const full = req.query?.full === "1" || req.query?.full === "true";
    const summaries = creatorStudioCore.listProjects(40);
    if (!full) {
      res.json({ projects: summaries });
      return true;
    }
    res.json({
      projects: summaries.map((s) => creatorStudioCore.getProject(s.id)).filter(Boolean),
    });
    return true;
  }

  if (path === "/api/creator-studio/projects" && method === "POST") {
    const { creatorStudioCore } = await import("../../creatorStudio/creatorStudioCore.js");
    try {
      const project = creatorStudioCore.createProject(req.body || {});
      res.json({ project, spendCents: 0, fabricatedMetrics: false });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : String(err) });
    }
    return true;
  }

  if (path.startsWith("/api/creator-studio/projects/") && method === "GET") {
    const { creatorStudioCore } = await import("../../creatorStudio/creatorStudioCore.js");
    const id = path.replace("/api/creator-studio/projects/", "").split("/")[0];
    const project = creatorStudioCore.getProject(id);
    if (!project) {
      res.status(404).json({ error: "Project not found" });
      return true;
    }
    res.json({ project });
    return true;
  }

  if (path.startsWith("/api/creator-studio/projects/") && method === "PATCH") {
    const { creatorStudioCore } = await import("../../creatorStudio/creatorStudioCore.js");
    const id = path.replace("/api/creator-studio/projects/", "").split("/")[0];
    try {
      const project = creatorStudioCore.updateProject(id, req.body || {});
      res.json({ project, spendCents: 0, fabricatedMetrics: false });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : String(err) });
    }
    return true;
  }

  if (path === "/api/creator-studio/campaigns" && method === "GET") {
    const { creatorStudioCore } = await import("../../creatorStudio/creatorStudioCore.js");
    const full = req.query?.full === "1" || req.query?.full === "true";
    const summaries = creatorStudioCore.listCampaigns(40);
    if (!full) {
      res.json({ campaigns: summaries });
      return true;
    }
    res.json({
      campaigns: summaries.map((s) => creatorStudioCore.getCampaign(s.id)).filter(Boolean),
    });
    return true;
  }

  if (path === "/api/creator-studio/campaigns" && method === "POST") {
    const { creatorStudioCore } = await import("../../creatorStudio/creatorStudioCore.js");
    try {
      const campaign = creatorStudioCore.createCampaign(req.body || {});
      res.json({ campaign, spendCents: 0, fabricatedMetrics: false });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : String(err) });
    }
    return true;
  }

  if (path.startsWith("/api/creator-studio/campaigns/") && method === "GET") {
    const { creatorStudioCore } = await import("../../creatorStudio/creatorStudioCore.js");
    const id = path.replace("/api/creator-studio/campaigns/", "").split("/")[0];
    const campaign = creatorStudioCore.getCampaign(id);
    if (!campaign) {
      res.status(404).json({ error: "Campaign not found" });
      return true;
    }
    res.json({ campaign });
    return true;
  }

  if (path === "/api/creator-studio/series" && method === "GET") {
    const { creatorStudioCore } = await import("../../creatorStudio/creatorStudioCore.js");
    const full = req.query?.full === "1" || req.query?.full === "true";
    const summaries = creatorStudioCore.listSeries(40);
    if (!full) {
      res.json({ series: summaries });
      return true;
    }
    res.json({
      series: summaries.map((s) => creatorStudioCore.getSeries(s.id)).filter(Boolean),
    });
    return true;
  }

  if (path === "/api/creator-studio/series" && method === "POST") {
    const { creatorStudioCore } = await import("../../creatorStudio/creatorStudioCore.js");
    try {
      const series = creatorStudioCore.createSeries(req.body || {});
      res.json({ series, spendCents: 0, fabricatedMetrics: false });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : String(err) });
    }
    return true;
  }

  if (path.startsWith("/api/creator-studio/series/") && method === "GET") {
    const { creatorStudioCore } = await import("../../creatorStudio/creatorStudioCore.js");
    const id = path.replace("/api/creator-studio/series/", "").split("/")[0];
    const series = creatorStudioCore.getSeries(id);
    if (!series) {
      res.status(404).json({ error: "Series not found" });
      return true;
    }
    res.json({ series });
    return true;
  }

  if (path === "/api/creator-studio/storyboard" && method === "GET") {
    const { creatorStudioCore } = await import("../../creatorStudio/creatorStudioCore.js");
    const creativePackageId = String(req.query?.creativePackageId || "").trim();
    if (!creativePackageId) {
      res.status(400).json({ error: "creativePackageId query is required" });
      return true;
    }
    try {
      res.json({ storyboard: creatorStudioCore.getStoryboard(creativePackageId) });
    } catch (err) {
      res.status(404).json({ error: err instanceof Error ? err.message : String(err) });
    }
    return true;
  }

  if (path === "/api/creator-studio/library" && method === "GET") {
    const { creatorStudioCore } = await import("../../creatorStudio/creatorStudioCore.js");
    res.json({ library: creatorStudioCore.getLibrary(40) });
    return true;
  }

  if (path === "/api/creator-studio/review" && method === "GET") {
    const { creatorStudioCore } = await import("../../creatorStudio/creatorStudioCore.js");
    const jobId = req.query?.jobId ? String(req.query.jobId) : undefined;
    let jobTopic: string | undefined;
    let jobStatus: string | undefined;
    let videoPath: string | undefined;
    if (jobId) {
      const job = db.prepare("SELECT * FROM video_jobs WHERE id = ?").get(jobId) as
        | (Record<string, unknown> & { user_id: string; topic?: string; status?: string })
        | undefined;
      if (!job || canAccessResource(user, job.user_id) === "deny") {
        res.status(404).json({ error: "Job not found" });
        return true;
      }
      jobTopic = job.topic ? String(job.topic) : undefined;
      jobStatus = job.status ? String(job.status) : undefined;
      const render = db
        .prepare(
          `SELECT local_path, output_url FROM render_jobs
           WHERE video_job_id = ? AND status = 'completed'
           ORDER BY created_at DESC LIMIT 1`
        )
        .get(jobId) as { local_path?: string | null; output_url?: string | null } | undefined;
      const wf = db
        .prepare(
          `SELECT state_json FROM workflows WHERE video_job_id = ? ORDER BY created_at DESC LIMIT 1`
        )
        .get(jobId) as { state_json?: string } | undefined;
      videoPath = render?.local_path || render?.output_url || undefined;
      if ((!videoPath || String(videoPath).startsWith("http")) && wf?.state_json) {
        try {
          const st = JSON.parse(wf.state_json) as { data?: { outputPath?: string } };
          if (st.data?.outputPath) videoPath = st.data.outputPath;
        } catch {
          /* ignore */
        }
      }
    }
    const review = creatorStudioCore.buildReview({
      jobId,
      videoPath: req.query?.videoPath ? String(req.query.videoPath) : videoPath,
      qaReportId: req.query?.qaReportId ? String(req.query.qaReportId) : undefined,
      cinematicPackageId: req.query?.cinematicPackageId
        ? String(req.query.cinematicPackageId)
        : undefined,
      jobTopic,
      jobStatus,
    });
    res.json({ review });
    return true;
  }

  if (path === "/api/creator-studio/control" && method === "GET") {
    const { creatorStudioCore } = await import("../../creatorStudio/creatorStudioCore.js");
    const control = await creatorStudioCore.buildControl();
    res.json(control);
    return true;
  }

  // ── M28 Distribution (adaptation / calendar / gated publish; not a new agent) ─
  if (path === "/api/distribution/status" && method === "GET") {
    const { distributionCore } = await import("../../distribution/distributionCore.js");
    res.json(distributionCore.status());
    return true;
  }

  if (path === "/api/distribution/capabilities" && method === "GET") {
    const { distributionCore } = await import("../../distribution/distributionCore.js");
    res.json(distributionCore.capabilities());
    return true;
  }

  if (path === "/api/distribution/workspace" && method === "GET") {
    const { distributionCore } = await import("../../distribution/distributionCore.js");
    res.json(distributionCore.workspaceSummary());
    return true;
  }

  if (path === "/api/distribution/variants" && method === "GET") {
    const { distributionCore } = await import("../../distribution/distributionCore.js");
    const full = req.query?.full === "1" || req.query?.full === "true";
    const summaries = distributionCore.listVariants(40);
    if (!full) {
      res.json({ packages: summaries, fabricatedMetrics: false, spendCents: 0 });
      return true;
    }
    res.json({
      packages: summaries
        .map((s) => distributionCore.getVariantPackage(s.id))
        .filter(Boolean),
      fabricatedMetrics: false,
      spendCents: 0,
    });
    return true;
  }

  if (path === "/api/distribution/variants" && method === "POST") {
    const { distributionCore } = await import("../../distribution/distributionCore.js");
    try {
      const pkg = await distributionCore.createVariants(req.body || {});
      res.json({ package: pkg, spendCents: 0, fabricatedMetrics: false });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : String(err) });
    }
    return true;
  }

  if (path.startsWith("/api/distribution/variants/") && method === "GET") {
    const { distributionCore } = await import("../../distribution/distributionCore.js");
    const id = path.replace("/api/distribution/variants/", "").split("/")[0];
    const pkg = distributionCore.getVariantPackage(id);
    if (!pkg) {
      res.status(404).json({ error: "Variant package not found" });
      return true;
    }
    res.json({ package: pkg });
    return true;
  }

  if (path === "/api/distribution/metadata" && method === "POST") {
    const { distributionCore } = await import("../../distribution/distributionCore.js");
    try {
      const platforms = Array.isArray(req.body?.platforms)
        ? req.body.platforms
        : ["tiktok", "instagram", "youtube"];
      const metadata = distributionCore.buildMetadata(platforms, req.body || {});
      res.json({ metadata, spendCents: 0, fabricatedMetrics: false });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : String(err) });
    }
    return true;
  }

  if (path === "/api/distribution/calendar" && method === "GET") {
    const { distributionCore } = await import("../../distribution/distributionCore.js");
    res.json({
      entries: distributionCore.listCalendar(80),
      fabricatedMetrics: false,
      spendCents: 0,
    });
    return true;
  }

  if (path === "/api/distribution/calendar" && method === "POST") {
    const { distributionCore } = await import("../../distribution/distributionCore.js");
    try {
      const entry = distributionCore.schedule(req.body || {});
      res.json({ entry, spendCents: 0, fabricatedMetrics: false, publishedLive: false });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : String(err) });
    }
    return true;
  }

  if (path.startsWith("/api/distribution/calendar/") && method === "GET") {
    const { distributionCore } = await import("../../distribution/distributionCore.js");
    const id = path.replace("/api/distribution/calendar/", "").split("/")[0];
    const entry = distributionCore.getCalendarEntry(id);
    if (!entry) {
      res.status(404).json({ error: "Calendar entry not found" });
      return true;
    }
    res.json({ entry });
    return true;
  }

  if (path === "/api/distribution/approvals" && method === "POST") {
    const { distributionCore } = await import("../../distribution/distributionCore.js");
    try {
      const approval = distributionCore.createApproval(req.body || {});
      res.json({ approval, spendCents: 0, fabricatedMetrics: false });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : String(err) });
    }
    return true;
  }

  if (path.startsWith("/api/distribution/approvals/") && method === "POST") {
    const { distributionCore } = await import("../../distribution/distributionCore.js");
    const id = path.replace("/api/distribution/approvals/", "").split("/")[0];
    const action = path.replace(`/api/distribution/approvals/${id}/`, "").split("/")[0];
    try {
      if (action === "decide") {
        const decision = req.body?.decision === "rejected" ? "rejected" : "approved";
        const approval = distributionCore.decideApproval(id, decision, req.body?.reason);
        res.json({ approval, spendCents: 0, fabricatedMetrics: false });
        return true;
      }
      if (action === "publish" || action === "attempt") {
        const result = await distributionCore.attemptPublish({
          approvalId: id,
          videoJobId: req.body?.videoJobId,
          forceDryRun: req.body?.forceDryRun,
        });
        res.json(result);
        return true;
      }
      res.status(404).json({ error: "Unknown approval action" });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : String(err) });
    }
    return true;
  }

  if (path === "/api/distribution/analytics" && method === "GET") {
    const { distributionCore } = await import("../../distribution/distributionCore.js");
    const platforms = req.query?.platform
      ? [String(req.query.platform)]
      : undefined;
    res.json(distributionCore.analytics(platforms as never));
    return true;
  }

  // ——— M29 Business Intelligence ———
  if (path === "/api/business-intelligence/status" && method === "GET") {
    const { businessIntelligenceCore } = await import("../../businessIntelligence/businessIntelligenceCore.js");
    res.json(businessIntelligenceCore.status());
    return true;
  }

  if (path === "/api/business-intelligence/workspace" && method === "GET") {
    const { businessIntelligenceCore } = await import("../../businessIntelligence/businessIntelligenceCore.js");
    res.json(businessIntelligenceCore.workspaceSummary());
    return true;
  }

  if (path === "/api/business-intelligence/packages" && method === "GET") {
    const { businessIntelligenceCore } = await import("../../businessIntelligence/businessIntelligenceCore.js");
    const full = req.query?.full === "1" || req.query?.full === "true";
    const summaries = businessIntelligenceCore.listPackages(40);
    if (!full) {
      res.json({ packages: summaries, fabricatedMetrics: false, spendCents: 0 });
      return true;
    }
    res.json({
      packages: summaries
        .map((s) => businessIntelligenceCore.getPackage(s.id))
        .filter(Boolean),
      fabricatedMetrics: false,
      spendCents: 0,
    });
    return true;
  }

  if (path.startsWith("/api/business-intelligence/packages/") && method === "GET") {
    const { businessIntelligenceCore } = await import("../../businessIntelligence/businessIntelligenceCore.js");
    const id = path.replace("/api/business-intelligence/packages/", "").split("/")[0];
    const pkg = businessIntelligenceCore.getPackage(id);
    if (!pkg) {
      res.status(404).json({ error: "BI package not found" });
      return true;
    }
    res.json({ package: pkg, fabricatedMetrics: false, spendCents: 0 });
    return true;
  }

  if (path === "/api/business-intelligence/analyze" && method === "POST") {
    const { businessIntelligenceCore } = await import("../../businessIntelligence/businessIntelligenceCore.js");
    try {
      const pkg = await businessIntelligenceCore.analyzeAndPersist(req.body || {});
      res.json({ package: pkg, spendCents: 0, fabricatedMetrics: false });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : String(err) });
    }
    return true;
  }

  if (path === "/api/business-intelligence/revenue" && method === "GET") {
    const { businessIntelligenceCore } = await import("../../businessIntelligence/businessIntelligenceCore.js");
    res.json(businessIntelligenceCore.revenue());
    return true;
  }

  if (path === "/api/business-intelligence/performance" && method === "GET") {
    const { businessIntelligenceCore } = await import("../../businessIntelligence/businessIntelligenceCore.js");
    const videoJobId = req.query?.videoJobId ? String(req.query.videoJobId) : undefined;
    res.json({
      report: businessIntelligenceCore.videoPerformance(videoJobId),
      fabricatedMetrics: false,
      spendCents: 0,
    });
    return true;
  }

  if (path === "/api/business-intelligence/campaigns" && method === "GET") {
    const { campaignAnalyzer } = await import("../../businessIntelligence/campaignAnalyzer.js");
    res.json({
      campaigns: campaignAnalyzer.analyzeAll(40),
      fabricatedMetrics: false,
      spendCents: 0,
    });
    return true;
  }

  if (path.startsWith("/api/business-intelligence/campaigns/") && method === "GET") {
    const { businessIntelligenceCore } = await import("../../businessIntelligence/businessIntelligenceCore.js");
    const id = path.replace("/api/business-intelligence/campaigns/", "").split("/")[0];
    const report = businessIntelligenceCore.campaign(id);
    if (!report) {
      res.status(404).json({ error: "Campaign BI report not found" });
      return true;
    }
    res.json({ campaign: report, fabricatedMetrics: false, spendCents: 0 });
    return true;
  }

  if (path === "/api/business-intelligence/series" && method === "GET") {
    const { seriesAnalyzer } = await import("../../businessIntelligence/seriesAnalyzer.js");
    res.json({
      series: seriesAnalyzer.analyzeAll(40),
      fabricatedMetrics: false,
      spendCents: 0,
    });
    return true;
  }

  if (path.startsWith("/api/business-intelligence/series/") && method === "GET") {
    const { businessIntelligenceCore } = await import("../../businessIntelligence/businessIntelligenceCore.js");
    const id = path.replace("/api/business-intelligence/series/", "").split("/")[0];
    const report = businessIntelligenceCore.series(id);
    if (!report) {
      res.status(404).json({ error: "Series BI report not found" });
      return true;
    }
    res.json({ series: report, fabricatedMetrics: false, spendCents: 0 });
    return true;
  }

  if (path === "/api/business-intelligence/efficiency" && method === "GET") {
    const { businessIntelligenceCore } = await import("../../businessIntelligence/businessIntelligenceCore.js");
    res.json({
      efficiency: businessIntelligenceCore.productionEfficiency(),
      fabricatedMetrics: false,
      spendCents: 0,
    });
    return true;
  }

  if (path === "/api/business-intelligence/strategy" && method === "GET") {
    const { businessIntelligenceCore } = await import("../../businessIntelligence/businessIntelligenceCore.js");
    res.json({
      strategy: businessIntelligenceCore.strategy(),
      fabricatedMetrics: false,
      spendCents: 0,
    });
    return true;
  }

  if (path === "/api/business-intelligence/experiments" && method === "GET") {
    const { businessIntelligenceCore } = await import("../../businessIntelligence/businessIntelligenceCore.js");
    res.json({
      experiments: businessIntelligenceCore.experiments(),
      fabricatedMetrics: false,
      spendCents: 0,
    });
    return true;
  }

  if (path === "/api/business-intelligence/advisor" && method === "GET") {
    const { businessIntelligenceCore } = await import("../../businessIntelligence/businessIntelligenceCore.js");
    const ws = businessIntelligenceCore.buildWorkspace();
    res.json({ advisor: ws.advisor, fabricatedMetrics: false, spendCents: 0 });
    return true;
  }

  // ——— M30 Creative Autopilot ———
  if (path === "/api/autopilot/status" && method === "GET") {
    const { autopilotCore } = await import("../../autopilot/autopilotCore.js");
    res.json(autopilotCore.status());
    return true;
  }

  if (path === "/api/autopilot/policy" && method === "GET") {
    const { autopilotCore } = await import("../../autopilot/autopilotCore.js");
    res.json(autopilotCore.policy());
    return true;
  }

  if (path === "/api/autopilot/policy" && method === "POST") {
    const { autopilotCore } = await import("../../autopilot/autopilotCore.js");
    try {
      res.json(autopilotCore.setPolicy(req.body || {}));
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : String(err) });
    }
    return true;
  }

  if (path === "/api/autopilot/workspace" && method === "GET") {
    const { autopilotCore } = await import("../../autopilot/autopilotCore.js");
    res.json(await autopilotCore.workspace());
    return true;
  }

  if (path === "/api/autopilot/plan" && method === "POST") {
    const { autopilotCore } = await import("../../autopilot/autopilotCore.js");
    try {
      const plan = await autopilotCore.plan(req.body || {});
      res.json({ plan, spendCents: 0, fabricatedMetrics: false, publishingDisabled: true });
    } catch (err) {
      const status = httpStatusFromError(err, 400);
      res.status(status).json({ error: err instanceof Error ? err.message : String(err) });
    }
    return true;
  }

  if (path === "/api/autopilot/tick" && method === "POST") {
    const { autopilotCore } = await import("../../autopilot/autopilotCore.js");
    try {
      const tick = await autopilotCore.tick(req.body || {});
      res.json({
        tick,
        spendCents: 0,
        fabricatedMetrics: false,
        publishingDisabled: true,
        financialOpsDisabled: true,
      });
    } catch (err) {
      const status = httpStatusFromError(err, 400);
      res.status(status).json({ error: err instanceof Error ? err.message : String(err) });
    }
    return true;
  }

  if (path === "/api/autopilot/loop" && method === "POST") {
    const { autopilotCore } = await import("../../autopilot/autopilotCore.js");
    try {
      const action = String(req.body?.action || "status") as "start" | "stop" | "status";
      res.json(autopilotCore.loop(action));
    } catch (err) {
      const status = httpStatusFromError(err, 400);
      res.status(status).json({ error: err instanceof Error ? err.message : String(err) });
    }
    return true;
  }

  if (path === "/api/autopilot/packages" && method === "GET") {
    const { autopilotCore } = await import("../../autopilot/autopilotCore.js");
    res.json({
      packages: autopilotCore.listPackages(40),
      fabricatedMetrics: false,
      spendCents: 0,
    });
    return true;
  }

  if (path.startsWith("/api/autopilot/packages/") && method === "GET") {
    const { autopilotCore } = await import("../../autopilot/autopilotCore.js");
    const id = path.replace("/api/autopilot/packages/", "").split("/")[0];
    const pkg = autopilotCore.getPackage(id);
    if (!pkg) {
      res.status(404).json({ error: "Autopilot package not found" });
      return true;
    }
    res.json({ package: pkg, fabricatedMetrics: false, spendCents: 0 });
    return true;
  }


  return false;
}

export const creatorGrowthSubRouter: LegacyApiSubRouterModule = {
  id: "api.routes.creator-growth",
  domain: "autonomous_studio_creator_distribution_bi_autopilot",
  handler: handleCreatorGrowthRoutes,
};
