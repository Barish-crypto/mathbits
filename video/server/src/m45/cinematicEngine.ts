/**
 * M4.5 Phase E — Cinematic Directing Engine.
 *
 * Selects shot types, camera movements, transitions, and visual pacing
 * with explicit educational rationale and strict anti-obscuration constraints.
 */
import type {
  M45CameraMove,
  M45CinematicPlan,
  M45NarrativePlan,
  M45PacingStyle,
  M45ShotDirection,
  M45ShotType,
  M45TransitionKind,
  M45VariantType,
  M45VisualStrategyPlan,
} from "./types.js";

export function buildCinematicPlan(opts: {
  planId: string;
  narrative: M45NarrativePlan;
  visualStrategy: M45VisualStrategyPlan;
  variantType: M45VariantType;
  cameraIntensity?: number;
}): M45CinematicPlan {
  const { narrative, visualStrategy, variantType } = opts;
  const intensity = Math.max(0.5, Math.min(1.3, opts.cameraIntensity ?? 1.0));
  const is3D = visualStrategy.uses3D;

  const shots: M45ShotDirection[] = narrative.scenes.map((sc, idx) => {
    const isFirst = idx === 0;
    const isLast = idx === narrative.scenes.length - 1;
    let shotType: M45ShotType = "diagram_view";
    let cameraMove: M45CameraMove = "static";
    let pacing: M45PacingStyle = "progressive_disclosure";
    let zoomRange: [number, number] = [1.0, 1.04];
    let rationale = "";

    if (isFirst) {
      shotType = is3D ? "establishing" : "wide";
      cameraMove = variantType === "cinematic" ? "dolly" : "zoom";
      pacing = "slow_reveal";
      zoomRange = [1.0, Number((1 + 0.05 * intensity).toFixed(2))];
      rationale = "Establish full spatial frame and core scientific question before introducing moving components.";
    } else if (isLast) {
      shotType = is3D ? "perspective" : "wide";
      cameraMove = is3D ? "orbit" : "zoom";
      pacing = "pause_for_key_concept";
      zoomRange = [Number((1 + 0.04 * intensity).toFixed(2)), 1.0];
      rationale = "Pull back to full overview so viewer consolidates the entire mental model and its limitations.";
    } else if (idx === 1) {
      shotType = is3D ? "perspective" : "medium";
      cameraMove = is3D ? "orbit" : "pan";
      pacing = variantType === "conceptual" ? "slow_reveal" : "progressive_disclosure";
      zoomRange = [1.0, Number((1 + 0.08 * intensity).toFixed(2))];
      rationale = "Reveal the underlying mechanism smoothly while keeping coordinate labels inside safe margins.";
    } else {
      shotType = is3D ? "detail" : "close_up";
      cameraMove = is3D ? "follow_object" : "focus_transition";
      pacing = variantType === "technical" ? "repeated_demonstration" : "pause_for_key_concept";
      zoomRange = [Number((1 + 0.06 * intensity).toFixed(2)), Number((1 + 0.14 * intensity).toFixed(2))];
      rationale = "Focus closely on the critical scientific transition (e.g. Δx→0 limit, geodesic bend, or codon pairing).";
    }

    const transitionIn: M45TransitionKind = isFirst
      ? "fade"
      : variantType === "cinematic"
        ? "crossfade"
        : "hard_cut";
    const transitionOut: M45TransitionKind = isLast ? "fade" : "hard_cut";

    return {
      sceneId: sc.sceneId,
      shotType,
      cameraMove,
      transitionIn,
      transitionOut,
      pacing,
      zoomRange,
      rationale,
      clarityConstraints: [
        "Camera zoom strictly bounded <= 1.25x so axis ticks, equations, and disclaimers never clip.",
        "HUD title/equation/subtitle layers locked in screen space (layer >= 80).",
      ],
    };
  });

  return {
    planId: opts.planId,
    shots,
    globalMotionConstraint:
      "Scientific clarity strictly overrides cinematic flourish: no dizzying camera rolls, no obscured formulas, no off-screen focus targets.",
  };
}

export function validateCinematicPlan(plan: M45CinematicPlan): { ok: boolean; errors: string[]; warnings: string[] } {
  const errors: string[] = [];
  const warnings: string[] = [];
  if (!plan.shots.length) {
    errors.push("Cinematic plan has 0 shots");
  }
  for (const sh of plan.shots) {
    if (!sh.rationale?.trim()) {
      errors.push(`Shot ${sh.sceneId} missing selection rationale`);
    }
    if (sh.zoomRange[0] < 0.8 || sh.zoomRange[1] > 1.35) {
      errors.push(`Shot ${sh.sceneId} zoom range [${sh.zoomRange.join(",")}] risks clipping scientific elements`);
    }
    if (sh.zoomRange[1] - sh.zoomRange[0] > 0.3) {
      warnings.push(`Shot ${sh.sceneId} large zoom swing may distract viewers`);
    }
  }
  return { ok: errors.length === 0, errors, warnings };
}
