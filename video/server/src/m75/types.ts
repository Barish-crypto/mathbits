/**
 * M7.5 — Autonomous Visual Director
 * Strongly typed versioned contracts (schema_version: "m7.5.v1").
 * Reuses M7.1–M7.4, M4.2–M4.5, M6.2–M6.5, M6.8, M6.9 without duplicating renderers or scene graphs.
 */
import type { DomainId } from "../domains/types.js";
import type { M44AspectRatio } from "../m44/types.js";
import type { M74AudienceLevel } from "../m74/types.js";

export const M75_SCHEMA_VERSION = "m7.5.v1" as const;

export const M75_REPRESENTATIONS = [
  "TEXT_CARD",
  "DIAGRAM",
  "FLOWCHART",
  "GRAPH",
  "MATHEMATICAL_PLOT",
  "DATA_VISUALIZATION",
  "TIMELINE",
  "COMPARISON_VIEW",
  "CROSS_SECTION",
  "VECTOR_FIELD",
  "PARTICLE_SYSTEM",
  "MOLECULAR_MODEL",
  "BIOLOGICAL_STRUCTURE",
  "GEOMETRIC_MODEL",
  "2D_ANIMATION",
  "3D_ANIMATION",
  "PHYSICAL_SIMULATION",
  "ALGORITHM_SIMULATION",
  "SPATIAL_VISUALIZATION",
  "MAP",
  "REAL_FOOTAGE",
  "MIXED_MEDIA",
] as const;
export type M75Representation = (typeof M75_REPRESENTATIONS)[number];

export const M75_COMPOSITION_PATTERNS = [
  "SINGLE_OBJECT_EXPLANATION",
  "MULTI_OBJECT_INTERACTION",
  "BEFORE_AND_AFTER_COMPARISON",
  "SEQUENTIAL_PROCESS",
  "CAUSE_AND_EFFECT",
  "SCALE_COMPARISON",
  "SPATIAL_DECOMPOSITION",
  "ABSTRACT_TO_CONCRETE",
  "MULTI_PANEL",
  "PROGRESSIVE_DISCLOSURE",
] as const;
export type M75CompositionPattern = (typeof M75_COMPOSITION_PATTERNS)[number];

export const M75_3D_CLASSIFICATIONS = [
  "TRUE_3D_RENDER",
  "2D_RENDERED_3D_STYLE",
  "2.5D_LAYERED_COMPOSITION",
  "STATIC_3D_ASSET",
  "PURE_2D",
] as const;
export type M75Render3DClassification = (typeof M75_3D_CLASSIFICATIONS)[number];

export const M75_CAMERA_OPERATIONS = [
  "WIDE_SHOT",
  "MEDIUM_SHOT",
  "CLOSE_UP",
  "EXTREME_CLOSE_UP",
  "ORBIT",
  "PAN",
  "TILT",
  "DOLLY",
  "ZOOM",
  "TRACK",
  "FOLLOW",
  "STATIC",
  "TOP_DOWN",
  "ISOMETRIC",
  "PERSPECTIVE",
  "SPLIT_VIEW",
] as const;
export type M75CameraOperation = (typeof M75_CAMERA_OPERATIONS)[number];

export const M75_VISUAL_STYLES = [
  "SCIENTIFIC_MINIMALISM",
  "CINEMATIC_DOCUMENTARY",
  "TECHNICAL_VISUALIZATION",
  "MATHEMATICAL_CLARITY",
  "MOLECULAR_VISUALIZATION",
  "FUTURISTIC_EDUCATIONAL",
  "NATURALISTIC_SCIENTIFIC",
  "HIGH_CONTRAST_DARK",
  "CLEAN_BRIGHT",
  "EDITORIAL_MOTION_GRAPHICS",
] as const;
export type M75VisualStyle = (typeof M75_VISUAL_STYLES)[number];

export const M75_LIGHT_TYPES = [
  "KEY_LIGHT",
  "FILL_LIGHT",
  "RIM_LIGHT",
  "AMBIENT_LIGHT",
  "DIRECTIONAL_LIGHT",
  "POINT_LIGHT",
  "SPOT_LIGHT",
] as const;
export type M75LightType = (typeof M75_LIGHT_TYPES)[number];

export const M75_MATERIAL_TYPES = [
  "MATTE",
  "GLOSSY",
  "METALLIC",
  "TRANSPARENT",
  "TRANSLUCENT",
  "EMISSIVE",
  "WIREFRAME",
] as const;
export type M75MaterialType = (typeof M75_MATERIAL_TYPES)[number];

export const M75_MOTION_TYPES = [
  "TRANSLATION",
  "ROTATION",
  "SCALING",
  "MORPHING",
  "PATH_FOLLOWING",
  "EXPANSION",
  "CONTRACTION",
  "ASSEMBLY",
  "DISASSEMBLY",
  "PARTICLE_MOVEMENT",
  "WAVE_PROPAGATION",
  "GRAPH_EVOLUTION",
  "STATE_TRANSITION",
  "CAMERA_MOVEMENT",
] as const;
export type M75MotionType = (typeof M75_MOTION_TYPES)[number];

export const M75_EASING_TYPES = [
  "LINEAR",
  "EASE_IN",
  "EASE_OUT",
  "EASE_IN_OUT",
  "SPRING",
  "PHYSICS_DRIVEN",
] as const;
export type M75EasingType = (typeof M75_EASING_TYPES)[number];

export const M75_SHOT_GRAMMAR_BEATS = [
  "ESTABLISH_SUBJECT",
  "INTRODUCE_QUESTION",
  "REVEAL_SYSTEM",
  "HIGHLIGHT_COMPONENTS",
  "SHOW_RELATIONSHIPS",
  "ANIMATE_MECHANISM",
  "REVEAL_GOVERNING_PRINCIPLE",
  "SHOW_EXAMPLE",
  "COMPARE_ALTERNATIVES",
  "EXPLAIN_LIMITATIONS",
  "SUMMARIZE_INSIGHT",
] as const;
export type M75ShotGrammarBeat = (typeof M75_SHOT_GRAMMAR_BEATS)[number];

export const M75_ASSET_CATEGORIES = [
  "VECTOR_GRAPHICS",
  "RASTER_IMAGES",
  "SCIENTIFIC_DIAGRAMS",
  "3D_MODELS",
  "TEXTURES",
  "FONTS",
  "ICONS",
  "CHARTS",
  "GENERATED_ILLUSTRATIONS",
  "REFERENCE_FOOTAGE",
  "AUDIO_REACTIVE_ASSETS",
] as const;
export type M75AssetCategory = (typeof M75_ASSET_CATEGORIES)[number];

export const M75_QUALITY_DIMENSIONS = [
  "CONCEPTUAL_ACCURACY",
  "SCIENTIFIC_CORRECTNESS",
  "VISUAL_CLARITY",
  "HIERARCHY",
  "READABILITY",
  "COMPOSITION",
  "MOTION_QUALITY",
  "CAMERA_SUITABILITY",
  "LIGHTING_CONSISTENCY",
  "COLOR_CONSISTENCY",
  "NARRATION_SYNCHRONIZATION",
  "SUBTITLE_SAFETY",
  "CONTINUITY",
  "RENDERING_QUALITY",
  "ACCESSIBILITY",
] as const;
export type M75QualityDimension = (typeof M75_QUALITY_DIMENSIONS)[number];

export type M75MeasurementBasis = "MEASURED" | "ESTIMATED" | "UNKNOWN";
export type M75CapabilitySupport = "SUPPORTED" | "PARTIAL" | "UNSUPPORTED";
export type M75ScientificFidelityClass = "QUANTITATIVE_SIMULATION" | "CONCEPTUAL_ILLUSTRATION";

export interface M75DecisionRationale {
  decision: string;
  reason: string;
  supporting_concept: string;
  evidence_or_explanation_ref: string;
  capability_requirement: string;
  confidence_limitations: string;
  alternative_approach: string;
}

export interface M75RuntimeCapabilityReport {
  captured_at: string;
  platform: string;
  cpu_cores: { value: number; basis: M75MeasurementBasis };
  total_ram_mb: { value: number; basis: M75MeasurementBasis };
  free_ram_mb: { value: number; basis: M75MeasurementBasis };
  gpu_detected: { value: string | null; basis: M75MeasurementBasis };
  vram_total_mb: { value: number | null; basis: M75MeasurementBasis };
  ffmpeg_available: boolean;
  ffprobe_available: boolean;
  nvenc_available: boolean;
  true_3d_cpu_software_available: boolean;
  gpu_webgl_3d_available: boolean;
  svg_2d_available: boolean;
  truetype_font_path: string | null;
  active_render_backend: string;
  honest_3d_note: string;
}

export interface M75RepresentationDecision {
  decision_id: string;
  concept_id: string;
  concept_name: string;
  domain: DomainId;
  selected_representation: M75Representation;
  fidelity_class: M75ScientificFidelityClass;
  render_3d_classification: M75Render3DClassification;
  uses_3d: boolean;
  capability_support: M75CapabilitySupport;
  required_inputs: string[];
  expected_output: string;
  known_limitations: string[];
  alternative_representation: M75Representation;
  validation_requirements: string[];
  rationale: M75DecisionRationale;
}

export interface M75SceneObjectSpec {
  object_id: string;
  identity_key: string;
  label: string;
  role: "MAIN" | "SUPPORTING" | "ANNOTATION" | "LEGEND";
  parent_id: string | null;
  material_type: M75MaterialType;
  color_hex: string;
  semantic_meaning: string;
  bounds_norm: { x: number; y: number; w: number; h: number };
  scale_note?: string;
}

export interface M75CameraMoveSpec {
  scene_id: string;
  operation: M75CameraOperation;
  start_sec: number;
  end_sec: number;
  zoom_start: number;
  zoom_end: number;
  pan_x_px: number;
  pan_y_px: number;
  orbit_deg: number;
  educational_purpose: string;
  rationale: M75DecisionRationale;
}

export interface M75LightingRigSpec {
  style: M75VisualStyle;
  lights: Array<{
    light_id: string;
    type: M75LightType;
    color_hex: string;
    intensity: number;
    cast_shadow: boolean;
    purpose: string;
  }>;
  rationale: M75DecisionRationale;
}

export interface M75ColorDirectionSpec {
  style: M75VisualStyle;
  background_top: string;
  background_bottom: string;
  panel_fill: string;
  text_primary: string;
  text_secondary: string;
  wcag_contrast_ratio: number;
  legend_required: boolean;
  color_semantics: Array<{
    token: string;
    hex: string;
    meaning: string;
  }>;
  rationale: M75DecisionRationale;
}

export interface M75MotionEventSpec {
  motion_id: string;
  scene_id: string;
  target_object_id: string;
  motion_type: M75MotionType;
  start_state: Record<string, number | string>;
  end_state: Record<string, number | string>;
  start_sec: number;
  duration_sec: number;
  easing: M75EasingType;
  interpolation: "KEYFRAME_NUMERIC" | "SIMULATION_STEP" | "DISCRETE_STATE";
  dependencies: string[];
  causality: string;
  narration_segment_id: string;
  subtitle_segment_id: string;
  trigger_condition: string;
  expected_visual_state: string;
  validation_reference: string;
  decorative_only: boolean;
}

export interface M75SceneSpec {
  scene_id: string;
  index: number;
  grammar_beat: M75ShotGrammarBeat;
  composition_pattern: M75CompositionPattern;
  purpose: string;
  concept_id: string;
  concept_name: string;
  start_sec: number;
  end_sec: number;
  duration_sec: number;
  background: { top_hex: string; bottom_hex: string };
  main_objects: M75SceneObjectSpec[];
  supporting_objects: M75SceneObjectSpec[];
  spatial_relationships: string[];
  object_hierarchy: Array<{ child_id: string; parent_id: string | null }>;
  text_and_labels: Array<{
    label_id: string;
    text: string;
    zone: "HEADER" | "STAGE" | "EQUATION" | "DISCLAIMER";
    font_size_px: number;
    bounds_norm: { x: number; y: number; w: number; h: number };
  }>;
  visual_emphasis: string[];
  entry_state: string;
  exit_state: string;
  animation_sequence_ids: string[];
  camera: M75CameraMoveSpec;
  lighting_preset: M75VisualStyle;
  transition_in: { kind: "FADE" | "CUT" | "DISSOLVE" | "SLIDE"; duration_sec: number };
  transition_out: { kind: "FADE" | "CUT" | "DISSOLVE" | "SLIDE"; duration_sec: number };
  narration_alignment: {
    explanation_segment_id: string;
    narration_intent: string;
    subtitle_segment_id: string;
    timing_source: "ACTUAL_M43_TIMELINE" | "ESTIMATED_EXPLANATION_SEGMENT";
  };
  subtitle_safe_zone: { x: number; y: number; w: number; h: number };
  scientific_constraints: string[];
  render_3d_classification: M75Render3DClassification;
  continuity_preserved_ids: string[];
}

export interface M75AssetRequirement {
  asset_id: string;
  category: M75AssetCategory;
  source: string;
  license_status: "LOCAL_PROCEDURAL_OWNED" | "SYSTEM_FONT_LOCAL" | "UNVERIFIED_EXTERNAL_BLOCKED";
  provenance: string;
  file_hash_sha256: string | null;
  resolution: string;
  format: string;
  dimensions: { width: number; height: number } | null;
  validation_status: "VERIFIED" | "PENDING_RENDER" | "UNAVAILABLE";
  dependencies: string[];
  is_generated_illustration: boolean;
  presented_as_real_photo: false;
}

export interface M75ResourceDowngrade {
  rule_id: string;
  from_setting: string;
  to_setting: string;
  reason: string;
  scientific_fidelity_preserved: true;
  visual_impact: string;
}

export interface M75ResourceEstimates {
  measurement_basis: M75MeasurementBasis;
  cpu_cores_available: number;
  free_ram_mb: number;
  gpu_detected: string | null;
  gpu_used_for_render: false;
  target_resolution: { width: number; height: number };
  target_fps: number;
  motion_fps: number;
  render_scale: number;
  estimated_render_duration_sec: number;
  estimated_disk_mb: number;
  downgrades_applied: M75ResourceDowngrade[];
  m63_scheduler_budget: {
    max_concurrent_jobs: number;
    max_concurrent_renders: number;
    min_free_ram_mb: number;
  };
}

export interface M75QualityDimensionScore {
  dimension: M75QualityDimension;
  score_0_to_1: number;
  passed: boolean;
  is_hard_gate: boolean;
  evaluation_method: "DETERMINISTIC_GEOMETRY_CHECK" | "M73_SCIENTIFIC_VALIDATION" | "STRUCTURAL_RULE_CHECK";
  evidence: string;
  reason: string;
  blocking_issues: string[];
}

export interface M75VisualQualityReport {
  overall_status: "PASS" | "NEEDS_REFINEMENT" | "BLOCKED_VISUAL_GATE";
  scientific_visual_hard_gate_passed: boolean;
  weighted_score_0_to_1: number;
  detected_defects: Array<{
    code:
      | "TEXT_OVERLAP"
      | "OBJECT_OVERLAP"
      | "UNREADABLE_LABEL"
      | "INCONSISTENT_SCALE"
      | "INCORRECT_GEOMETRY"
      | "MISLEADING_MOTION"
      | "CAMERA_DISORIENTATION"
      | "EXCESSIVE_INFO_DENSITY"
      | "INCONSISTENT_OBJECT_IDENTITY"
      | "SUBTITLE_OVERLAP"
      | "UNSUPPORTED_RENDERER"
      | "SCIENTIFIC_CONTRADICTION";
    scene_id: string;
    severity: "BLOCKING" | "WARNING";
    message: string;
  }>;
  dimensions: M75QualityDimensionScore[];
  blocking_reasons: string[];
  evaluated_at: string;
}

export interface M75RefinementRecord {
  iteration: number;
  from_version: number;
  to_version: number;
  affected_scene_ids: string[];
  root_cause: string;
  repair_strategy: string;
  changes_summary: string[];
  before_score: number;
  after_score: number;
  scientific_revalidated: boolean;
  accepted: boolean;
  rejection_reason?: string;
}

export interface M75CreateVisualConfig {
  mode?: "AUTO" | "CUSTOM";
  visual_style?: M75VisualStyle;
  dimension_preference?: "AUTO" | "2D" | "3D";
  diagram_intensity?: "LOW" | "MEDIUM" | "HIGH";
  animation_intensity?: "LOW" | "MEDIUM" | "HIGH";
  scientific_detail?: "CONCEPTUAL" | "STANDARD" | "RIGOROUS";
  camera_movement?: "MINIMAL" | "BALANCED" | "DYNAMIC";
  visual_complexity?: "SIMPLE" | "BALANCED" | "RICH";
  cinematic_intensity?: "LOW" | "MEDIUM" | "HIGH";
  color_direction?: "AUTO" | "DARK_HIGH_CONTRAST" | "CLEAN_BRIGHT" | "DOMAIN_NATIVE";
  aspect_ratio?: M44AspectRatio;
  target_duration_sec?: number;
}

export interface VisualDirectionPlan {
  schema_version: typeof M75_SCHEMA_VERSION;
  visual_plan_id: string;
  topic_id: string;
  topic: string;
  explanation_id: string;
  domain: DomainId;
  concept_id: string;
  audience_level: M74AudienceLevel;
  visual_style: M75VisualStyle;
  visual_objectives: string[];
  visual_metaphors: Array<{
    metaphor: string;
    maps_to: string;
    limitation: string;
    analogy_id?: string;
  }>;
  scene_sequence: M75SceneSpec[];
  representation_decisions: M75RepresentationDecision[];
  camera_direction: {
    overall_strategy: string;
    moves: M75CameraMoveSpec[];
    rationale: M75DecisionRationale;
  };
  lighting_direction: M75LightingRigSpec;
  color_direction: M75ColorDirectionSpec;
  motion_direction: {
    pacing_profile: "MEASURED" | "BALANCED" | "DYNAMIC";
    events: M75MotionEventSpec[];
    rationale: M75DecisionRationale;
  };
  transition_direction: {
    default_transition: "FADE" | "CUT" | "DISSOLVE";
    continuity_rules: string[];
    rationale: M75DecisionRationale;
  };
  asset_requirements: M75AssetRequirement[];
  rendering_requirements: {
    aspect_ratio: M44AspectRatio;
    width: number;
    height: number;
    fps: number;
    codec: "libx264";
    pixel_format: "yuv420p";
    renderer_id: "m44_cpu_rgba_ffmpeg";
    primary_3d_classification: M75Render3DClassification;
    m44_scene_builder_id: string;
    runtime_capabilities: M75RuntimeCapabilityReport;
  };
  accessibility_requirements: {
    wcag_min_contrast: number;
    measured_contrast: number;
    min_font_size_px: number;
    color_not_sole_indicator: boolean;
    subtitle_safe_zone_reserved: boolean;
    motion_sickness_guard_max_zoom: number;
  };
  scientific_constraints: string[];
  validation_references: Array<{
    ref_type: "M73_CLAIM" | "M74_SEGMENT" | "M42_MODEL" | "M65_CLAIM";
    ref_id: string;
    summary: string;
    status: string;
  }>;
  resource_estimates: M75ResourceEstimates;
  quality_constraints: {
    scientific_hard_gate_required: true;
    max_labels_per_scene: number;
    max_simultaneous_objects: number;
    disallow_subtitle_overlap: true;
  };
  quality_report: M75VisualQualityReport;
  refinement_history: M75RefinementRecord[];
  m62_workflow: {
    workflow_id: string;
    dag_valid: boolean;
    node_ids: string[];
  };
  persistence: {
    m64_artifact_id: string;
    m64_sha256: string;
    m65_claim_ids: string[];
  };
  version: number;
  status: "READY_FOR_RENDER" | "BLOCKED_VISUAL_GATE" | "NEEDS_REVIEW";
  created_at: string;
}

export interface M75GenerateRequest {
  topic: string;
  explanation_id?: string;
  config?: M75CreateVisualConfig;
  actual_timeline_segments?: Array<{
    segment_id: string;
    start_sec: number;
    end_sec: number;
    subtitle_id?: string;
  }>;
  owner_id?: string;
  idempotency_key?: string;
  max_refinement_iterations?: number;
}
