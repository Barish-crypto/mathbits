/**
 * M8.9 — Universal Experience Exporter: Canonical Types & Schemas
 */

export const M89_SCHEMA_VERSION = "m8.9.v1" as const;
export const M89_PACKAGE_SCHEMA_VERSION = "m8.9.package.v1" as const;

export type M89ExportFormatId =
  | "interactive_web"
  | "standalone_offline"
  | "video_mp4"
  | "presentation_pptx"
  | "document_html"
  | "document_pdf"
  | "structured_package"
  | "source_asset_package";

export type M89SupportLevel = "NATIVE" | "LOSSY_STATIC" | "LOSSY_RENDERED" | "PARTIAL" | "UNSUPPORTED";

export type M89ExportJobStatus =
  | "QUEUED"
  | "PREPARING"
  | "RENDERING"
  | "PACKAGING"
  | "VALIDATING"
  | "COMPLETED"
  | "FAILED"
  | "CANCELLED";

export type M89VideoAspectRatio = "9:16" | "16:9" | "1:1";
export type M89AudioMode = "music_only" | "voice_and_music" | "voice_only";
export type M89VideoLocaleOption = "vi" | "en";
export type { M89TextOverlayCue, M89TextOverlayRole } from "./textOverlay.js";
import type { M89TextOverlayCue } from "./textOverlay.js";

/** Đường mắt một scene — type dùng chung M8.11 DesignPlan <-> M8.9 render. */
export type EyeFocalZone =
  | "upper_left" | "upper_right" | "center_left" | "center"
  | "center_right" | "lower_left" | "lower_right";
export type EyeMotionKind =
  | "sweep" | "narrow" | "split_merge" | "flow" | "orbit" | "converge" | "scan";
export interface SceneEyePath {
  focalZone: EyeFocalZone;
  focalPoint: { x: number; y: number };
  motionKind: EyeMotionKind;
  motionDirection: "left_to_right" | "right_to_left" | "top_to_bottom" | "bottom_to_top" | "inward" | "arc";
  captionAnchor: "lower_left" | "lower_center" | "lower_right";
  rationale: string;
}

/** Primitive mechanism renderer vẽ thật (M8.11 vòng 2 gồm buoyancy/lattice/layers). */
export type M89MechanismPrimitive =
  | "two_state_comparison"
  | "process_flow"
  | "transformation"
  | "ratio_board"
  | "structure_diagram"
  | "timeline_board"
  | "algorithm_board"
  | "text_board_fallback"
  | "buoyancy_density"
  | "molecular_lattice"
  | "stratified_layers"
  | "exponent_scale"
  | "orbit_mechanism"
  | "vacuum_fall"
  | "goldfish_memory"
  | "ice_floats";

export const M89_KNOWN_MECHANISM_PRIMITIVES: ReadonlySet<string> = new Set<M89MechanismPrimitive>([
  "two_state_comparison", "process_flow", "transformation", "ratio_board",
  "structure_diagram", "timeline_board", "algorithm_board", "text_board_fallback",
  "buoyancy_density", "molecular_lattice", "stratified_layers", "exponent_scale",
  "orbit_mechanism", "vacuum_fall", "goldfish_memory", "ice_floats",
]);

/**
 * Scene graph (contract "scene-graph.v1"): đồ thị phần tử cơ chế renderer
 * vẽ trực tiếp (node = vật thể/khái niệm, edge = quan hệ). Graph đi kèm
 * mechanism qua binding/bridge nguyên vẹn; primitive lạ mà graph hợp lệ
 * thì graph vẫn vẽ được (primitive hạ text_board_fallback), graph hỏng
 * (rỗng / mọi node kind lạ) thì bỏ graph + warning, không vẽ bừa.
 */
export type M89SceneGraphNodeKind =
  | "container"
  | "liquid"
  | "solid_block"
  | "particle_field"
  | "node_link"
  | "layer_stack"
  | "bar_compare"
  | "number_line"
  | "grid_cells"
  | "arrow_flow"
  | "thermometer"
  | "balance"
  | "wave"
  | "orbit"
  | "timeline_steps"
  | "tree_nodes"
  | "concept_node";

export const M89_SCENE_GRAPH_NODE_KINDS: ReadonlySet<string> =
  new Set<M89SceneGraphNodeKind>([
    "container", "liquid", "solid_block", "particle_field", "node_link",
    "layer_stack", "bar_compare", "number_line", "grid_cells", "arrow_flow",
    "thermometer", "balance", "wave", "orbit", "timeline_steps",
    "tree_nodes", "concept_node",
  ]);

export interface M89SceneGraphNode {
  id: string;
  /** Kind thuộc registry renderer; lạ = node không vẽ được. */
  kind: M89SceneGraphNodeKind | (string & {});
  /** Nhãn hiện trên hình; phải neo mechanism.elements của scene. */
  label: string;
  role?: string;
  /** Trạng thái chuẩn hoá lái hình (nhiệt độ, mực 0..1, tỉ lệ 0..1, tone). */
  state?: {
    temperature?: number;
    level?: number;
    ratio?: number;
    value?: number;
    tone?: "hot" | "cold" | "neutral" | "accent" | "positive" | "negative" | (string & {});
  };
  /** Dãy số kèm node (vd cột so sánh, mốc trục số). */
  values?: number[];
}

export type M89SceneGraphEdgeRelation =
  | "inside"
  | "above"
  | "below"
  | "beside"
  | "flows_to"
  | "connects"
  | "contrasts"
  | "causes";

export interface M89SceneGraphEdge {
  from: string;
  to: string;
  relation: M89SceneGraphEdgeRelation | (string & {});
  label?: string;
}

export interface M89SceneGraph {
  version: "scene-graph.v1" | (string & {});
  seed: number;
  nodes: M89SceneGraphNode[];
  edges: M89SceneGraphEdge[];
}

export interface M89SceneGraphAssessment {
  /** absent = không khai graph (plan cũ); empty = khai mà không có node;
   *  undrawable = có node nhưng mọi kind đều lạ; partial = một phần node
   *  kind lạ (phần còn lại vẫn vẽ được); valid = vẽ được toàn bộ. */
  status: "absent" | "empty" | "undrawable" | "partial" | "valid";
  nodeCount: number;
  drawableNodeCount: number;
  /** Kind lạ gặp trong graph (dedupe, giữ thứ tự). */
  unknownKinds: string[];
}

/** Đọc graph phòng thủ qua unknown: plan/binding có thể đến từ JSON cũ. */
export function assessM89SceneGraph(graph: unknown): M89SceneGraphAssessment {
  if (graph == null) {
    return { status: "absent", nodeCount: 0, drawableNodeCount: 0, unknownKinds: [] };
  }
  const nodes =
    typeof graph === "object" && !Array.isArray(graph) &&
    Array.isArray((graph as { nodes?: unknown }).nodes)
      ? ((graph as { nodes: unknown[] }).nodes)
      : [];
  if (nodes.length === 0) {
    return { status: "empty", nodeCount: 0, drawableNodeCount: 0, unknownKinds: [] };
  }
  const unknownKinds: string[] = [];
  let drawableNodeCount = 0;
  for (const node of nodes) {
    const kind =
      node && typeof node === "object"
        ? String((node as { kind?: unknown }).kind ?? "")
        : "";
    if (M89_SCENE_GRAPH_NODE_KINDS.has(kind)) drawableNodeCount += 1;
    else if (!unknownKinds.includes(kind || "(thiếu kind)")) {
      unknownKinds.push(kind || "(thiếu kind)");
    }
  }
  const status =
    drawableNodeCount === 0 ? "undrawable"
    : unknownKinds.length > 0 ? "partial"
    : "valid";
  return { status, nodeCount: nodes.length, drawableNodeCount, unknownKinds };
}

/** Graph còn vẽ được (valid/partial) thì clone sâu nguyên vẹn, hỏng thì undefined. */
export function cloneDrawableM89SceneGraph(
  graph: unknown
): M89SceneGraph | undefined {
  const { status } = assessM89SceneGraph(graph);
  if (status !== "valid" && status !== "partial") return undefined;
  try {
    return JSON.parse(JSON.stringify(graph)) as M89SceneGraph;
  } catch {
    return undefined;
  }
}

export interface M89SceneMechanism {
  /** Tên primitive; lạ sẽ được binding/bridge hạ về text_board_fallback + warning. */
  primitive: M89MechanismPrimitive | (string & {});
  elements: string[];
  process: string;
  /** Scene graph vẽ trực tiếp cơ chế của scene (tùy chọn, plan cũ không có). */
  graph?: M89SceneGraph;
}

/** Vùng tỉ lệ 0..1 (contract M8.11: {x,y,w,h}; width/height cũng được nhận). */
export interface M89AssetRegion {
  x: number;
  y: number;
  w?: number;
  h?: number;
  width?: number;
  height?: number;
  /** Nhãn phần tử neo tại vùng này (dạng list của anchorRegions). */
  label?: string;
  element?: string;
}

/**
 * Ảnh minh họa nền một scene (DesignPlan scene.visual.asset). Renderer chỉ
 * đọc file local tại `path` (không tải mạng): url không có path local,
 * file thiếu/hỏng đều fallback procedural + warning ASSET_* vào layout QA.
 * source ngoài licensed_stock/generated không được composite.
 */
export interface M89SceneVisualAsset {
  source: "licensed_stock" | "generated" | (string & {});
  path?: string | null;
  url?: string | null;
  license?: string | null;
  attribution?: string | null;
  sourceUrl?: string | null;
  provider?: string | null;
  model?: string | null;
  licenseUrl?: string | null;
  title?: string | null;
  creator?: string | null;
  reason?: string | null;
  imageStats?: { meanLuma?: number; lumaVariance?: number } | null;
  /** Phần tử cơ chế hiện trong ảnh, neo nhãn theo anchorRegions. */
  mechanismElements?: string[];
  /** Vùng chủ thể chính 0..1: cover-crop căn tâm vùng này. */
  focalRegion?: M89AssetRegion | null;
  /** Vùng từng phần tử mechanism (khóa = tên element) theo khung 9:16. */
  anchorRegions?: Record<string, M89AssetRegion> | M89AssetRegion[] | null;
}

/**
 * Anchor badge DesignPlan (vòng 3): badge cố định góc trên-phải, text
 * thật chỉ hiện từ startSec (mốc payoff khi text chứa stat payoff);
 * trước mốc đó renderer chỉ hiện placeholderText ("?") hoặc ẩn.
 */
export interface M89AnchorBadge {
  text: string;
  claimId?: string;
  zone?: string;
  /** Giây bắt đầu hiện text thật trên timeline render. */
  startSec?: number;
  /** Chữ hiện trước startSec (mặc định "?"; rỗng = ẩn). */
  placeholderText?: string;
}

export interface M89ExportOptions {
  aspectRatio?: M89VideoAspectRatio;
  width?: number;
  height?: number;
  fps?: number;
  bitrateKbps?: number;
  includeSubtitles?: boolean;
  includeAudio?: boolean;
  /** Audio policy for rendered video (defaults to "music_only": real background music, no voice/TTS). */
  audioMode?: M89AudioMode;
  /** On-screen text & subtitle locale for rendered video (defaults to "vi" — Vietnamese). */
  locale?: M89VideoLocaleOption;
  /** Optional brand badge override (defaults to MathBits / BRAND_NAME env). */
  brandName?: string;
  /**
   * Format B timeline text overlay cues (hook/label/payoff/comment),
   * burned into the MP4 inside the TikTok safe zone. Empty/omitted keeps
   * the historical no-overlay render byte-for-byte.
   */
  textOverlay?: M89TextOverlayCue[];
  /**
   * DesignPlan scene timing profile (seconds per planned scene). The exporter
   * resamples this profile onto the composed experience scene count and
   * normalizes it to targetDurationSec, so plan rhythm drives board pacing
   * even when compose produced a different number of scenes.
   */
  sceneDurationsSec?: number[];
  /** DesignPlan narration script (Format C). Overrides curated/subtitle-derived voiceover text. */
  narrationText?: string;
  /** DesignPlan caption cues (Format C). Overrides experience-derived SRT cues. */
  captionCues?: Array<{ startSec: number; endSec: number; text: string; anchor?: string }>;
  /** DesignPlan eyePath từng scene (mọi chủ đề): focal/motion/caption anchor lái render fallback. */
  eyePath?: SceneEyePath[];
  /** Visual grammar theo loại cơ chế (mọi chủ đề generic đều có cảnh động). */
  visualGrammar?: string;
  /** Grammar hình trực quan từng cảnh theo claim (ưu tiên hơn visualGrammar đơn). */
  visualGrammars?: string[];
  /** Nhãn số kèm đối tượng/đơn vị/mốc từng cảnh cho renderer vẽ cột có nhãn. */
  visualLabels?: string[][];
  /** Hook đã duyệt từ DesignPlan: hiện nguyên văn ở cảnh đầu, thắng hook suy từ topic. */
  hookText?: string;
  /** Chữ/số board từng cảnh từ DesignPlan (onScreenText) để renderer mã hoá đúng ví dụ/claim. */
  visualOnScreenText?: string[][];
  /** Bố cục từng cảnh luân phiên theo beat (mechanism_full/comparison_split/step_build/zoom_callout). */
  visualLayouts?: string[];
  /** Sự kiện hình từng cảnh (atSec từ đầu cảnh) renderer thực thi reveal mỗi ~1.2-2s. */
  visualEvents?: Array<Array<{ atSec: number; kind: string; label: string }>>;
  /** Cơ chế visual từng scene (primitive/elements/process) gắn claim. */
  visualMechanisms?: Array<M89SceneMechanism | null>;
  /** Warning binding mechanism (primitive lạ đã hạ board sạch) cho metadata/QA. */
  visualMechanismWarnings?: string[];
  /** Cặp chữ–visual từng scene: chữ neo phần tử đang hiện. */
  visualTextAnchors?: Array<Array<{ text: string; element: string; mechanism: string }>>;
  /** Ảnh asset minh họa nền từng scene (null = procedural như cũ). */
  visualAssets?: Array<M89SceneVisualAsset | null>;
  /** Anchor badge plan: text thật từ startSec, trước đó placeholder "?". */
  anchorBadge?: M89AnchorBadge | null;
  /** Mốc payoff plan (giây): stat payoff chỉ hiện từ mốc này. */
  payoffAtSec?: number | null;
  /** Payoff text plan để bridge trích số stat bị gate trước payoff. */
  payoffText?: string | null;
  /** Provenance label for the render binding (e.g. design-plan.v1:B_hook_board:algorithm_board). */
  renderBinding?: string;
  /** Integrated loudness target (LUFS) for loudnorm; default -14. QA repair
   * adjusts this by the measured delta so re-render actually changes mix. */
  loudnessTargetLufs?: number;
  /** Optional recently used music track titles/basenames to rotate away from. */
  excludeMusicTracks?: string[];
  includeQualityReport?: boolean;
  maxArtifactBytes?: number;
  timeoutMs?: number;
  /** Only honored for non-critical warnings; critical M8.8 failures can NEVER be bypassed */
  acknowledgeWarnings?: boolean;
  /** Requested total render duration in seconds. When set, scene durations are scaled proportionally to their authored durations. */
    targetDurationSec?: number;
    /** Test-only: simulate unavailable Edge TTS without touching the environment. Never exposed in the UI. */
    _testTtsUnavailable?: boolean;
  }

export interface M89FormatDescriptor {
  formatId: M89ExportFormatId;
  displayName: string;
  category:
    | "interactive_web"
    | "standalone_offline"
    | "video"
    | "presentation"
    | "educational_document"
    | "structured_package"
    | "source_asset_package";
  fileExtension: string;
  mimeType: string;
  supportLevel: M89SupportLevel;
  interactiveControlsPreserved: boolean;
  offlineCapable: boolean;
  supportedFeatures: string[];
  transformedFeatures: string[];
  unsupportedFeatures: string[];
  requiredDependencies: string[];
  defaultOptions: M89ExportOptions;
}

export interface M89ExportProfile {
  profileId: string;
  name: string;
  description: string;
  formatId: M89ExportFormatId;
  options: M89ExportOptions;
  isDefault: boolean;
  ownerId: string;
  createdAt: string;
  updatedAt: string;
}

export interface M89ExportArtifactRef {
  artifactId: string;
  fileName: string;
  relativePath: string;
  /** Internal server storage path (never leaked directly to API clients) */
  internalPath: string;
  mimeType: string;
  sizeBytes: number;
  sha256: string;
  entryPoint?: string;
}

export interface M89ExportValidationResult {
  valid: boolean;
  formatId: M89ExportFormatId;
  validatedAt: string;
  checksPassed: string[];
  checksFailed: string[];
  warnings: string[];
  metadata: Record<string, unknown>;
  /** Truthful audio-mode audit populated by M8.9 when available. */
  audio?: {
    requestedMode?: M89AudioMode;
    actualMode?: M89AudioMode;
    voiceUsed?: boolean;
    voiceAvailable?: boolean;
    musicAvailable?: boolean;
    narrationTracks?: number;
    musicTracks?: number;
    satisfied?: boolean;
    degraded?: boolean;
    fallbackReason?: string | null;
  };
}

export interface M89ExportQualityGateSnapshot {
  qualityReportId: string;
  qualitySchemaVersion: string;
  overallStatus: string;
  releaseGateDecision: "APPROVED" | "APPROVED_WITH_WARNINGS" | "BLOCKED";
  weightedScore: number;
  evidenceCoverage: number;
  criticalIssuesCount: number;
  warningsCount: number;
  notTestedCount: number;
  warningsVisible: string[];
}

export interface M89ExportJob {
  schemaVersion: typeof M89_SCHEMA_VERSION;
  jobId: string;
  ownerId: string;
  experienceId: string;
  experienceVersion: string;
  topic: string;
  domain: string;
  formatId: M89ExportFormatId;
  profileId?: string;
  options: M89ExportOptions;
  status: M89ExportJobStatus;
  stageHistory: Array<{ status: M89ExportJobStatus; progressPct: number; timestamp: string; message: string }>;
  progressPct: number;
  createdAt: string;
  startedAt?: string;
  completedAt?: string;
  durationMs?: number;
  qualityGate: M89ExportQualityGateSnapshot;
  artifacts: M89ExportArtifactRef[];
  validation?: M89ExportValidationResult;
  error?: { code: string; message: string };
  cancelledBy?: string;
}

export interface M89AssetInventoryEntry {
  assetId: string;
  relativePath: string;
  type: "scene_diagram_svg" | "audio_metadata" | "subtitle_srt" | "data_json" | "runtime_js" | "stylesheet_css" | "html" | "report_json" | "readme_md";
  sizeBytes: number;
  sha256: string;
  license: string;
  origin: string;
}

export interface M89PackageManifest {
  packageSchemaVersion: typeof M89_PACKAGE_SCHEMA_VERSION;
  exporterVersion: typeof M89_SCHEMA_VERSION;
  exportedAt: string;
  experienceId: string;
  experienceVersion: string;
  topic: string;
  domain: string;
  formatId: M89ExportFormatId;
  qualityReportId: string;
  qualityGateDecision: "APPROVED" | "APPROVED_WITH_WARNINGS" | "BLOCKED";
  offlineCapabilities: {
    fullyOfflineCore: boolean;
    supportedOffline: string[];
    requiresExternalOrOS: string[];
  };
  modelDependencies: Array<{
    modelId: string;
    modelVersion: string;
    engineSource: string;
  }>;
  files: Array<{
    path: string;
    sizeBytes: number;
    sha256: string;
  }>;
}
