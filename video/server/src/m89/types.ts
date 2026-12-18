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
  visualMechanisms?: Array<{ primitive: string; elements: string[]; process: string } | null>;
  /** Cặp chữ–visual từng scene: chữ neo phần tử đang hiện. */
  visualTextAnchors?: Array<Array<{ text: string; element: string; mechanism: string }>>;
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
