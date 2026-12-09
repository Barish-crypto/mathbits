/**
 * M4.5 — AI Director & Adaptive Video Intelligence Engine — Typed Contracts.
 *
 * Reuses M3 Knowledge, M4.2 DomainPlugins, M4.3 Orchestrator/Timeline/QC,
 * and M4.4 Scene Graph / 2D / 3D / Render Engine without duplicating them.
 */
import type { DomainId } from "../domains/types.js";
import type { M43FinalVideoMetadata, M43Orientation, M43QualityReport, M43QualityVerdict } from "../m43/types.js";
import type { M44DirectorOverrides } from "../m44/scientificMotionExtra.js";
import type { M44RenderMetrics } from "../m44/types.js";

export type M45CapabilityStatus =
  | "IMPLEMENTED"
  | "PARTIAL"
  | "EXPERIMENTAL"
  | "UNSUPPORTED"
  | "NOT_VERIFIED";

export type M45ExecutionMode =
  | "deterministic_rule_engine"
  | "skill_guided_local"
  | "host_mediated";

export type M45DecisionType =
  | "knowledge_understanding"
  | "educational_objective"
  | "narrative_strategy"
  | "visual_strategy"
  | "scene_direction"
  | "camera_direction"
  | "motion_direction"
  | "audio_direction"
  | "variant_selection"
  | "refinement_repair"
  | "final_recommendation";

export interface M45DirectorDecision {
  decisionId: string;
  decisionType: M45DecisionType;
  inputEvidence: string[];
  selectedStrategy: string;
  alternativesConsidered: string[];
  rationale: string;
  expectedOutcome: string;
  constraints: string[];
  validationRules: string[];
  /** Explicit confidence [0..1] + uncertainty note — never presented as verified scientific proof. */
  confidence: number;
  uncertaintyNote: string;
  relatedSceneIds: string[];
}

// ── Phase C: Narrative Intelligence ─────────────────────────────────────────

export type M45NarrativeStructureId =
  | "question_discovery_explanation_conclusion"
  | "problem_mechanism_solution"
  | "observation_hypothesis_experiment_result"
  | "concept_example_visualization_application"
  | "historical_development_modern_impact"
  | "abstract_analogy_formal_explanation"
  | "cause_process_effect"
  | "comparison_difference_implication";

export interface M45NarrativeSceneSpec {
  sceneId: string;
  index: number;
  stageLabel: string;
  title: string;
  explanationGoal: string;
  narrationDraft: string;
  visualFocus: string;
  claimIds: string[];
  terminologyIntroduced: string[];
  targetDurationSec: number;
}

export interface M45NarrativePlan {
  planId: string;
  topic: string;
  domainId: DomainId;
  conceptId: string;
  language: string;
  structureId: M45NarrativeStructureId;
  coreLearningObjective: string;
  audienceAssumptions: string[];
  prerequisiteKnowledge: string[];
  mainQuestion: string;
  keyConcepts: string[];
  explanationStrategy: string;
  scenes: M45NarrativeSceneSpec[];
  summary: string;
  furtherQuestions: string[];
}

export interface M45NarrativeValidationResult {
  ok: boolean;
  warnings: string[];
  errors: string[];
  repetitionScore: number;
  maxWordsPerSec: number;
}

// ── Phase D: Visual Planner ─────────────────────────────────────────────────

export type M45VisualMethod =
  | "2d_coordinate_graph"
  | "2d_geometric_construction"
  | "2d_animated_equation"
  | "2d_vector_diagram"
  | "2d_diagram_flow"
  | "3d_spatial_simulation"
  | "3d_curved_manifold_analogy"
  | "3d_molecular_process"
  | "3d_orbital_system"
  | "unsupported_domain_placeholder";

export interface M45VisualDecision {
  decisionId: string;
  conceptId: string;
  domainId: DomainId;
  visualMethod: M45VisualMethod;
  uses3D: boolean;
  simplicityJustification: string;
  sceneIds: string[];
  sourceModel: string;
  requiredAssets: string[];
  animationMethod: string;
  cameraStrategy: string;
  scientificConstraints: string[];
  limitations: string[];
  capabilityStatus: M45CapabilityStatus;
}

export interface M45VisualStrategyPlan {
  topic: string;
  domainId: DomainId;
  conceptId: string;
  primaryMethod: M45VisualMethod;
  uses3D: boolean;
  decisions: M45VisualDecision[];
}

// ── Phase E: Cinematic Directing Engine ─────────────────────────────────────

export type M45ShotType =
  | "establishing"
  | "wide"
  | "medium"
  | "close_up"
  | "extreme_close_up"
  | "detail"
  | "overhead"
  | "side_view"
  | "perspective"
  | "cross_section"
  | "diagram_view";

export type M45CameraMove =
  | "static"
  | "pan"
  | "tilt"
  | "zoom"
  | "dolly"
  | "tracking"
  | "orbit"
  | "follow_object"
  | "focus_transition";

export type M45TransitionKind =
  | "hard_cut"
  | "fade"
  | "crossfade"
  | "wipe"
  | "morph"
  | "match_cut";

export type M45PacingStyle =
  | "slow_reveal"
  | "fast_explanation"
  | "pause_for_key_concept"
  | "progressive_disclosure"
  | "comparison"
  | "before_after"
  | "repeated_demonstration";

export interface M45ShotDirection {
  sceneId: string;
  shotType: M45ShotType;
  cameraMove: M45CameraMove;
  transitionIn: M45TransitionKind;
  transitionOut: M45TransitionKind;
  pacing: M45PacingStyle;
  zoomRange: [number, number];
  rationale: string;
  clarityConstraints: string[];
}

export interface M45CinematicPlan {
  planId: string;
  shots: M45ShotDirection[];
  globalMotionConstraint: string;
}

// ── Phase F: Adaptive Scene Composer ────────────────────────────────────────

export interface M45ComposedScene {
  sceneId: string;
  index: number;
  startSec: number;
  endSec: number;
  durationSec: number;
  narrationText: string;
  wordCount: number;
  wordsPerSec: number;
  subtitleCues: Array<{ cueId: string; startSec: number; endSec: number; text: string }>;
  visualComplexity: "low" | "medium" | "high";
  claimIds: string[];
  shot: M45ShotDirection;
  operationsApplied: string[];
}

export interface M45AdaptiveComposition {
  compositionId: string;
  totalDurationSec: number;
  fps: number;
  scenes: M45ComposedScene[];
  preservedClaimIds: string[];
  operationsLog: string[];
}

// ── Phase G: Multi-Variant Generation ───────────────────────────────────────

export type M45VariantType =
  | "scientific"
  | "cinematic"
  | "conceptual"
  | "technical"
  | "documentary";

export interface M45VariantConfig {
  variantId: string;
  variantType: M45VariantType;
  label: string;
  narrativeStructure: M45NarrativeStructureId;
  pacingMultiplier: number;
  informationDensity: "low" | "medium" | "high";
  cameraIntensity: number;
  simplifyVisuals: boolean;
  directorOverrides: M44DirectorOverrides;
  seed: number;
}

export interface M45VariantOutput {
  variantId: string;
  variantType: M45VariantType;
  config: M45VariantConfig;
  m43JobId: string;
  status: string;
  narrative: M45NarrativePlan;
  visualStrategy: M45VisualStrategyPlan;
  cinematicPlan: M45CinematicPlan;
  composition: M45AdaptiveComposition;
  finalVideo: M43FinalVideoMetadata | null;
  renderMetrics: M44RenderMetrics | null;
  qcReport: M43QualityReport | null;
  evaluation: M45EvaluationReport | null;
  refinement: M45RefinementResult | null;
  traceabilityPath: string | null;
}

// ── Phase H: Video Evaluation Engine ────────────────────────────────────────

export type M45EvaluationDimension =
  | "scientific_accuracy"
  | "educational_clarity"
  | "visual_quality"
  | "narrative_quality"
  | "audiovisual_sync"
  | "technical_quality";

export type M45FindingSeverity = "critical" | "warning" | "info";

export interface M45EvaluationFinding {
  findingId: string;
  dimension: M45EvaluationDimension;
  severity: M45FindingSeverity;
  sceneId: string | "global";
  timeRangeSec: [number, number] | null;
  evidence: string;
  explanation: string;
  recommendedCorrection: string;
  autoFixable: boolean;
  verificationMethod: string;
}

export interface M45DimensionScore {
  dimension: M45EvaluationDimension;
  /** Evidence-backed score 0..100 or null when NOT_VERIFIED */
  score: number | null;
  status: M43QualityVerdict;
  hardBlocker: boolean;
  evidenceSummary: string;
}

export interface M45EvaluationReport {
  version: "m4.5";
  evaluationId: string;
  variantId: string;
  dimensions: M45DimensionScore[];
  findings: M45EvaluationFinding[];
  weakSceneIds: string[];
  hasHardBlocker: boolean;
  automatedScore: number;
  automatedVerdict: M43QualityVerdict;
  /** Human-only criteria (retention, engagement, naturalness, pedagogy) are ALWAYS NOT_VERIFIED. */
  humanReviewStatus: "NOT_VERIFIED";
  humanNotVerifiedItems: string[];
  generatedAt: string;
}

// ── Phase I: Autonomous Refinement Loop ─────────────────────────────────────

export type M45RefinementStopReason =
  | "PASS"
  | "PASS_WITH_WARNINGS"
  | "MAX_ITERATIONS_REACHED"
  | "RESOURCE_LIMIT_REACHED"
  | "UNREPAIRABLE"
  | "HUMAN_REVIEW_REQUIRED";

export interface M45RepairAction {
  actionId: string;
  findingId: string;
  targetSceneId: string | "global";
  repairKind:
    | "scene_retiming"
    | "subtitle_repair"
    | "camera_adjustment"
    | "visual_simplification"
    | "motion_boost"
    | "pacing_adjustment";
  description: string;
  preservesScientificClaims: boolean;
}

export interface M45RefinementIteration {
  iteration: number;
  weakSceneIds: string[];
  repairPlan: M45RepairAction[];
  beforeScore: number;
  afterScore: number;
  beforeWarnings: number;
  afterWarnings: number;
  beforeFreezeSegments: number | null;
  afterFreezeSegments: number | null;
  repairedJobId: string | null;
  repairedMp4Path: string | null;
  repairedSha256: string | null;
  improved: boolean;
  durationMs: number;
}

export interface M45RefinementResult {
  enabled: boolean;
  maxIterations: number;
  iterationsRun: number;
  stopReason: M45RefinementStopReason;
  beforeEvaluation: M45EvaluationReport;
  afterEvaluation: M45EvaluationReport;
  iterations: M45RefinementIteration[];
  finalJobId: string;
  finalMp4Path: string | null;
  finalSha256: string | null;
}

// ── Phase J: Variant Comparison Engine ──────────────────────────────────────

export interface M45ComparisonWeights {
  scientific_accuracy: number;
  educational_clarity: number;
  visual_quality: number;
  narrative_quality: number;
  audiovisual_sync: number;
  technical_quality: number;
  efficiency: number;
}

export interface M45ComparisonEntry {
  variantId: string;
  variantType: M45VariantType;
  weightedScore: number;
  disqualifiedByHardBlocker: boolean;
  hardBlockerReasons: string[];
  dimensionScores: Record<M45EvaluationDimension, number>;
  renderDurationMs: number;
  renderCostUsd: number;
  criticalIssues: string[];
  warnings: string[];
  tradeOffs: string[];
}

export interface M45ComparisonResult {
  version: "m4.5";
  weights: M45ComparisonWeights;
  entries: M45ComparisonEntry[];
  recommendedVariantId: string | null;
  recommendedVariantType: M45VariantType | null;
  rationale: string;
  uncertainty: string;
  generatedAt: string;
}

// ── Phase K & M: Skill Integration & Resource Intelligence ────────────────────

export interface M45SkillRoleAssignment {
  role: string;
  skillId: string;
  skillPresentOnDisk: boolean;
  executionMode: M45ExecutionMode;
  responsibility: string;
}

export interface M45ResourceBudget {
  freeLocalOnly: boolean;
  allowPaidProviders: boolean;
  maxVariants: number;
  maxRefinementIterations: number;
  maxTotalRenderMs: number;
  maxMemoryMb: number;
}

export interface M45ResourceUsage {
  cpuWallTimeMs: number;
  gpuTimeMs: number | null;
  gpuUsed: boolean;
  peakMemoryMb: number;
  totalRenderDurationMs: number;
  totalAssetBytes: number;
  renderedFrames: number;
  cachedFrames: number;
  cacheHitRate: number;
  refinementIterations: number;
  variantsRendered: number;
  paidProviderCalls: number;
  budgetExceeded: boolean;
  budgetNotes: string[];
}

// ── Central Director Plan & Persistent M4.5 Production Job ──────────────────

export interface M45DirectorPlan {
  version: "m4.5";
  planId: string;
  topic: string;
  domainId: DomainId;
  conceptId: string;
  language: string;
  orientation: M43Orientation;
  targetDurationSec: number;
  executionMode: M45ExecutionMode;
  decisions: M45DirectorDecision[];
  narrative: M45NarrativePlan;
  visualStrategy: M45VisualStrategyPlan;
  cinematicPlan: M45CinematicPlan;
  composition: M45AdaptiveComposition;
  plannedVariants: M45VariantConfig[];
  skillAssignments: M45SkillRoleAssignment[];
  resourceBudget: M45ResourceBudget;
  createdAt: string;
}

export interface M45CreateProductionInput {
  topic: string;
  language?: string;
  orientation?: M43Orientation;
  targetDurationSec?: number;
  variantTypes?: M45VariantType[];
  enableRefinement?: boolean;
  runMediaRender?: boolean;
  budget?: Partial<M45ResourceBudget>;
}

export interface M45ProductionJob {
  version: "m4.5";
  directorJobId: string;
  status: "PENDING" | "RUNNING" | "COMPLETED" | "PARTIAL" | "FAILED" | "UNSUPPORTED";
  topic: string;
  domainId: DomainId | null;
  conceptId: string | null;
  executionMode: M45ExecutionMode;
  plan: M45DirectorPlan | null;
  variants: M45VariantOutput[];
  comparison: M45ComparisonResult | null;
  selectedVariantId: string | null;
  finalVideo: M43FinalVideoMetadata | null;
  resourceUsage: M45ResourceUsage;
  error: string | null;
  workDir: string;
  createdAt: string;
  updatedAt: string;
  completedAt: string | null;
}
