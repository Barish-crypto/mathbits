/**
 * M7.4 — Adaptive Explanation Intelligence Engine Typed Contracts (Phases B–Q)
 *
 * Non-negotiable honesty invariants:
 * - NOT an LMS (no student management, classrooms, grades, or learner accounts).
 * - Never sacrifice scientific accuracy for simplicity; scientific accuracy is a HARD GATE.
 * - Never invent evidence, historical events, experiments, or fake viewer comprehension metrics.
 * - Never present an analogy as scientific proof; always document similarity, differences & failure points.
 * - Never silently omit equation terms or assumptions when simplifying.
 * - Visual representations reflect actual M4.2/M4.4 capability statuses honestly.
 */

export const M74_SCHEMA_VERSION = "m7.4.v1" as const;

export const M74_AUDIENCE_LEVELS = [
  "CHILD",
  "BEGINNER",
  "GENERAL_PUBLIC",
  "HIGH_SCHOOL",
  "UNIVERSITY",
  "PROFESSIONAL",
  "RESEARCHER",
  "EXPERT",
] as const;
export type M74AudienceLevel = (typeof M74_AUDIENCE_LEVELS)[number];

export const M74_EXPLANATION_DEPTHS = [
  "VERY_SIMPLE",
  "SIMPLE",
  "STANDARD",
  "DETAILED",
  "ADVANCED",
  "EXPERT_LEVEL",
] as const;
export type M74ExplanationDepth = (typeof M74_EXPLANATION_DEPTHS)[number];

export const M74_STRATEGIES = [
  "INTUITIVE_FIRST",
  "CONCRETE_TO_ABSTRACT",
  "QUESTION_DRIVEN",
  "PROBLEM_SOLUTION",
  "VISUAL_DISCOVERY",
  "MATHEMATICAL_DERIVATION",
  "EXPERIMENTAL_INQUIRY",
  "MECHANISM_FIRST",
  "COMPARATIVE_EXPLANATION",
  "HISTORICAL_DISCOVERY",
  "SYSTEMS_THINKING",
  "CASE_STUDY",
] as const;
export type M74StrategyId = (typeof M74_STRATEGIES)[number];

export const M74_PROGRESSIVE_LEVELS = [
  "L1_INTUITION",
  "L2_CONCRETE_EXAMPLE",
  "L3_MECHANISM",
  "L4_STRUCTURE",
  "L5_FORMALIZATION",
  "L6_APPLICATION",
  "L7_LIMITATIONS",
  "L8_DEEP_CONNECTIONS",
] as const;
export type M74ProgressiveLevel = (typeof M74_PROGRESSIVE_LEVELS)[number];

export const M74_STYLES = [
  "SIMPLE",
  "VISUAL",
  "INTUITIVE",
  "MATHEMATICAL",
  "SCIENTIFIC",
  "DOCUMENTARY",
  "EXPERIMENTAL",
  "CINEMATIC",
  "TECHNICAL",
  "DEEP_DIVE",
] as const;
export type M74StyleId = (typeof M74_STYLES)[number];

export const M74_REPRESENTATIONS = [
  "TEXT",
  "DIAGRAM",
  "FLOWCHART",
  "GRAPH",
  "MATHEMATICAL_EQUATION",
  "TIMELINE",
  "COMPARISON_TABLE",
  "ANIMATION_2D",
  "ANIMATION_3D",
  "PHYSICAL_SIMULATION",
  "DATA_VISUALIZATION",
  "MOLECULAR_VISUALIZATION",
  "SPATIAL_VISUALIZATION",
  "INTERACTIVE_DEMONSTRATION",
  "ALGORITHM_VISUALIZATION",
  "REAL_WORLD_FOOTAGE",
] as const;
export type M74RepresentationType = (typeof M74_REPRESENTATIONS)[number];

export const M74_EXAMPLE_TYPES = [
  "EVERYDAY",
  "PHYSICAL_DEMONSTRATION",
  "NUMERICAL",
  "MATHEMATICAL",
  "HISTORICAL_CASE",
  "SCIENTIFIC_EXPERIMENT",
  "ENGINEERING_APPLICATION",
  "COMPUTATIONAL",
  "THOUGHT_EXPERIMENT",
  "REAL_WORLD_CASE_STUDY",
] as const;
export type M74ExampleType = (typeof M74_EXAMPLE_TYPES)[number];

export const M74_ANALOGY_CATEGORIES = [
  "MECHANICAL",
  "BIOLOGICAL",
  "EVERYDAY",
  "SPATIAL",
  "MATHEMATICAL",
  "INFORMATION_BASED",
  "ECONOMIC",
  "PHYSICAL",
] as const;
export type M74AnalogyCategory = (typeof M74_ANALOGY_CATEGORIES)[number];

export const M74_QUALITY_DIMENSIONS = [
  "SCIENTIFIC_ACCURACY",
  "CONCEPTUAL_CLARITY",
  "LOGICAL_PROGRESSION",
  "PREREQUISITE_COVERAGE",
  "EXAMPLE_RELEVANCE",
  "ANALOGY_VALIDITY",
  "MISCONCEPTION_PREVENTION",
  "MATHEMATICAL_CORRECTNESS",
  "VISUAL_SUITABILITY",
  "NARRATION_SUITABILITY",
  "PACING",
  "AUDIENCE_ALIGNMENT",
  "UNCERTAINTY_COMMUNICATION",
  "LEARNING_OBJECTIVE_COVERAGE",
] as const;
export type M74QualityDimension = (typeof M74_QUALITY_DIMENSIONS)[number];

export type M74EstimateProvenance =
  | "DETERMINISTIC_COMPUTED"
  | "RULE_BASED_ESTIMATE"
  | "MODEL_JUDGMENT"
  | "UNKNOWN";

export type M74PlanStatus = "APPROVED" | "APPROVED_WITH_QUALIFIERS" | "NEEDS_REVISION" | "BLOCKED_SCIENTIFIC_GATE";

export interface M74AudienceProfile {
  audience_level: M74AudienceLevel;
  explanation_depth: M74ExplanationDepth;
  custom_description: string | null;
  was_defaulted: boolean;
  default_disclosure: string | null;
  prior_knowledge_assumed: string[];
  vocabulary_tier: "EVERYDAY" | "FOUNDATIONAL_SCIENCE" | "ACADEMIC" | "SPECIALIST";
  mathematical_prerequisites: string[];
  abstraction_ceiling: "CONCRETE" | "SEMI_ABSTRACT" | "ABSTRACT" | "HIGHLY_FORMAL";
  technical_depth: "LOW" | "MODERATE" | "HIGH" | "RESEARCH";
  desired_learning_outcome: string;
  language: string;
  available_duration_sec: number;
  respect_note: string;
}

export interface M74ConceptDifficultyFactor {
  factor:
    | "ABSTRACTION"
    | "PREREQUISITE_DEPTH"
    | "MATHEMATICAL_DEMAND"
    | "VOCABULARY_COMPLEXITY"
    | "CONCEPTUAL_NOVELTY"
    | "INTERACTING_VARIABLES"
    | "SPATIAL_REASONING"
    | "TEMPORAL_REASONING"
    | "COUNTERINTUITIVE_BEHAVIOR"
    | "MISCONCEPTION_RISK";
  estimate_0_to_1: number;
  provenance: M74EstimateProvenance;
  rationale: string;
}

export interface M74DifficultyProfile {
  overall_band: "LOW" | "MODERATE" | "HIGH" | "VERY_HIGH";
  composite_estimate_0_to_1: number;
  provenance_disclaimer: string;
  factors: M74ConceptDifficultyFactor[];
  main_difficulty_sources: string[];
  prerequisite_gaps_for_audience: string[];
  suggested_explanation_sequence: string[];
  recommended_representations: M74RepresentationType[];
}

export interface M74ExampleItem {
  example_id: string;
  example_type: M74ExampleType;
  reality_class: "REAL_DOCUMENTED" | "HYPOTHETICAL_ILLUSTRATIVE" | "COMPUTATIONALLY_GENERATED";
  purpose: string;
  concept_id: string;
  domain: string;
  title: string;
  description: string;
  source_or_derivation: string;
  assumptions: string[];
  conditions: string[];
  expected_result: string;
  computed_check?: {
    executed: boolean;
    expression: string;
    computed_value: string;
    matches_expected: boolean;
  };
  limitations: string[];
  verification_status: "COMPUTATIONALLY_VERIFIED" | "EVIDENCE_LINKED" | "ILLUSTRATIVE_UNVERIFIED" | "REJECTED";
}

export interface M74AnalogyItem {
  analogy_id: string;
  category: M74AnalogyCategory;
  target_concept: string;
  familiar_source_concept: string;
  similarity_mapping: Array<{ source_feature: string; target_feature: string }>;
  differences: string[];
  applicable_conditions: string[];
  known_failure_points: string[];
  misconceptions_it_may_create: string[];
  scientific_validation: {
    status: "VALID_WITH_BOUNDARIES" | "INVALID_MISREPRESENTED_AS_MECHANISM";
    m73_case_id: string | null;
    note: string;
  };
  recommended_duration_sec: number;
  visual_representation: M74RepresentationType;
  never_replaces_mechanism_notice: string;
}

export interface M74MisconceptionItem {
  misconception_id: string;
  concept_id: string;
  misconception_statement: string;
  prevalence_classification: "SOURCED_LITERATURE" | "POTENTIAL_CONCEPTUAL_MISUNDERSTANDING";
  why_attractive: string;
  why_wrong_or_incomplete: string;
  correct_explanation: string;
  evidence_references: string[];
  m73_validation_case_id: string | null;
  recommended_visual_demonstration: string;
  recommended_corrective_narration: string;
}

export interface M74EquationSpec {
  equation_id: string;
  concept_id: string;
  label: string;
  formulation_tier: "SIMPLIFIED_QUALIFIED" | "STANDARD" | "RIGOROUS";
  expression: string;
  describes: string;
  symbols: Array<{ symbol: string; meaning: string; unit: string }>;
  assumptions: string[];
  omitted_terms_or_conditions: string[];
  reasoning_behind_equation: string;
  when_it_applies: string[];
  when_it_does_not_apply: string[];
  numerical_example: string | null;
  dimensional_check_passed: boolean | null;
  m73_case_id: string | null;
}

export interface M74VisualRecommendation {
  segment_id: string;
  concept_id: string;
  selected_representation: M74RepresentationType;
  m42_capability_status: "IMPLEMENTED" | "PARTIAL" | "EXPERIMENTAL" | "UNSUPPORTED";
  reason_for_selection: string;
  alternative_representation: M74RepresentationType;
  required_assets: string[];
  motion_requirements: string;
  information_density: "LOW" | "MEDIUM" | "HIGH";
  visual_complexity: "LOW" | "MEDIUM" | "HIGH";
  estimated_rendering_cost: "FREE_LOCAL_LOW" | "FREE_LOCAL_MEDIUM" | "UNSUPPORTED_LOCALLY";
  accessibility_considerations: string[];
}

export interface M74PacingReport {
  estimated_total_duration_sec: number;
  target_duration_sec: number;
  new_concepts_count: number;
  max_prerequisite_depth: number;
  equation_density_per_min: number;
  estimated_narration_wpm: number;
  scene_transitions_per_min: number;
  detected_issues: Array<{
    issue_type:
      | "TOO_MANY_CONCEPTS"
      | "UNEXPLAINED_TERMS"
      | "OVERLOADED_SCENE"
      | "FAST_EQUATION_TRANSITION"
      | "REDUNDANT_EXPLANATION"
      | "STALLED_PROGRESS"
      | "EXCESSIVE_VISUAL_COMPLEXITY";
    severity: "INFO" | "WARNING" | "HIGH";
    segment_id: string | null;
    description: string;
    recommendation: string;
  }>;
  recommendations: string[];
  honest_measurement_disclaimer: string;
}

export interface M74QualityDimensionScore {
  dimension: M74QualityDimension;
  score_0_to_1: number;
  passed: boolean;
  is_hard_gate: boolean;
  evaluation_method: "M73_DETERMINISTIC_VERIFICATION" | "STRUCTURAL_RULE_CHECK" | "HEURISTIC_ESTIMATE";
  evidence: string[];
  reason: string;
  confidence_limitations: string;
  blocking_issues: string[];
}

export interface M74QualityReport {
  scientific_accuracy_hard_gate_passed: boolean;
  overall_status: M74PlanStatus;
  weighted_structural_score_0_to_1: number;
  dimensions: M74QualityDimensionScore[];
  blocking_issues: string[];
  disclaimer: string;
}

export interface M74RefinementRecord {
  iteration: number;
  version_before: number;
  version_after: number;
  detected_weakness: string;
  root_cause: string;
  correction_strategy: string;
  affected_segment_ids: string[];
  revalidated_with_m73: boolean;
  score_before: number;
  score_after: number;
  accepted: boolean;
  reason: string;
}

export interface ExplanationSegment {
  segment_id: string;
  concept_id: string;
  purpose: string;
  explanation_level: M74ProgressiveLevel;
  strategy_used: M74StrategyId;
  key_message: string;
  prerequisite: string[];
  explanation_text: string;
  example: M74ExampleItem | null;
  analogy_id: string | null;
  equation_ids: string[];
  visual_representation: M74VisualRecommendation;
  narration_intent: {
    tone: string;
    target_wpm: number;
    pause_after_equation_sec: number;
    key_terms_defined: string[];
  };
  evidence_links: string[];
  validation_links: string[];
  difficulty: "LOW" | "MODERATE" | "HIGH";
  estimated_duration: number;
  transition_to_next: string;
}

export interface M74CreateConfig {
  mode?: "auto" | "custom";
  audience_level?: M74AudienceLevel;
  explanation_depth?: M74ExplanationDepth;
  custom_audience_description?: string;
  primary_style?: M74StyleId;
  secondary_styles?: M74StyleId[];
  preferred_strategies?: M74StrategyId[];
  math_depth?: "NONE" | "INTUITIVE" | "STANDARD" | "RIGOROUS";
  example_intensity?: "LIGHT" | "BALANCED" | "RICH";
  analogy_preference?: "NONE" | "CAREFUL_BOUNDED" | "PROMINENT_BOUNDED";
  visual_preference?: "AUTO" | "DIAGRAM_FIRST" | "ANIMATION_FIRST" | "SIMULATION_FIRST";
  pacing_preference?: "RELAXED" | "BALANCED" | "DENSE";
  misconception_coverage?: "ESSENTIAL" | "COMPREHENSIVE";
}

export interface M74GenerateRequest {
  topic: string;
  domain?: string;
  language?: string;
  duration_sec?: number;
  research_run_id?: string | null;
  config?: M74CreateConfig;
  max_refinement_iterations?: number;
  /** Optional negative/adversarial claim injection for testing scientific hard gate */
  injected_claims_for_validation?: Array<{
    claim: string;
    claim_type?: string;
    structured_input?: Record<string, unknown>;
  }>;
  /** Optional injected analogy check */
  injected_analogy?: {
    source_concept: string;
    target_concept: string;
    claims_literal_mechanism?: boolean;
  };
  owner_id?: string;
  job_id?: string;
  idempotency_key?: string;
  persist?: boolean;
}

export interface ExplanationPlan {
  schema_version: typeof M74_SCHEMA_VERSION;
  explanation_id: string;
  topic_id: string;
  topic: string;
  domain: string;
  audience_profile: M74AudienceProfile;
  learning_objectives: string[];
  prerequisite_concepts: Array<{ concept_id: string; name: string; required_for: string[] }>;
  core_concepts: Array<{ concept_id: string; name: string; summary: string; m71_canonical_id?: string }>;
  concept_dependencies: Array<{ from: string; to: string; relation: string }>;
  explanation_strategy: {
    primary_strategy: M74StrategyId;
    secondary_strategies: M74StrategyId[];
    justification: string;
    m45_narrative_alignment: string;
    selected_styles: M74StyleId[];
    selected_progressive_levels: M74ProgressiveLevel[];
  };
  difficulty_profile: M74DifficultyProfile;
  narrative_structure: {
    m45_structure_id: string;
    hook_question: string;
    arc_stages: string[];
    closing_synthesis: string;
  };
  examples: M74ExampleItem[];
  analogies: M74AnalogyItem[];
  visual_recommendations: M74VisualRecommendation[];
  equations: M74EquationSpec[];
  misconceptions: M74MisconceptionItem[];
  evidence_references: Array<{ evidence_id: string; source_id?: string; summary: string; provenance: string }>;
  scientific_validation_references: Array<{
    reasoning_case_id: string;
    claim: string;
    verdict: string;
    downstream_action: string;
    counterexamples_count: number;
  }>;
  uncertainty_notes: string[];
  limitations: string[];
  explanation_segments: ExplanationSegment[];
  pacing_report: M74PacingReport;
  assessment_checks: Array<{
    check_id: string;
    concept_id: string;
    prompt: string;
    target_misconception_or_objective: string;
    expected_reasoning_key: string;
  }>;
  quality_report: M74QualityReport;
  refinement_history: M74RefinementRecord[];
  m4_m6_handoff: {
    m43_script_guidance: string[];
    m45_director_strategy: string;
    m67_recommended_template_family: string;
    canonical_skills_used: string[];
    can_proceed_to_video: boolean;
    required_on_screen_disclaimers: string[];
  };
  m62_workflow: {
    workflow_id: string;
    dag_valid: boolean;
    node_count: number;
    validation_errors: string[];
  };
  persistence: {
    m64_artifact_id: string | null;
    m64_content_hash: string | null;
    m65_claim_ids: string[];
    m68_trace_id: string | null;
  };
  version: number;
  status: M74PlanStatus;
  owner_id: string;
  created_at: string;
}
