/**
 * M7.4 Phases J, K & L — Mathematical Adaptation, M4.2-Truthful Visual Representation Planner,
 * and Honest Cognitive Load & Pacing Estimator
 *
 * Non-negotiable honesty invariants:
 * - Never silently omit terms or assumptions from equations.
 * - Never claim unsupported 3D/footage/interactive renderers are IMPLEMENTED when M4.2 says otherwise.
 * - Never fabricate empirical viewer cognitive-load or comprehension metrics.
 */

import { getDomainPlugin } from "../domains/registry.js";
import type { DomainId } from "../domains/types.js";
import type {
  ExplanationSegment,
  M74AudienceProfile,
  M74CreateConfig,
  M74EquationSpec,
  M74PacingReport,
  M74RepresentationType,
  M74VisualRecommendation,
} from "./types.js";

/**
 * Phase J — Adapt equations cleanly for audience & math_depth WITHOUT silently hiding terms/assumptions.
 */
export function adaptEquationsForAudience(opts: {
  equations: M74EquationSpec[];
  audience: M74AudienceProfile;
  mathDepth?: M74CreateConfig["math_depth"];
}): M74EquationSpec[] {
  const depth =
    opts.mathDepth ??
    (opts.audience.audience_level === "CHILD"
      ? "NONE"
      : opts.audience.audience_level === "BEGINNER"
        ? "INTUITIVE"
        : opts.audience.technical_depth === "RESEARCH"
          ? "RIGOROUS"
          : "STANDARD");

  if (depth === "NONE") {
    return [];
  }

  return opts.equations.map((eq) => {
    if (depth === "INTUITIVE") {
      return {
        ...eq,
        formulation_tier: "SIMPLIFIED_QUALIFIED",
        omitted_terms_or_conditions: [
          ...new Set([
            ...eq.omitted_terms_or_conditions,
            "Introduced visually and conceptually first; full formal conditions and symbols remain explicitly disclosed.",
          ]),
        ],
      };
    }
    return eq;
  });
}

/**
 * Phase K — Multi-Representation Planner strictly grounded in real M4.2 capability statuses.
 */
export function selectVisualRepresentation(opts: {
  segmentId: string;
  conceptId: string;
  domain: string;
  hasEquation: boolean;
  hasAnalogy: boolean;
  isMisconception: boolean;
  visualPreference?: M74CreateConfig["visual_preference"];
}): M74VisualRecommendation {
  const plugin = getDomainPlugin(opts.domain as DomainId);
  const realCapability = plugin?.capability ?? "UNSUPPORTED";

  let selected: M74RepresentationType = "DIAGRAM";
  let alternative: M74RepresentationType = "TEXT";
  let reason = "Structured 2D diagram balances clarity and free local FFmpeg/Canvas rendering.";
  let motion = "Smooth highlight transitions and progressive label reveal";
  let cost: M74VisualRecommendation["estimated_rendering_cost"] = "FREE_LOCAL_LOW";

  if (opts.hasEquation && opts.visualPreference !== "DIAGRAM_FIRST") {
    selected = "MATHEMATICAL_EQUATION";
    alternative = "GRAPH";
    reason = "Progressive equation reveal with color-coded symbol/unit callouts aligns math with intuition.";
    motion = "Term-by-term highlight synced to narration";
  } else if (opts.isMisconception) {
    selected = "COMPARISON_TABLE";
    alternative = "DIAGRAM";
    reason = "Side-by-side misconception vs. verified mechanism comparison visually prevents confusion.";
    motion = "Split-screen contrast wipe";
  } else if (opts.domain === "physics" && realCapability === "IMPLEMENTED") {
    selected = opts.visualPreference === "DIAGRAM_FIRST" ? "DIAGRAM" : "PHYSICAL_SIMULATION";
    alternative = "GRAPH";
    reason = "M4.2 physicsPlugin is IMPLEMENTED locally for deterministic physical state visualization.";
    motion = "Deterministic state-timeline trajectory + vector overlays";
    cost = "FREE_LOCAL_MEDIUM";
  } else if (opts.domain === "chemistry" && realCapability === "IMPLEMENTED") {
    selected = "MOLECULAR_VISUALIZATION";
    alternative = "DIAGRAM";
    reason = "M4.2 chemistryPlugin is IMPLEMENTED locally for schematic 2D molecular/bonding boards.";
    motion = "Bond-angle & orbital-phase schematic animation";
    cost = "FREE_LOCAL_MEDIUM";
  } else if ((opts.domain === "computer_science" || opts.domain === "algorithms") && realCapability === "IMPLEMENTED") {
    selected = "ALGORITHM_VISUALIZATION";
    alternative = "FLOWCHART";
    reason = "M4.2 computerScience/algorithms plugin is IMPLEMENTED locally for deterministic state-by-state visualization.";
    motion = "Step-by-step state transition & pointer highlights";
    cost = "FREE_LOCAL_MEDIUM";
  } else if (opts.domain === "mathematics" && realCapability === "IMPLEMENTED") {
    selected = "GRAPH";
    alternative = "ANIMATION_2D";
    reason = "M4.2 mathematicsPlugin is IMPLEMENTED locally for coordinate curves and harmonic summation plots.";
    motion = "Progressive curve/harmonic summation overlay";
    cost = "FREE_LOCAL_MEDIUM";
  } else if (opts.domain === "biology" && realCapability === "IMPLEMENTED") {
    selected = "ANIMATION_2D";
    alternative = "FLOWCHART";
    reason = "M4.2 biologyPlugin is IMPLEMENTED locally for conceptual biological stage diagrams.";
    motion = "Stage-by-stage organelle/pathway highlight";
    cost = "FREE_LOCAL_MEDIUM";
  } else {
    selected = "DIAGRAM";
    alternative = "TEXT";
    reason = `Domain '${opts.domain}' M4.2 capability is ${realCapability}; using honest 2D conceptual diagram fallback without claiming unsupported 3D/footage renderers.`;
    cost = realCapability === "UNSUPPORTED" ? "FREE_LOCAL_LOW" : "FREE_LOCAL_MEDIUM";
  }

  return {
    segment_id: opts.segmentId,
    concept_id: opts.conceptId,
    selected_representation: selected,
    m42_capability_status: realCapability,
    reason_for_selection: reason,
    alternative_representation: alternative,
    required_assets: [`m42:${opts.domain}:state_frames`, "subtitle_overlay", "high_contrast_labels"],
    motion_requirements: motion,
    information_density: opts.hasEquation ? "HIGH" : opts.hasAnalogy ? "LOW" : "MEDIUM",
    visual_complexity: selected === "PHYSICAL_SIMULATION" || selected === "MOLECULAR_VISUALIZATION" ? "MEDIUM" : "LOW",
    estimated_rendering_cost: cost,
    accessibility_considerations: [
      "Minimum 4.5:1 text contrast on dark educational board",
      "Do not encode meaning solely by red/green color (pair with labels/shapes)",
      "Provide synchronized closed captions matching exact narration text",
    ],
  };
}

/**
 * Phase L — Cognitive Load & Pacing Planner (transparent structural estimates only).
 */
export function evaluateCognitiveLoadAndPacing(opts: {
  segments: ExplanationSegment[];
  targetDurationSec: number;
  maxPrereqDepth: number;
  pacingPreference?: M74CreateConfig["pacing_preference"];
}): M74PacingReport {
  const totalSec = opts.segments.reduce((s, seg) => s + seg.estimated_duration, 0);
  const totalMin = Math.max(0.25, totalSec / 60);
  const uniqueConcepts = new Set(opts.segments.map((s) => s.concept_id)).size;
  const totalEqs = opts.segments.reduce((s, seg) => s + seg.equation_ids.length, 0);
  const totalWords = opts.segments.reduce(
    (s, seg) => s + seg.explanation_text.trim().split(/\s+/).filter(Boolean).length,
    0
  );

  const wpm = Math.round(totalWords / totalMin);
  const eqPerMin = Number((totalEqs / totalMin).toFixed(2));
  const transitionsPerMin = Number((opts.segments.length / totalMin).toFixed(2));

  const issues: M74PacingReport["detected_issues"] = [];
  const recs: string[] = [];

  if (uniqueConcepts > Math.max(5, Math.ceil(totalMin * 4))) {
    issues.push({
      issue_type: "TOO_MANY_CONCEPTS",
      severity: "WARNING",
      segment_id: null,
      description: `${uniqueConcepts} concepts scheduled inside ${totalSec}s (${(uniqueConcepts / totalMin).toFixed(1)}/min).`,
      recommendation: "Consolidate secondary subconcepts or extend video duration.",
    });
  }

  for (const seg of opts.segments) {
    if (seg.equation_ids.length > 0 && seg.estimated_duration < 10) {
      issues.push({
        issue_type: "FAST_EQUATION_TRANSITION",
        severity: "WARNING",
        segment_id: seg.segment_id,
        description: `Equation segment ${seg.segment_id} has only ${seg.estimated_duration}s for symbol & assumption inspection.`,
        recommendation: "Allocate at least 12s with a 2s visual pause when introducing a formal equation.",
      });
    }
    if (seg.visual_representation.information_density === "HIGH" && seg.narration_intent.target_wpm > 155) {
      issues.push({
        issue_type: "OVERLOADED_SCENE",
        severity: "WARNING",
        segment_id: seg.segment_id,
        description: `High visual density combined with brisk narration (${seg.narration_intent.target_wpm} wpm).`,
        recommendation: "Slow narration to <= 135 wpm during dense diagrams/equations.",
      });
    }
  }

  if (Math.abs(totalSec - opts.targetDurationSec) > Math.max(15, opts.targetDurationSec * 0.35)) {
    recs.push(
      `Estimated duration (${totalSec}s) differs from target (${opts.targetDurationSec}s); adjust segment dwell times or pacing preference (${opts.pacingPreference ?? "BALANCED"}).`
    );
  }
  if (issues.length === 0) {
    recs.push("Estimated concept density, equation dwell time, and narration speed fall within balanced educational pacing heuristics.");
  }

  return {
    estimated_total_duration_sec: totalSec,
    target_duration_sec: opts.targetDurationSec,
    new_concepts_count: uniqueConcepts,
    max_prerequisite_depth: opts.maxPrereqDepth,
    equation_density_per_min: eqPerMin,
    estimated_narration_wpm: wpm,
    scene_transitions_per_min: transitionsPerMin,
    detected_issues: issues,
    recommendations: recs,
    honest_measurement_disclaimer:
      "Pacing and load indicators are deterministic heuristic estimates from word/equation/segment counts — NOT measured human viewer cognitive load or empirical comprehension.",
  };
}
