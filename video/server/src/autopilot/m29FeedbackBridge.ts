/**
 * M29 feedback bridge — optional BI workspace → learning recommend.
 * Does not duplicate analytics engines.
 */
import { REVENUE_NOT_CONNECTED_MESSAGE } from "../businessIntelligence/types.js";
import { businessIntelligenceCore } from "../businessIntelligence/businessIntelligenceCore.js";

export async function runM29Feedback(topic?: string): Promise<{
  ran: boolean;
  learningPackageId: string | null;
  revenueMessage: string;
  honestyNote: string;
}> {
  try {
    const pkg = await businessIntelligenceCore.analyzeAndPersist({
      topic: topic || "autopilot-m29-feedback",
      runM25Feedback: true,
      fixture: false,
    });
    return {
      ran: true,
      learningPackageId: pkg.m25Feedback?.learningPackageId || null,
      revenueMessage: pkg.workspace.revenue.message || REVENUE_NOT_CONNECTED_MESSAGE,
      honestyNote:
        "Forwarded through M29 BusinessIntelligenceCore → M25 RECOMMEND — no analytics fork; no weight training",
    };
  } catch (e) {
    return {
      ran: false,
      learningPackageId: null,
      revenueMessage: REVENUE_NOT_CONNECTED_MESSAGE,
      honestyNote: `M29 feedback skipped: ${e instanceof Error ? e.message : String(e)}`,
    };
  }
}
