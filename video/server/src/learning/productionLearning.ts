/**
 * ProductionLearning — encode/render/QA operational lessons from real gates.
 */
import { randomUUID } from "node:crypto";
import type {
  EvidenceRef,
  LearningLesson,
  ProductionKnowledgeRecord,
  ProductionLearningReport,
} from "./types.js";

export class ProductionLearningEngine {
  learn(input: {
    knowledge: ProductionKnowledgeRecord;
    cinematicSignals?: EvidenceRef[];
    continuitySignals?: EvidenceRef[];
  }): ProductionLearningReport {
    const now = new Date().toISOString();
    const patterns: LearningLesson[] = [];

    if (input.knowledge.gates.audioPassed === false) {
      patterns.push({
        id: `pl-${randomUUID().slice(0, 8)}`,
        domain: "production",
        lesson: "Re-check voice/mix gates (silence, clipping, duration mismatch) before publish.",
        evidence: input.knowledge.sources.filter((s) => /audio/i.test(s.source) || /audio/i.test(s.detail)),
        confidence: 0.8,
        createdAt: now,
        reviewStatus: "unreviewed",
        appliesTo: ["voice", "mux"],
      });
    }

    if (input.knowledge.gates.contentPassed === false) {
      patterns.push({
        id: `pl-${randomUUID().slice(0, 8)}`,
        domain: "production",
        lesson: "Simplify claims and align script body length to spoken duration target.",
        evidence: input.knowledge.sources.filter((s) => /content/i.test(s.source)),
        confidence: 0.7,
        createdAt: now,
        reviewStatus: "unreviewed",
        appliesTo: ["script", "content_gate"],
      });
    }

    if (input.knowledge.gates.qaOverall && /FAIL/i.test(String(input.knowledge.gates.qaOverall))) {
      patterns.push({
        id: `pl-${randomUUID().slice(0, 8)}`,
        domain: "production",
        lesson: "M20 QA FAIL — block publish path and re-run inspectors before retry.",
        evidence: [
          {
            source: "qaOverall",
            detail: String(input.knowledge.gates.qaOverall),
            status: "VERIFIED",
            at: now,
          },
        ],
        confidence: 0.9,
        createdAt: now,
        reviewStatus: "unreviewed",
        appliesTo: ["qa", "publish"],
      });
    }

    for (const sig of [...(input.cinematicSignals || []), ...(input.continuitySignals || [])]) {
      patterns.push({
        id: `pl-${randomUUID().slice(0, 8)}`,
        domain: sig.source.startsWith("cinematic") ? "cinematic" : "continuity",
        lesson: `Production signal: ${sig.detail}`,
        evidence: [sig],
        confidence: 0.6,
        createdAt: now,
        reviewStatus: "unreviewed",
        appliesTo: ["render", "continuity"],
      });
    }

    if (!patterns.length) {
      patterns.push({
        id: `pl-${randomUUID().slice(0, 8)}`,
        domain: "production",
        lesson: "No production failure evidence — keep OBSERVE defaults.",
        evidence: [
          {
            source: "production_learning",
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
        "Production lessons never invent FPS/bitrate wins or GPU claims; offline raster remains as measured upstream.",
      fabricated: false,
    };
  }
}
