/**
 * QualityScoringEngine — aggregate inspector reports with versioned rubric.
 * Preserves M15 analysis calibration versions as metadata (never mutates them).
 */
import {
  PRESERVED_M15_ANALYZER_VERSION,
  PRESERVED_M15_RUBRIC_VERSION,
  PRODUCTION_QA_ENGINE_VERSION,
  PRODUCTION_QA_RUBRIC_VERSION,
  type InspectorReport,
  type ProductionQaStatus,
} from "./types.js";
import { getActiveRubric } from "./rubrics.js";
import { meanConfidence, worstStatus } from "./helpers.js";

export interface ScoreAggregate {
  overallStatus: ProductionQaStatus;
  overallScore: number | null;
  confidence: number;
  rubricVersion: string;
  engineVersion: string;
  preservedM15: { analyzerVersion: string; rubricVersion: string };
  breakdown: Array<{
    inspectorId: string;
    weight: number;
    score: number | null;
    status: ProductionQaStatus;
    included: boolean;
    reason: string;
  }>;
  warnings: string[];
}

export function aggregateInspectorScores(inspectors: InspectorReport[]): ScoreAggregate {
  const rubric = getActiveRubric();
  const warnings: string[] = [];
  const breakdown: ScoreAggregate["breakdown"] = [];

  let sum = 0;
  let w = 0;
  const statuses: ProductionQaStatus[] = [];

  for (const weight of rubric.weights) {
    const rep = inspectors.find((i) => i.inspectorId === weight.inspectorId);
    if (!rep) {
      breakdown.push({
        inspectorId: weight.inspectorId,
        weight: weight.weight,
        score: null,
        status: "SKIPPED",
        included: false,
        reason: "inspector_missing",
      });
      continue;
    }
    statuses.push(rep.status);

    if (rep.status === "SKIPPED" || rep.status === "NOT_CONNECTED") {
      breakdown.push({
        inspectorId: weight.inspectorId,
        weight: weight.weight,
        score: rep.score,
        status: rep.status,
        included: false,
        reason: rep.status,
      });
      continue;
    }

    if (weight.hardGate && rep.status === "FAILED") {
      warnings.push(`hard_gate_failed:${weight.inspectorId}`);
    }

    const confOk = rep.confidence >= weight.minConfidence;
    const scoreOk = typeof rep.score === "number" && Number.isFinite(rep.score);
    if (!confOk || !scoreOk) {
      breakdown.push({
        inspectorId: weight.inspectorId,
        weight: weight.weight,
        score: rep.score,
        status: rep.status,
        included: false,
        reason: !scoreOk ? "null_score" : "low_confidence",
      });
      continue;
    }

    sum += rep.score! * weight.weight;
    w += weight.weight;
    breakdown.push({
      inspectorId: weight.inspectorId,
      weight: weight.weight,
      score: rep.score,
      status: rep.status,
      included: true,
      reason: "weighted",
    });
  }

  const hardFail = rubric.weights.some((wt) => {
    if (!wt.hardGate) return false;
    const rep = inspectors.find((i) => i.inspectorId === wt.inspectorId);
    return rep?.status === "FAILED";
  });
  const softFail = inspectors.some((i) => {
    const wt = rubric.weights.find((x) => x.inspectorId === i.inspectorId);
    return i.status === "FAILED" && wt && !wt.hardGate;
  });
  const anyWarn = inspectors.some(
    (i) =>
      i.status === "PASSED_WITH_WARNINGS" ||
      i.status === "PARTIAL" ||
      i.status === "INSUFFICIENT_EVIDENCE"
  );

  const overallScore = w > 0 ? Math.round(Math.max(0, Math.min(100, sum / w))) : null;
  const active = statuses.filter((s) => s !== "SKIPPED" && s !== "NOT_CONNECTED");
  let overallStatus = active.length ? worstStatus(active) : "INSUFFICIENT_EVIDENCE";

  // Soft inspector FAILED must not auto-claim overall FAILED (cinematic/visual heuristics).
  if (hardFail) {
    overallStatus = "FAILED";
  } else if (softFail) {
    overallStatus =
      overallScore != null && overallScore >= rubric.passScore
        ? "PASSED_WITH_WARNINGS"
        : overallScore != null && overallScore >= rubric.warnScore
          ? "PARTIAL"
          : "PARTIAL";
  } else if (overallScore != null && overallScore < rubric.passScore) {
    overallStatus =
      overallScore >= rubric.warnScore ? "PASSED_WITH_WARNINGS" : "PARTIAL";
  } else if (anyWarn) {
    overallStatus = "PASSED_WITH_WARNINGS";
  } else if (overallStatus === "PASSED" || overallStatus === "PASSED_WITH_WARNINGS") {
    // keep
  } else if (!hardFail && overallScore != null && overallScore >= rubric.passScore) {
    overallStatus = anyWarn ? "PASSED_WITH_WARNINGS" : "PASSED";
  }

  return {
    overallStatus,
    overallScore,
    confidence: meanConfidence(inspectors.map((i) => i.confidence)),
    rubricVersion: PRODUCTION_QA_RUBRIC_VERSION,
    engineVersion: PRODUCTION_QA_ENGINE_VERSION,
    preservedM15: {
      analyzerVersion: PRESERVED_M15_ANALYZER_VERSION,
      rubricVersion: PRESERVED_M15_RUBRIC_VERSION,
    },
    breakdown,
    warnings,
  };
}
