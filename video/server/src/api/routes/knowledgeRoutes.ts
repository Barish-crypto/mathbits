/**
 * Legacy sub-router 5 — Knowledge / Research / Graph / Teacher / Prompts /
 * Analysis. Knowledge-graph and teacher modules were pruned; the surviving
 * surface is M15.3 analysis status + performance import and M17.1 prompts
 * (status/search/library/plan) on the real prompt workflows.
 */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import type { LegacyApiSubRouterModule } from "./types.js";
import { bodyRecord, queryString, send } from "./shared.js";
import { ANALYZER_VERSION, RUBRIC_VERSION } from "../../analysis/calibration.js";
import { manualPerformanceEntry, notConnected } from "../../analysis/performance.js";
import { getPromptsChatMcp } from "../../prompts/promptsChatMcp.js";
import { clampPromptIntelLimit } from "../../prompts/promptIntelligence.js";
import { loadLocalLibrary } from "../../prompts/localLibrary.js";
import { runAllPromptWorkflows, workflowDiscoverAndRank } from "../../prompts/workflows.js";
import type { PromptRole } from "../../prompts/types.js";

const PROMPT_ROLES = new Set(["script", "hook", "storyboard", "visual", "research", "audio", "growth", "vs_camera", "general"]);

function promptRole(raw: string | undefined): PromptRole | undefined {
  return raw && PROMPT_ROLES.has(raw) ? (raw as PromptRole) : undefined;
}

export const knowledgeSubRouter: LegacyApiSubRouterModule = {
  id: "legacy-knowledge-prompts-analysis",
  domain: "knowledge_research_graph_teacher_prompts_analysis",
  handler: async (ctx) => {
    const { method, path: routePath } = ctx;

    if (method === "GET" && routePath === "/api/analysis/status") {
      return send(ctx, 200, {
        milestone: "M15.3.2",
        analyzerVersion: ANALYZER_VERSION,
        rubricVersion: RUBRIC_VERSION,
        features: {
          recommendOnly: true,
          performanceNotConnected: true,
          noVanityDefaults: true,
          forceReanalyze: true,
          historyTenantScoped: true,
          qualityStatusSeparateFromJob: true,
        },
        liveVsMock: { performancePlatformApis: "NOT_CONNECTED" },
      });
    }

    if (method === "POST" && routePath === "/api/analysis/performance/import") {
      const body = bodyRecord(ctx);
      const numericFields = ["views", "likes", "comments", "shares", "awtSec", "completionRate"] as const;
      for (const field of numericFields) {
        const v = body[field];
        if (v !== undefined && (typeof v !== "number" || !Number.isFinite(v))) {
          return send(ctx, 400, {
            error: `${field} must be a finite number`,
            metrics: notConnected(`Manual entry rejected: ${field} is not a finite number`),
          });
        }
      }
      const metrics = manualPerformanceEntry({
        views: body.views as number | undefined,
        likes: body.likes as number | undefined,
        comments: body.comments as number | undefined,
        shares: body.shares as number | undefined,
        awtSec: body.awtSec as number | undefined,
        completionRate: body.completionRate as number | undefined,
        demo: body.demo === true,
      });
      return send(ctx, 200, { metrics });
    }

    if (method === "GET" && routePath === "/api/prompts/status") {
      const mock = queryString(ctx, "mock") === "1" || queryString(ctx, "mock") === "true";
      const client = getPromptsChatMcp(mock ? { mock: true } : undefined);
      const survey = await client.survey();
      return send(ctx, 200, {
        milestone: "M17.1",
        liveOk: survey.liveOk,
        mock: client.isMock(),
        toolCount: survey.toolCount,
        tools: survey.tools,
        keyFingerprint: survey.keyFingerprint,
        features: {
          workflows: ["discoverAndRank", "enrichAgents", "curateLibrary"],
          promptIntelligenceCore: true,
          freeProduceWiring: true,
          verifiedCache: true,
          circuitBreaker: true,
        },
        note: client.isMock()
          ? "mock≠live — mcp_mock survey, no prompts.chat network call"
          : "live prompts.chat MCP survey",
      });
    }

    if (method === "GET" && routePath === "/api/prompts/search") {
      const mock = queryString(ctx, "mock") === "1" || queryString(ctx, "mock") === "true";
      const limit = clampPromptIntelLimit(queryString(ctx, "limit"), 8);
      const result = await workflowDiscoverAndRank({
        query: queryString(ctx, "q") || "",
        role: promptRole(queryString(ctx, "role")),
        language: queryString(ctx, "language"),
        mock,
      });
      return send(ctx, 200, {
        discovered: (result.report?.discovered || []).slice(0, limit),
        spendCents: 0,
        mock,
        summary: result.summary,
        error: result.error,
      });
    }

    if (method === "GET" && routePath === "/api/prompts/library") {
      const entries = loadLocalLibrary();
      return send(ctx, 200, { count: entries.length, entries });
    }

    if (method === "POST" && routePath === "/api/prompts/plan") {
      const body = bodyRecord(ctx);
      const topic = typeof body.topic === "string" ? body.topic.trim() : "";
      if (!topic) return send(ctx, 400, { error: "topic is required" });
      const mock = body.mock === true;
      const outDir = fs.mkdtempSync(path.join(os.tmpdir(), "prompt-plan-"));
      const { results, spendCents } = await runAllPromptWorkflows({
        topic,
        language: typeof body.language === "string" ? body.language : undefined,
        mock,
        outDir,
      });
      return send(ctx, 200, { workflows: results, spendCents, mock });
    }

    return false;
  },
};
