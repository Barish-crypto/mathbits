/**
 * BusinessAdvisorEngine — labeled RECOMMEND items; never auto ads/publish.
 */
import type {
  BiWorkspaceSnapshot,
  BusinessAdviceItem,
  BusinessAdvisorReport,
} from "./types.js";
import { REVENUE_NOT_CONNECTED_MESSAGE } from "./types.js";

export class BusinessAdvisorEngine {
  advise( partial: {
    jobStats: BiWorkspaceSnapshot["jobStats"];
    videoPerformance: BiWorkspaceSnapshot["videoPerformance"];
    strategy: BiWorkspaceSnapshot["strategy"];
    productionEfficiency: BiWorkspaceSnapshot["productionEfficiency"];
    revenue: BiWorkspaceSnapshot["revenue"];
    experiments: BiWorkspaceSnapshot["experiments"];
  }): BusinessAdvisorReport {
    const items: BusinessAdviceItem[] = [];

    items.push({
      kind: "RECOMMEND",
      code: "revenue_connect",
      message: `${REVENUE_NOT_CONNECTED_MESSAGE} — connect a verified payout/ads feed before optimizing monetization.`,
      impact: "high",
      confidence: 1,
      evidence: [
        {
          source: "revenueIntelligenceEngine",
          provenance: "UNAVAILABLE",
          detail: partial.revenue.message,
        },
      ],
      autoAds: false,
      autoPublish: false,
    });

    const anyConnected = partial.videoPerformance.some((v) => v.connection === "CONNECTED");
    if (!anyConnected) {
      items.push({
        kind: "RECOMMEND",
        code: "import_performance",
        message:
          "No MEASURED platform engagement bound to jobs. Import verified snapshots or publish with analytics capture before ranking content.",
        impact: "high",
        confidence: 0.9,
        evidence: [
          {
            source: "videoPerformanceAnalyzer",
            provenance: "UNAVAILABLE",
            detail: "All analyzed jobs NOT_CONNECTED or empty set",
          },
        ],
        autoAds: false,
        autoPublish: false,
      });
    }

    if (partial.strategy.status === "UNAVAILABLE") {
      items.push({
        kind: "RECOMMEND",
        code: "run_strategy",
        message: "No M22 strategy package available — run /strategy analyze to seed editorial opportunities.",
        impact: "medium",
        confidence: 0.75,
        evidence: [
          {
            source: "contentStrategyIntelligenceEngine",
            provenance: "UNAVAILABLE",
            detail: partial.strategy.honestyNote,
          },
        ],
        autoAds: false,
        autoPublish: false,
      });
    }

    if (partial.productionEfficiency.qaPassRate.provenance === "INSUFFICIENT_EVIDENCE") {
      items.push({
        kind: "RECOMMEND",
        code: "run_production_qa",
        message: "Production QA evidence insufficient — run M20 Production QA on completed renders.",
        impact: "medium",
        confidence: 0.7,
        evidence: [
          {
            source: "productionEfficiencyAnalyzer",
            provenance: "INSUFFICIENT_EVIDENCE",
            detail: partial.productionEfficiency.honestyNote,
          },
        ],
        autoAds: false,
        autoPublish: false,
      });
    } else if (
      partial.productionEfficiency.qaPassRate.value !== null &&
      partial.productionEfficiency.qaPassRate.value < 0.7
    ) {
      items.push({
        kind: "RECOMMEND",
        code: "improve_qa_pass_rate",
        message: "Derived QA pass rate is below 0.7 — prioritize failing inspector findings before scaling campaigns.",
        impact: "high",
        confidence: 0.65,
        evidence: [
          {
            source: "productionEfficiencyAnalyzer",
            provenance: "DERIVED",
            detail: `qaPassRate=${partial.productionEfficiency.qaPassRate.value}`,
          },
        ],
        autoAds: false,
        autoPublish: false,
      });
    }

    if (partial.experiments.length === 0) {
      items.push({
        kind: "RECOMMEND",
        code: "create_learning_experiment",
        message: "No M25 creative experiments yet — create hook A/B experiments without claiming significance.",
        impact: "low",
        confidence: 0.6,
        evidence: [
          {
            source: "creativeExperimentEngine",
            provenance: "UNAVAILABLE",
            detail: "learning experiments list empty",
          },
        ],
        autoAds: false,
        autoPublish: false,
      });
    }

    if (partial.jobStats.total.value === 0 && partial.jobStats.total.provenance === "MEASURED") {
      items.push({
        kind: "RECOMMEND",
        code: "free_produce",
        message: "No video jobs yet — use free-produce /create; BI will not auto-publish or run ads.",
        impact: "medium",
        confidence: 0.85,
        evidence: [
          {
            source: "businessIntelligenceDataLayer.jobStats",
            provenance: "MEASURED",
            detail: "video_jobs count is 0",
          },
        ],
        autoAds: false,
        autoPublish: false,
      });
    }

    return {
      items,
      revenueMessage: REVENUE_NOT_CONNECTED_MESSAGE,
      fabricatedMetrics: false,
      spendCents: 0,
      honestyNote:
        "Advisor emits RECOMMEND only. autoAds=false autoPublish=false. Confidence lowered when evidence is UNAVAILABLE.",
    };
  }
}

export const businessAdvisorEngine = new BusinessAdvisorEngine();
