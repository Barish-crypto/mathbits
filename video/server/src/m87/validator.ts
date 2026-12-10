/**
 * M8.7 — Multi-Modal Experience, Learning Objective & Traceability Validator
 */
import { getM86ModelSummary } from "../m86/parameterRegistry.js";
import type {
  M87ComposedExperience,
  M87TraceabilityEntry,
  M87ValidationIssue,
  M87ValidationReport,
} from "./types.js";

function fold(s: string): string {
  return s.toLowerCase().replace(/\s+/g, " ").trim();
}

export function validateM87Experience(
  exp: Pick<
    M87ComposedExperience,
    "topic" | "domain" | "semanticContext" | "learningObjectives" | "scenes" | "timeline"
  >
): M87ValidationReport {
  const issues: M87ValidationIssue[] = [];
  const traceability: M87TraceabilityEntry[] = [];

  // 1. Scene ID uniqueness & objective references
  const seenIds = new Set<string>();
  const objectiveIds = new Set(exp.learningObjectives.map((o) => o.objectiveId));

  let totalCues = 0;
  let overlappingCues = 0;
  let overflowingCues = 0;
  const missingFinalNarrationScenes: string[] = [];

  const topicFolded = fold(exp.topic);
  const isBitcoin = /bitcoin|proof of work|sha-?256/.test(topicFolded);
  const isDna = /\bdna\b|adn|double helix/.test(topicFolded);

  const coveredConcepts = new Set<string>();

  for (const scene of exp.scenes) {
    if (seenIds.has(scene.sceneId)) {
      issues.push({
        code: "DUPLICATE_SCENE_ID",
        severity: "error",
        category: "schema_integrity",
        sceneId: scene.sceneId,
        message: `Duplicate sceneId "${scene.sceneId}" detected.`,
      });
    }
    seenIds.add(scene.sceneId);

    if (!objectiveIds.has(scene.learningObjectiveId)) {
      issues.push({
        code: "INVALID_OBJECTIVE_REF",
        severity: "error",
        category: "concept_coverage",
        sceneId: scene.sceneId,
        message: `Scene "${scene.sceneId}" references unknown learningObjectiveId "${scene.learningObjectiveId}".`,
      });
    }

    // 2. Semantic isolation guard (Bitcoin must NEVER contain Neural Networks; DNA must NEVER contain Bitcoin/Neural)
    const sceneText = fold(
      `${scene.title} ${scene.purpose} ${scene.visualComposition.primaryVisualElement} ${scene.narrationSegments.map((n) => n.text).join(" ")}`
    );
    if (isBitcoin && /neural network|backpropagation|gradient descent|neuron layer/.test(sceneText)) {
      issues.push({
        code: "SEMANTIC_CONTAMINATION_BITCOIN_NN",
        severity: "error",
        category: "visual_semantic",
        sceneId: scene.sceneId,
        message: `Bitcoin experience scene "${scene.sceneId}" contains unrelated neural-network terminology.`,
      });
    }
    if (isDna && /bitcoin|sha-?256|neural network/.test(sceneText)) {
      issues.push({
        code: "SEMANTIC_CONTAMINATION_DNA",
        severity: "error",
        category: "visual_semantic",
        sceneId: scene.sceneId,
        message: `DNA experience scene "${scene.sceneId}" contains cross-domain unrelated terminology.`,
      });
    }

    // 3. Model reference validation
    if (scene.modelBinding && !scene.modelBinding.isExplanatoryIllustrationOnly) {
      const model = getM86ModelSummary(scene.modelBinding.modelId);
      if (!model) {
        issues.push({
          code: "INVALID_MODEL_REF",
          severity: "error",
          category: "scientific_accuracy",
          sceneId: scene.sceneId,
          message: `Scene "${scene.sceneId}" references unknown modelId "${scene.modelBinding.modelId}".`,
        });
      }
      if (isBitcoin && scene.modelBinding.modelId === "sim_neural_network_ff") {
        issues.push({
          code: "WRONG_MODEL_FOR_BITCOIN",
          severity: "error",
          category: "topic_relevance",
          sceneId: scene.sceneId,
          message: `Bitcoin scene "${scene.sceneId}" must not bind to sim_neural_network_ff.`,
        });
      }
    }

    // 4. Subtitle bounds, non-overlap & final narration presence check
    let prevEnd = 0;
    for (const cue of scene.subtitleCues) {
      totalCues += 1;
      if (cue.endSec > scene.durationSec + 0.05) {
        overflowingCues += 1;
        issues.push({
          code: "SUBTITLE_OVERFLOW",
          severity: "error",
          category: "subtitle_sync",
          sceneId: scene.sceneId,
          message: `Subtitle cue "${cue.cueId}" ends at ${cue.endSec}s > scene duration ${scene.durationSec}s.`,
        });
      }
      if (cue.startSec < prevEnd - 0.01) {
        overlappingCues += 1;
        issues.push({
          code: "SUBTITLE_OVERLAP",
          severity: "error",
          category: "subtitle_sync",
          sceneId: scene.sceneId,
          message: `Subtitle cue "${cue.cueId}" (${cue.startSec}s) overlaps previous cue end (${prevEnd}s).`,
        });
      }
      prevEnd = cue.endSec;
    }

    if (scene.narrationSegments.length > 0) {
      const lastSeg = scene.narrationSegments[scene.narrationSegments.length - 1]!;
      const lastWords = lastSeg.text.split(/\s+/).filter(Boolean).slice(-2).join(" ").toLowerCase().replace(/[^a-z0-9]/g, "");
      const combinedCues = scene.subtitleCues.map((c) => c.text).join(" ").toLowerCase().replace(/[^a-z0-9]/g, "");
      if (scene.subtitleCues.length === 0 || (lastWords.length >= 4 && !combinedCues.includes(lastWords))) {
        missingFinalNarrationScenes.push(scene.sceneId);
        issues.push({
          code: "MISSING_FINAL_SUBTITLE_SEGMENT",
          severity: "warning",
          category: "subtitle_sync",
          sceneId: scene.sceneId,
          message: `Scene "${scene.sceneId}" final narration phrase was not fully mirrored in subtitle cues.`,
        });
      }
    }

    // 5. Traceability chain entry per concept
    for (const c of scene.conceptsCovered) {
      coveredConcepts.add(fold(c));
      traceability.push({
        topic: exp.topic,
        concept: c,
        objectiveId: scene.learningObjectiveId,
        sceneId: scene.sceneId,
        modelId: scene.modelBinding?.modelId ?? null,
        visualElement: scene.visualComposition.primaryVisualElement,
        narrationSegmentIds: scene.narrationSegments.map((n) => n.segmentId),
        validationStatus: issues.some((i) => i.sceneId === scene.sceneId && i.severity === "error") ? "failed" : "verified",
      });
    }
  }

  // 6. Concept coverage across all declared learning objectives
  const requiredConcepts = Array.from(
    new Set(exp.learningObjectives.flatMap((o) => o.targetConcepts.map((c) => fold(c))))
  );
  const coveredCount = requiredConcepts.filter((c) => coveredConcepts.has(c)).length;
  const conceptCoverageRatio = requiredConcepts.length > 0 ? Number((coveredCount / requiredConcepts.length).toFixed(3)) : 1;

  if (conceptCoverageRatio < 1) {
    const missing = requiredConcepts.filter((c) => !coveredConcepts.has(c));
    issues.push({
      code: "MISSING_REQUIRED_CONCEPTS",
      severity: "warning",
      category: "concept_coverage",
      message: `Learning objective concept(s) not covered by scenes: [${missing.join(", ")}].`,
    });
  }

  // 7. Timeline sync check
  if (exp.timeline.sceneTimeRanges.length !== exp.scenes.length) {
    issues.push({
      code: "TIMELINE_SCENE_COUNT_MISMATCH",
      severity: "error",
      category: "timeline_sync",
      message: `Timeline has ${exp.timeline.sceneTimeRanges.length} ranges vs ${exp.scenes.length} scenes.`,
    });
  }

  const hasErrors = issues.some((i) => i.severity === "error");

  return {
    valid: !hasErrors,
    checkedAt: new Date().toISOString(),
    issues,
    traceability,
    conceptCoverageRatio,
    subtitleChecks: {
      totalCues,
      overlappingCues,
      overflowingCues,
      missingFinalNarrationScenes,
    },
    masteryHonestyNotice: "PLAYBACK_COMPLETION_DOES_NOT_EQUAL_LEARNER_MASTERY",
  };
}
