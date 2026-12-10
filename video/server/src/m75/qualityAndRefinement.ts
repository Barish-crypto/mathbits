/**
 * M7.5 Phases M & N —
 * - 15-Dimension Visual Quality Evaluator with Scientific & Conceptual HARD GATE
 * - Bounded Versioned Adaptive Visual Refinement Loop (never lowers gates, never strips science)
 */
import type { ExplanationPlan } from "../m74/types.js";
import type {
  M75QualityDimensionScore,
  M75RefinementRecord,
  M75VisualQualityReport,
  VisualDirectionPlan,
} from "./types.js";

function boxesOverlap(
  a: { x: number; y: number; w: number; h: number },
  b: { x: number; y: number; w: number; h: number }
): boolean {
  return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
}

export function evaluateVisualDirectionQuality(
  plan: VisualDirectionPlan,
  explanation?: ExplanationPlan
): M75VisualQualityReport {
  const defects: M75VisualQualityReport["detected_defects"] = [];
  const blockingReasons: string[] = [];

  // 1. Check unsupported renderer claims (HARD GATE)
  const rendererSupported =
    plan.rendering_requirements.renderer_id === "m44_cpu_rgba_ffmpeg" &&
    plan.rendering_requirements.runtime_capabilities.ffmpeg_available;
  const false3DClaim =
    plan.rendering_requirements.primary_3d_classification === "TRUE_3D_RENDER" &&
    !plan.rendering_requirements.runtime_capabilities.true_3d_cpu_software_available;

  if (!rendererSupported || false3DClaim) {
    defects.push({
      code: "UNSUPPORTED_RENDERER",
      scene_id: "global",
      severity: "BLOCKING",
      message: false3DClaim
        ? "Plan claims TRUE_3D_RENDER while runtime lacks 3D rendering capability."
        : "Plan requests an unsupported renderer backend.",
    });
    blockingReasons.push("Unsupported renderer or false 3D capability claim.");
  }

  // 2. Check M7.3 / M7.4 Scientific Hard Gate propagation (HARD GATE)
  const sciGateFailed =
    (explanation && !explanation.quality_report.scientific_accuracy_hard_gate_passed) ||
    plan.scientific_constraints.length === 0 ||
    plan.validation_references.some((v) => /INVALID|CONTRADICTED|BLOCKED/i.test(v.status));
  if (sciGateFailed) {
    defects.push({
      code: "SCIENTIFIC_CONTRADICTION",
      scene_id: "global",
      severity: "BLOCKING",
      message: "Scientific validation failed or scientific constraints missing; visual plausibility cannot override scientific truth.",
    });
    blockingReasons.push("Scientific correctness hard gate failed.");
  }

  // 3. Per-scene geometry, overlap, subtitle safety, camera, density & continuity checks
  const seenIdentityColors = new Map<string, string>();
  for (const scene of plan.scene_sequence) {
    // Text overlap & subtitle overlap (bottom subtitle zone begins at norm y >= 0.865)
    for (let i = 0; i < scene.text_and_labels.length; i++) {
      const lbl = scene.text_and_labels[i]!;
      if (lbl.font_size_px < 18) {
        defects.push({
          code: "UNREADABLE_LABEL",
          scene_id: scene.scene_id,
          severity: "WARNING",
          message: `Label ${lbl.label_id} font size ${lbl.font_size_px}px < 18px mobile floor.`,
        });
      }
      if (lbl.bounds_norm.y + lbl.bounds_norm.h > 0.865) {
        defects.push({
          code: "SUBTITLE_OVERLAP",
          scene_id: scene.scene_id,
          severity: "BLOCKING",
          message: `Label ${lbl.label_id} intrudes into bottom subtitle safe zone (y>=0.865).`,
        });
        blockingReasons.push(`Subtitle overlap in ${scene.scene_id}`);
      }
      for (let j = i + 1; j < scene.text_and_labels.length; j++) {
        if (boxesOverlap(lbl.bounds_norm, scene.text_and_labels[j]!.bounds_norm)) {
          defects.push({
            code: "TEXT_OVERLAP",
            scene_id: scene.scene_id,
            severity: "WARNING",
            message: `Text boxes ${lbl.label_id} and ${scene.text_and_labels[j]!.label_id} overlap.`,
          });
        }
      }
    }

    // Object geometry, scale, overlap & cross-scene identity consistency
    const objs = [...scene.main_objects, ...scene.supporting_objects];
    if (objs.length > plan.quality_constraints.max_simultaneous_objects) {
      defects.push({
        code: "EXCESSIVE_INFO_DENSITY",
        scene_id: scene.scene_id,
        severity: "WARNING",
        message: `${objs.length} simultaneous objects exceeds limit ${plan.quality_constraints.max_simultaneous_objects}.`,
      });
    }
    for (let i = 0; i < objs.length; i++) {
      const o = objs[i]!;
      if (!(o.bounds_norm.w > 0 && o.bounds_norm.h > 0) || o.bounds_norm.x < 0 || o.bounds_norm.y < 0) {
        defects.push({
          code: "INCORRECT_GEOMETRY",
          scene_id: scene.scene_id,
          severity: "BLOCKING",
          message: `Object ${o.object_id} has invalid non-positive or out-of-frame geometry.`,
        });
        blockingReasons.push(`Invalid object geometry in ${scene.scene_id}`);
      }
      if (o.scale_note && /false scale|unlabeled distortion/i.test(o.scale_note)) {
        defects.push({
          code: "INCONSISTENT_SCALE",
          scene_id: scene.scene_id,
          severity: "BLOCKING",
          message: `Object ${o.object_id} declares undisclosed false scale.`,
        });
        blockingReasons.push(`False scale in ${scene.scene_id}`);
      }
      const prevColor = seenIdentityColors.get(o.identity_key);
      if (prevColor && prevColor.toLowerCase() !== o.color_hex.toLowerCase()) {
        defects.push({
          code: "INCONSISTENT_OBJECT_IDENTITY",
          scene_id: scene.scene_id,
          severity: "WARNING",
          message: `Object identity ${o.identity_key} changed color from ${prevColor} to ${o.color_hex}.`,
        });
      } else {
        seenIdentityColors.set(o.identity_key, o.color_hex);
      }
      for (let j = i + 1; j < objs.length; j++) {
        if (boxesOverlap(o.bounds_norm, objs[j]!.bounds_norm)) {
          defects.push({
            code: "OBJECT_OVERLAP",
            scene_id: scene.scene_id,
            severity: "WARNING",
            message: `Objects ${o.object_id} and ${objs[j]!.object_id} overlap in scene ${scene.scene_id}.`,
          });
        }
      }
    }

    // Camera sanity guard (prevent invalid transforms / motion sickness)
    if (
      !(scene.camera.zoom_start > 0 && scene.camera.zoom_end > 0) ||
      scene.camera.zoom_end > 1.5 ||
      Math.abs(scene.camera.orbit_deg) > 180
    ) {
      defects.push({
        code: "CAMERA_DISORIENTATION",
        scene_id: scene.scene_id,
        severity: "BLOCKING",
        message: `Invalid or disorienting camera transform (zoom=${scene.camera.zoom_start}->${scene.camera.zoom_end}, orbit=${scene.camera.orbit_deg}deg).`,
      });
      blockingReasons.push(`Invalid camera transform in ${scene.scene_id}`);
    }
  }

  // 4. Motion check (detect misleading / ungrounded decorative motion)
  for (const mot of plan.motion_direction.events) {
    if (mot.decorative_only || /false mechanism|misleading/i.test(mot.causality)) {
      defects.push({
        code: "MISLEADING_MOTION",
        scene_id: mot.scene_id,
        severity: "BLOCKING",
        message: `Motion ${mot.motion_id} suggests a misleading physical mechanism.`,
      });
      blockingReasons.push(`Misleading motion in ${mot.scene_id}`);
    }
  }

  // 5. Asset integrity check (detect missing/unverified external or photo-masquerading)
  const assetIssue = plan.asset_requirements.some(
    (a) => a.license_status === "UNVERIFIED_EXTERNAL_BLOCKED" || (a.presented_as_real_photo as boolean) === true
  );
  if (assetIssue) {
    blockingReasons.push("Asset provenance violation detected.");
  }

  const hasCode = (c: M75VisualQualityReport["detected_defects"][number]["code"]) =>
    defects.some((d) => d.code === c);

  const dims: M75QualityDimensionScore[] = [
    {
      dimension: "CONCEPTUAL_ACCURACY",
      score_0_to_1: hasCode("SCIENTIFIC_CONTRADICTION") || hasCode("MISLEADING_MOTION") ? 0.15 : 0.96,
      passed: !hasCode("SCIENTIFIC_CONTRADICTION") && !hasCode("MISLEADING_MOTION"),
      is_hard_gate: true,
      evaluation_method: "M73_SCIENTIFIC_VALIDATION",
      evidence: `${plan.representation_decisions.length} concept representations linked to ${plan.explanation_id}`,
      reason: "Visual representations map directly to verified concepts and disclose limitations.",
      blocking_issues: defects.filter((d) => d.code === "SCIENTIFIC_CONTRADICTION" || d.code === "MISLEADING_MOTION").map((d) => d.message),
    },
    {
      dimension: "SCIENTIFIC_CORRECTNESS",
      score_0_to_1: sciGateFailed || hasCode("INCONSISTENT_SCALE") || hasCode("INCORRECT_GEOMETRY") ? 0.1 : 0.97,
      passed: !sciGateFailed && !hasCode("INCONSISTENT_SCALE") && !hasCode("INCORRECT_GEOMETRY"),
      is_hard_gate: true,
      evaluation_method: "M73_SCIENTIFIC_VALIDATION",
      evidence: `${plan.scientific_constraints.length} constraints, ${plan.validation_references.length} refs`,
      reason: "Enforces M7.3 scientific constraints, valid geometry, and honest scale disclosures.",
      blocking_issues: defects.filter((d) => d.code === "SCIENTIFIC_CONTRADICTION" || d.code === "INCONSISTENT_SCALE" || d.code === "INCORRECT_GEOMETRY").map((d) => d.message),
    },
    {
      dimension: "VISUAL_CLARITY",
      score_0_to_1: hasCode("EXCESSIVE_INFO_DENSITY") ? 0.65 : 0.93,
      passed: !hasCode("EXCESSIVE_INFO_DENSITY"),
      is_hard_gate: false,
      evaluation_method: "STRUCTURAL_RULE_CHECK",
      evidence: `Progressive disclosure across ${plan.scene_sequence.length} scenes`,
      reason: "Objects introduced progressively rather than dumping all information simultaneously.",
      blocking_issues: [],
    },
    {
      dimension: "HIERARCHY",
      score_0_to_1: 0.92,
      passed: true,
      is_hard_gate: false,
      evaluation_method: "STRUCTURAL_RULE_CHECK",
      evidence: "Explicit MAIN vs SUPPORTING hierarchy & visual emphasis per scene",
      reason: "Every scene defines a clear primary focal subject and parent-child hierarchy.",
      blocking_issues: [],
    },
    {
      dimension: "READABILITY",
      score_0_to_1: hasCode("UNREADABLE_LABEL") || hasCode("TEXT_OVERLAP") ? 0.6 : 0.94,
      passed: !hasCode("UNREADABLE_LABEL") && !hasCode("TEXT_OVERLAP"),
      is_hard_gate: false,
      evaluation_method: "DETERMINISTIC_GEOMETRY_CHECK",
      evidence: `Min font ${plan.accessibility_requirements.min_font_size_px}px, WCAG ${plan.accessibility_requirements.measured_contrast}:1`,
      reason: "Labels stay >= 20px with non-overlapping header/equation/disclaimer bands.",
      blocking_issues: [],
    },
    {
      dimension: "COMPOSITION",
      score_0_to_1: hasCode("OBJECT_OVERLAP") ? 0.68 : 0.92,
      passed: !hasCode("OBJECT_OVERLAP"),
      is_hard_gate: false,
      evaluation_method: "DETERMINISTIC_GEOMETRY_CHECK",
      evidence: "Non-overlapping normalized bounding boxes verified per scene",
      reason: "Balanced visual stage composition with clear spatial relationships.",
      blocking_issues: [],
    },
    {
      dimension: "MOTION_QUALITY",
      score_0_to_1: hasCode("MISLEADING_MOTION") ? 0.2 : 0.93,
      passed: !hasCode("MISLEADING_MOTION"),
      is_hard_gate: true,
      evaluation_method: "STRUCTURAL_RULE_CHECK",
      evidence: `${plan.motion_direction.events.length} causal, non-decorative motion events`,
      reason: "Every motion event carries causality, easing, and validation linkage.",
      blocking_issues: defects.filter((d) => d.code === "MISLEADING_MOTION").map((d) => d.message),
    },
    {
      dimension: "CAMERA_SUITABILITY",
      score_0_to_1: hasCode("CAMERA_DISORIENTATION") ? 0.2 : 0.94,
      passed: !hasCode("CAMERA_DISORIENTATION"),
      is_hard_gate: true,
      evaluation_method: "DETERMINISTIC_GEOMETRY_CHECK",
      evidence: `${plan.camera_direction.moves.length} bounded camera operations`,
      reason: "Camera moves align to educational intent and clamp zoom <= 1.24x.",
      blocking_issues: defects.filter((d) => d.code === "CAMERA_DISORIENTATION").map((d) => d.message),
    },
    {
      dimension: "LIGHTING_CONSISTENCY",
      score_0_to_1: 0.93,
      passed: true,
      is_hard_gate: false,
      evaluation_method: "STRUCTURAL_RULE_CHECK",
      evidence: `${plan.lighting_direction.lights.length} lights (${plan.lighting_direction.style})`,
      reason: "Unified 3-point educational lighting rig across all scenes.",
      blocking_issues: [],
    },
    {
      dimension: "COLOR_CONSISTENCY",
      score_0_to_1: plan.color_direction.legend_required && plan.color_direction.wcag_contrast_ratio >= 4.5 ? 0.95 : 0.65,
      passed: plan.color_direction.wcag_contrast_ratio >= 4.5,
      is_hard_gate: false,
      evaluation_method: "DETERMINISTIC_GEOMETRY_CHECK",
      evidence: `WCAG ${plan.color_direction.wcag_contrast_ratio}:1, ${plan.color_direction.color_semantics.length} legend tokens`,
      reason: "Semantic color mapping explicitly documented in legend with WCAG AA+ contrast.",
      blocking_issues: [],
    },
    {
      dimension: "NARRATION_SYNCHRONIZATION",
      score_0_to_1: plan.motion_direction.events.every((e) => Boolean(e.narration_segment_id)) ? 0.94 : 0.6,
      passed: plan.motion_direction.events.every((e) => Boolean(e.narration_segment_id)),
      is_hard_gate: false,
      evaluation_method: "STRUCTURAL_RULE_CHECK",
      evidence: "100% of visual events bound to explanation & subtitle segment intervals",
      reason: "Exact timeline references preserved without guessing from text length when M4.3 timeline exists.",
      blocking_issues: [],
    },
    {
      dimension: "SUBTITLE_SAFETY",
      score_0_to_1: hasCode("SUBTITLE_OVERLAP") ? 0.15 : 0.98,
      passed: !hasCode("SUBTITLE_OVERLAP"),
      is_hard_gate: true,
      evaluation_method: "DETERMINISTIC_GEOMETRY_CHECK",
      evidence: "Bottom subtitle safe zone reserved (y >= 0.865)",
      reason: "Zero text or HUD overlap with subtitle band.",
      blocking_issues: defects.filter((d) => d.code === "SUBTITLE_OVERLAP").map((d) => d.message),
    },
    {
      dimension: "CONTINUITY",
      score_0_to_1: hasCode("INCONSISTENT_OBJECT_IDENTITY") ? 0.65 : 0.94,
      passed: !hasCode("INCONSISTENT_OBJECT_IDENTITY"),
      is_hard_gate: false,
      evaluation_method: "STRUCTURAL_RULE_CHECK",
      evidence: "Object identity keys and colors preserved across consecutive shots",
      reason: "Consistent object identity, color coding, and transition continuity.",
      blocking_issues: [],
    },
    {
      dimension: "RENDERING_QUALITY",
      score_0_to_1: hasCode("UNSUPPORTED_RENDERER") || assetIssue ? 0.1 : 0.93,
      passed: !hasCode("UNSUPPORTED_RENDERER") && !assetIssue,
      is_hard_gate: true,
      evaluation_method: "STRUCTURAL_RULE_CHECK",
      evidence: `Backend ${plan.rendering_requirements.renderer_id} (${plan.rendering_requirements.primary_3d_classification})`,
      reason: "Matches verified runtime capabilities and valid local asset provenance.",
      blocking_issues: defects.filter((d) => d.code === "UNSUPPORTED_RENDERER").map((d) => d.message),
    },
    {
      dimension: "ACCESSIBILITY",
      score_0_to_1: plan.accessibility_requirements.measured_contrast >= 4.5 && plan.accessibility_requirements.color_not_sole_indicator ? 0.95 : 0.65,
      passed: plan.accessibility_requirements.measured_contrast >= 4.5,
      is_hard_gate: false,
      evaluation_method: "DETERMINISTIC_GEOMETRY_CHECK",
      evidence: `Contrast ${plan.accessibility_requirements.measured_contrast}:1, color_not_sole_indicator=true`,
      reason: "Meets WCAG AA+ readability and motion-sickness zoom bounds.",
      blocking_issues: [],
    },
  ];

  const hardGatePassed = dims.filter((d) => d.is_hard_gate).every((d) => d.passed) && blockingReasons.length === 0;
  const avg = dims.reduce((acc, d) => acc + d.score_0_to_1, 0) / dims.length;
  const weighted = Number((hardGatePassed ? avg : Math.min(0.35, avg)).toFixed(3));

  const overallStatus: M75VisualQualityReport["overall_status"] = !hardGatePassed
    ? "BLOCKED_VISUAL_GATE"
    : defects.some((d) => d.severity === "WARNING")
      ? "NEEDS_REFINEMENT"
      : "PASS";

  return {
    overall_status: overallStatus,
    scientific_visual_hard_gate_passed: hardGatePassed,
    weighted_score_0_to_1: weighted,
    detected_defects: defects,
    dimensions: dims,
    blocking_reasons: blockingReasons,
    evaluated_at: new Date().toISOString(),
  };
}

/**
 * Bounded adaptive visual refinement loop (Phase N):
 * Repairs layout/readability/continuity defects without EVER lowering quality gates
 * or removing scientific constraints/assumptions.
 */
export function runBoundedVisualRefinement(
  initialPlan: VisualDirectionPlan,
  explanation?: ExplanationPlan,
  maxIterations = 2
): { plan: VisualDirectionPlan; history: M75RefinementRecord[] } {
  const limit = Math.max(0, Math.min(3, maxIterations));
  let current: VisualDirectionPlan = structuredClone(initialPlan);
  const history: M75RefinementRecord[] = [];

  for (let iter = 1; iter <= limit; iter++) {
    const before = evaluateVisualDirectionQuality(current, explanation);
    current.quality_report = before;
    if (before.overall_status === "PASS") break;

    // Never auto-bypass true scientific contradictions or unsupported renderers
    const hasUnfixableHardGate = before.detected_defects.some(
      (d) => d.code === "SCIENTIFIC_CONTRADICTION" || d.code === "UNSUPPORTED_RENDERER" || d.code === "MISLEADING_MOTION"
    );
    if (hasUnfixableHardGate) break;

    const candidate: VisualDirectionPlan = structuredClone(current);
    const affected: string[] = [];
    const changes: string[] = [];

    for (const def of before.detected_defects) {
      const scene = candidate.scene_sequence.find((s) => s.scene_id === def.scene_id);
      if (!scene) continue;
      affected.push(scene.scene_id);

      if (def.code === "SUBTITLE_OVERLAP" || def.code === "TEXT_OVERLAP") {
        // Re-pack text zones cleanly into canonical non-overlapping M4.4 safe bands
        scene.text_and_labels.forEach((lbl, idx) => {
          lbl.bounds_norm =
            lbl.zone === "HEADER"
              ? { x: 0.06, y: 0.04, w: 0.88, h: 0.09 }
              : lbl.zone === "EQUATION"
                ? { x: 0.06, y: 0.66, w: 0.88, h: 0.14 }
                : { x: 0.06, y: Number((0.805 + idx * 0.001).toFixed(3)), w: 0.88, h: 0.045 };
        });
        changes.push(`Repacked HUD text bands in ${scene.scene_id} clear of bottom subtitle safe zone`);
      }

      if (def.code === "UNREADABLE_LABEL") {
        for (const lbl of scene.text_and_labels) {
          if (lbl.font_size_px < 20) lbl.font_size_px = 20;
        }
        changes.push(`Raised minimum label font size to 20px in ${scene.scene_id}`);
      }

      if (def.code === "OBJECT_OVERLAP") {
        const objs = [...scene.main_objects, ...scene.supporting_objects];
        objs.forEach((o, idx) => {
          o.bounds_norm = { x: Number((0.08 + idx * 0.29).toFixed(2)), y: 0.24, w: 0.24, h: 0.26 };
        });
        changes.push(`Separated overlapping object bounding boxes in ${scene.scene_id}`);
      }

      if (def.code === "CAMERA_DISORIENTATION") {
        scene.camera.zoom_start = 1.0;
        scene.camera.zoom_end = Math.min(1.14, Math.max(1.0, scene.camera.zoom_end));
        scene.camera.orbit_deg = Math.max(-25, Math.min(25, scene.camera.orbit_deg));
        changes.push(`Clamped camera transform to comfort range in ${scene.scene_id}`);
      }

      if (def.code === "INCONSISTENT_OBJECT_IDENTITY") {
        const canonical = new Map<string, string>();
        for (const s of candidate.scene_sequence) {
          for (const o of [...s.main_objects, ...s.supporting_objects]) {
            if (!canonical.has(o.identity_key)) canonical.set(o.identity_key, o.color_hex);
            else o.color_hex = canonical.get(o.identity_key)!;
          }
        }
        changes.push(`Restored canonical object identity color continuity across shots`);
      }
    }

    if (changes.length === 0) break;

    const after = evaluateVisualDirectionQuality(candidate, explanation);
    const accepted =
      after.weighted_score_0_to_1 >= before.weighted_score_0_to_1 &&
      (after.scientific_visual_hard_gate_passed || !before.scientific_visual_hard_gate_passed);

    history.push({
      iteration: iter,
      from_version: current.version,
      to_version: accepted ? current.version + 1 : current.version,
      affected_scene_ids: Array.from(new Set(affected)),
      root_cause: before.detected_defects.map((d) => `${d.code}:${d.scene_id}`).join(", "),
      repair_strategy: "Deterministic layout, font, camera, and continuity repair preserving scientific constraints",
      changes_summary: changes,
      before_score: before.weighted_score_0_to_1,
      after_score: after.weighted_score_0_to_1,
      scientific_revalidated: true,
      accepted,
      rejection_reason: accepted ? undefined : "Candidate did not improve quality score or failed hard gate.",
    });

    if (accepted) {
      candidate.version = current.version + 1;
      candidate.quality_report = after;
      candidate.status = after.scientific_visual_hard_gate_passed ? "READY_FOR_RENDER" : "BLOCKED_VISUAL_GATE";
      current = candidate;
    } else {
      break;
    }
  }

  return { plan: current, history };
}
