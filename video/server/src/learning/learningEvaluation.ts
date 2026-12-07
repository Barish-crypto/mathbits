/**
 * LearningEvaluation — heuristic coverage scores (not ML accuracy claims).
 */
import type {
  AudienceLearningReport,
  FeedbackInterpretationReport,
  LearningEvaluationReport,
  LearningMode,
  ProductionKnowledgeRecord,
} from "./types.js";

export class LearningEvaluationEngine {
  evaluate(input: {
    mode: LearningMode;
    knowledge: ProductionKnowledgeRecord;
    feedback: FeedbackInterpretationReport;
    audience: AudienceLearningReport;
    memoryCount: number;
  }): LearningEvaluationReport {
    const actionable = input.feedback.items.filter((i) => i.severity === "action").length;
    const verifiedSources = input.knowledge.sources.filter((s) => s.status === "VERIFIED").length;
    const evidenceCoverage =
      verifiedSources >= 3
        ? ("VERIFIED" as const)
        : verifiedSources >= 1
          ? ("PARTIALLY_VERIFIED" as const)
          : input.knowledge.sources.some((s) => s.status === "INSUFFICIENT_EVIDENCE")
            ? ("INSUFFICIENT_EVIDENCE" as const)
            : ("UNAVAILABLE" as const);

    const guardedEligible =
      input.mode === "GUARDED" && actionable > 0
        ? Math.min(2, actionable)
        : input.mode === "GUARDED"
          ? 1
          : 0;

    let score: number | null = null;
    if (verifiedSources > 0 || actionable > 0) {
      score = Math.min(
        100,
        Math.round(40 + verifiedSources * 10 + actionable * 8 + Math.min(20, input.memoryCount))
      );
    }

    return {
      mode: input.mode,
      lessonCount: input.feedback.items.length,
      evidenceCoverage,
      actionableRecommendations: actionable,
      guardedActionsEligible: guardedEligible,
      scoreHeuristic: score,
      honestyNote:
        "Evaluation score is an editorial heuristic over evidence counts — not model accuracy, not TikTok lift.",
      modelWeightTraining: false,
    };
  }
}
