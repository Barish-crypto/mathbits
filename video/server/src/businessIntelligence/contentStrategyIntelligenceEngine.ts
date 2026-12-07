/**
 * ContentStrategyIntelligenceEngine — thin BI facade over M22 (no duplicate strategy engine).
 */
import { businessIntelligenceDataLayer, labeled } from "./businessIntelligenceDataLayer.js";
import type { ContentStrategyBiSummary } from "./types.js";

export class ContentStrategyIntelligenceEngine {
  summarizeLatest(): ContentStrategyBiSummary {
    const list = businessIntelligenceDataLayer.strategySummaries(1);
    if (!list.length) {
      return {
        packageId: null,
        topic: null,
        depth: null,
        ideaCount: labeled(null, "UNAVAILABLE", "No M22 strategy packages on disk"),
        predictedViews: null,
        predictedEngagement: null,
        status: "UNAVAILABLE",
        honestyNote: "Reuse M22 ContentIntelligenceCore packages only — never invent trends/views",
        sources: ["strategy/store"],
      };
    }
    const summary = list[0];
    const pkg = businessIntelligenceDataLayer.loadStrategy(summary.id);
    return {
      packageId: summary.id,
      topic: summary.topic,
      depth: summary.depth,
      ideaCount: labeled(summary.ideaCount, "MEASURED", "ideaCount from M22 package index", [
        "strategy",
        summary.id,
      ]),
      predictedViews: null,
      predictedEngagement: null,
      status: pkg ? "DERIVED" : "INSUFFICIENT_EVIDENCE",
      honestyNote:
        "predictedViews/predictedEngagement remain null (M22 + M29 policy). Editorial fields only.",
      sources: ["strategy", summary.id],
    };
  }

  summarizePackage(packageId: string): ContentStrategyBiSummary {
    const pkg = businessIntelligenceDataLayer.loadStrategy(packageId);
    if (!pkg) {
      return {
        packageId,
        topic: null,
        depth: null,
        ideaCount: labeled(null, "UNAVAILABLE", `Strategy package ${packageId} not found`),
        predictedViews: null,
        predictedEngagement: null,
        status: "UNAVAILABLE",
        honestyNote: "Missing M22 package",
        sources: ["strategy", packageId],
      };
    }
    return {
      packageId: pkg.id,
      topic: pkg.seedTopic,
      depth: pkg.depth,
      ideaCount: labeled(pkg.ideas.length, "MEASURED", "ideas[] length", ["strategy", pkg.id]),
      predictedViews: null,
      predictedEngagement: null,
      status: "DERIVED",
      honestyNote: "Facade over M22 StrategyPackage — no duplicate analytics",
      sources: ["strategy", pkg.id],
    };
  }
}

export const contentStrategyIntelligenceEngine = new ContentStrategyIntelligenceEngine();
