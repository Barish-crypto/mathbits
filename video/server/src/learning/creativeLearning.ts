/**
 * CreativeLearning — lessons from creative/strategy/continuity evidence only.
 */
import { randomUUID } from "node:crypto";
import type {
  CreativeLearningReport,
  EvidenceRef,
  LearningLesson,
  ProductionKnowledgeRecord,
} from "./types.js";

export class CreativeLearningEngine {
  learn(input: {
    knowledge: ProductionKnowledgeRecord;
    creativeFeedbackItems?: Array<{ code: string; message: string; suggestedAction?: string }>;
    strategySignals?: EvidenceRef[];
  }): CreativeLearningReport {
    const now = new Date().toISOString();
    const patterns: LearningLesson[] = [];

    for (const item of input.creativeFeedbackItems || []) {
      patterns.push({
        id: `cl-${randomUUID().slice(0, 8)}`,
        domain: "creative",
        lesson: item.suggestedAction || item.message,
        evidence: [
          {
            source: `creative_feedback:${item.code}`,
            detail: item.message,
            status: "PARTIALLY_VERIFIED",
            at: now,
          },
        ],
        confidence: 0.7,
        createdAt: now,
        reviewStatus: "unreviewed",
        appliesTo: ["script", "storyboard", "hook"],
      });
    }

    if (input.knowledge.gates.visualPassed === false) {
      patterns.push({
        id: `cl-${randomUUID().slice(0, 8)}`,
        domain: "creative",
        lesson: "Prefer concrete visual prompts and real stock frames over SVG/solid fallbacks when visual gate fails.",
        evidence: input.knowledge.sources.filter((s) => s.source.includes("visual")),
        confidence: 0.75,
        createdAt: now,
        reviewStatus: "unreviewed",
        appliesTo: ["visual", "storyboard"],
      });
    }

    for (const sig of input.strategySignals || []) {
      patterns.push({
        id: `cl-${randomUUID().slice(0, 8)}`,
        domain: "strategy",
        lesson: `Strategy signal: ${sig.detail}`,
        evidence: [sig],
        confidence: 0.55,
        createdAt: now,
        reviewStatus: "unreviewed",
        appliesTo: ["content_strategy", "idea"],
      });
    }

    if (!patterns.length) {
      patterns.push({
        id: `cl-${randomUUID().slice(0, 8)}`,
        domain: "creative",
        lesson: "No creative failure evidence in this cycle — observe only.",
        evidence: [
          {
            source: "creative_learning",
            detail: "empty_patterns",
            status: "INSUFFICIENT_EVIDENCE",
            at: now,
          },
        ],
        confidence: 0.3,
        createdAt: now,
        reviewStatus: "unreviewed",
        appliesTo: [],
      });
    }

    return {
      patterns,
      honestyNote:
        "Creative lessons are derived only from supplied feedback/gates — never fabricated engagement wins.",
      fabricated: false,
    };
  }
}
