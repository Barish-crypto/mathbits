/**
 * M30.1 Cinematic Direction — shared contracts.
 *
 * Every module under src/direction/ imports types from here only. Module
 * function signatures are fixed below so independent workstreams compose
 * without importing each other's internals.
 *
 * Honesty rule: MotionClass / ProductionMode labels must describe what the
 * renderer actually does. A zoompan/crop on a still is "2d_transform" or
 * "ken_burns", never "true_3d".
 */

// ───────────────────────── Shot vocabulary ─────────────────────────

export type ShotType =
  | "extreme_wide"
  | "wide"
  | "medium"
  | "medium_close_up"
  | "close_up"
  | "extreme_close_up"
  | "over_the_shoulder"
  | "point_of_view"
  | "establishing"
  | "tracking"
  | "aerial"
  | "macro";

export type NarrativePurpose =
  | "hook"
  | "context"
  | "problem"
  | "explanation"
  | "example"
  | "evidence"
  | "emphasis"
  | "transition"
  | "payoff"
  | "cta";

export type CameraMovement =
  | "static"
  | "push_in"
  | "pull_out"
  | "pan_left"
  | "pan_right"
  | "tilt_up"
  | "tilt_down"
  | "dolly_in"
  | "dolly_out"
  | "truck_left"
  | "truck_right"
  | "orbit_left"
  | "orbit_right"
  | "crane_up"
  | "crane_down"
  | "tracking"
  | "handheld_drift";

/** What the pixels really are. Renderer + QA must never upgrade this label. */
export type MotionClass = "true_3d" | "2_5d_parallax" | "2d_transform" | "ken_burns" | "static";

export type ProductionMode =
  | "2d_composition"
  | "2_5d_layered"
  | "procedural_3d"
  | "stock_composite"
  | "hybrid";

export type TransitionKind =
  | "hard_cut"
  | "match_cut"
  | "crossfade"
  | "dissolve"
  | "whip_left"
  | "whip_right"
  | "fade_black"
  | "zoom_through";

export type Easing = "linear" | "ease_in" | "ease_out" | "ease_in_out" | "smoothstep";

// ───────────────────────── Camera ─────────────────────────

/**
 * Normalised camera keyframe on the source image plane.
 * cx, cy ∈ [0,1] = framing centre on the source; zoom ≥ 1 (1 = fit cover).
 * rotationDeg = roll. focalLengthMm maps to zoom via 35mm-equivalent FOV.
 * For true_3d shots, position/lookAt (world units) are used instead.
 */
export interface CameraKeyframe {
  t: number; // 0..1 shot-local progress
  cx: number;
  cy: number;
  zoom: number;
  rotationDeg?: number;
  focalLengthMm?: number;
  position?: { x: number; y: number; z: number };
  lookAt?: { x: number; y: number; z: number };
  easing?: Easing; // easing INTO this keyframe
}

export interface CameraPath {
  movement: CameraMovement;
  keyframes: CameraKeyframe[]; // ≥2, t ascending, first t=0, last t=1
  motionClass: MotionClass;
  /** Foreground layer moves this much more than background (2.5D only). */
  parallaxStrength?: number;
}

/** Output of compiling a CameraPath for FFmpeg on a still image. */
export interface CompiledCamera {
  /** Filter chain that consumes a pre-scaled working canvas and outputs outW×outH frames. */
  filter: string;
  /** Exact canvas-prep chain the camera expects before `filter` (virtualCamera.prepareCanvasFilter). */
  prepareFilter?: string;
  /** Working canvas the filter expects as input (e.g. 2× output). */
  workW: number;
  workH: number;
  motionClass: MotionClass;
  description: string;
}

// ───────────────────────── Style / lighting ─────────────────────────

export type LightingProfileId =
  | "natural_daylight"
  | "golden_hour"
  | "blue_hour"
  | "studio"
  | "soft_cinematic"
  | "high_contrast"
  | "low_key"
  | "dramatic_backlight"
  | "rim_light"
  | "atmospheric"
  | "product"
  | "documentary";

export interface StyleProfile {
  id: LightingProfileId;
  label: string;
  exposure: number; // eq brightness, -0.2..0.2
  contrast: number; // eq contrast, 0.7..1.5
  saturation: number; // eq saturation, 0..2
  colorTemperatureK: number; // 2500..10000 (6500 neutral)
  highlights: number; // -1..1 curves bias
  shadows: number; // -1..1 curves bias
  vignette: number; // 0..1
  grain: number; // 0..1
  /** Short palette words for retrieval prompts. */
  palette: string[];
  atmosphere?: string;
}

// ───────────────────────── Narration ─────────────────────────

export interface NarrationSegment {
  segmentId: string; // "seg-1"
  index: number;
  text: string;
  startSec: number;
  endSec: number;
  /** True when timings come from TTS phrase/word boundaries; false = estimated from word counts. */
  timingFromTts: boolean;
  purpose: NarrativePurpose;
  /** Visual concepts resolved for this segment (see VisualConcept). */
  concepts: VisualConcept[];
}

/**
 * A visualisable meaning extracted from narration. Built from a deterministic
 * Vietnamese/English lexicon with sense rules (e.g. "chia lương" → salary split,
 * NOT chia seeds). No ML model is claimed.
 */
export interface VisualConcept {
  key: string; // stable id e.g. "takeaway_coffee"
  subject: string; // EN, stock-searchable
  action?: string;
  environment?: string;
  /** Words that, if present in asset metadata, indicate the wrong sense/subject. */
  negativeTerms: string[];
  /** Stock search phrases, most specific first. */
  queries: string[];
  literal: boolean; // false = symbolic/metaphor fallback
  confidence: number; // 0..1 lexicon match confidence
  source: "lexicon" | "topic" | "symbolic_fallback";
}

// ───────────────────────── Shot spec ─────────────────────────

export interface ShotAssetRef {
  assetId: string; // provider:photoId or file hash
  localPath: string;
  provider: string;
  kind: "photo" | "video" | "ai_image" | "svg" | "procedural" | "solid_fallback";
  /** Asset metadata used for alignment (Pexels alt, Pixabay tags, query). */
  metadataText: string;
  query?: string;
  dHash?: string; // 64-bit hex perceptual hash
  width?: number;
  height?: number;
  attribution?: Record<string, unknown>;
}

export interface ShotSpec {
  shotId: string; // "shot-1"
  sceneId: string; // "scene-1"
  segmentId: string;
  index: number;
  narrativePurpose: NarrativePurpose;
  subject: string;
  subjectAction?: string;
  environment?: string;
  foreground?: string;
  background?: string;
  composition: "centered" | "rule_of_thirds_left" | "rule_of_thirds_right" | "symmetrical" | "negative_space_top" | "inset_card" | "split";
  shotType: ShotType;
  cameraPosition?: { x: number; y: number; z: number };
  cameraRotation?: { pitch: number; yaw: number; roll: number };
  cameraMovement: CameraMovement;
  camera?: CameraPath;
  focalLengthMm: number;
  depthOfField: "deep" | "medium" | "shallow";
  lighting: LightingProfileId;
  colorPalette: string[];
  atmosphere?: string;
  durationSec: number;
  startSec: number;
  transitionIn: TransitionKind;
  transitionOut: TransitionKind;
  narrationSegment: string;
  subtitleSegment?: string;
  visualConcept?: VisualConcept;
  visualAssets: ShotAssetRef[];
  /** shotIds this shot deliberately echoes (callbacks / continuity reuse). */
  continuityReferences: string[];
  productionMode: ProductionMode;
  renderingInstructions?: string[];
  alignment?: AlignmentResult;
}

export interface ShotValidationIssue {
  shotId: string;
  field: keyof ShotSpec | string;
  severity: "error" | "warning";
  message: string;
}

// ───────────────────────── Alignment ─────────────────────────

export interface AlignmentResult {
  score: number; // 0..1
  /** "lexical_metadata" = token overlap between concept and asset alt/tags. No vision model. */
  method: "lexical_metadata" | "query_only" | "procedural_by_construction" | "none";
  matchedTerms: string[];
  contradictions: string[]; // negative terms found in metadata
  confidence: "high" | "medium" | "low" | "uncertain";
  note?: string;
}

/** A3 implements; A4 receives it by injection. */
export type RelevanceScorer = (concept: VisualConcept, asset: Pick<ShotAssetRef, "metadataText" | "query" | "provider" | "kind">) => AlignmentResult;

// ───────────────────────── Directed sequence ─────────────────────────

export interface CreativeBrief {
  topic: string;
  language: string;
  brandId?: string;
  nicheId?: string;
  styleHint?: string;
  durationSec: number;
  spokenText: string;
  phrases?: Array<{ text: string; startSec: number; endSec: number }>;
  words?: Array<{ text?: string; word?: string; startSec: number; endSec: number }>;
  /** Optional StoryboardAgent output (shotType / visualPrompt per scene). */
  storyboard?: Array<{ sceneNumber: number; shotType?: string; visualPrompt?: string; text?: string }>;
}

export interface DirectorNote {
  shotId?: string;
  kind:
    | "weak_alignment"
    | "repeated_asset"
    | "repeated_composition"
    | "repeated_camera"
    | "monotone_rhythm"
    | "flat_hook"
    | "weak_payoff"
    | "style_drift"
    | "too_long_hold"
    | "approved";
  message: string;
  action?: "replace_asset" | "change_camera" | "change_shot_type" | "split_shot" | "merge_shot" | "change_transition" | "none";
}

export interface DirectedSequence {
  version: "m30.1";
  jobId?: string;
  brief: Pick<CreativeBrief, "topic" | "language" | "brandId" | "nicheId" | "durationSec">;
  approach: string; // one-line visual storytelling approach
  style: StyleProfile;
  segments: NarrationSegment[];
  shots: ShotSpec[];
  totalSec: number;
  notes: DirectorNote[];
  approved: boolean;
  revisions: number;
  createdAt: string;
}

// ───────────────────────── Editing ─────────────────────────

export interface EditDecision {
  shotId: string;
  startSec: number;
  durationSec: number;
  transitionIn: TransitionKind;
  transitionSec: number; // 0 for hard cuts
  /** Reason for the transition choice (logged as evidence). */
  reason: string;
}

// ───────────────────────── Diversity ─────────────────────────

export interface DiversityReport {
  uniqueAssets: number;
  totalShots: number;
  repeatedAssetRate: number; // 0..1, excludes declared continuityReferences
  intentionalReuse: number;
  repeatedCompositions: number;
  repeatedCameraMoves: number;
  shotTypeVariety: number; // distinct shotTypes / shots
  nearDuplicatePairs: Array<{ a: string; b: string; hamming: number; intentional: boolean }>;
}

// ───────────────────────── QA ─────────────────────────

export interface QaEvidence {
  metric: string;
  value: number | string;
  threshold?: number | string;
  timeSec?: number;
  detail?: string;
}

export interface QaFinding {
  id: string; // stable e.g. "freeze:shot-3"
  category: "technical" | "visual" | "narrative" | "cinematic";
  severity: "fail" | "warn" | "info";
  shotId?: string;
  component?: "script" | "storyboard" | "asset" | "camera" | "composition" | "lighting" | "editing" | "rendering";
  message: string;
  evidence: QaEvidence[];
}

export interface CinematicQaReport {
  videoPath: string;
  analyzedAt: string;
  /** Tools that actually ran, e.g. ["ffprobe","blackdetect","freezedetect","scdet","signalstats","dhash"]. */
  methods: string[];
  /** Explicit list of what could NOT be evaluated (e.g. "semantic image recognition: no local vision model"). */
  limitations: string[];
  technical: {
    width: number;
    height: number;
    fps: number;
    durationSec: number;
    videoCodec: string;
    audioCodec: string;
    hasAudio: boolean;
  };
  metrics: {
    blackSegments: number;
    frozenSegments: number;
    frozenSec: number;
    detectedCuts: number;
    plannedShots: number;
    distinctShotVisuals: number; // via dHash on sampled frames
    meanMotion: number; // signalstats YDIF mean over the video
    motionPerShot: Array<{ shotId: string; ydif: number }>;
    colorConsistency: number; // 0..1, 1 = consistent mean luma/sat across shots
    shotDurationCv: number; // coefficient of variation of shot durations
    alignmentMean: number; // mean planned AlignmentResult.score (method noted)
    motionClassCounts: Record<MotionClass, number>;
  };
  findings: QaFinding[];
  passed: boolean;
}

export interface RevisionRequest {
  /** "*" = global re-render (technical failure not attributable to one shot). */
  shotId: string;
  component: NonNullable<QaFinding["component"]>;
  reason: string;
  findingIds: string[];
  action: "replace_asset" | "change_camera" | "regrade" | "rerender" | "retime" | "change_transition";
}

export interface RevisionRecord {
  attempt: number;
  requests: RevisionRequest[];
  previousVideoPath: string;
  newVideoPath?: string;
  shotsRerendered: string[];
  qaBefore: { passed: boolean; fails: number; warns: number };
  qaAfter?: { passed: boolean; fails: number; warns: number };
}

export const MAX_REVISION_ATTEMPTS = 2;

// ───────────────────────── Module signatures (contracts) ─────────────────────────
// Each module MUST export a function with exactly these names/signatures.

/** direction/shotSpec.ts (A2) */
export type ValidateShotSpecs = (shots: ShotSpec[], opts?: { totalSec?: number }) => ShotValidationIssue[];
export type ShotTypeForPurpose = (purpose: NarrativePurpose, ctx: { index: number; total: number; previous?: ShotType; literal: boolean }) => ShotType;
export type FocalLengthForShot = (shotType: ShotType) => number;

/** direction/narrationSegments.ts (A3) */
export type SegmentNarration = (input: {
  spokenText: string;
  /** Video topic; concept fallback for segments with no lexicon hit (defaults to spokenText). */
  topic?: string;
  brandId?: string;
  nicheId?: string;
  totalSec: number;
  language: string;
  phrases?: CreativeBrief["phrases"];
  words?: CreativeBrief["words"];
  maxSegments?: number;
  minSegmentSec?: number;
}) => NarrationSegment[];

/** direction/visualConcepts.ts (A3) */
export type ConceptsForText = (
  text: string,
  ctx: {
    topic: string;
    language: string;
    purpose: NarrativePurpose;
    brandId?: string;
    nicheId?: string;
  }
) => VisualConcept[];

/** direction/visualAlignment.ts (A3) */
export type ScoreAssetRelevance = RelevanceScorer;

/** direction/visualDiversity.ts (A4) */
export type ComputeImageDHash = (imagePath: string) => Promise<string | null>;
export type HammingHex = (a: string, b: string) => number;
export type BuildDiversityReport = (shots: ShotSpec[]) => DiversityReport;

/** direction/virtualCamera.ts (A5) */
export type CameraPathForShot = (shot: Pick<ShotSpec, "shotType" | "cameraMovement" | "composition" | "durationSec" | "narrativePurpose" | "productionMode" | "focalLengthMm">) => CameraPath;
export type EvaluateCamera = (path: CameraPath, t: number) => CameraKeyframe;
export type CompileCameraFor2D = (path: CameraPath, opts: { durationSec: number; fps: number; outW: number; outH: number }) => CompiledCamera;

/** direction/styleProfiles.ts (A7) */
export type GetStyleProfile = (id: LightingProfileId) => StyleProfile;
export type PickStyleForBrief = (brief: Pick<CreativeBrief, "topic" | "styleHint" | "brandId" | "nicheId">) => StyleProfile;
export type GradeFilter = (profile: StyleProfile, opts?: { intensity?: number }) => string;

/** direction/editingEngine.ts (A8) */
export type PlanEdit = (
  shots: Array<
    Pick<ShotSpec, "shotId" | "narrativePurpose" | "shotType" | "cameraMovement" | "durationSec" | "startSec" | "continuityReferences"> &
      Partial<Pick<ShotSpec, "segmentId" | "environment" | "subject">>
  >,
  opts: { totalSec: number; fps: number }
) => EditDecision[];
export type XfadeNameFor = (kind: TransitionKind) => string | null; // null = hard cut (no xfade)

/** direction/sceneComposer.ts (A6) */
export interface CompositionGraphInput {
  mode: ProductionMode;
  composition: ShotSpec["composition"];
  camera: CompiledCamera;
  /** Optional slower/opposite camera for the background layer (2.5D). */
  backgroundCamera?: CompiledCamera;
  outW: number;
  outH: number;
  fps: number;
  durationSec: number;
  atmosphere?: string;
  depthOfField: ShotSpec["depthOfField"];
  /** hybrid: second input (e.g. "[1:v]" procedural plate) used as the background layer. */
  backgroundInputLabel?: string;
}
/** Returns a -filter_complex body reading [0:v] (the still/video) and producing [vcomp]. */
export type BuildCompositionGraph = (input: CompositionGraphInput) => { filterComplex: string; outputLabel: "[vcomp]"; motionClass: MotionClass; layers: number };
export type ChooseProductionMode = (shot: Pick<ShotSpec, "narrativePurpose" | "shotType" | "visualAssets" | "visualConcept"> & Partial<Pick<ShotSpec, "alignment">>, resources: { hasStock: boolean; proceduralAvailable: boolean }) => ProductionMode;

/** direction/cinematicQa.ts (A11) */
export type AnalyzeFinalMp4 = (videoPath: string, sequence: DirectedSequence, opts?: { workDir?: string; targetDurationSec?: number }) => Promise<CinematicQaReport>;
/** direction/revisionPlanner.ts (A11) */
export type PlanTargetedRevisions = (report: CinematicQaReport, sequence: DirectedSequence, attempt: number) => RevisionRequest[];
