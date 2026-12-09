/**
 * M4.5 Phase I — Autonomous Bounded Refinement Loop.
 *
 * Identifies weak scenes / fixable findings from the evaluation report, constructs
 * a claim-preserving repair plan, applies targeted repairs (camera/motion/simplification/
 * scene-split/retiming), re-renders through M4.3+M4.4 when media rendering is enabled,
 * re-evaluates, and enforces strict stop conditions + iteration/resource budgets.
 *
 * Non-negotiable safety rules:
 * 1. NEVER modifies verified scientific claims without revalidation.
 * 2. NEVER removes evidence references.
 * 3. NEVER masks a failed quality gate by averaging.
 * 4. Preserves full before/after evaluation reports & artifact provenance.
 */
import type { M44DirectorOverrides } from "../m44/scientificMotionExtra.js";
import { splitSceneInComposition } from "./adaptiveComposer.js";
import type {
  M45AdaptiveComposition,
  M45EvaluationReport,
  M45RefinementIteration,
  M45RefinementResult,
  M45RefinementStopReason,
  M45RepairAction,
  M45VariantConfig,
} from "./types.js";

export function buildRepairPlan(evaluation: M45EvaluationReport): M45RepairAction[] {
  const actions: M45RepairAction[] = [];
  let idx = 1;
  for (const f of evaluation.findings) {
    if (!f.autoFixable) continue;
    if (f.dimension === "scientific_accuracy") continue; // Never auto-mutate scientific claims!

    if (f.dimension === "visual_quality" && f.evidence.toLowerCase().includes("freeze")) {
      actions.push({
        actionId: `rep-${idx++}`,
        findingId: f.findingId,
        targetSceneId: f.sceneId,
        repairKind: "motion_boost",
        description: "Increase continuous scientific animation motionBoost (+22%) and camera micro-tracking to eliminate freeze frames.",
        preservesScientificClaims: true,
      });
    } else if (f.dimension === "visual_quality") {
      actions.push({
        actionId: `rep-${idx++}`,
        findingId: f.findingId,
        targetSceneId: f.sceneId,
        repairKind: "camera_adjustment",
        description: "Clamp camera zoomScale to safe framing bounds [0.95..1.10] so labels/axes never clip.",
        preservesScientificClaims: true,
      });
    } else if (f.dimension === "educational_clarity") {
      actions.push({
        actionId: `rep-${idx++}`,
        findingId: f.findingId,
        targetSceneId: f.sceneId,
        repairKind: "visual_simplification",
        description: "Simplify decorative background clutter and split high-density scene while keeping all claimIds intact.",
        preservesScientificClaims: true,
      });
    } else if (f.dimension === "audiovisual_sync") {
      actions.push({
        actionId: `rep-${idx++}`,
        findingId: f.findingId,
        targetSceneId: f.sceneId,
        repairKind: "subtitle_repair",
        description: "Re-align subtitle cues and scene durations to single authoritative timeline.",
        preservesScientificClaims: true,
      });
    } else {
      actions.push({
        actionId: `rep-${idx++}`,
        findingId: f.findingId,
        targetSceneId: f.sceneId,
        repairKind: "pacing_adjustment",
        description: "Refine camera & pacing cadence while preserving verified scientific narration meaning.",
        preservesScientificClaims: true,
      });
    }
  }
  return actions;
}

export async function runBoundedRefinementLoop(opts: {
  initialJobId: string;
  initialMp4Path: string | null;
  initialSha256: string | null;
  initialConfig: M45VariantConfig;
  initialComposition: M45AdaptiveComposition;
  initialEvaluation: M45EvaluationReport;
  maxIterations: number;
  budgetRemainingMs: () => number;
  applyAndReEvaluate: (params: {
    iteration: number;
    nextOverrides: M44DirectorOverrides;
    nextComposition: M45AdaptiveComposition;
    repairPlan: M45RepairAction[];
  }) => Promise<{
    jobId: string;
    mp4Path: string | null;
    sha256: string | null;
    evaluation: M45EvaluationReport;
    freezeSegments: number | null;
  }>;
}): Promise<M45RefinementResult> {
  const maxIter = Math.max(0, Math.min(3, opts.maxIterations));
  const beforeEval = opts.initialEvaluation;

  // Hard scientific blocker is UNREPAIRABLE autonomously — requires human/domain intervention
  const hasSciBlocker = beforeEval.dimensions.some(
    (d) => d.dimension === "scientific_accuracy" && d.hardBlocker
  );
  if (hasSciBlocker) {
    return {
      enabled: true,
      maxIterations: maxIter,
      iterationsRun: 0,
      stopReason: "UNREPAIRABLE",
      beforeEvaluation: beforeEval,
      afterEvaluation: beforeEval,
      iterations: [],
      finalJobId: opts.initialJobId,
      finalMp4Path: opts.initialMp4Path,
      finalSha256: opts.initialSha256,
    };
  }

  let currentEval = beforeEval;
  let currentComp = opts.initialComposition;
  let currentOverrides: M44DirectorOverrides = { ...opts.initialConfig.directorOverrides };
  let finalJobId = opts.initialJobId;
  let finalMp4Path = opts.initialMp4Path;
  let finalSha256 = opts.initialSha256;
  const iterations: M45RefinementIteration[] = [];

  if (maxIter === 0) {
    return {
      enabled: false,
      maxIterations: 0,
      iterationsRun: 0,
      stopReason: currentEval.automatedVerdict === "PASS" ? "PASS" : "PASS_WITH_WARNINGS",
      beforeEvaluation: beforeEval,
      afterEvaluation: currentEval,
      iterations,
      finalJobId,
      finalMp4Path,
      finalSha256,
    };
  }

  let stopReason: M45RefinementStopReason = "PASS";

  for (let iter = 1; iter <= maxIter; iter++) {
    let repairPlan = buildRepairPlan(currentEval);
    // Even if automated checks already passed with warnings or subtle polish opportunities
    // on iter 1 when weakSceneIds or warnings exist, allow 1 targeted refinement pass;
    // if completely clean (PASS & 0 warnings), stop immediately!
    const warningsCount = currentEval.findings.filter((f) => f.severity === "warning").length;
    if (!currentEval.hasHardBlocker && warningsCount === 0 && repairPlan.length === 0) {
      stopReason = "PASS";
      break;
    }

    if (repairPlan.length === 0) {
      stopReason = currentEval.hasHardBlocker ? "HUMAN_REVIEW_REQUIRED" : "PASS_WITH_WARNINGS";
      break;
    }

    if (opts.budgetRemainingMs() <= 0) {
      stopReason = "RESOURCE_LIMIT_REACHED";
      break;
    }

    const t0 = Date.now();
    // Apply deterministic safe adjustments preserving all claim references
    let nextComp = currentComp;
    const nextOverrides: M44DirectorOverrides = { ...currentOverrides };
    for (const act of repairPlan) {
      if (act.repairKind === "motion_boost") {
        nextOverrides.motionBoost = Number(Math.min(1.6, (nextOverrides.motionBoost ?? 1.0) + 0.22).toFixed(2));
      } else if (act.repairKind === "camera_adjustment") {
        nextOverrides.cameraZoomScale = 1.0;
      } else if (act.repairKind === "visual_simplification") {
        nextOverrides.simplifyVisuals = true;
        if (act.targetSceneId !== "global") {
          nextComp = splitSceneInComposition(nextComp, act.targetSceneId);
        }
      } else if (act.repairKind === "pacing_adjustment") {
        nextOverrides.motionBoost = Number(Math.min(1.5, (nextOverrides.motionBoost ?? 1.0) + 0.15).toFixed(2));
      }
    }

    const beforeFreezeMatch = currentEval.findings
      .find((f) => f.evidence.includes("freezedetect"))
      ?.evidence.match(/(\d+)/);
    const beforeFreeze = beforeFreezeMatch ? Number(beforeFreezeMatch[1]) : 0;

    const outcome = await opts.applyAndReEvaluate({
      iteration: iter,
      nextOverrides,
      nextComposition: nextComp,
      repairPlan,
    });

    const afterWarnings = outcome.evaluation.findings.filter((f) => f.severity === "warning").length;
    const improved =
      (!outcome.evaluation.hasHardBlocker && currentEval.hasHardBlocker) ||
      outcome.evaluation.automatedScore > currentEval.automatedScore ||
      afterWarnings < warningsCount ||
      (outcome.freezeSegments !== null && outcome.freezeSegments < beforeFreeze);

    iterations.push({
      iteration: iter,
      weakSceneIds: [...currentEval.weakSceneIds],
      repairPlan,
      beforeScore: currentEval.automatedScore,
      afterScore: outcome.evaluation.automatedScore,
      beforeWarnings: warningsCount,
      afterWarnings,
      beforeFreezeSegments: beforeFreeze,
      afterFreezeSegments: outcome.freezeSegments,
      repairedJobId: outcome.jobId,
      repairedMp4Path: outcome.mp4Path,
      repairedSha256: outcome.sha256,
      improved,
      durationMs: Date.now() - t0,
    });

    // Only accept repaired artifact if it does not introduce a regression!
    if (!outcome.evaluation.hasHardBlocker && outcome.evaluation.automatedScore >= currentEval.automatedScore) {
      currentEval = outcome.evaluation;
      currentComp = nextComp;
      currentOverrides = nextOverrides;
      finalJobId = outcome.jobId;
      finalMp4Path = outcome.mp4Path;
      finalSha256 = outcome.sha256;
    }

    if (!currentEval.hasHardBlocker && afterWarnings === 0) {
      stopReason = "PASS";
      break;
    }
    if (iter === maxIter) {
      stopReason = currentEval.hasHardBlocker ? "MAX_ITERATIONS_REACHED" : "PASS_WITH_WARNINGS";
    }
  }

  return {
    enabled: true,
    maxIterations: maxIter,
    iterationsRun: iterations.length,
    stopReason,
    beforeEvaluation: beforeEval,
    afterEvaluation: currentEval,
    iterations,
    finalJobId,
    finalMp4Path,
    finalSha256,
  };
}
