/**
 * M25 learning feedback hooks — invoke AdaptiveLearningCore after studio completion.
 * Never fabricates audience metrics; default OBSERVE; no weight training.
 */
import type { LearningMode } from "../learning/types.js";

export interface StudioLearningFeedbackResult {
  learningPackageId: string | null;
  mode: LearningMode;
  modelWeightTraining: false;
  trainingClaim: "none";
  tikTokAnalytics: string;
  spendCents: 0;
  error?: string;
}

export async function runStudioLearningFeedback(opts: {
  topic: string;
  mode?: LearningMode;
  jobId?: string;
  workflowId?: string;
  productionSuccess?: boolean | null;
  qaOverall?: string | null;
  strategyPackageId?: string;
  creativePackageId?: string;
  continuityPackageId?: string;
  cinematicPackageId?: string;
  persist?: boolean;
}): Promise<StudioLearningFeedbackResult> {
  const mode: LearningMode =
    opts.mode === "RECOMMEND" || opts.mode === "GUARDED" || opts.mode === "OBSERVE"
      ? opts.mode
      : "OBSERVE";

  try {
    const { AdaptiveLearningCore } = await import("../learning/adaptiveLearningCore.js");
    const pkg = await new AdaptiveLearningCore().learn({
      topic: opts.topic,
      mode,
      jobId: opts.jobId,
      workflowId: opts.workflowId,
      productionSuccess: opts.productionSuccess,
      qaOverall: opts.qaOverall,
      hooks: {
        strategyPackageId: opts.strategyPackageId,
        creativePackageId: opts.creativePackageId,
        continuityPackageId: opts.continuityPackageId,
        cinematicPackageId: opts.cinematicPackageId,
      },
      createExperiment: false,
      applyGuardedPromptRollback: false,
      persist: opts.persist !== false,
    });
    return {
      learningPackageId: pkg.id,
      mode: pkg.mode,
      modelWeightTraining: false,
      trainingClaim: "none",
      tikTokAnalytics: pkg.audience.tikTokAnalytics,
      spendCents: 0,
    };
  } catch (err) {
    return {
      learningPackageId: null,
      mode,
      modelWeightTraining: false,
      trainingClaim: "none",
      tikTokAnalytics: "NOT_CONNECTED",
      spendCents: 0,
      error: err instanceof Error ? err.message : String(err),
    };
  }
}
