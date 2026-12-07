/**
 * M25 feedback loop — forward BI observations into learning (OBSERVE/RECOMMEND only).
 * Never claims model weight training. Never auto-applies ads/publish.
 */
import { AdaptiveLearningCore } from "../learning/adaptiveLearningCore.js";
import type { BiWorkspaceSnapshot, M25FeedbackLoopResult } from "./types.js";

export class M25FeedbackLoop {
  private learning = new AdaptiveLearningCore();

  async forward(workspace: BiWorkspaceSnapshot, topic?: string): Promise<M25FeedbackLoopResult> {
    const domains: string[] = [];
    if (workspace.videoPerformance.some((v) => v.connection === "CONNECTED")) {
      domains.push("audience");
    }
    if (workspace.productionEfficiency.reportCount.value > 0) {
      domains.push("production");
    }
    if (workspace.strategy.packageId) {
      domains.push("strategy");
    }
    if (workspace.experiments.length) {
      domains.push("creative");
    }
    domains.push("ops");

    const creativeFeedbackItems = workspace.advisor.items.slice(0, 8).map((item) => ({
      code: `m29_${item.code}`,
      message: item.message,
      suggestedAction: "review_in_business_intelligence",
    }));

    try {
      const pkg = await this.learning.learn({
        topic: topic || "business-intelligence-feedback",
        mode: "RECOMMEND",
        jobId: workspace.videoPerformance.find((v) => v.videoJobId)?.videoJobId,
        qaOverall: workspace.productionEfficiency.qaPassRate.value !== null ? "from_bi" : null,
        productionSuccess:
          workspace.jobStats.completed.value > 0 ? true : workspace.jobStats.failed.value > 0 ? false : null,
        creativeFeedbackItems,
        nicheHints: [
          `revenue:${workspace.revenue.message}`,
          `jobs:${workspace.jobStats.total.value}:${workspace.jobStats.total.provenance}`,
          "modelWeightTraining:false",
          "autoAds:false",
          "autoPublish:false",
        ],
        persist: true,
      });
      return {
        learningPackageId: pkg.id,
        mode: "RECOMMEND",
        modelWeightTraining: false,
        forwardedDomains: domains,
        honestyNote:
          "Forwarded BI observations into M25 AdaptiveLearningCore (RECOMMEND). No weight training. No auto ads/publish.",
        spendCents: 0,
      };
    } catch (e) {
      return {
        learningPackageId: null,
        mode: "OBSERVE",
        modelWeightTraining: false,
        forwardedDomains: domains,
        honestyNote: `M25 learn unavailable: ${e instanceof Error ? e.message : String(e)} — BI still honest`,
        spendCents: 0,
      };
    }
  }
}

export const m25FeedbackLoop = new M25FeedbackLoop();
