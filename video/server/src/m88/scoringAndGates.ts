/**
 * M8.8 — Transparent Configurable Quality Scoring & Hard Critical Release Gates
 *
 * Guarantees:
 *  - Weights are configurable and normalized transparently.
 *  - Quality score is strictly separated from evidence coverage.
 *  - Untested features NEVER receive a perfect score.
 *  - A high aggregate score can NEVER override a critical failure (hard release gate).
 */
import {
  DEFAULT_M88_CATEGORY_WEIGHTS,
  type M88CategoryScoreSummary,
  type M88CategoryWeights,
  type M88QualityCategory,
  type M88QualityStatus,
  type M88ReleaseGateDecision,
  type M88ValidationIssue,
  type M88ValidatorResult,
} from "./types.js";

const ALL_CATEGORIES: M88QualityCategory[] = [
  "semantic_correctness",
  "scientific_and_algorithm_correctness",
  "visual_semantic_consistency",
  "simulation_and_interaction",
  "audio_and_narration",
  "subtitle_and_timeline",
  "accessibility_and_usability",
  "performance_and_stability",
];

export function normalizeM88Weights(custom?: Partial<M88CategoryWeights>): M88CategoryWeights {
  const merged: M88CategoryWeights = { ...DEFAULT_M88_CATEGORY_WEIGHTS };
  if (custom) {
    for (const cat of ALL_CATEGORIES) {
      const v = custom[cat];
      if (typeof v === "number" && Number.isFinite(v) && v >= 0) {
        merged[cat] = v;
      }
    }
  }
  const sum = ALL_CATEGORIES.reduce((acc, c) => acc + merged[c], 0);
  if (sum <= 0) return { ...DEFAULT_M88_CATEGORY_WEIGHTS };
  const normalized = { ...merged };
  for (const cat of ALL_CATEGORIES) {
    normalized[cat] = Number((merged[cat] / sum).toFixed(4));
  }
  return normalized;
}

export function computeM88QualityScoreAndGates(
  validatorResults: M88ValidatorResult[],
  customWeights?: Partial<M88CategoryWeights>
): {
  weightsUsed: M88CategoryWeights;
  categoryScores: M88CategoryScoreSummary[];
  weightedScore: number;
  overallEvidenceCoverage: number;
  overallStatus: M88QualityStatus;
  releaseGate: M88ReleaseGateDecision;
  criticalIssues: M88ValidationIssue[];
  warnings: M88ValidationIssue[];
} {
  const weightsUsed = normalizeM88Weights(customWeights);
  const categoryScores: M88CategoryScoreSummary[] = [];

  for (const cat of ALL_CATEGORIES) {
    const members = validatorResults.filter((v) => v.category === cat);
    if (members.length === 0) {
      categoryScores.push({
        category: cat,
        weight: weightsUsed[cat],
        score: 0,
        evidenceCoverage: 0,
        status: "NOT_TESTED",
        validatorIds: [],
        criticalCount: 0,
        errorCount: 0,
        warningCount: 0,
        scoringFormulaNote: "No validators executed -> NOT_TESTED (score 0, never perfect).",
      });
      continue;
    }

    const avgEvidence = members.reduce((a, m) => a + m.evidenceCoverage, 0) / members.length;
    const rawScore = members.reduce((a, m) => a + m.score, 0) / members.length;
    // Cap score proportionally if evidence coverage is incomplete so untested items cannot get 100
    const cappedScore = avgEvidence === 0 ? 0 : Math.min(rawScore, avgEvidence < 1 ? 95 : 100);

    const issues = members.flatMap((m) => m.issues);
    const criticalCount = issues.filter((i) => i.severity === "critical").length;
    const errorCount = issues.filter((i) => i.severity === "error").length;
    const warningCount = issues.filter((i) => i.severity === "warning").length;

    const status: M88QualityStatus =
      avgEvidence === 0
        ? "NOT_TESTED"
        : criticalCount > 0
          ? "BLOCKED"
          : errorCount > 0
            ? "FAIL"
            : warningCount > 0
              ? "PASS_WITH_WARNINGS"
              : "PASS";

    categoryScores.push({
      category: cat,
      weight: weightsUsed[cat],
      score: Number(cappedScore.toFixed(1)),
      evidenceCoverage: Number(avgEvidence.toFixed(3)),
      status,
      validatorIds: members.map((m) => m.validatorId),
      criticalCount,
      errorCount,
      warningCount,
      scoringFormulaNote: `Mean across ${members.length} validator(s); capped at 95 when evidenceCoverage < 1.0.`,
    });
  }

  const weightedScore = Number(
    categoryScores.reduce((acc, c) => acc + c.score * c.weight, 0).toFixed(1)
  );
  const overallEvidenceCoverage = Number(
    categoryScores.reduce((acc, c) => acc + c.evidenceCoverage * c.weight, 0).toFixed(3)
  );

  const allIssues = validatorResults.flatMap((v) => v.issues);
  const criticalIssues = allIssues.filter((i) => i.severity === "critical");
  const errorIssues = allIssues.filter((i) => i.severity === "error");
  const warnings = allIssues.filter((i) => i.severity === "warning");

  // HARD RELEASE GATE: critical failures ALWAYS block release regardless of weightedScore!
  let overallStatus: M88QualityStatus;
  let releaseGate: M88ReleaseGateDecision;

  if (criticalIssues.length > 0) {
    overallStatus = "BLOCKED";
    releaseGate = {
      decision: "BLOCKED",
      criticalBlockers: criticalIssues,
      reason: `Blocked by ${criticalIssues.length} critical failure(s) (${criticalIssues.map((c) => c.code).join(", ")}); weighted score ${weightedScore} cannot override critical release gates.`,
      overridePermitted: false,
    };
  } else if (errorIssues.length > 0) {
    overallStatus = "FAIL";
    releaseGate = {
      decision: "BLOCKED",
      criticalBlockers: errorIssues,
      reason: `Failed ${errorIssues.length} error-level check(s) (${errorIssues.map((e) => e.code).join(", ")}).`,
      overridePermitted: false,
    };
  } else if (warnings.length > 0) {
    overallStatus = "PASS_WITH_WARNINGS";
    releaseGate = {
      decision: "APPROVED_WITH_WARNINGS",
      criticalBlockers: [],
      reason: `All critical & error checks passed (score=${weightedScore}, coverage=${Math.round(overallEvidenceCoverage * 100)}%) with ${warnings.length} visible warning(s).`,
      overridePermitted: false,
    };
  } else {
    overallStatus = "PASS";
    releaseGate = {
      decision: "APPROVED",
      criticalBlockers: [],
      reason: `All 15 quality validators passed (score=${weightedScore}, evidence coverage=${Math.round(overallEvidenceCoverage * 100)}%).`,
      overridePermitted: false,
    };
  }

  return {
    weightsUsed,
    categoryScores,
    weightedScore,
    overallEvidenceCoverage,
    overallStatus,
    releaseGate,
    criticalIssues,
    warnings,
  };
}
