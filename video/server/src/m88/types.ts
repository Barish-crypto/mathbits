/**
 * M8.8 — Interactive Experience Quality Engine Types & Contracts
 */
import type { M87ComposedExperience } from "../m87/types.js";

export const M88_SCHEMA_VERSION = "m8.8.v1" as const;

export type M88QualityStatus = "PASS" | "PASS_WITH_WARNINGS" | "FAIL" | "BLOCKED" | "NOT_TESTED";

export type M88IssueSeverity = "critical" | "error" | "warning" | "info";

export type M88QualityCategory =
  | "semantic_correctness"
  | "scientific_and_algorithm_correctness"
  | "visual_semantic_consistency"
  | "simulation_and_interaction"
  | "audio_and_narration"
  | "subtitle_and_timeline"
  | "accessibility_and_usability"
  | "performance_and_stability";

export type M88RepairActionType = "AUTO_FIX" | "SUGGEST_FIX" | "REQUIRE_REVIEW" | "BLOCK";

export interface M88CategoryWeights {
  semantic_correctness: number;
  scientific_and_algorithm_correctness: number;
  visual_semantic_consistency: number;
  simulation_and_interaction: number;
  audio_and_narration: number;
  subtitle_and_timeline: number;
  accessibility_and_usability: number;
  performance_and_stability: number;
}

export const DEFAULT_M88_CATEGORY_WEIGHTS: M88CategoryWeights = {
  semantic_correctness: 0.2,
  scientific_and_algorithm_correctness: 0.2,
  visual_semantic_consistency: 0.15,
  simulation_and_interaction: 0.15,
  audio_and_narration: 0.1,
  subtitle_and_timeline: 0.1,
  accessibility_and_usability: 0.05,
  performance_and_stability: 0.05,
};

export interface M88ValidationIssue {
  issueId: string;
  validatorId: string;
  category: M88QualityCategory;
  severity: M88IssueSeverity;
  code: string;
  sceneId?: string;
  message: string;
  rootCause: string;
  recommendedAction: M88RepairActionType;
  suggestedFix?: string;
  evidenceRef?: string;
}

export interface M88ValidatorResult {
  validatorId: string;
  name: string;
  version: string;
  category: M88QualityCategory;
  executionStatus: "EXECUTED" | "FAILED_INTERNAL" | "SKIPPED";
  status: M88QualityStatus;
  /** 0..100 numeric quality score strictly computed from tested checks. */
  score: number;
  /** 0..1 proportion of checks backed by actual runtime/computational evidence (separate from score!). */
  evidenceCoverage: number;
  passedChecks: string[];
  failedChecks: string[];
  blockedChecks: string[];
  untestedChecks: string[];
  issues: M88ValidationIssue[];
  evidence: Array<{ key: string; summary: string; data?: Record<string, unknown> }>;
  durationMs: number;
  internalError?: string;
}

export interface M88ValidatorDescriptor {
  validatorId: string;
  name: string;
  version: string;
  category: M88QualityCategory;
  description: string;
  rules: string[];
  run: (exp: M87ComposedExperience, context?: M88ValidationContext) => M88ValidatorResult;
}

export interface M88ValidationContext {
  injectedValidatorErrorId?: string;
  customWeights?: Partial<M88CategoryWeights>;
}

export interface M88CategoryScoreSummary {
  category: M88QualityCategory;
  weight: number;
  score: number;
  evidenceCoverage: number;
  status: M88QualityStatus;
  validatorIds: string[];
  criticalCount: number;
  errorCount: number;
  warningCount: number;
  scoringFormulaNote: string;
}

export interface M88ReleaseGateDecision {
  decision: "APPROVED" | "APPROVED_WITH_WARNINGS" | "BLOCKED";
  criticalBlockers: M88ValidationIssue[];
  reason: string;
  overridePermitted: false;
}

export interface M88RepairAttempt {
  iteration: number;
  issueCode: string;
  sceneId?: string;
  actionType: M88RepairActionType;
  applied: boolean;
  description: string;
  revalidatedStatus: M88QualityStatus;
  resolved: boolean;
  timestamp: string;
}

export interface M88QualityReport {
  schemaVersion: typeof M88_SCHEMA_VERSION;
  reportId: string;
  experienceId: string;
  topic: string;
  domain: string;
  overallStatus: M88QualityStatus;
  weightedScore: number;
  overallEvidenceCoverage: number;
  weightsUsed: M88CategoryWeights;
  categoryScores: M88CategoryScoreSummary[];
  validatorResults: M88ValidatorResult[];
  criticalIssues: M88ValidationIssue[];
  warnings: M88ValidationIssue[];
  passedChecks: string[];
  failedChecks: string[];
  blockedChecks: string[];
  repairHistory: M88RepairAttempt[];
  releaseGate: M88ReleaseGateDecision;
  executionEnvironment: {
    nodeVersion: string;
    platform: string;
    arch: string;
    cpuCount: number;
    memoryRssMb: number;
  };
  totalDurationMs: number;
  timestamp: string;
}
