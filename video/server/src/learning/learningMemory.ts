/**
 * LearningMemory — persistent evidence-bound lessons (not weight checkpoints).
 */
import { randomUUID } from "node:crypto";
import { appendLearningMemory, loadLearningMemory } from "./store.js";
import type {
  CreativeLearningReport,
  LearningMemoryEntry,
  ProductionLearningReport,
  AudienceLearningReport,
} from "./types.js";
import { LEARNING_ENGINE_VERSION } from "./types.js";

export class LearningMemoryEngine {
  list(limit = 100): LearningMemoryEntry[] {
    return loadLearningMemory().slice(0, Math.max(1, Math.min(limit, 500)));
  }

  appendFromReports(input: {
    packageId: string;
    jobId?: string;
    creative: CreativeLearningReport;
    production: ProductionLearningReport;
    audience: AudienceLearningReport;
  }): LearningMemoryEntry[] {
    const now = new Date().toISOString();
    const entries: LearningMemoryEntry[] = [];

    const pushLesson = (
      domain: LearningMemoryEntry["domain"],
      lesson: string,
      evidence: LearningMemoryEntry["evidence"],
      confidence: number
    ) => {
      if (evidence.every((e) => e.status === "INSUFFICIENT_EVIDENCE") && !lesson.includes("NOT_CONNECTED")) {
        // Still allow NOT_CONNECTED honesty lessons; skip empty creative/production shells.
        if (!/observe only|NOT_CONNECTED/i.test(lesson)) return;
      }
      entries.push({
        id: `lm-${randomUUID().slice(0, 8)}`,
        createdAt: now,
        domain,
        lesson,
        evidence,
        confidence,
        version: LEARNING_ENGINE_VERSION,
        reviewStatus: "unreviewed",
        jobId: input.jobId,
        packageId: input.packageId,
      });
    };

    for (const p of input.creative.patterns.slice(0, 5)) {
      pushLesson("creative", p.lesson, p.evidence, p.confidence);
    }
    for (const p of input.production.patterns.slice(0, 5)) {
      pushLesson("production", p.lesson, p.evidence, p.confidence);
    }
    for (const p of input.audience.patterns.slice(0, 3)) {
      pushLesson("audience", p.lesson, p.evidence, p.confidence);
    }

    appendLearningMemory(entries);
    return entries;
  }
}
