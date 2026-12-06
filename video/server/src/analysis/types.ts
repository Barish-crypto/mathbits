/**
 * Analysis Intelligence (M15.3) — shared types.
 * Scores are technical/editorial/fact/heuristic — never invented view predictors.
 */

export const ANALYSIS_ENGINE_VERSION = "analysis-calibrated-1.1.0";
export const ANALYSIS_PROMPT_VERSION = "rubric-v1.2";

export type AnalysisMode =
  | "quick"
  | "deep"
  | "full"
  | "content"
  | "script"
  | "visual"
  | "audio"
  | "performance";

export type AnalysisJobStatus = "pending" | "running" | "completed" | "failed";

export type ModuleName =
  | "topic"
  | "script"
  | "hook"
  | "fact"
  | "visual"
  | "audio"
  | "subtitle"
  | "mp4"
  | "performance"
  | "feedback";

export type ModuleStatus =
  | "pending"
  | "running"
  | "completed"
  | "failed"
  | "skipped"
  | "partial"
  | "insufficient_evidence"
  | "not_connected";

export type ScoreKind = "TECHNICAL" | "EDITORIAL" | "FACT" | "REAL_PERFORMANCE" | "HEURISTIC";

export type RecommendationKind = "RECOMMEND";

export interface Provenance {
  model: string;
  promptVersion: string;
  engineVersion: string;
  provider?: string;
  confidence: number;
  evidence: string[];
  status: ModuleStatus;
  error?: string;
  durationMs?: number;
}

export interface ModuleResult {
  module: ModuleName;
  status: ModuleStatus;
  kind: ScoreKind;
  /** null when INSUFFICIENT_EVIDENCE — never a vanity default */
  score?: number | null;
  summary: string;
  findings: string[];
  evidence: string[];
  provenance: Provenance;
  warnings?: string[];
  limitations?: string[];
  breakdown?: Array<{
    id: string;
    score: number | null;
    reason: string;
    evidence: string[];
    confidence: number;
  }>;
  calibratedStatus?: string;
  analyzerVersion?: string;
  rubricVersion?: string;
  analyzedAt?: string;
  qualityPassed?: boolean | null;
  data?: Record<string, unknown>;
}

export interface SeparateScores {
  technical: number | null;
  editorial: number | null;
  fact: number | null;
  heuristicRetention: number | null;
  realPerformance: number | null;
  /** Never a single misleading “overall quality = views” number. */
  disclaimer: string;
}

export interface AnalysisRecommendation {
  kind: RecommendationKind;
  message: string;
  impact: "high" | "medium" | "low";
  evidence: string[];
  confidence: number;
  source: string;
  reviewStatus: "unreviewed" | "accepted" | "rejected";
}

export interface LearningMemoryEntry {
  id: string;
  createdAt: string;
  source: string;
  evidence: string[];
  confidence: number;
  version: string;
  reviewStatus: "unreviewed" | "accepted" | "rejected";
  lesson: string;
  jobId?: string;
}

export interface ExperimentVariant {
  id: string;
  label: string;
  controlledVars: Record<string, string | number | boolean>;
  notes?: string;
}

export interface ExperimentRecord {
  id: string;
  name: string;
  hypothesis: string;
  variants: ExperimentVariant[];
  createdAt: string;
  promptVersion: string;
  /** Never invent p-values — only report when real metrics exist. */
  significance: "NOT_COMPUTED" | "INSUFFICIENT_DATA" | "NOT_APPLICABLE";
  significanceNote: string;
  metricsSource: "none" | "imported" | "demo";
}

/** Field-level honesty: measured pipeline/platform values vs derived labels. Never scrape TikTok. */
export type MetricProvenanceKind = "REAL_METRIC" | "HEURISTIC" | "ABSENT";

export type PerformanceCsvFormat = "platform" | "e2e_job_metrics" | "unknown";

export interface JobMetricRow {
  jobId: string;
  status?: string;
  qualityScore?: number;
  tts?: string;
  requestedDurationSec?: number;
  voiceDurationSec?: number;
  ffprobeDurationSec?: number;
  subtitleEndSec?: number;
  renderTimelineSec?: number;
  firstDivergenceStage?: string;
  /** Per-column provenance for this row */
  fieldProvenance: Record<string, MetricProvenanceKind>;
}

export interface PerformanceMetrics {
  connected: boolean;
  status: "CONNECTED" | "NOT_CONNECTED" | "DEMO";
  source: "db_snapshot" | "csv_import" | "manual_entry" | "none" | "demo";
  views?: number;
  likes?: number;
  comments?: number;
  shares?: number;
  awtSec?: number;
  completionRate?: number;
  retentionCurve?: number[];
  importedAt?: string;
  note: string;
  /** Detected CSV shape — platform engagement vs local E2E job metrics */
  format?: PerformanceCsvFormat;
  /** Present platform fields tagged REAL_METRIC; absent = ABSENT. Never fabricated scrape. */
  metricProvenance?: Record<string, MetricProvenanceKind>;
  /** Rows from e2e-job-metrics.csv (pipeline REAL_METRIC / HEURISTIC divergence) */
  jobMetrics?: JobMetricRow[];
}

export interface Mp4Inspection {
  path: string;
  exists: boolean;
  bytes: number;
  durationSec?: number;
  width?: number;
  height?: number;
  fps?: number;
  videoCodec?: string;
  audioCodec?: string;
  hasVideo: boolean;
  hasAudio: boolean;
  frameSamplePaths: string[];
  frameFindings?: Array<{
    timestamp: number;
    framePath: string;
    visualFinding: string;
    severity: string;
    evidence: string[];
  }>;
  gatePassed?: boolean;
  failReasons: string[];
  blackRatio?: number;
  silenceRatio?: number;
}

export interface AnalysisJobRecord {
  id: string;
  status: AnalysisJobStatus;
  mode: AnalysisMode;
  createdAt: string;
  updatedAt: string;
  startedAt?: string;
  completedAt?: string;
  error?: string;
  videoJobId?: string;
  workDir?: string;
  topic?: string;
  language?: string;
  tenantUserId?: string;
  engineVersion: string;
  promptVersion: string;
  modules: ModuleResult[];
  scores: SeparateScores;
  recommendations: AnalysisRecommendation[];
  performance: PerformanceMetrics;
  learning: LearningMemoryEntry[];
  experiments?: ExperimentRecord[];
  mp4?: Mp4Inspection;
  historyParentId?: string;
  demo: boolean;
  /** Job lifecycle completed ≠ quality pass */
  qualityStatus?: "PASS" | "FAIL" | "PARTIAL" | "UNKNOWN";
  cache?: { key: string; hit: boolean; contentHash?: string; forced?: boolean };
}

export interface AnalysisRunInput {
  mode?: AnalysisMode;
  videoJobId?: string;
  workDir?: string;
  topic?: string;
  language?: string;
  script?: string;
  tenantUserId?: string;
  demo?: boolean;
  /** Re-run: link to prior job without overwriting it. */
  historyParentId?: string;
  performanceCsvPath?: string;
  timeoutMs?: number;
  /** Bypass analysis result cache */
  forceReanalyze?: boolean;
}

export const SCORE_DISCLAIMER =
  "Separate TECHNICAL / EDITORIAL / FACT / HEURISTIC retention / REAL PERFORMANCE scores. " +
  "Heuristic retention is NOT predicted watch time. REAL PERFORMANCE is NOT_CONNECTED unless imported or entered.";
