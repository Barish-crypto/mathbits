/**
 * M29 Business Intelligence core — aggregates analyzers; not a 13th agent.
 */
import { randomUUID } from "node:crypto";
import { expectedAgentCount } from "../agents/agentRegistry.js";
import { assertBiNoThirteenthAgent, biAgentMappingRecord } from "./agentMapping.js";
import { businessIntelligenceDataLayer } from "./businessIntelligenceDataLayer.js";
import { videoPerformanceAnalyzer } from "./videoPerformanceAnalyzer.js";
import { contentStrategyIntelligenceEngine } from "./contentStrategyIntelligenceEngine.js";
import { campaignAnalyzer } from "./campaignAnalyzer.js";
import { seriesAnalyzer } from "./seriesAnalyzer.js";
import { productionEfficiencyAnalyzer } from "./productionEfficiencyAnalyzer.js";
import { revenueIntelligenceEngine } from "./revenueIntelligenceEngine.js";
import { creativeExperimentEngine } from "./creativeExperimentEngine.js";
import { businessAdvisorEngine } from "./businessAdvisorEngine.js";
import { m25FeedbackLoop } from "./m25FeedbackLoop.js";
import { listPackages, loadPackage, savePackage } from "./store.js";
import {
  BI_ENGINE_VERSION,
  BI_PACKAGE_VERSION,
  REVENUE_NOT_CONNECTED_MESSAGE,
  type BiPackage,
  type BiWorkspaceSnapshot,
} from "./types.js";

function refuseSecrets(payload: unknown): void {
  const s = JSON.stringify(payload ?? {});
  if (/(api[_-]?key|secret|password|token|bearer\s+[a-z0-9])/i.test(s)) {
    throw new Error("Business Intelligence refuses secret-like payloads");
  }
}

export class BusinessIntelligenceCore {
  status() {
    assertBiNoThirteenthAgent();
    return {
      milestone: "M29" as const,
      engineVersion: BI_ENGINE_VERSION,
      packageVersion: BI_PACKAGE_VERSION,
      agentCount: expectedAgentCount(),
      agentMapping: biAgentMappingRecord(),
      spendCents: 0 as const,
      fabricatedMetrics: false as const,
      revenueMessage: REVENUE_NOT_CONNECTED_MESSAGE,
      freeProduceEntry: "/create" as const,
      doesNotCompeteWithFreeProduce: true as const,
      autoAds: false as const,
      autoPublish: false as const,
      reuses: ["M20", "M22", "M25", "M26", "M27", "M28", "analytics", "analysis"] as const,
      features: {
        businessIntelligenceDataLayer: true,
        videoPerformanceAnalyzer: true,
        contentStrategyIntelligenceEngine: true,
        campaignAnalyzer: true,
        seriesAnalyzer: true,
        productionEfficiencyAnalyzer: true,
        revenueIntelligenceEngine: true,
        creativeExperimentEngine: true,
        businessAdvisorEngine: true,
        m25FeedbackLoop: true,
        creatorStudioBiWorkspace: true,
        noThirteenthAgent: true,
        noFabricatedRevenue: true,
      },
      provenanceLabels: [
        "MEASURED",
        "USER_PROVIDED",
        "DERIVED",
        "ESTIMATED",
        "UNAVAILABLE",
        "INSUFFICIENT_EVIDENCE",
      ] as const,
    };
  }

  buildWorkspace(input?: { videoJobIds?: string[] }): BiWorkspaceSnapshot {
    refuseSecrets(input);
    assertBiNoThirteenthAgent();
    const jobStats = businessIntelligenceDataLayer.jobStats();
    const ids = Array.isArray(input?.videoJobIds) ? input!.videoJobIds!.filter(Boolean).slice(0, 20) : [];
    const videoPerformance =
      ids.length > 0
        ? ids.map((id) => videoPerformanceAnalyzer.analyzeJob(id))
        : [videoPerformanceAnalyzer.analyzeJob(undefined)];
    const strategy = contentStrategyIntelligenceEngine.summarizeLatest();
    const campaigns = campaignAnalyzer.analyzeAll(20);
    const series = seriesAnalyzer.analyzeAll(20);
    const productionEfficiency = productionEfficiencyAnalyzer.analyze(40);
    const revenue = revenueIntelligenceEngine.snapshot();
    const experiments = creativeExperimentEngine.list();
    const advisor = businessAdvisorEngine.advise({
      jobStats,
      videoPerformance,
      strategy,
      productionEfficiency,
      revenue,
      experiments,
    });
    return {
      milestone: "M29",
      engineVersion: BI_ENGINE_VERSION,
      jobStats,
      videoPerformance,
      strategy,
      campaigns,
      series,
      productionEfficiency,
      revenue,
      experiments,
      advisor,
      freeProduceEntry: "/create",
      doesNotCompeteWithFreeProduce: true,
      agentCount: expectedAgentCount(),
      fabricatedMetrics: false,
      spendCents: 0,
      autoAds: false,
      autoPublish: false,
    };
  }

  async analyzeAndPersist(input?: {
    topic?: string;
    videoJobIds?: string[];
    runM25Feedback?: boolean;
    fixture?: boolean;
  }): Promise<BiPackage> {
    refuseSecrets(input);
    const workspace = this.buildWorkspace({ videoJobIds: input?.videoJobIds });
    let m25Feedback = undefined;
    if (input?.runM25Feedback !== false) {
      m25Feedback = await m25FeedbackLoop.forward(workspace, input?.topic);
    }
    const now = new Date().toISOString();
    const pkg: BiPackage = {
      id: `bi-${randomUUID().slice(0, 8)}`,
      createdAt: now,
      updatedAt: now,
      topic: input?.topic,
      workspace,
      m25Feedback,
      fabricatedMetrics: false,
      spendCents: 0,
      fixture: input?.fixture === true ? true : undefined,
    };
    savePackage(pkg);
    return pkg;
  }

  listPackages(limit = 40) {
    return listPackages(limit);
  }

  getPackage(id: string) {
    return loadPackage(id);
  }

  revenue() {
    return revenueIntelligenceEngine.snapshot();
  }

  videoPerformance(videoJobId?: string) {
    return videoPerformanceAnalyzer.analyzeJob(videoJobId);
  }

  campaign(campaignId: string) {
    return campaignAnalyzer.analyze(campaignId);
  }

  series(seriesId: string) {
    return seriesAnalyzer.analyze(seriesId);
  }

  productionEfficiency() {
    return productionEfficiencyAnalyzer.analyze(40);
  }

  strategy() {
    return contentStrategyIntelligenceEngine.summarizeLatest();
  }

  experiments() {
    return creativeExperimentEngine.list();
  }

  workspaceSummary() {
    const workspace = this.buildWorkspace();
    return {
      ...workspace,
      packages: listPackages(20),
      creatorStudioPath: "/creator-studio" as const,
      businessIntelligencePath: "/business-intelligence" as const,
      revenueMessage: REVENUE_NOT_CONNECTED_MESSAGE,
    };
  }
}

export const businessIntelligenceCore = new BusinessIntelligenceCore();
