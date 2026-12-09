/**
 * M5 — Autonomous Educational Video Intelligence System — Canonical Contracts.
 *
 * Strictly a video creation intelligence platform (NOT an LMS).
 * Reuses M1–M4.5 without rewriting working subsystems.
 */
import type { DomainId } from "../domains/types.js";
import type { M43FinalVideoMetadata, M43Orientation } from "../m43/types.js";
import type { M45DirectorPlan, M45ProductionJob, M45VariantType } from "../m45/types.js";

export type M5CapabilityStatus =
  | "IMPLEMENTED"
  | "PARTIAL"
  | "EXPERIMENTAL"
  | "UNSUPPORTED"
  | "NOT_VERIFIED"
  | "BLOCKED";

export type M5VerificationStatus =
  | "VERIFIED"
  | "PARTIALLY_VERIFIED"
  | "DISPUTED"
  | "UNVERIFIED"
  | "CONTRADICTED"
  | "NOT_APPLICABLE";

export type M5EpistemicLabel =
  | "established_fact"
  | "mathematical_derivation"
  | "scientific_model"
  | "approximation"
  | "analogy"
  | "hypothesis"
  | "open_question";

export type M5QaVerdict = "PASS" | "PASS_WITH_WARNINGS" | "FAILED" | "NOT_VERIFIED";

// ── Phase B: Autonomous Research ────────────────────────────────────────────

export interface M5SourceRecord {
  sourceId: string;
  title: string;
  sourceKind: "m42_domain_model" | "m3_knowledge_store" | "textbook_reference" | "computational_verification" | "internal_audit";
  uriOrPath: string;
  consulted: boolean;
  provenanceNote: string;
  retrievedAt: string;
}

export interface M5ResearchClaim {
  claimId: string;
  claimText: string;
  sourceReferences: string[];
  evidenceType: "mathematical_derivation" | "computational_simulation" | "domain_model_invariant" | "textbook_consensus" | "none";
  verificationStatus: M5VerificationStatus;
  epistemicLabel: M5EpistemicLabel;
  evidenceStrength: number; // 0..1 grounded in evidence, never LLM confidence
  relatedConcepts: string[];
  contradictoryClaimIds: string[];
  limitations: string[];
  lastVerifiedAt: string;
}

export interface M5ResearchPlan {
  planId: string;
  topic: string;
  domainId: DomainId | null;
  conceptId: string | null;
  topicDecomposition: string[];
  subtopics: string[];
  researchQuestions: string[];
  importantConcepts: string[];
  requiredEvidence: string[];
  potentialMisconceptions: string[];
  knownUncertainties: string[];
  domainDependencies: string[];
  completionCriteria: string[];
}

export interface M5ResearchRevision {
  version: number;
  timestamp: string;
  reason: string;
  claimCount: number;
  verifiedCount: number;
}

export interface M5ResearchPackage {
  version: "m5.0";
  researchId: string;
  plan: M5ResearchPlan;
  sources: M5SourceRecord[];
  claims: M5ResearchClaim[];
  contradictions: Array<{ claimA: string; claimB: string; reason: string }>;
  knowledgeGraphEdges: Array<{ from: string; relation: string; to: string }>;
  revisions: M5ResearchRevision[];
  createdAt: string;
}

// ── Phase C: Knowledge Gap Intelligence ─────────────────────────────────────

export type M5GapCategory =
  | "missing_prerequisite"
  | "incomplete_explanation"
  | "unsupported_claim"
  | "missing_mechanism"
  | "unexplained_terminology"
  | "contradictory_evidence"
  | "incomplete_causality"
  | "missing_math_step"
  | "missing_model_assumption"
  | "unsupported_domain";

export type M5GapDecisionAction =
  | "continue_production"
  | "research_more"
  | "simplify_explanation"
  | "add_visual_explanation"
  | "mark_uncertainty"
  | "block_topic";

export interface M5KnowledgeGap {
  gapId: string;
  category: M5GapCategory;
  description: string;
  severity: "critical" | "high" | "medium" | "low";
  relatedConcept: string;
  evidence: string;
  suggestedAction: string;
  blocksProduction: boolean;
}

export interface M5KnowledgeGapReport {
  version: "m5.0";
  reportId: string;
  topic: string;
  gaps: M5KnowledgeGap[];
  blockingGapCount: number;
  decision: M5GapDecisionAction;
  decisionRationale: string;
  generatedAt: string;
}

// ── Phase D: Educational Explanation Intelligence ───────────────────────────

export type M5ExplanationStrategyId =
  | "first_principles"
  | "step_by_step_derivation"
  | "visual_analogy"
  | "concrete_example"
  | "mathematical_proof"
  | "mechanism_explanation"
  | "comparative_explanation"
  | "historical_development"
  | "simulation_based"
  | "cause_and_effect"
  | "experimental_explanation";

export interface M5ExplanationStep {
  stepIndex: number;
  title: string;
  epistemicLabel: M5EpistemicLabel;
  conceptFocus: string;
  explanationSummary: string;
  supportingClaimIds: string[];
  visualRequirement: string;
}

export interface M5ExplanationPlan {
  version: "m5.0";
  planId: string;
  targetConcept: string;
  domainId: DomainId;
  requiredPrerequisites: string[];
  primaryStrategy: M5ExplanationStrategyId;
  secondaryStrategies: M5ExplanationStrategyId[];
  supportingEvidenceIds: string[];
  mathematicalRequirements: string[];
  visualRequirements: string[];
  commonMisconceptions: string[];
  knownLimitations: string[];
  validationCriteria: string[];
  steps: M5ExplanationStep[];
  preservesScientificMeaning: boolean;
}

// ── Phase E: Autonomous Production Planning ─────────────────────────────────

export interface M5ProductionDecision {
  decisionId: string;
  stage: string;
  inputs: string[];
  selectedOption: string;
  alternatives: string[];
  reasoning: string;
  constraints: string[];
  evidenceReferences: string[];
  expectedResult: string;
  validationMethod: string;
}

export interface M5AutonomousProductionPlan {
  version: "m5.0";
  planId: string;
  topic: string;
  domainId: DomainId;
  conceptId: string;
  educationalObjective: string;
  narrativeStrategy: string;
  visualStrategy: string;
  animationMethod: string;
  cameraStrategy: string;
  audioStrategy: string;
  targetDurationSec: number;
  orientation: M43Orientation;
  variantTypes: M45VariantType[];
  qualityRequirements: string[];
  resourceBudget: M5ResourceBudget;
  decisions: M5ProductionDecision[];
  schemaValidated: boolean;
  createdAt: string;
}

// ── Phase F: Multi-Agent Research & Production ──────────────────────────────

export type M5AgentRole =
  | "research_agent"
  | "scientific_verification_agent"
  | "mathematics_agent"
  | "domain_expert_agent"
  | "educational_explanation_agent"
  | "script_agent"
  | "visual_planning_agent"
  | "animation_agent"
  | "production_agent"
  | "independent_qa_agent";

export type M5AgentExecutionMode =
  | "local_deterministic"
  | "host_mediated"
  | "prepared_only";

export interface M5AgentTaskContract {
  taskId: string;
  role: M5AgentRole;
  canonicalSkillId: string;
  dependencies: string[];
  inputArtifacts: string[];
  expectedOutputSchema: string;
  allowedOperations: string[];
  timeoutMs: number;
  requiresIndependentReviewBy: M5AgentRole | null;
}

export interface M5AgentExecutionReceipt {
  receiptId: string;
  taskId: string;
  role: M5AgentRole;
  canonicalSkillId: string;
  executionMode: M5AgentExecutionMode;
  realHostSubagent: boolean;
  status: "COMPLETED" | "FAILED" | "CANCELLED" | "SKIPPED";
  startedAt: string;
  endedAt: string;
  durationMs: number;
  outputArtifacts: string[];
  reviewedByRole: M5AgentRole | null;
  reviewApproved: boolean | null;
  notes: string;
}

export interface M5AgentDisagreement {
  disagreementId: string;
  agentA: M5AgentRole;
  agentB: M5AgentRole;
  topic: string;
  summary: string;
  supervisorResolution: string;
  recordedAt: string;
}

export interface M5MultiAgentRunRecord {
  runId: string;
  executionMode: M5AgentExecutionMode;
  waves: string[][];
  contracts: M5AgentTaskContract[];
  receipts: M5AgentExecutionReceipt[];
  disagreements: M5AgentDisagreement[];
  selfApprovalViolations: number;
  supervisorDecision: "APPROVED" | "APPROVED_WITH_WARNINGS" | "REJECTED";
}

// ── Phase G: Continuous Production Intelligence ─────────────────────────────

export interface M5HistoricalJobSample {
  sourceMilestone: "m4.3" | "m4.5" | "m5.0";
  jobId: string;
  topic: string;
  domainId: string;
  conceptId: string;
  variantType: string;
  visualMethod: string;
  uses3D: boolean;
  qcVerdict: string;
  warnings: string[];
  failures: string[];
  renderDurationMs: number;
  refinementIterations: number;
  sha256: string | null;
}

export interface M5ProductionIntelligenceReport {
  version: "m5.0";
  generatedAt: string;
  samplesAnalyzed: number;
  audienceAnalyticsConnected: false; // Strictly honest — never claim audience learning
  audienceDisclaimer: string;
  domainSuccessRates: Record<string, { total: number; passCount: number; warningCount: number; failCount: number }>;
  frequentQcFindings: Array<{ pattern: string; count: number; affectedDomains: string[] }>;
  visualStrategyPerformance: Record<string, { count: number; avgRenderMs: number; cleanPassRate: number }>;
  repairEffectiveness: { totalRefinements: number; cleanAfterRefinement: number };
  recommendations: string[];
}

// ── Phase H: Evidence-Based Strategy Optimization ───────────────────────────

export interface M5StrategyVersion {
  strategyId: string;
  version: number;
  lane: "production" | "experimental";
  name: string;
  config: {
    defaultVariants: M45VariantType[];
    targetDurationSec: number;
    cameraIntensity: number;
    motionBoost: number;
    maxRefinementIterations: number;
  };
  createdAt: string;
}

export interface M5ControlledExperiment {
  experimentId: string;
  baselineStrategyId: string;
  candidateStrategyId: string;
  datasetSampleCount: number;
  minRequiredSamples: number;
  evaluationMetric: string;
  baselineMetricValue: number;
  candidateMetricValue: number;
  delta: number;
  confidenceInterval95: [number, number] | null;
  regressionDetected: boolean;
  promotionDecision: "PROMOTE" | "HOLD_INSUFFICIENT_EVIDENCE" | "REJECT_REGRESSION" | "REJECT_NO_GAIN";
  uncertaintyNote: string;
  createdAt: string;
}

// ── Phase I: Versioned Experiment Memory ────────────────────────────────────

export interface M5ExperimentMemoryRecord {
  memoryVersion: number;
  experimentId: string;
  jobId: string;
  topic: string;
  domainId: DomainId | null;
  conceptId: string | null;
  researchQuestion: string;
  hypothesis: string;
  productionConfig: Record<string, unknown>;
  inputArtifacts: string[];
  outputArtifacts: string[];
  evaluationCriteria: string[];
  outcome: "SUCCESS" | "PARTIAL" | "FAILED" | "BLOCKED";
  qaVerdict: M5QaVerdict;
  sha256: string | null;
  failures: string[];
  limitations: string[];
  evidenceBackedLessons: string[];
  recordedAt: string;
}

// ── Phase K: Independent Quality Intelligence ───────────────────────────────

export type M5IndependentQaDimension =
  | "scientific"
  | "educational"
  | "visual"
  | "audio"
  | "technical"
  | "autonomy";

export interface M5IndependentQaCheck {
  checkId: string;
  dimension: M5IndependentQaDimension;
  status: M5QaVerdict;
  hardBlocker: boolean;
  evidence: string;
}

export interface M5IndependentQaReport {
  version: "m5.0";
  qaId: string;
  jobId: string;
  checks: M5IndependentQaCheck[];
  dimensionVerdicts: Record<M5IndependentQaDimension, M5QaVerdict>;
  hasHardBlocker: boolean;
  overallAutomatedVerdict: M5QaVerdict;
  humanReviewStatus: "NOT_VERIFIED";
  humanOnlyItems: string[];
  generatedAt: string;
}

// ── Phase L: Self-Improvement Safety & Audit ────────────────────────────────

export interface M5AuditLogEntry {
  seq: number;
  timestamp: string;
  actor: string;
  action: string;
  target: string;
  allowed: boolean;
  reason: string;
  prevHash: string;
  entryHash: string;
}

// ── Phase N: Resource Intelligence ──────────────────────────────────────────

export interface M5ResourceBudget {
  freeLocalOnly: true;
  allowPaidProviders: false;
  maxVariants: number;
  maxRefinementIterations: number;
  maxTotalRenderMs: number;
  maxMemoryMb: number;
  maxAgentConcurrency: number;
}

export interface M5ResourceTelemetry {
  cpuWallTimeMs: number;
  gpuTimeMs: number | null;
  gpuUsed: false;
  peakMemoryMb: number;
  renderDurationMs: number;
  diskBytesWritten: number;
  renderedFrames: number;
  cachedFrames: number;
  paidProviderCalls: 0;
  budgetExceeded: boolean;
}

// ── Phase J: Unified 16-Stage Autonomous Workflow ───────────────────────────

export const M5_WORKFLOW_STAGES = [
  "topic",
  "research",
  "knowledge_gap_analysis",
  "evidence_verification",
  "explanation_planning",
  "production_planning",
  "ai_director",
  "storyboard",
  "visualization",
  "animation",
  "narration",
  "rendering",
  "quality_evaluation",
  "autonomous_refinement",
  "independent_validation",
  "final_video_package",
] as const;

export type M5WorkflowStageId = (typeof M5_WORKFLOW_STAGES)[number];

export interface M5WorkflowStageRecord {
  stageId: M5WorkflowStageId;
  status: "PENDING" | "RUNNING" | "COMPLETED" | "FAILED" | "CANCELLED" | "SKIPPED" | "BLOCKED";
  startedAt: string | null;
  endedAt: string | null;
  durationMs: number | null;
  attempts: number;
  artifactPaths: string[];
  error: string | null;
}

export interface M5AutonomousRunInput {
  topic: string;
  language?: string;
  orientation?: M43Orientation;
  targetDurationSec?: number;
  variantTypes?: M45VariantType[];
  runMediaRender?: boolean;
  enableRefinement?: boolean;
  budget?: Partial<M5ResourceBudget>;
}

export interface M5AutonomousRunRecord {
  version: "m5.0";
  jobId: string;
  status: "PENDING" | "RUNNING" | "COMPLETED" | "PARTIAL" | "FAILED" | "BLOCKED" | "CANCELLED";
  topic: string;
  domainId: DomainId | null;
  conceptId: string | null;
  stages: Record<M5WorkflowStageId, M5WorkflowStageRecord>;
  research: M5ResearchPackage | null;
  knowledgeGaps: M5KnowledgeGapReport | null;
  explanation: M5ExplanationPlan | null;
  productionPlan: M5AutonomousProductionPlan | null;
  directorPlan: M45DirectorPlan | null;
  directorJob: M45ProductionJob | null;
  agentRun: M5MultiAgentRunRecord | null;
  independentQa: M5IndependentQaReport | null;
  finalVideo: M43FinalVideoMetadata | null;
  artifactManifest: Array<{ name: string; path: string; sha256: string; sizeBytes: number }>;
  resourceTelemetry: M5ResourceTelemetry;
  cancelRequested: boolean;
  workDir: string;
  error: string | null;
  createdAt: string;
  updatedAt: string;
  completedAt: string | null;
}
