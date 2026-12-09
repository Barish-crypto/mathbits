/**
 * M7.1 — Universal Topic Understanding Engine Typed Contracts (Phases B–L).
 *
 * Non-negotiable honesty invariants:
 * - Preserves `original_input` verbatim; never silently alters user intent.
 * - Never claims an unsupported domain or M4 renderer is IMPLEMENTED.
 * - Separates measured facts, deterministic structural estimates, model judgments,
 *   and unknown information; never presents heuristic/LLM confidence as probability.
 * - Distinguishes GENUINE_KNOWLEDGE_GAP from UNRESEARCHED_INFORMATION.
 * - Never fabricates sources, citations, or host-agent execution receipts.
 */

export const M71_SCHEMA_VERSION = "m7.1.v1" as const;

// ── Phase B: Topic Interpretation ──────────────────────────────────────────

export const M71_TOPIC_TYPES = [
  "CONCEPT",
  "PROCESS",
  "SYSTEM",
  "ALGORITHM",
  "MATHEMATICAL_OBJECT",
  "PHYSICAL_PHENOMENON",
  "CHEMICAL_PROCESS",
  "BIOLOGICAL_PROCESS",
  "HISTORICAL_EVENT",
  "THEORY",
  "MODEL",
  "COMPARISON",
  "PROBLEM",
  "EXPERIMENT",
  "INTERDISCIPLINARY_TOPIC",
  "UNKNOWN",
] as const;
export type M71TopicType = (typeof M71_TOPIC_TYPES)[number];

export const M71_INTENT_CATEGORIES = [
  "UNDERSTAND_WHAT",
  "UNDERSTAND_HOW",
  "UNDERSTAND_WHY",
  "LEARN_CALCULATION",
  "COMPARE_THEORIES",
  "VISUALIZE_ABSTRACT",
  "SIMULATE_PROCESS",
  "HISTORICAL_DEVELOPMENT",
  "EXPLORE_INTERDISCIPLINARY",
  "GENERAL_EXPLANATION",
] as const;
export type M71IntentCategory = (typeof M71_INTENT_CATEGORIES)[number];

export const M71_SCOPE_LEVELS = [
  "INTRODUCTORY",
  "INTERMEDIATE",
  "ADVANCED",
  "EXPERT",
  "RESEARCH_LEVEL",
] as const;
export type M71ScopeLevel = (typeof M71_SCOPE_LEVELS)[number];

export const M71_SCOPE_PROBLEMS = [
  "TOO_BROAD",
  "TOO_NARROW",
  "AMBIGUOUS",
  "UNDERSPECIFIED",
  "CONTRADICTORY",
  "UNBOUNDED",
] as const;
export type M71ScopeProblem = (typeof M71_SCOPE_PROBLEMS)[number];

export const M71_COMPLEXITY_CATEGORIES = [
  "VERY_LOW",
  "LOW",
  "MEDIUM",
  "HIGH",
  "VERY_HIGH",
  "UNKNOWN",
] as const;
export type M71ComplexityCategory = (typeof M71_COMPLEXITY_CATEGORIES)[number];

export type M71AbstractionLevel = "CONCRETE" | "SEMI_ABSTRACT" | "ABSTRACT" | "HIGHLY_FORMAL" | "UNKNOWN";

export type M71UnderstandingStatus =
  | "UNDERSTOOD"
  | "UNDERSTOOD_WITH_UNCERTAINTIES"
  | "NEEDS_CLARIFICATION"
  | "PARTIAL"
  | "UNKNOWN";

export type M71CapabilityStatus = "IMPLEMENTED" | "PARTIAL" | "EXPERIMENTAL" | "UNSUPPORTED";

export interface M71AmbiguityReport {
  is_ambiguous: boolean;
  level: "NONE" | "LOW" | "MODERATE" | "HIGH";
  clarification_required: boolean;
  clarification_questions: string[];
  alternate_interpretations: Array<{
    interpretation: string;
    domain_id: string;
    rationale: string;
  }>;
  scope_problems: M71ScopeProblem[];
}

export interface M71ConfidenceBreakdown {
  /** Transparent qualitative / structural score in [0, 1] — NOT a statistical probability */
  structural_heuristic_score: number;
  basis: "DETERMINISTIC_STRUCTURAL" | "HYBRID_LOCAL_MODEL" | "INSUFFICIENT_SIGNAL";
  disclaimer: string;
  factors: Array<{ factor: string; contribution: number; basis: "MEASURED" | "STRUCTURAL_ESTIMATE" | "UNKNOWN" }>;
}

export interface TopicUnderstanding {
  topic_id: string;
  original_input: string;
  normalized_topic: string;
  topic_summary: string;
  primary_domain: string;
  secondary_domains: string[];
  subdomains: string[];
  topic_type: M71TopicType;
  user_intent: {
    primary_intent: M71IntentCategory;
    secondary_intents: M71IntentCategory[];
    description: string;
    goal_statement: string;
  };
  learning_objectives: string[];
  target_audience: string;
  assumed_knowledge: string[];
  complexity: M71ComplexityCategory;
  abstraction_level: M71AbstractionLevel;
  scope: {
    level: M71ScopeLevel;
    problems: M71ScopeProblem[];
    recommended_focus: string;
  };
  language: string;
  ambiguity: M71AmbiguityReport;
  confidence: M71ConfidenceBreakdown;
  unresolved_questions: string[];
  understanding_status: M71UnderstandingStatus;
}

// ── Phase D: Universal Domain Intelligence ─────────────────────────────────

export interface UniversalDomainDefinition {
  domain_id: string;
  name: string;
  description: string;
  parent_domain: string | null;
  subdomains: string[];
  typical_concepts: string[];
  common_notation: string[];
  common_reasoning_methods: string[];
  typical_models: string[];
  supported_visual_representations: M71RepresentationType[];
  validation_requirements: string[];
  /** Grounded directly in actual M4.2/M4.4 capability status */
  capability_status: M71CapabilityStatus;
  m42_domain_id: string | null;
  keywords: string[];
}

export interface CrossDomainRelationship {
  from_domain: string;
  to_domain: string;
  relationship: string;
  basis: string;
  uncertain: boolean;
}

export interface DomainClassificationResult {
  primary_domain: {
    domain_id: string;
    name: string;
    capability_status: M71CapabilityStatus;
    m42_domain_id: string | null;
    m42_concept_id: string | null;
    matched_signals: string[];
    structural_score: number;
  };
  supporting_domains: Array<{
    domain_id: string;
    name: string;
    capability_status: M71CapabilityStatus;
    matched_signals: string[];
    structural_score: number;
  }>;
  subdomains: string[];
  cross_domain_relationships: CrossDomainRelationship[];
  is_interdisciplinary: boolean;
  classification_uncertain: boolean;
  uncertainty_reasons: string[];
}

// ── Phase E & F: Concept Decomposition & Prerequisite Graph ────────────────

export const M71_CONCEPT_RELATIONSHIP_TYPES = [
  "IS_A",
  "PART_OF",
  "DEPENDS_ON",
  "CAUSES",
  "PRODUCES",
  "TRANSFORMS_INTO",
  "CONTRASTS_WITH",
  "GENERALIZES",
  "SPECIALIZES",
  "REPRESENTS",
  "MEASURED_BY",
  "GOVERNED_BY",
] as const;
export type M71ConceptRelationshipType = (typeof M71_CONCEPT_RELATIONSHIP_TYPES)[number];

export interface DecomposedConcept {
  concept_id: string;
  canonical_name: string;
  aliases: string[];
  definition: string;
  domain: string;
  subdomain: string;
  abstraction_level: M71AbstractionLevel;
  complexity: M71ComplexityCategory;
  prerequisite_concepts: string[];
  related_concepts: string[];
  parent_concepts: string[];
  child_concepts: string[];
  misconceptions: string[];
  examples: string[];
  non_examples: string[];
  notation: string[];
  validation_requirements: string[];
  evidence_references: Array<{
    ref_id: string;
    status: "LOCAL_M42_MODEL" | "UNRESEARCHED_REQUIRES_M72" | "USER_SUPPLIED";
    note: string;
  }>;
  requires_formal_derivation: boolean;
  can_explain_independently: boolean;
}

export interface ConceptRelationshipEdge {
  from_concept_id: string;
  to_concept_id: string;
  relation_type: M71ConceptRelationshipType;
  basis: string;
  uncertain: boolean;
}

export interface ConceptDecompositionResult {
  concepts: DecomposedConcept[];
  relationships: ConceptRelationshipEdge[];
  alias_resolution_log: Array<{
    input_term: string;
    resolved_concept_id: string;
    action: "CANONICAL_MATCH" | "ALIAS_MATCH" | "KEPT_DISTINCT_HOMONYM" | "CREATED_NEW";
    reason: string;
  }>;
}

export interface PrerequisiteEdge {
  prerequisite_id: string;
  dependent_id: string;
  strength: "REQUIRED" | "OPTIONAL";
  basis: string;
  uncertain: boolean;
}

export interface PrerequisiteGraph {
  nodes: Array<{
    concept_id: string;
    canonical_name: string;
    domain: string;
    depth: number;
    is_root_prerequisite: boolean;
    can_explain_independently: boolean;
    requires_formal_derivation: boolean;
  }>;
  edges: PrerequisiteEdge[];
  topological_order: string[];
  max_depth: number;
  has_cycle: boolean;
  detected_cycles: string[][];
  missing_prerequisites: Array<{
    concept_id: string;
    missing_prerequisite_name: string;
    reason: string;
  }>;
  independent_concepts: string[];
  formal_derivation_concepts: string[];
  uncertain_edges: PrerequisiteEdge[];
}

// ── Phase G: Complexity & Abstraction Analysis ─────────────────────────────

export interface ComplexityFactorScore {
  factor_id:
    | "core_concept_count"
    | "dependency_count"
    | "mathematical_prerequisites"
    | "domain_breadth"
    | "abstraction_level"
    | "causal_relationship_count"
    | "dynamic_behavior"
    | "simulation_need"
    | "evidence_uncertainty";
  label: string;
  raw_value: number | string;
  normalized_0_to_1: number;
  weight: number;
  epistemic_category: "MEASURED_FACT" | "DETERMINISTIC_STRUCTURAL_ESTIMATE" | "MODEL_JUDGMENT" | "UNKNOWN";
  explanation: string;
}

export interface ComplexityAnalysis {
  category: M71ComplexityCategory;
  abstraction_level: M71AbstractionLevel;
  composite_structural_score: number;
  factors: ComplexityFactorScore[];
  measured_facts: string[];
  deterministic_structural_estimates: string[];
  model_generated_judgments: string[];
  unknown_information: string[];
}

// ── Phase H: Misconceptions & Knowledge Gaps ───────────────────────────────

export interface MisconceptionRecord {
  misconception_id: string;
  concept_id: string | null;
  description: string;
  incorrect_interpretation: string;
  correct_interpretation: string;
  why_confusion_occurs: string;
  evidence_basis: {
    status: "DOCUMENTED_PEDAGOGICAL_PATTERN" | "UNCERTAIN_HEURISTIC" | "REQUIRES_M72_VERIFICATION";
    note: string;
  };
  severity: "LOW" | "MEDIUM" | "HIGH" | "CRITICAL_SCIENTIFIC";
  recommended_explanation: string;
}

export type M71KnowledgeGapKind =
  | "MISSING_DEFINITION"
  | "MISSING_PREREQUISITE"
  | "MISSING_EVIDENCE"
  | "CONFLICTING_SOURCES"
  | "UNCERTAIN_TERMINOLOGY"
  | "UNSUPPORTED_ASSUMPTION"
  | "MISSING_EQUATION"
  | "MISSING_BOUNDARY_CONDITIONS"
  | "MISSING_MODEL_ASSUMPTIONS";

export interface KnowledgeGapRecord {
  gap_id: string;
  kind: M71KnowledgeGapKind;
  /** Strictly separates genuine knowledge gap vs simply not yet researched (M7.2) */
  classification: "GENUINE_KNOWLEDGE_GAP" | "UNRESEARCHED_INFORMATION";
  description: string;
  affected_concepts: string[];
  blocking_for_production: boolean;
  recommended_resolution: string;
}

// ── Phase I: Representation Recommendation ─────────────────────────────────

export const M71_REPRESENTATION_TYPES = [
  "TEXT_EXPLANATION",
  "MATHEMATICAL_EQUATIONS",
  "GRAPHS",
  "CHARTS",
  "DIAGRAM_2D",
  "SCENE_3D",
  "PHYSICAL_SIMULATION",
  "CHEMICAL_STRUCTURES",
  "BIOLOGICAL_PROCESSES",
  "TIMELINE",
  "FLOWCHART",
  "NETWORK_GRAPH",
  "ALGORITHM_ANIMATION",
  "INTERACTIVE_VISUALIZATION",
  "COMPARATIVE_VISUALIZATION",
  "GEOGRAPHIC_MAP",
] as const;
export type M71RepresentationType = (typeof M71_REPRESENTATION_TYPES)[number];

export interface RepresentationRecommendation {
  representation_type: M71RepresentationType;
  concepts_represented: string[];
  educational_purpose: string;
  required_input_data: string[];
  capability_requirement: string;
  complexity: M71ComplexityCategory;
  scientific_constraints: string[];
  /** Strictly grounded in actual M4.2 & M4.4 renderer capabilities */
  support_status: M71CapabilityStatus;
  m4_renderer_note: string;
}

// ── Phase K: Canonical Skill Lifecycle (Honest Receipt Tracking) ───────────

export interface SkillLifecycleEntry {
  skill_id: string;
  canonical_name: string;
  registry_verified: boolean;
  skill_file: string | null;
  rationale: string;
  lifecycle: {
    skill_selected: boolean;
    skill_requested: boolean;
    host_agent_dispatched: boolean;
    host_agent_completed: boolean;
    output_received: boolean;
    output_validated: boolean;
  };
  execution_receipt: {
    mode: "SELECTED_ONLY_NO_HOST_DISPATCH" | "LOCAL_DETERMINISTIC_ENGINE" | "HOST_VERIFIED_RECEIPT";
    note: string;
  };
}

// ── Phase J: Complete 16-Section Topic Understanding Plan ──────────────────

export interface TopicUnderstandingPlan {
  schema_version: typeof M71_SCHEMA_VERSION;
  plan_id: string;
  created_at: string;
  owner_id: string;
  execution_provider: {
    mode: "DETERMINISTIC_LOCAL" | "LOCAL_OLLAMA_HYBRID" | "FALLBACK_AFTER_MODEL_FAILURE";
    local_model_used: string | null;
    paid_api_used: false;
    fallback_reason: string | null;
  };
  // 16 structured sections matching Phase J specification:
  understanding: TopicUnderstanding; // 1, 2, 3
  domain_classification: DomainClassificationResult; // 4
  concept_decomposition: ConceptDecompositionResult; // 5
  prerequisite_graph: PrerequisiteGraph; // 6
  complexity_analysis: ComplexityAnalysis; // 7
  misconceptions: MisconceptionRecord[]; // 8
  knowledge_gaps: KnowledgeGapRecord[]; // 9
  key_questions: string[]; // 10
  recommended_explanations: Array<{
    strategy: string;
    target_level: M71ScopeLevel;
    rationale: string;
    epistemic_label: "ESTABLISHED_PEDAGOGY" | "SCHEMATIC_ANALOGY" | "FORMAL_DERIVATION";
  }>; // 11
  recommended_visualizations: RepresentationRecommendation[]; // 12
  research_requirements: {
    requires_m72_research: boolean;
    priority_questions: string[];
    required_source_types: string[];
    epistemic_warning: string;
  }; // 13
  scientific_validation_requirements: string[]; // 14
  production_constraints: {
    m4_production_supported: boolean;
    m4_capability_status: M71CapabilityStatus;
    recommended_m67_template_hint: string | null;
    recommended_duration_sec: number;
    hardware_constraints: string[];
    blocking_reasons: string[];
  }; // 15
  unresolved_uncertainties: string[]; // 16
  // Phase K & L integrations:
  skill_integration: SkillLifecycleEntry[];
  persistence: {
    m64_artifact_id: string | null;
    m64_content_hash: string | null;
    m65_entity_ids: string[];
    m65_relation_count: number;
  };
}

export interface TopicUnderstandingInput {
  topic: string;
  language?: string;
  target_audience?: string;
  desired_scope?: M71ScopeLevel;
  user_intent_hint?: string;
  domain_hint?: string;
  /** Optional user override / clarification from Create UI */
  user_overrides?: {
    normalized_topic?: string;
    primary_domain?: string;
    scope_level?: M71ScopeLevel;
    focus_note?: string;
  };
  /** Optional local model (Ollama) opt-in; falls back deterministically on failure */
  use_local_model?: boolean;
  simulate_model_failure?: boolean;
  /** Persist via M6.4 artifact registry & M6.5 traceability graph */
  persist?: boolean;
  owner_id?: string;
  job_id?: string;
}
