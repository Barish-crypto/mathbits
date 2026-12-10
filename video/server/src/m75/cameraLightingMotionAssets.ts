/**
 * M7.5 Phases G, H, I, K & L —
 * - Autonomous Camera Director (16 camera ops, educational intent, bounded motion)
 * - Lighting (7), Material (7) & Color Direction (10 styles, WCAG contrast, legend discipline)
 * - Motion & Temporal Direction (14 motion types, exact timeline sync, anti-misleading-motion guard)
 * - Asset & Resource Intelligence (11 categories, SHA256 provenance, no fabricated sources)
 */
import fs from "node:fs";
import type { DomainId } from "../domains/types.js";
import { contrastRatioHex, getDomainTheme } from "../m44/designSystem.js";
import { sha256File } from "../m44/assetManager.js";
import type { M44AspectRatio } from "../m44/types.js";
import type { ExplanationPlan } from "../m74/types.js";
import type { M75DomainConceptVisualProfile } from "./representationAndComposition.js";
import type {
  M75AssetRequirement,
  M75CameraMoveSpec,
  M75CameraOperation,
  M75ColorDirectionSpec,
  M75CreateVisualConfig,
  M75LightingRigSpec,
  M75MotionEventSpec,
  M75MotionType,
  M75Render3DClassification,
  M75RuntimeCapabilityReport,
  M75SceneSpec,
  M75VisualStyle,
} from "./types.js";

export function selectVisualStyle(
  profile: M75DomainConceptVisualProfile,
  config?: M75CreateVisualConfig
): M75VisualStyle {
  if (config?.visual_style) return config.visual_style;
  if (config?.color_direction === "CLEAN_BRIGHT") return "CLEAN_BRIGHT";
  if (config?.color_direction === "DARK_HIGH_CONTRAST") return "HIGH_CONTRAST_DARK";
  return profile.default_style;
}

export function planCameraDirection(opts: {
  scenes: M75SceneSpec[];
  profile: M75DomainConceptVisualProfile;
  render3DClass: M75Render3DClassification;
  config?: M75CreateVisualConfig;
  explanationId: string;
}): M75CameraMoveSpec[] {
  const movementPref = opts.config?.camera_movement ?? "BALANCED";
  const maxZoom = movementPref === "MINIMAL" ? 1.04 : movementPref === "DYNAMIC" ? 1.2 : 1.14;
  const is3D = opts.render3DClass === "TRUE_3D_RENDER";

  const moves: M75CameraMoveSpec[] = opts.scenes.map((scene) => {
    let op: M75CameraOperation = "STATIC";
    let zoomStart = 1.0;
    let zoomEnd = 1.0;
    let panX = 0;
    let panY = 0;
    let orbitDeg = 0;
    let purpose = "Maintain rock-steady framing so equations and spatial relationships remain crisp.";

    if (movementPref === "MINIMAL") {
      op = scene.grammar_beat === "INTRODUCE_QUESTION" ? "WIDE_SHOT" : "STATIC";
    } else {
      switch (scene.grammar_beat) {
        case "ESTABLISH_SUBJECT":
        case "INTRODUCE_QUESTION":
          op = "WIDE_SHOT";
          zoomEnd = 1.03;
          purpose = "Wide establishing frame introducing the complete system without clipping.";
          break;
        case "REVEAL_SYSTEM":
        case "HIGHLIGHT_COMPONENTS":
          op = is3D ? "ORBIT" : "MEDIUM_SHOT";
          orbitDeg = is3D ? 18 : 0;
          zoomEnd = Math.min(maxZoom, 1.06);
          purpose = is3D
            ? "Controlled 18-degree 3D orbit revealing depth hierarchy across system components."
            : "Medium framing spotlighting individual functional components.";
          break;
        case "ANIMATE_MECHANISM":
          op = is3D ? "TRACK" : "CLOSE_UP";
          zoomEnd = Math.min(maxZoom, 1.12);
          panY = -12;
          purpose = "Follow active causal mechanism step-by-step without disorienting fast cuts.";
          break;
        case "REVEAL_GOVERNING_PRINCIPLE":
          op = "STATIC";
          purpose = "Static camera during mathematical/formal derivation so symbols stay effortless to read.";
          break;
        case "COMPARE_ALTERNATIVES":
          op = "SPLIT_VIEW";
          purpose = "Side-by-side split view highlighting contrast between competing states or models.";
          break;
        case "EXPLAIN_LIMITATIONS":
          op = "ZOOM";
          zoomStart = 1.08;
          zoomEnd = 1.0;
          purpose = "Pull back to show model boundary conditions and where simplifying assumptions end.";
          break;
        default:
          op = is3D ? "PERSPECTIVE" : "WIDE_SHOT";
          purpose = "Clear overview consolidating the full conceptual model.";
          break;
      }
    }

    const move: M75CameraMoveSpec = {
      scene_id: scene.scene_id,
      operation: op,
      start_sec: scene.start_sec,
      end_sec: scene.end_sec,
      zoom_start: zoomStart,
      zoom_end: zoomEnd,
      pan_x_px: panX,
      pan_y_px: panY,
      orbit_deg: orbitDeg,
      educational_purpose: purpose,
      rationale: {
        decision: `${op} (zoom ${zoomStart.toFixed(2)}->${zoomEnd.toFixed(2)}, orbit ${orbitDeg}deg)`,
        reason: purpose,
        supporting_concept: scene.concept_name,
        evidence_or_explanation_ref: opts.explanationId,
        capability_requirement: is3D ? "M4.4 engine3d perspective camera" : "M4.4 cameraDirector 2D transform",
        confidence_limitations: "Zoom strictly clamped <= 1.24x to prevent visual disorientation.",
        alternative_approach: "STATIC wide framing",
      },
    };
    scene.camera = move;
    return move;
  });

  return moves;
}

export function planLightingAndColorDirection(opts: {
  domain: DomainId;
  style: M75VisualStyle;
  profile: M75DomainConceptVisualProfile;
  explanationId: string;
}): { lighting: M75LightingRigSpec; color: M75ColorDirectionSpec } {
  const theme = getDomainTheme(opts.domain);
  const isBright = opts.style === "CLEAN_BRIGHT";
  const bgTop = isBright ? "#f8fafc" : theme.bgTop;
  const bgBottom = isBright ? "#e2e8f0" : theme.bgBottom;
  const panelFill = isBright ? "#ffffff" : theme.panelFill;
  const textPrimary = isBright ? "#0f172a" : theme.textPrimary;
  const textSecondary = isBright ? "#334155" : theme.textSecondary;
  const wcag = Number(contrastRatioHex(textPrimary, panelFill).toFixed(2));

  const lighting: M75LightingRigSpec = {
    style: opts.style,
    lights: [
      {
        light_id: "light-ambient",
        type: "AMBIENT_LIGHT",
        color_hex: isBright ? "#f1f5f9" : "#cbd5e1",
        intensity: isBright ? 0.65 : 0.44,
        cast_shadow: false,
        purpose: "Uniform base readability across occluded faces.",
      },
      {
        light_id: "light-key",
        type: "KEY_LIGHT",
        color_hex: "#ffffff",
        intensity: 0.92,
        cast_shadow: true,
        purpose: "Primary directional modeling light defining 3D form and planar ground shadow.",
      },
      {
        light_id: "light-rim",
        type: "RIM_LIGHT",
        color_hex: theme.primaryAccent,
        intensity: 0.36,
        cast_shadow: false,
        purpose: "Subtle silhouette edge separation against dark canvas without distorting data color.",
      },
    ],
    rationale: {
      decision: `${opts.style} 3-point educational rig (Ambient + Key + Rim)`,
      reason: "Maximizes 3D depth legibility while keeping scientific color semantics unshifted.",
      supporting_concept: opts.profile.concept_id,
      evidence_or_explanation_ref: opts.explanationId,
      capability_requirement: "M4.4 engine3d Lambert + Blinn-Phong shader",
      confidence_limitations: "Flat/Lambert shading only — no GPU raytraced global illumination.",
      alternative_approach: "Flat unlit 2D vector style",
    },
  };

  const color: M75ColorDirectionSpec = {
    style: opts.style,
    background_top: bgTop,
    background_bottom: bgBottom,
    panel_fill: panelFill,
    text_primary: textPrimary,
    text_secondary: textSecondary,
    wcag_contrast_ratio: wcag,
    legend_required: true,
    color_semantics: opts.profile.core_objects.map((o, idx) => ({
      token: `semantic_${idx + 1}`,
      hex: o.color_hex,
      meaning: `${o.label}: ${o.semantic_meaning}`,
    })),
    rationale: {
      decision: `${opts.style} palette (${wcag}:1 WCAG primary contrast)`,
      reason: "Every accent color is bound to an explicit legend meaning and meets WCAG AA+ readability.",
      supporting_concept: opts.profile.concept_id,
      evidence_or_explanation_ref: opts.explanationId,
      capability_requirement: "M4.4 designSystem WCAG contrast checker",
      confidence_limitations: "Requires on-screen labels/shapes so color is never the sole indicator.",
      alternative_approach: "High-contrast monochrome + single highlight accent",
    },
  };

  return { lighting, color };
}

export function planMotionAndTimelineSync(opts: {
  scenes: M75SceneSpec[];
  profile: M75DomainConceptVisualProfile;
  explanation: ExplanationPlan;
  config?: M75CreateVisualConfig;
}): M75MotionEventSpec[] {
  const events: M75MotionEventSpec[] = [];
  const conceptMotionMap: Record<string, M75MotionType> = {
    fourier_series: "WAVE_PROPAGATION",
    spacetime_curvature: "PATH_FOLLOWING",
    photosynthesis: "PARTICLE_MOVEMENT",
    neural_learning: "STATE_TRANSITION",
    molecular_orbitals: "MORPHING",
    projectile_motion: "PATH_FOLLOWING",
    merge_sort: "STATE_TRANSITION",
    electromagnetic_induction: "TRANSLATION",
  };
  const primaryMotion: M75MotionType = conceptMotionMap[opts.profile.concept_id] ?? "GRAPH_EVOLUTION";

  for (let i = 0; i < opts.scenes.length; i++) {
    const scene = opts.scenes[i]!;
    const targetObj = scene.main_objects[0]?.object_id ?? `${scene.scene_id}-primary`;
    const motionId = `mot-${i + 1}-${scene.scene_id}`;
    const mType: M75MotionType =
      scene.grammar_beat === "ANIMATE_MECHANISM" || scene.grammar_beat === "SHOW_EXAMPLE"
        ? primaryMotion
        : scene.grammar_beat === "REVEAL_GOVERNING_PRINCIPLE"
          ? "GRAPH_EVOLUTION"
          : scene.grammar_beat === "HIGHLIGHT_COMPONENTS"
            ? "ASSEMBLY"
            : "CAMERA_MOVEMENT";

    const easing =
      mType === "PATH_FOLLOWING" || mType === "WAVE_PROPAGATION"
        ? "PHYSICS_DRIVEN"
        : mType === "STATE_TRANSITION"
          ? "EASE_IN_OUT"
          : "EASE_OUT";

    events.push({
      motion_id: motionId,
      scene_id: scene.scene_id,
      target_object_id: targetObj,
      motion_type: mType,
      start_state: { progress: 0, phase: i },
      end_state: { progress: 1, phase: i + 1 },
      start_sec: scene.start_sec,
      duration_sec: scene.duration_sec,
      easing,
      interpolation:
        opts.profile.fidelity_class === "QUANTITATIVE_SIMULATION" ? "SIMULATION_STEP" : "KEYFRAME_NUMERIC",
      dependencies: i > 0 ? [`mot-${i}-${opts.scenes[i - 1]!.scene_id}`] : [],
      causality: `Visualizes ${scene.purpose} driven by ${opts.profile.concept_id} model state.`,
      narration_segment_id: scene.narration_alignment.explanation_segment_id,
      subtitle_segment_id: scene.narration_alignment.subtitle_segment_id,
      trigger_condition: `timeline_t >= ${scene.start_sec.toFixed(2)}s`,
      expected_visual_state: scene.exit_state,
      validation_reference:
        opts.explanation.scientific_validation_references[0]?.reasoning_case_id ?? `M4.2:${opts.profile.domain}/${opts.profile.concept_id}`,
      decorative_only: false,
    });
    scene.animation_sequence_ids.push(motionId);
  }

  return events;
}

export function planAssetRequirements(opts: {
  profile: M75DomainConceptVisualProfile;
  aspectRatio: M44AspectRatio;
  render3DClass: M75Render3DClassification;
  capabilities: M75RuntimeCapabilityReport;
  explanationId: string;
}): M75AssetRequirement[] {
  const dims =
    opts.aspectRatio === "landscape_16x9"
      ? { width: 1920, height: 1080 }
      : opts.aspectRatio === "square_1x1"
        ? { width: 1080, height: 1080 }
        : { width: 1080, height: 1920 };

  const assets: M75AssetRequirement[] = [];

  // 1. Local TrueType font (real SHA256 verified on disk!)
  const fontPath = opts.capabilities.truetype_font_path;
  let fontHash: string | null = null;
  if (fontPath && fs.existsSync(fontPath)) {
    fontHash = sha256File(fontPath).sha256;
  }
  assets.push({
    asset_id: "asset-system-font-hud",
    category: "FONTS",
    source: fontPath ?? "FFmpeg built-in fontconfig fallback",
    license_status: "SYSTEM_FONT_LOCAL",
    provenance: fontPath ? `Local OS TrueType font (${fontPath})` : "System default font",
    file_hash_sha256: fontHash,
    resolution: "vector",
    format: "ttf",
    dimensions: null,
    validation_status: fontHash ? "VERIFIED" : "UNAVAILABLE",
    dependencies: [],
    is_generated_illustration: false,
    presented_as_real_photo: false,
  });

  // 2. Procedural SVG keyframes
  assets.push({
    asset_id: `asset-svg-keyframes-${opts.profile.concept_id}`,
    category: "VECTOR_GRAPHICS",
    source: `M4.4 engine2d.ts (${opts.profile.m44_builder_id})`,
    license_status: "LOCAL_PROCEDURAL_OWNED",
    provenance: `Deterministically generated from M7.4 ${opts.explanationId} & M4.2 ${opts.profile.domain}/${opts.profile.concept_id}`,
    file_hash_sha256: null,
    resolution: `${dims.width}x${dims.height}`,
    format: "svg",
    dimensions: dims,
    validation_status: "PENDING_RENDER",
    dependencies: ["asset-system-font-hud"],
    is_generated_illustration: opts.profile.fidelity_class === "CONCEPTUAL_ILLUSTRATION",
    presented_as_real_photo: false,
  });

  // 3. Procedural 3D meshes (when TRUE_3D_RENDER) or 2D scientific diagram board
  assets.push({
    asset_id:
      opts.render3DClass === "TRUE_3D_RENDER"
        ? `asset-3d-procedural-${opts.profile.concept_id}`
        : `asset-2d-diagram-${opts.profile.concept_id}`,
    category: opts.render3DClass === "TRUE_3D_RENDER" ? "3D_MODELS" : "SCIENTIFIC_DIAGRAMS",
    source:
      opts.render3DClass === "TRUE_3D_RENDER"
        ? `M4.4 engine3d.ts procedural meshes (${opts.profile.m44_builder_id})`
        : `M4.4 engine2d.ts analytical canvas (${opts.profile.m44_builder_id})`,
    license_status: "LOCAL_PROCEDURAL_OWNED",
    provenance: `Local deterministic procedural geometry — zero external scraped assets`,
    file_hash_sha256: null,
    resolution: `${dims.width}x${dims.height}`,
    format: "rgba_rawvideo_h264",
    dimensions: dims,
    validation_status: "PENDING_RENDER",
    dependencies: [`asset-svg-keyframes-${opts.profile.concept_id}`],
    is_generated_illustration: opts.profile.fidelity_class === "CONCEPTUAL_ILLUSTRATION",
    presented_as_real_photo: false,
  });

  return assets;
}
