/**
 * FeedbackInterpretation — normalize QA/creative/strategy/analysis signals.
 */
import type {
  AudienceLearningReport,
  CreativeLearningReport,
  FeedbackInterpretationReport,
  FeedbackItem,
  ProductionKnowledgeRecord,
  ProductionLearningReport,
} from "./types.js";

export class FeedbackInterpretationEngine {
  interpret(input: {
    knowledge: ProductionKnowledgeRecord;
    creative: CreativeLearningReport;
    production: ProductionLearningReport;
    audience: AudienceLearningReport;
  }): FeedbackInterpretationReport {
    const items: FeedbackItem[] = [];

    for (const note of input.knowledge.notes) {
      items.push({
        code: "knowledge_note",
        domain: "production",
        severity: /fail/i.test(note) ? "action" : "info",
        message: note,
        suggestedAction: note,
        evidence: input.knowledge.sources.slice(0, 3),
      });
    }

    for (const p of input.creative.patterns) {
      if (p.evidence.some((e) => e.status === "INSUFFICIENT_EVIDENCE") && p.appliesTo.length === 0) {
        continue;
      }
      items.push({
        code: `creative:${p.id}`,
        domain: "creative",
        severity: p.confidence >= 0.7 ? "action" : "warn",
        message: p.lesson,
        suggestedAction: p.lesson,
        evidence: p.evidence,
      });
    }

    for (const p of input.production.patterns) {
      if (p.evidence.some((e) => e.status === "INSUFFICIENT_EVIDENCE") && p.appliesTo.length === 0) {
        continue;
      }
      items.push({
        code: `production:${p.id}`,
        domain: "production",
        severity: p.confidence >= 0.8 ? "action" : "warn",
        message: p.lesson,
        suggestedAction: p.lesson,
        evidence: p.evidence,
      });
    }

    for (const p of input.audience.patterns) {
      items.push({
        code: `audience:${p.id}`,
        domain: "audience",
        severity: input.audience.connectionStatus === "NOT_CONNECTED" ? "info" : "warn",
        message: p.lesson,
        suggestedAction: p.lesson,
        evidence: p.evidence,
      });
    }

    items.push({
      code: "no_weight_training",
      domain: "ops",
      severity: "info",
      message: "Feedback interpretation never trains model weights",
      suggestedAction: "Keep trainingClaim=none in UI and APIs",
      evidence: [
        {
          source: "policy",
          detail: "modelWeightTraining=false",
          status: "VERIFIED",
        },
      ],
    });

    return {
      items: items.slice(0, 40),
      honestyNote:
        "Interpreted only from real supplied events. No fabricated audience lifts. No weight training.",
      modelWeightTraining: false,
      spendCents: 0,
    };
  }
}
