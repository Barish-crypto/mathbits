/**
 * M4.5 Phase J — Decision & Multi-Variant Comparison Engine.
 *
 * Compares rendered/evaluated variants using configurable weighted scoring across
 * all 6 dimensions + efficiency. Critical scientific or technical failures are
 * HARD BLOCKERS (disqualifiers) and can NEVER be compensated by high cinematic scores.
 */
import type {
  M45ComparisonEntry,
  M45ComparisonResult,
  M45ComparisonWeights,
  M45EvaluationDimension,
  M45VariantOutput,
} from "./types.js";

export const DEFAULT_M45_COMPARISON_WEIGHTS: M45ComparisonWeights = {
  scientific_accuracy: 0.30,
  educational_clarity: 0.20,
  visual_quality: 0.16,
  narrative_quality: 0.12,
  audiovisual_sync: 0.10,
  technical_quality: 0.08,
  efficiency: 0.04,
};

export function compareVariants(
  variants: M45VariantOutput[],
  customWeights?: Partial<M45ComparisonWeights>
): M45ComparisonResult {
  const weights: M45ComparisonWeights = {
    ...DEFAULT_M45_COMPARISON_WEIGHTS,
    ...customWeights,
  };
  const weightSum =
    weights.scientific_accuracy +
    weights.educational_clarity +
    weights.visual_quality +
    weights.narrative_quality +
    weights.audiovisual_sync +
    weights.technical_quality +
    weights.efficiency || 1;

  const entries: M45ComparisonEntry[] = variants.map((v) => {
    const evalReport = v.refinement?.afterEvaluation ?? v.evaluation;
    const dimMap: Record<M45EvaluationDimension, number> = {
      scientific_accuracy: 0,
      educational_clarity: 0,
      visual_quality: 0,
      narrative_quality: 0,
      audiovisual_sync: 0,
      technical_quality: 0,
    };
    const hardBlockers: string[] = [];
    const criticalIssues: string[] = [];
    const warnings: string[] = [];

    if (!evalReport) {
      hardBlockers.push("Missing evaluation report");
    } else {
      for (const d of evalReport.dimensions) {
        dimMap[d.dimension] = d.score ?? 50;
        if (d.hardBlocker) {
          hardBlockers.push(`${d.dimension}: ${d.evidenceSummary}`);
        }
      }
      for (const f of evalReport.findings) {
        if (f.severity === "critical") criticalIssues.push(`${f.dimension}: ${f.evidence}`);
        else if (f.severity === "warning") warnings.push(`${f.dimension}: ${f.evidence}`);
      }
    }

    const renderMs = v.renderMetrics?.renderDurationMs ?? 0;
    // Efficiency score: 100 for <= 20s, decays gently up to 60s
    const efficiencyScore = renderMs === 0 ? 80 : Math.max(40, Math.min(100, Math.round(115 - renderMs / 1200)));

    const rawWeighted =
      (dimMap.scientific_accuracy * weights.scientific_accuracy +
        dimMap.educational_clarity * weights.educational_clarity +
        dimMap.visual_quality * weights.visual_quality +
        dimMap.narrative_quality * weights.narrative_quality +
        dimMap.audiovisual_sync * weights.audiovisual_sync +
        dimMap.technical_quality * weights.technical_quality +
        efficiencyScore * weights.efficiency) /
      weightSum;

    const disqualified = hardBlockers.length > 0;
    const weightedScore = disqualified ? 0 : Number(rawWeighted.toFixed(2));

    const tradeOffs: string[] = [];
    if (v.variantType === "scientific") {
      tradeOffs.push("Maximizes formula clarity & stable analytical framing; less camera drama than cinematic.");
    } else if (v.variantType === "cinematic") {
      tradeOffs.push("Stronger discovery arc & dynamic camera motion; slightly higher visual complexity & render time.");
    } else if (v.variantType === "conceptual") {
      tradeOffs.push("Lower visual clutter & gentler pacing for beginners; fewer formal symbols on screen.");
    } else if (v.variantType === "documentary") {
      tradeOffs.push("Richer historical/contextual framing; trades off dense step-by-step equation drills.");
    } else if (v.variantType === "technical") {
      tradeOffs.push("Deepest mechanism density & repeated sweeps; steeper prerequisite expectation.");
    }

    return {
      variantId: v.variantId,
      variantType: v.variantType,
      weightedScore,
      disqualifiedByHardBlocker: disqualified,
      hardBlockerReasons: hardBlockers,
      dimensionScores: dimMap,
      renderDurationMs: renderMs,
      renderCostUsd: 0, // FREE / LOCAL-FIRST policy strictly enforced
      criticalIssues,
      warnings,
      tradeOffs,
    };
  });

  const eligible = entries
    .filter((e) => !e.disqualifiedByHardBlocker)
    .sort((a, b) => {
      // Scientific accuracy tie-breaker first so cinematic never sacrifices accuracy
      if (Math.abs(b.weightedScore - a.weightedScore) < 0.75) {
        if (b.dimensionScores.scientific_accuracy !== a.dimensionScores.scientific_accuracy) {
          return b.dimensionScores.scientific_accuracy - a.dimensionScores.scientific_accuracy;
        }
      }
      return b.weightedScore - a.weightedScore;
    });

  const winner = eligible[0] ?? null;
  const rationale = winner
    ? `Selected "${winner.variantId}" (${winner.variantType}) with weighted evidence score ${winner.weightedScore}/100, 0 hard blockers, scientific accuracy ${winner.dimensionScores.scientific_accuracy}/100, and $0 paid API spend.`
    : "No eligible variant passed hard scientific & technical quality gates; human intervention required.";

  return {
    version: "m4.5",
    weights,
    entries,
    recommendedVariantId: winner?.variantId ?? null,
    recommendedVariantType: winner?.variantType ?? null,
    rationale,
    uncertainty:
      "Ranking reflects automated measurable checks (scientific model invariants, timeline/sync, FFprobe/FFmpeg QC). Human pedagogy, retention, and aesthetic preference remain NOT_VERIFIED.",
    generatedAt: new Date().toISOString(),
  };
}
