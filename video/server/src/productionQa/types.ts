/**
 * M20 Production Quality Intelligence — shared types.
 * Evidence kinds and statuses are honest; scores must never be fabricated.
 */

export const PRODUCTION_QA_ENGINE_VERSION = "production-qa-1.0.0";
export const PRODUCTION_QA_RUBRIC_VERSION = "production-rubric-v1.0";
/** M15 analysis calibration remains authoritative for /analysis — do not mutate. */
export const PRESERVED_M15_ANALYZER_VERSION = "analysis-calibrated-1.1.0";
export const PRESERVED_M15_RUBRIC_VERSION = "rubric-v1.2";

export type EvidenceKind =
  | "measured"
  | "heuristic"
  | "subjective"
  | "unavailable"
  | "mocked";

export type ProductionQaStatus =
  | "PASSED"
  | "PASSED_WITH_WARNINGS"
  | "FAILED"
  | "PARTIAL"
  | "NOT_CONNECTED"
  | "INSUFFICIENT_EVIDENCE"
  | "SKIPPED";

export type InspectorId =
  | "video_technical"
  | "visual_quality"
  | "cinematic_quality"
  | "audio_quality"
  | "subtitle_quality"
  | "narrative_quality"
  | "virtual_scene";

export type CorrectionMode = "RECOMMEND" | "AUTO_FIX_SAFE" | "REQUIRES_APPROVAL";

export interface EvidenceRef {
  id: string;
  kind: EvidenceKind;
  summary: string;
  /** Absolute or workdir-relative path to artifact when present. */
  path?: string;
  timestampSec?: number;
  frameIndex?: number;
  metric?: string;
  value?: number | string | boolean | null;
  confidence: number;
}

export interface QualityFinding {
  id: string;
  inspectorId: InspectorId;
  code: string;
  severity: "info" | "warning" | "failure" | "critical";
  status: ProductionQaStatus;
  message: string;
  evidence: EvidenceRef[];
  confidence: number;
  /** Suggested correction mode — CorrectionEngine decides execution. */
  correctionMode?: CorrectionMode;
  suggestedAction?: string;
}

export interface InspectorReport {
  inspectorId: InspectorId;
  status: ProductionQaStatus;
  score: number | null;
  confidence: number;
  findings: QualityFinding[];
  evidence: EvidenceRef[];
  limitations: string[];
  warnings: string[];
  durationMs: number;
  /** Owning catalog agent (functional mapping — not a 13th agent). */
  owningAgent: string;
}

export interface CorrectionAction {
  id: string;
  findingId: string;
  mode: CorrectionMode;
  code: string;
  description: string;
  idempotencyKey: string;
  confidence: number;
  executed: boolean;
  success?: boolean;
  detail?: string;
  checkpointStage?: string;
}

export interface ProductionQaReport {
  id: string;
  engineVersion: string;
  rubricVersion: string;
  preservedM15: {
    analyzerVersion: string;
    rubricVersion: string;
  };
  createdAt: string;
  videoPath?: string;
  workDir?: string;
  videoJobId?: string;
  pathKind: "free_2d" | "virtual_studio_3d" | "unknown";
  overallStatus: ProductionQaStatus;
  overallScore: number | null;
  confidence: number;
  inspectors: InspectorReport[];
  findings: QualityFinding[];
  corrections: CorrectionAction[];
  evidenceRoot?: string;
  limitations: string[];
  warnings: string[];
  mocked: boolean;
  agentMapping: Record<string, string>;
}

export interface ProductionQaRunInput {
  videoPath?: string;
  workDir?: string;
  videoJobId?: string;
  subsPath?: string;
  script?: string;
  storyboardJson?: unknown;
  sceneJsonPath?: string;
  /** When true, VirtualSceneInspector runs; otherwise SKIPPED for free 2D. */
  virtualStudio?: boolean;
  expectedDurationSec?: number;
  contentFailReasons?: string[];
  visualPassed?: boolean;
  audioPassed?: boolean;
  contentPassed?: boolean;
  /** Test doubles only. */
  mocked?: boolean;
  /** Apply AUTO_FIX_SAFE corrections when confidence ≥ threshold. */
  applySafeFixes?: boolean;
  tenantUserId?: string;
}
