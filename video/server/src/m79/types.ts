/**
 * M7.9 — Universal Educational Quality Optimization Engine (`m7.9.v1`).
 * Canonical types for 10-dimension EducationalQualityReport, evidence trails,
 * learning objective traceability, root-cause diagnosis, bounded optimization,
 * version comparison, and honest human review gates.
 */

export const M79_SCHEMA_VERSION = "m7.9.v1" as const;
export const M79_RUBRIC_VERSION = "m79-edu-rubric-1.0.0" as const;

export type M79DimensionId =
  | "scientific_accuracy"
  | "learning_objective_coverage"
  | "explanation_clarity"
  | "audience_alignment"
  | "narrative_quality"
  | "visual_educational_quality"
  | "simulation_quality"
  | "audio_narration_quality"
  | "subtitle_accessibility_quality"
  | "technical_delivery_quality";

export type M79ValidationMethod =
  | "DETERMINISTIC_CHECK"
  | "NUMERICAL_VALIDATION"
  | "MEDIA_ANALYSIS"
  | "SOURCE_VERIFICATION"
  | "MODEL_ASSISTED_REVIEW"
  | "HUMAN_REVIEW"
  | "NOT_VERIFIABLE";

export type M79Severity =
  | "HARD_BLOCKER"
  | "MAJOR_DEFECT"
  | "WARNING"
  | "IMPROVEMENT";

export type M79DimensionStatus =
  | "PASS"
  | "WARNING"
  | "FAIL"
  | "BLOCKED"
  | "PARTIAL"
  | "NOT_VERIFIED"
  | "NOT_APPLICABLE";

export type M79OverallStatus =
  | "APPROVED"
  | "APPROVED_WITH_WARNINGS"
  | "NEEDS_REVISION"
  | "BLOCKED"
  | "PARTIAL"
  | "NOT_VERIFIED";

export type M79ObjectiveCoverageStatus =
  | "FULLY_COVERED"
  | "PARTIALLY_COVERED"
  | "NOT_COVERED"
  | "NOT_VERIFIABLE";

export type M79CauseCertainty =
  | "CONFIRMED"
  | "STRONGLY_SUSPECTED"
  | "POSSIBLE"
  | "UNKNOWN";

export type M79HumanReviewStatus =
  | "NOT_REQUIRED"
  | "PENDING"
  | "APPROVED"
  | "REJECTED"
  | "NEEDS_CHANGES"
  | "NOT_AVAILABLE";

export type M79ImprovementKind =
  | "MEASURED_IMPROVEMENT"
  | "RUBRIC_BASED_IMPROVEMENT"
  | "MODEL_ESTIMATED"
  | "HUMAN_CONFIRMED"
  | "UNKNOWN";

export interface M79Finding {
  findingId: string;
  dimension: M79DimensionId;
  severity: M79Severity;
  code: string;
  description: string;
  evidence: string;
  affectedArtifact: string;
  affectedSegmentOrTimestamp: string;
  confidence: number;
  validationMethod: M79ValidationMethod;
  confirmedOrSuspected: "CONFIRMED" | "SUSPECTED";
  recommendedCorrection: string;
  humanReviewRequired: boolean;
}

export interface M79DimensionScore {
  dimension: M79DimensionId;
  status: M79DimensionStatus;
  /** Numeric score (0–100) only when supported by rubric; null when NOT_VERIFIED/NOT_APPLICABLE. */
  score: number | null;
  rubricVersion: typeof M79_RUBRIC_VERSION;
  scoringMethod: M79ValidationMethod;
  evaluator: string;
  evidence: string[];
  confidence: number;
  limitations: string[];
  hardBlockerCount: number;
  majorDefectCount: number;
  warningCount: number;
}

export interface M79LearningObjective {
  objectiveId: string;
  statement: string;
  requiredConcepts: string[];
  essential?: boolean;
}

export interface M79LearningObjectiveTrace {
  objectiveId: string;
  statement: string;
  essential: boolean;
  status: M79ObjectiveCoverageStatus;
  matchedConcepts: string[];
  explanationSegmentIds: string[];
  claimIds: string[];
  scriptSegmentIds: string[];
  storyboardSceneIds: string[];
  visualAssetRefs: string[];
  simulationRefs: string[];
  videoTimestamps: string[];
  qcFindingIds: string[];
  keywordOnlyWarning: boolean;
  reason: string;
}

export interface M79RootCauseDiagnosis {
  diagnosisId: string;
  findingId: string;
  symptom: string;
  upstreamDependency: string;
  rootCause: string;
  certainty: M79CauseCertainty;
  evidence: string;
  suggestedRepairCategory: string;
}

export interface M79ArtifactInput {
  jobId?: string;
  ownerId?: string;
  topicId?: string;
  topic: string;
  domain?: string;
  targetAudience?: string;
  durationMode?: "short_form" | "standard" | "long_form";
  learningObjectives: M79LearningObjective[];
  claims?: Array<{
    claimId: string;
    statement: string;
    evidenceRef?: string | null;
    scientificVerdict?: "SUPPORTED" | "CONTRADICTED" | "UNVERIFIED" | "NEEDS_ASSUMPTION";
    highRisk?: boolean;
  }>;
  explanationSegments?: Array<{
    segmentId: string;
    title: string;
    text: string;
    definedTerms?: string[];
    prerequisites?: string[];
    hasExample?: boolean;
    analogies?: Array<{ text: string; presentedAsLiteral?: boolean; boundaryExplained?: boolean }>;
    caveats?: string[];
    equations?: Array<{ expression: string; unitsPresent?: boolean; valid?: boolean }>;
  }>;
  narrative?: {
    centralQuestion?: string;
    centralQuestionAnswered?: boolean;
    hasSummary?: boolean;
    coherenceScore?: number;
  };
  scenes?: Array<{
    sceneId: string;
    startSec: number;
    endSec: number;
    narration: string;
    visualDescription: string;
    visualContradictsNarration?: boolean;
    labelsReadable?: boolean;
    animationComplexity?: "low" | "medium" | "high";
    visualAssetRef?: string;
    simulationRef?: string;
    simulationValid?: boolean;
    simulationUnitsValid?: boolean;
    simulationMatchesExplanation?: boolean;
    subtitleCues?: Array<{ startSec: number; endSec: number; text: string }>;
  }>;
  audio?: {
    audioPath?: string | null;
    measuredWpm?: number;
    integratedLufs?: number | null;
    clipped?: boolean;
    silenceRatio?: number;
    avDriftSec?: number | null;
    audioDescriptionAvailable?: boolean;
  };
  video?: {
    videoArtifactId?: string;
    mp4Path?: string | null;
    requireAudioStream?: boolean;
  };
  humanReviewRequired?: boolean;
  /** Optional simulated model-evaluator score to verify adversarial overconfidence defense. */
  modelEvaluatorClaimedScore?: number;
}

export interface M79EducationalQualityReport {
  id: string;
  schemaVersion: typeof M79_SCHEMA_VERSION;
  rubricVersion: typeof M79_RUBRIC_VERSION;
  version: number;
  parentReportId: string | null;
  jobId: string;
  ownerId: string;
  videoArtifactId: string | null;
  videoSha256: string | null;
  topicId: string;
  topic: string;
  domain: string;
  targetAudience: string;
  learningObjectives: M79LearningObjective[];
  evaluationProfile: string;
  evaluatedArtifacts: Array<{
    kind: string;
    ref: string;
    sha256: string | null;
    status: "INSPECTED" | "MISSING" | "CORRUPTED" | "PARTIAL";
  }>;
  evaluationDimensions: Record<M79DimensionId, M79DimensionScore>;
  objectiveCoverageMatrix: M79LearningObjectiveTrace[];
  criticalFindings: M79Finding[];
  majorDefects: M79Finding[];
  warnings: M79Finding[];
  improvementOpportunities: M79Finding[];
  rootCauseDiagnoses: M79RootCauseDiagnosis[];
  optimizationRecommendations: Array<{
    priority: number;
    category: string;
    findingId: string;
    action: string;
    tradeOffNote: string;
  }>;
  unresolvedRisks: string[];
  humanReview: {
    status: M79HumanReviewStatus;
    requiredCategories: string[];
    reviewerId: string | null;
    reviewedAt: string | null;
    notes: string | null;
    humanApprovalFabricated: false;
  };
  measuredMediaSummary: {
    mp4Path: string | null;
    mp4Exists: boolean;
    mp4Sha256: string | null;
    videoCodec: string | null;
    audioCodec: string | null;
    width: number | null;
    height: number | null;
    fps: number | null;
    durationSec: number | null;
    corrupted: boolean;
  } | null;
  learnerComprehensionClaimed: false;
  overallStatus: M79OverallStatus;
  statusRationale: string;
  createdAt: string;
}

export interface M79OptimizationStep {
  iteration: number;
  beforeReportId: string;
  afterReportId: string;
  repairsApplied: Array<{
    category: string;
    target: string;
    reason: string;
    caveatsPreserved: true;
  }>;
  tradeOffDecision: string;
  revalidationStatus: M79OverallStatus;
  revertedDueToRegression: boolean;
}

export interface M79VersionComparisonReport {
  comparisonId: string;
  rubricVersion: typeof M79_RUBRIC_VERSION;
  originalReportId: string;
  revisedReportId: string;
  originalVersion: number;
  revisedVersion: number;
  originalArtifactSha256: string | null;
  revisedArtifactSha256: string | null;
  dimensionChanges: Array<{
    dimension: M79DimensionId;
    beforeStatus: M79DimensionStatus;
    afterStatus: M79DimensionStatus;
    beforeScore: number | null;
    afterScore: number | null;
    deltaScore: number | null;
    improvementKind: M79ImprovementKind;
  }>;
  resolvedDefectCodes: string[];
  newDefectCodes: string[];
  unchangedLimitations: string[];
  durationDeltaSec: number;
  humanReviewStatus: M79HumanReviewStatus;
  netImprovementVerified: boolean;
  summary: string;
  createdAt: string;
}
