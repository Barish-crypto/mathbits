/**
 * M8.11 — Zero-Configuration One-Click Autonomous Creator Types & Job State Machine
 */
import type { M810RoutingStep, M810SemanticTruth } from "../m810/types.js";
import type { P1CreativeDirection, P1SemanticUnderstanding } from "../p1/types.js";
import type { M31TikTokProductionIntegration } from "./tiktokIntegration.js";
import type { M811VisualFrameQaResult } from "./visualFrameQa.js";
import type { M811GrokVisionQaResult } from "./grokVisionQa.js";
import type { UnifiedVerificationReport } from "./unifiedContentVerifier.js";
import type { M811TikTokAutoPublishResult } from "./tiktokAutoPublisher.js";
import type { M811AgentExecutionSummary } from "./agentIntegration.js";
import type { M811AudioMode, M811Language } from "./createOptions.js";
import type { M89TextOverlayCue } from "../m89/textOverlay.js";
import type { TopicBrief, TopicBriefValidation } from "./topicBrief.js";
import type { GeneralResearchResult } from "./generalResearch.js";
import type { DesignPlan, DesignPlanValidation } from "./designPlan.js";
import type { QAReport, RepairAction } from "./qaReport.js";
import type { DesignPlanRenderBinding } from "./designPlanRender.js";
import type { OcrEvidenceResult } from "./ocrEvidence.js";
import type { VideoScorecard } from "./videoQualityScorecard.js";
import type { P1VerificationSummary } from "../m89/p1FrameVerification.js";

export const M811_SCHEMA_VERSION = "m8.11.v1" as const;

export type M811JobState =
  | "IDLE"
  | "QUEUED"
  | "SELECTING_TOPIC"
  | "RESEARCHING"
  | "AWAITING_CLARIFICATION"
  | "PLANNING"
  | "GENERATING"
  | "COMPOSING"
  | "VALIDATING"
  | "REPAIRING"
  | "RENDERING"
  | "EXPORTING"
  | "SAVING"
  | "COMPLETED"
  | "FAILED"
  | "CANCELLED";

export const M811_ACTIVE_STATES: ReadonlySet<M811JobState> = new Set([
  "QUEUED",
  "SELECTING_TOPIC",
  "RESEARCHING",
  "PLANNING",
  "GENERATING",
  "COMPOSING",
  "VALIDATING",
  "REPAIRING",
  "RENDERING",
  "EXPORTING",
  "SAVING",
]);

export const M811_TERMINAL_STATES: ReadonlySet<M811JobState> = new Set([
  "COMPLETED",
  "FAILED",
  "CANCELLED",
]);

export const M811_VALID_TRANSITIONS: Record<M811JobState, ReadonlyArray<M811JobState>> = {
  IDLE: ["QUEUED"],
  QUEUED: ["SELECTING_TOPIC", "FAILED", "CANCELLED"],
  SELECTING_TOPIC: ["RESEARCHING", "FAILED", "CANCELLED"],
  RESEARCHING: ["PLANNING", "AWAITING_CLARIFICATION", "FAILED", "CANCELLED"],
  AWAITING_CLARIFICATION: ["QUEUED", "CANCELLED"],
  PLANNING: ["GENERATING", "FAILED", "CANCELLED"],
  GENERATING: ["COMPOSING", "FAILED", "CANCELLED"],
  COMPOSING: ["VALIDATING", "FAILED", "CANCELLED"],
  VALIDATING: ["REPAIRING", "RENDERING", "EXPORTING", "FAILED", "CANCELLED"],
  REPAIRING: ["VALIDATING", "RENDERING", "EXPORTING", "FAILED", "CANCELLED"],
  RENDERING: ["EXPORTING", "FAILED", "CANCELLED"],
  EXPORTING: ["SAVING", "FAILED", "CANCELLED"],
  SAVING: ["COMPLETED", "FAILED", "CANCELLED"],
  COMPLETED: [],
  FAILED: ["QUEUED"],
  CANCELLED: [],
};

export function isValidM811Transition(from: M811JobState, to: M811JobState): boolean {
  return M811_VALID_TRANSITIONS[from]?.includes(to) ?? false;
}

export function assertValidM811Transition(from: M811JobState, to: M811JobState): void {
  if (!isValidM811Transition(from, to)) {
    throw new Error(`INVALID_M811_STATE_TRANSITION: ${from} -> ${to}`);
  }
}

export type M811TopicSourcePriority =
  | "USER_TOPIC_QUEUE"
  | "SAVED_BACKLOG"
  | "CONFIGURED_SERIES"
  | "BRAND_NICHE_CANDIDATES"
  | "AUTONOMOUS_CURATED_CATALOG";

export interface M811TopicCandidateEvaluation {
  topic: string;
  normalizedTopic: string;
  domain: string;
  source: M811TopicSourcePriority;
  educationalValue: number;
  nicheRelevance: number;
  feasibility: number;
  maxSimilarityToProduced: number;
  compositeScore: number;
  rejectedReason: string | null;
}

export interface M811TopicSelectionRecord {
  selectedTopic: string;
  normalizedTopic: string;
  domain: string;
  language: string;
  /** Curated format when topic matches myth/quiz/number registry. */
  contentFormat?: "explainer" | "myth_vs_fact" | "quiz_reveal" | "surprising_number";
  sourcePriorityUsed: M811TopicSourcePriority;
  configuredBrandId: string;
  configuredNicheId: string | null;
  rationale: string;
  rotationUsed: boolean;
  /** True khi CREATE ghim topic bằng pinnedTopic: rotation/dedupe bị bỏ qua có chủ đích. */
  pinned?: boolean;
  /** Chuỗi pinnedTopic gốc caller gửi (trước khi khớp về tên canonical). */
  pinnedTopicRequest?: string;
  trendingClaimed: false;
  candidatesEvaluated: M811TopicCandidateEvaluation[];
  selectedAt: string;
}

export interface M811DomainVerificationCheck {
  checkId: string;
  domain: string;
  statement: string;
  passed: boolean;
  basis: string;
}

export interface M811ResearchRecord {
  topic: string;
  domain: string;
  establishedFacts: string[];
  modelAssumptions: string[];
  uncertainties: string[];
  sourceProvenance: Array<{
    sourceId: string;
    kind: "local_fact_bank" | "canonical_semantic_model" | "verified_simulation_engine" | "brand_niche_corpus";
    label: string;
    consulted: boolean;
  }>;
  domainVerificationChecks: M811DomainVerificationCheck[];
  fabricatedCitations: false;
  completedAt: string;
}

export interface M811StateTransitionEntry {
  from: M811JobState;
  to: M811JobState;
  at: string;
  durationMs: number;
  detail?: string;
}

export interface M811ArtifactRecord {
  artifactId: string;
  jobId: string;
  kind: "topic_brief" | "design_plan" | "qa_report" | "video_mp4" | "cover_image" | "standalone_offline" | "structured_package" | "subtitle_srt" | "frame_preview_png" | "quality_report";
  fileName: string;
  filePath: string;
  mimeType: string;
  bytes: number;
  sha256: string;
  validationStatus: "VALID" | "INVALID";
  validationChecks: string[];
  mediaDetails?: {
    width?: number;
    height?: number;
    durationSec?: number;
    fps?: number;
    videoCodec?: string;
    audioCodec?: string;
    frameDecoded?: boolean;
    audioMode?: M811AudioMode;
        voiceUsed?: boolean;
        voiceAvailable?: boolean;
        musicAvailable?: boolean;
        fallbackReason?: string | null;
        musicTrackTitle?: string;
        musicProvider?: string;
        loudnormApplied?: boolean;
        loudnormTargetLufs?: number;
        tiktokSafeZoneCompliant?: boolean;
  };
  createdAt: string;
}

export interface M811MusicAttribution {
  title: string;
  provider: string;
  author?: string;
  license: string;
  licenseUrl?: string;
  sourceUrl?: string;
  creditLine: string | null;
}

export interface M811QualitySummary {
  reportId: string;
  overallScore: number;
  evidenceCoverage: number;
  releaseDecision: "APPROVED" | "APPROVED_WITH_WARNINGS" | "BLOCKED";
  criticalFailureCount: number;
  warningCount: number;
  repairsApplied: number;
  repairIterations: number;
  revalidated: boolean;
}

export interface M811AutonomousJob {
  schemaVersion: typeof M811_SCHEMA_VERSION;
  jobId: string;
  tenantId: string;
  ownerId: string;
  idempotencyKey: string | null;
  /** Hash topic+options gắn với idempotencyKey: cùng key khác request = xung đột, không replay nhầm. */
  idempotencyFingerprint?: string | null;
  /** Thời điểm idempotencyKey hết hạn replay (TTL); sau đó key được tái dùng cho job mới. */
  idempotencyExpiresAt?: string | null;
  state: M811JobState;
  /**
   * Kết cục hiển thị khi job kết thúc: "publishable" (COMPLETED sạch),
   * "qa_failed" (có MP4 xem được nhưng QA không publishable — hiển thị
   * khác COMPLETED sạch, không mất video), "failed"/"cancelled".
   * State machine giữ COMPLETED để tương thích; outcome là lớp hiển thị.
   */
  outcome?: "publishable" | "qa_failed" | "failed" | "cancelled" | null;
  stateHistory: M811StateTransitionEntry[];
  warnings: string[];
  topicSelection: M811TopicSelectionRecord | null;
  research: M811ResearchRecord | null;
  /** TopicBrief contract built in RESEARCHING (Autonomous Universal Education Creator). */
  topicBrief?: TopicBrief | null;
  topicBriefValidation?: TopicBriefValidation | null;
  /** General-topic research có nguồn thật (lát cắt 5), khi đã chạy. */
  generalResearch?: GeneralResearchResult | null;
  /** Tóm tắt gói GHI (ghi-topic-package.v1) khi CREATE nhận ghiPackage; job cũ không có field này. */
  ghiPackageSummary?: {
    packageId: string;
    schemaVersion: string;
    dataVintage: string;
    claimCount: number;
    sourceCount: number;
    falsifierCount: number;
    validationGate?: string;
  } | null;
  /** Clarification đang chờ/đã trả lời; job giữ nguyên id khi resume. */
  clarification?: {
    question: string;
    status: "pending" | "answered";
    askedAt: string;
    answer: string | null;
    answeredAt: string | null;
    originalTopic: string;
    clarifiedTopic: string | null;
    resumeCount: number;
  } | null;
  /** DesignPlan contract built in PLANNING from the TopicBrief. */
  designPlan?: DesignPlan | null;
  designPlanValidation?: DesignPlanValidation | null;
  m810JobId: string | null;
  experienceId: string | null;
  versionId: string | null;
  semanticTruth: M810SemanticTruth | null;
    /** P1 structured semantic understanding produced before M8.10 composition. */
    p1SemanticUnderstanding?: P1SemanticUnderstanding | null;
    /** P1 creative direction produced from the semantic understanding. */
    p1CreativeDirection?: P1CreativeDirection | null;
    p1SemanticValid?: boolean;
      p1CreativeValid?: boolean;
      /** "curated" for P1-validated topics; "legacy_m810" when M8.11 uses the existing semantic pipeline outside P1 coverage. */
      p1CoverageMode?: "curated" | "legacy_m810";
      skillRouting: M810RoutingStep[];
  modelsExecuted: Array<{
    engine: string;
    modelId: string;
    outputsPreview: Record<string, unknown>;
  }>;
  sceneCount: number;
  audioSubtitleStatus: {
        /** Requested mode before render (Create honesty when voice falls back). */
        requestedAudioMode?: M811AudioMode;
        /** Requested mode retained for backward-compatible callers. */
        audioMode?: M811AudioMode;
        /** Actual mode produced by the renderer; null when no audio render completed. */
        actualAudioMode?: M811AudioMode | null;
        voiceUsed?: boolean;
      voiceAvailable?: boolean;
      musicAvailable?: boolean;
      /** Set when the requested mode cannot be fully satisfied; never silent. */
      fallbackReason?: string | null;
      /**
       * Real TTS preflight verdict taken BEFORE compose/render when the
       * plan needs voice. ok=false + downgraded=true means Format C was
       * deliberately downgraded to B music-only up front (dashboard shows
       * this before rendering starts, QA sees a consistent plan).
       */
      voicePreflight?: {
        ok: boolean;
        voice: string;
        reason?: string;
        error?: string;
        cached: boolean;
        checkedAt: string;
        downgraded: boolean;
        fromFormat?: string;
        toFormat?: string;
      } | null;
      musicTrackTitle?: string | null;
      musicProvider?: string | null;
      narrationTracks: number;
      subtitleCues: number;
      audioValidation?: {
              requestedMode?: M811AudioMode;
              actualMode?: M811AudioMode | null;
        voiceUsed?: boolean;
        voiceAvailable?: boolean;
        musicAvailable?: boolean;
        narrationTracks?: number;
        musicTracks?: number;
        satisfied?: boolean;
        degraded?: boolean;
        fallbackReason?: string | null;
        checkedAt?: string;
      };
      status:
        | "MUSIC_ONLY"
        | "READY"
        | "DEGRADED_OPTIONAL_AUDIO"
        | "NOT_GENERATED"
        | "AUDIO_MODE_UNSATISFIABLE";
    };
  quality: M811QualitySummary | null;
  tiktokIntegration?: M31TikTokProductionIntegration | null;
  visualFrameQa?: M811VisualFrameQaResult | null;
  grokVisionQa?: M811GrokVisionQaResult | null;
  unifiedVerification?: UnifiedVerificationReport | null;
  /** QAReport hợp nhất theo vòng chấm (qa-report.v1); phần tử cuối là bản quyết định. */
  qaReports?: QAReport[];
  /** Lịch sử RepairAction của vòng tự sửa có giới hạn. */
  repairActions?: RepairAction[];
  /** Binding DesignPlan → render/packaging thực tế đã dùng cho job (lát cắt 4). */
  designPlanRender?: DesignPlanRenderBinding | null;
  /** P1.3 frame verification summary từ render cuối. */
  p1FrameVerification?: P1VerificationSummary | null;
  /** Scorecard kỹ thuật trên MP4 cuối. */
  videoScorecard?: VideoScorecard | null;
  /** OCR evidence chữ trên hình (UNAVAILABLE khi máy không có tesseract). */
  ocrEvidence?: OcrEvidenceResult | null;
  /** Loudness đo sau render bằng ffmpeg loudnorm analysis. */
  loudnessMeasurement?: {
    loudnessLufs: number;
    truePeakDbtp: number | null;
    loudnessRangeLu: number | null;
    measuredAt: string;
  } | null;
  tiktokAutoPublish?: M811TikTokAutoPublishResult | null;
  musicAttribution?: M811MusicAttribution | null;
  agentExecution?: M811AgentExecutionSummary | null;
  artifacts: M811ArtifactRecord[];
  performance: {
    totalDurationMs: number;
    stageDurationsMs: Record<string, number>;
    memoryRssMb: number;
    heapUsedMb: number;
    providerPolicy: "LOCAL_FREE_PREFERRED_NO_PAID_SWITCH";
    externalPaidApiCalls: number;
    estimatedPaidCostUsd: number;
  } | null;
  error: {
      code: string;
      message: string;
      stage: M811JobState;
      recoverable: boolean;
    } | null;
    /** Original trigger options, persisted so retries/restart recovery do not drop production options. */
    requestOptions?: M811TriggerOptions;
    createdAt: string;
  updatedAt: string;
  completedAt: string | null;
}

export interface M811TriggerOptions {
  tenantId: string;
  ownerId: string;
  idempotencyKey?: string;
  /** Optional explicit user topic; when omitted/blank, zero-config autonomous mode picks the topic */
  topic?: string;
  /**
   * Ghim đúng một topic trong catalog (viral + curated) cho vòng sửa:
   * khớp tên canonical theo normalized (không phân biệt hoa/thường, dấu,
   * dấu câu, khoảng trắng thừa), bỏ qua rotation/dedupe kể cả khi topic
   * đã sản xuất. Khác `topic` tự do: pinnedTopic không khớp catalog thì
   * lỗi M811_PINNED_TOPIC_NOT_FOUND trước khi tạo job — không fallback
   * xoay sang topic khác. Gửi kèm `topic`/`ghiPackage` khác topic ghim
   * thì lỗi M811_PINNED_TOPIC_CONFLICT.
   */
  pinnedTopic?: string;
  /** Gói chủ đề GHI (ghi-topic-package.v1, unknown JSON) — adapter map thẳng vào TopicBrief ở RESEARCHING. */
  ghiPackage?: unknown;
  /** Audio policy for MP4 (defaults voice_and_music for curated topics; music_only when explicit/env forces it). */
    audioMode?: string | null;
    /** Requested total MP4 duration in seconds. Defaults to 90 and is validated against sceneCount. */
    durationTargetSec?: number | string | null;
    /** Output language: "vi" (Vietnamese) or "en" (English). Defaults to "vi". */
    language?: string | null;
    /** Requested scene count. Defaults to 15; validated against durationTargetSec (min 1.5s/scene). */
    sceneCount?: number | string | null;
    /** When true (or M811_PREFER_VIRAL=1), prioritize myth/quiz/number topics in autonomous selection */
    preferViralFormats?: boolean | string | null;
    /**
     * When true (or MATHBITS_ALLOW_TOPIC_REPEAT=1), disable the near-duplicate
     * topic redirect so a controlled experiment can re-produce the same topic.
     * Default keeps the historical dedup behavior.
     */
    allowTopicRepeat?: boolean | string | null;
    /** Format B timeline text overlay cues burned into the exported MP4. */
    textOverlay?: M89TextOverlayCue[];
    /** Câu trả lời clarification đã gắn vào topic khi resume cùng job. */
    clarificationAnswer?: string;
  /** Default true for /create UI responsiveness; false or waitForCompletion for synchronous runs/tests */
  async?: boolean;
  /** Production profile defaults to real vertical MP4 + standalone offline package */
  produceVideo?: boolean;
  /** Optional internal/test defect injector (never exposed in normal user UI) */
  _testDefect?: "bitcoin_neural_poison" | "subtitle_overflow" | "invalid_si_unit" | "audio_failure" | "core_model_failure";
  /** Optional internal/test topic override for deterministic controlled-defect tests (never exposed in UI) */
  _testForceTopic?: string;
  /** Simulates Grok Vision QA BLOCKED after render (no xAI call; fails before EXPORTING) */
  _testGrokVisionBlocked?: boolean;
  /** Simulates Grok Vision QA WARN with 1 High finding (no xAI call; reaches SAVING to verify TikTok auto-publish skip) */
    _testGrokVisionHighWarn?: boolean;
    /** Test-only: simulate unavailable Edge TTS without touching the environment. Never exposed in the UI. */
    _testTtsUnavailable?: boolean;
  }

export interface M811TriggerResult {
  job: M811AutonomousJob;
  deduplicated: boolean;
  reason: "CREATED" | "ACTIVE_LOCK_DEDUP" | "IDEMPOTENCY_REPLAY";
  /** Lock CREATE là single-instance (in-process Map + jobs file): xem autonomousCreator. */
  lockScope?: "single_instance";
}
