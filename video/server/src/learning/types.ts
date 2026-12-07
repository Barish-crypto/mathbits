/**
 * M25 Adaptive Creative Learning — shared types.
 * Never fabricate learning/audience metrics. Never claim model weight training.
 * TikTok analytics remain NOT_CONNECTED unless real metrics are supplied. $0.
 */

export const LEARNING_ENGINE_VERSION = "adaptive-learning-1.0.0";
export const LEARNING_PACKAGE_VERSION = "1.0";

export type EvidenceStatus =
  | "VERIFIED"
  | "PARTIALLY_VERIFIED"
  | "ESTIMATED"
  | "HYPOTHESIS"
  | "INSUFFICIENT_EVIDENCE"
  | "UNAVAILABLE";

/** Learning autonomy modes — GUARDED applies only allowlisted safe actions. */
export type LearningMode = "OBSERVE" | "RECOMMEND" | "GUARDED";

export type LearningDomain =
  | "creative"
  | "production"
  | "audience"
  | "prompt"
  | "strategy"
  | "continuity"
  | "cinematic"
  | "analysis"
  | "ops";

export type AudienceConnectionStatus = "CONNECTED" | "NOT_CONNECTED";

export interface EvidenceRef {
  source: string;
  detail: string;
  status: EvidenceStatus;
  at?: string;
}

export interface LearningLesson {
  id: string;
  domain: LearningDomain;
  lesson: string;
  evidence: EvidenceRef[];
  confidence: number;
  createdAt: string;
  reviewStatus: "unreviewed" | "accepted" | "rejected";
  /** Never implies neural weight updates. */
  appliesTo: string[];
}

export interface FeedbackItem {
  code: string;
  domain: LearningDomain;
  severity: "info" | "warn" | "action";
  message: string;
  suggestedAction: string;
  evidence: EvidenceRef[];
}

export interface FeedbackInterpretationReport {
  items: FeedbackItem[];
  honestyNote: string;
  modelWeightTraining: false;
  spendCents: 0;
}

export interface ProductionKnowledgeRecord {
  id: string;
  createdAt: string;
  jobId?: string;
  workflowId?: string;
  topic?: string;
  gates: {
    visualPassed?: boolean | null;
    audioPassed?: boolean | null;
    contentPassed?: boolean | null;
    qaOverall?: string | null;
    productionSuccess?: boolean | null;
  };
  sources: EvidenceRef[];
  notes: string[];
}

export interface CreativeLearningReport {
  patterns: LearningLesson[];
  honestyNote: string;
  fabricated: false;
}

export interface ProductionLearningReport {
  patterns: LearningLesson[];
  honestyNote: string;
  fabricated: false;
}

export interface AudienceLearningReport {
  connectionStatus: AudienceConnectionStatus;
  patterns: LearningLesson[];
  engagementMetrics: null;
  predictedViews: null;
  predictedEngagement: null;
  honestyNote: string;
  tikTokAnalytics: "NOT_CONNECTED" | "IMPORTED";
}

export interface LearningEvaluationReport {
  mode: LearningMode;
  lessonCount: number;
  evidenceCoverage: EvidenceStatus;
  actionableRecommendations: number;
  guardedActionsEligible: number;
  scoreHeuristic: number | null;
  honestyNote: string;
  modelWeightTraining: false;
}

export interface AdaptiveOptimizationAction {
  id: string;
  kind: "recommend" | "guarded_apply" | "observe_only";
  domain: LearningDomain;
  description: string;
  evidence: EvidenceRef[];
  applied: boolean;
  reversible: boolean;
  rollbackToken?: string;
}

export interface AdaptiveOptimizationReport {
  mode: LearningMode;
  actions: AdaptiveOptimizationAction[];
  honestyNote: string;
  modelWeightTraining: false;
  spendCents: 0;
}

export interface LearningMemoryEntry {
  id: string;
  createdAt: string;
  domain: LearningDomain;
  lesson: string;
  evidence: EvidenceRef[];
  confidence: number;
  version: string;
  reviewStatus: "unreviewed" | "accepted" | "rejected";
  jobId?: string;
  packageId?: string;
}

export interface LearningGovernanceDecision {
  allowed: boolean;
  mode: LearningMode;
  reason: string;
  allowlist: string[];
  modelWeightTraining: false;
  secretsPolicy: "never_store_or_log_secrets";
}

export interface LearningExperimentVariant {
  id: string;
  label: string;
  controlledVars: Record<string, string | number | boolean>;
  notes?: string;
}

export interface LearningExperimentRecord {
  id: string;
  name: string;
  hypothesis: string;
  variants: LearningExperimentVariant[];
  createdAt: string;
  promptVersion?: string;
  significance: "NOT_APPLICABLE" | "INSUFFICIENT_DATA";
  significanceNote: string;
  metricsSource: "none" | "imported";
  fabricatedResults: false;
}

export interface PromptVersionSnapshot {
  activeVersion: string;
  history: string[];
  overriddenByLearning: boolean;
  rollbackAvailable: boolean;
  previousVersion?: string | null;
  note: string;
  modelWeightTraining: false;
}

export interface MilestoneHookSummary {
  milestone: "M22" | "M23" | "M24" | "M21" | "M20" | "M17.1" | "M15";
  packageId?: string;
  signals: EvidenceRef[];
  ingested: boolean;
}

export interface LearningPackage {
  id: string;
  engineVersion: string;
  packageVersion: string;
  createdAt: string;
  mode: LearningMode;
  seedTopic: string;
  knowledge: ProductionKnowledgeRecord;
  creative: CreativeLearningReport;
  production: ProductionLearningReport;
  audience: AudienceLearningReport;
  feedback: FeedbackInterpretationReport;
  evaluation: LearningEvaluationReport;
  optimization: AdaptiveOptimizationReport;
  memoryAppended: LearningMemoryEntry[];
  governance: LearningGovernanceDecision;
  promptVersions: PromptVersionSnapshot;
  experiments: LearningExperimentRecord[];
  hooks: MilestoneHookSummary[];
  agentMapping: Record<string, string>;
  limitations: string[];
  spendCents: 0;
  modelWeightTraining: false;
  trainingClaim: "none";
}
