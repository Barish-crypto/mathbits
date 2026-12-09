/**
 * M4.4 — Universal Cinematic Visual & Motion Engine
 * Typed Contracts for Scene Graph, 2D Motion, 3D Software Engine,
 * Scientific Motion Binding, Camera Language, Design Tokens, Assets,
 * Performance Metrics, and M4.1.1/M4.3 Quality Integration.
 */
import type { DomainId, DomainModel, DomainState } from "../domains/types.js";
import type { M43QualityCheck, M43QualityVerdict } from "../m43/types.js";

export type M44CapabilityStatus =
  | "IMPLEMENTED"
  | "PARTIAL"
  | "EXPERIMENTAL"
  | "UNSUPPORTED"
  | "NOT_VERIFIED";

export type M44AspectRatio = "vertical_9x16" | "landscape_16x9" | "square_1x1";

export type M44EasingName =
  | "linear"
  | "easeInQuad"
  | "easeOutQuad"
  | "easeInOutQuad"
  | "easeInCubic"
  | "easeOutCubic"
  | "easeInOutCubic"
  | "easeOutBack"
  | "springSmooth";

export interface M44Vec2 {
  x: number;
  y: number;
}

export interface M44Vec3 {
  x: number;
  y: number;
  z: number;
}

export interface M44Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface M44Transform2D {
  x: number;
  y: number;
  rotationDeg: number;
  scaleX: number;
  scaleY: number;
  anchorX?: number;
  anchorY?: number;
}

export interface M44Transform3D {
  position: M44Vec3;
  rotationRad: M44Vec3;
  scale: M44Vec3;
}

export interface M44MaterialSpec {
  id: string;
  fill?: string;
  stroke?: string;
  strokeWidth?: number;
  opacity?: number;
  glowColor?: string;
  glowRadius?: number;
  /** 3D lighting material properties */
  ambient?: number;
  diffuse?: number;
  specular?: number;
  shininess?: number;
  wireframe?: boolean;
  doubleSided?: boolean;
}

export interface M44LightSpec {
  id: string;
  kind: "ambient" | "directional" | "point";
  color: string;
  intensity: number;
  direction?: M44Vec3;
  position?: M44Vec3;
  castShadow?: boolean;
}

export interface M44Keyframe {
  tSec: number;
  value: number;
  easing?: M44EasingName;
}

export type M44AnimatableProperty =
  | "x"
  | "y"
  | "z"
  | "rotationDeg"
  | "rotX"
  | "rotY"
  | "rotZ"
  | "scaleX"
  | "scaleY"
  | "scale"
  | "opacity"
  | "drawProgress"
  | "highlight"
  | "pathProgress"
  | "cameraX"
  | "cameraY"
  | "cameraZoom"
  | "cameraYaw"
  | "cameraPitch"
  | "cameraDistance";

export interface M44AnimationTrack {
  id: string;
  targetId: string;
  property: M44AnimatableProperty;
  keyframes: M44Keyframe[];
}

export type M44Primitive2DKind =
  | "rect"
  | "rounded_rect"
  | "circle"
  | "ellipse"
  | "line"
  | "arrow"
  | "polyline"
  | "bezier"
  | "grid"
  | "axes"
  | "curve"
  | "area_fill"
  | "flowchart_node"
  | "label"
  | "equation"
  | "icon"
  | "particle_emitter"
  | "progress_bar"
  | "timeline_bar"
  | "bar_chart"
  | "panel";

export interface M44Primitive2D {
  kind: M44Primitive2DKind;
  w?: number;
  h?: number;
  radius?: number;
  rx?: number;
  ry?: number;
  cornerRadius?: number;
  x2?: number;
  y2?: number;
  points?: M44Vec2[];
  /** Cubic bezier control points: [p0, c1, c2, p3] */
  bezierPoints?: [M44Vec2, M44Vec2, M44Vec2, M44Vec2];
  dashed?: boolean;
  arrowHeadSize?: number;
  /** Grid/axes bounds in world math coordinates */
  gridBounds?: {
    xMin: number;
    xMax: number;
    yMin: number;
    yMax: number;
    stepX: number;
    stepY: number;
    originPx: M44Vec2;
    scaleX: number;
    scaleY: number;
  };
  /** Text/equation payload */
  text?: string;
  subText?: string;
  fontSize?: number;
  fontWeight?: "regular" | "medium" | "bold";
  align?: "left" | "center" | "right";
  /** For progress/timeline/bar_chart */
  progress?: number;
  bars?: Array<{ label: string; value: number; maxValue: number; color: string }>;
  /** For icon kind */
  iconName?: "atom" | "dna" | "rocket" | "graph" | "check" | "warning" | "spark";
  /** For particle_emitter */
  particleCount?: number;
  particleSeed?: number;
  particleSpread?: number;
  /** Baseline Y for area_fill */
  baselineY?: number;
  /** Optional path to follow when pathProgress track is bound */
  followPath?: M44Vec2[];
  /** Draw-on progress [0..1] */
  drawProgress?: number;
  /** Highlight intensity [0..1] */
  highlight?: number;
}

export interface M44SceneNode {
  id: string;
  name: string;
  parentId: string | null;
  kind: "group" | "primitive2d" | "viewport3d";
  layer: number;
  depth: number;
  visible: boolean;
  opacity: number;
  transform: M44Transform2D;
  materialId?: string;
  primitive?: M44Primitive2D;
  /** Optional scientific state key binding (e.g. "quadratic.point", "projectile.velocity") */
  scientificRef?: string;
  /** True if node is a primary focus element that must stay inside camera view */
  focusTarget?: boolean;
  /** True if node renders crisp TrueType text via FFmpeg overlay (in addition to SVG) */
  overlayText?: boolean;
  /** Optional time window [startSec, endSec] where node is active */
  activeWindow?: [number, number];
}

export type M44ShotType =
  | "establishing"
  | "wide"
  | "medium"
  | "close_up"
  | "detail"
  | "tracking";

export type M44CameraMove =
  | "static"
  | "pan"
  | "tilt"
  | "zoom_in"
  | "zoom_out"
  | "dolly"
  | "orbit"
  | "focus_shift";

export type M44StoryBeat =
  | "introduce_question"
  | "establish_context"
  | "reveal_mechanism"
  | "visualize_difficult_concept"
  | "show_transformation"
  | "explain_result"
  | "summarize_insight";

export interface M44Camera2D {
  x: number;
  y: number;
  zoom: number;
  rotationDeg: number;
  shotType: M44ShotType;
  move: M44CameraMove;
}

export type M44ProjectionMode = "perspective" | "orthographic";

export interface M44Camera3D {
  projection: M44ProjectionMode;
  position: M44Vec3;
  target: M44Vec3;
  up: M44Vec3;
  fovDeg: number;
  orthoScale?: number;
  near: number;
  far: number;
}

export type M44MeshKind =
  | "sphere"
  | "cube"
  | "cylinder"
  | "plane"
  | "vector_arrow"
  | "molecule"
  | "planet"
  | "mechanical_gear"
  | "dna_helix";

export interface M44Triangle3D {
  v0: M44Vec3;
  v1: M44Vec3;
  v2: M44Vec3;
  color?: string;
}

export interface M44Mesh3D {
  id: string;
  kind: M44MeshKind;
  triangles: M44Triangle3D[];
}

export interface M44Object3D {
  id: string;
  name: string;
  parentId: string | null;
  mesh: M44Mesh3D;
  transform: M44Transform3D;
  material: M44MaterialSpec;
  visible: boolean;
  castShadow?: boolean;
  scientificRef?: string;
}

export interface M44Scene3D {
  id: string;
  viewport: M44Rect;
  camera: M44Camera3D;
  lights: M44LightSpec[];
  objects: M44Object3D[];
  groundPlaneY?: number;
  enableShadows: boolean;
  fogColor?: string;
  fogDensity?: number;
}

export interface M44EffectSpec {
  id: string;
  kind: "vignette" | "subtle_grid_glow" | "focus_spotlight";
  intensity: number;
  color?: string;
}

export interface M44TransitionSpec {
  kind: "none" | "fade" | "slide_up" | "zoom_dissolve";
  durationSec: number;
}

export interface M44AudioRef {
  audioId: string;
  filePath?: string;
  startSec: number;
  durationSec: number;
  kind: "narration" | "music" | "sfx";
}

export interface M44ScientificBinding {
  domainId: DomainId;
  conceptId: string;
  modelTitle: string;
  assumptions: string[];
  simplificationDisclaimer: string;
  isConceptualIllustration: boolean;
  units: Record<string, string>;
  stateIds: string[];
}

export interface M44SceneSegment {
  segmentId: string;
  beat: M44StoryBeat;
  startSec: number;
  endSec: number;
  shotType: M44ShotType;
  cameraMove: M44CameraMove;
  title: string;
  subtitle: string;
  equationLines?: string[];
  highlightEquationLine?: number;
  transitionIn: M44TransitionSpec;
  transitionOut: M44TransitionSpec;
}

export interface M44SceneGraph {
  version: "m4.4";
  sceneId: string;
  seed: number;
  durationSec: number;
  fps: number;
  width: number;
  height: number;
  aspectRatio: M44AspectRatio;
  coordinateSystem: "screen_top_left_y_down";
  backgroundTop: string;
  backgroundBottom: string;
  camera2D: M44Camera2D;
  materials: Record<string, M44MaterialSpec>;
  lights: M44LightSpec[];
  nodes: M44SceneNode[];
  tracks: M44AnimationTrack[];
  effects: M44EffectSpec[];
  segments: M44SceneSegment[];
  audioRefs: M44AudioRef[];
  scientificBinding: M44ScientificBinding;
  /** Optional deterministic 3D scene generator callback tag + initial spec */
  scene3D?: M44Scene3D;
}

export interface M44EvaluatedNode {
  node: M44SceneNode;
  worldX: number;
  worldY: number;
  worldRotationDeg: number;
  worldScaleX: number;
  worldScaleY: number;
  effectiveOpacity: number;
  effectiveVisible: boolean;
  drawProgress: number;
  highlight: number;
  pathProgress: number;
  material?: M44MaterialSpec;
}

export interface M44EvaluatedScene {
  sceneId: string;
  tSec: number;
  width: number;
  height: number;
  backgroundTop: string;
  backgroundBottom: string;
  camera2D: M44Camera2D;
  nodes: M44EvaluatedNode[];
  activeSegment: M44SceneSegment | null;
  transitionAlpha: number;
  scene3D?: M44Scene3D;
  scientificValues: Record<string, number | string>;
}

export interface M44ValidationIssue {
  severity: "error" | "warning" | "info";
  code: string;
  message: string;
  nodeId?: string;
}

export interface M44ValidationResult {
  ok: boolean;
  issues: M44ValidationIssue[];
}

export interface M44SafeZones {
  width: number;
  height: number;
  marginX: number;
  headerZone: M44Rect;
  visualStage: M44Rect;
  equationZone: M44Rect;
  disclaimerZone: M44Rect;
  subtitleZone: M44Rect;
}

export interface M44DomainTheme {
  domainId: DomainId;
  name: string;
  bgTop: string;
  bgBottom: string;
  panelFill: string;
  panelBorder: string;
  gridColor: string;
  axisColor: string;
  primaryAccent: string;
  secondaryAccent: string;
  tertiaryAccent: string;
  warningAccent: string;
  textPrimary: string;
  textSecondary: string;
  textMuted: string;
}

export type M44AssetKind =
  | "svg"
  | "png"
  | "image_sequence"
  | "mesh_3d"
  | "texture"
  | "font"
  | "audio"
  | "scene_clip"
  | "scene_graph"
  | "final_mp4";

export interface M44AssetRecord {
  assetId: string;
  kind: M44AssetKind;
  version: number;
  filePath: string;
  sha256: string;
  sizeBytes: number;
  dependencies: string[];
  createdAt: string;
  license: "generated_local" | "system_font" | "local_royalty_free" | "unknown";
  metadata: Record<string, unknown>;
}

export interface M44HardwareCapabilities {
  platform: string;
  cpuModel: string;
  cpuCores: number;
  totalMemoryMb: number;
  freeMemoryMb: number;
  ffmpegPath: string;
  gpuDetected: string | null;
  nvencAvailable: boolean;
  selectedBackend: "cpu_software_2d_3d_rgba_ffmpeg";
}

export interface M44RenderMetrics {
  backend: "cpu_software_2d_3d_rgba_ffmpeg";
  width: number;
  height: number;
  renderScale: number;
  fps: number;
  durationSec: number;
  framesTotal: number;
  framesRendered: number;
  framesFromCache: number;
  droppedFrames: number;
  renderDurationMs: number;
  renderFps: number;
  peakMemoryMb: number;
  cpuCores: number;
  gpuAvailable: boolean;
  gpuUsed: boolean;
  outputBitrateKbps: number | null;
  cancelled: boolean;
}

export interface M44VisualQcReport {
  version: "m4.4";
  sceneId: string;
  checks: M43QualityCheck[];
  automatedVerdict: M43QualityVerdict;
  overallVerdict: M43QualityVerdict;
  warnings: string[];
  failures: string[];
  notVerifiedItems: string[];
  generatedAt: string;
}

/** Dynamic per-frame scientific evaluator attached to M4.4 domain scenes */
export interface M44DynamicSceneSpec {
  scene: M44SceneGraph;
  model: DomainModel;
  states: DomainState[];
  /** Optional continuous evaluator that mutates/returns exact scientific values & 3D scene at tSec */
  evaluateDynamicAt: (
    tSec: number,
    baseEvaluated: M44EvaluatedScene
  ) => M44EvaluatedScene;
}
