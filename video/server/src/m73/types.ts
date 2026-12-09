/**
 * M7.3 — Universal Scientific Reasoning Engine Core Contracts (`m7.3.v1`)
 *
 * Reuses existing M6.5 claim/evidence provenance, M6.4 artifacts, M6.2 DAGs,
 * M7.1 topic understanding, and M7.2 research runs — zero duplicate registries.
 */

export const M73_SCHEMA_VERSION = "m7.3.v1" as const;

export const M73_CLAIM_TYPES = [
  "MATHEMATICAL",
  "EMPIRICAL",
  "CAUSAL",
  "PHYSICAL",
  "CHEMICAL",
  "BIOLOGICAL",
  "STATISTICAL",
  "COMPUTATIONAL",
  "HISTORICAL",
  "MODEL_BASED",
  "INTERPRETIVE",
  "ANALOGICAL",
] as const;
export type M73ClaimType = (typeof M73_CLAIM_TYPES)[number];

export const M73_REASONING_VERDICTS = [
  "VALIDATED",
  "INVALID",
  "CONDITIONALLY_VALID",
  "PARTIALLY_VALID",
  "CONTRADICTED",
  "INSUFFICIENT_EVIDENCE",
  "NOT_FORMALLY_VERIFIED",
  "UNSUPPORTED_DOMAIN",
] as const;
export type M73ReasoningVerdict = (typeof M73_REASONING_VERDICTS)[number];

export const M73_ASSUMPTION_TYPES = [
  "MATHEMATICAL",
  "PHYSICAL",
  "CHEMICAL",
  "BIOLOGICAL",
  "STATISTICAL",
  "COMPUTATIONAL",
  "ENVIRONMENTAL",
  "IDEALIZATION",
  "APPROXIMATION",
] as const;
export type M73AssumptionType = (typeof M73_ASSUMPTION_TYPES)[number];

export const M73_SIMULATION_STATUSES = [
  "MODEL_DEFINED",
  "IMPLEMENTATION_CHECKED",
  "NUMERICALLY_CHECKED",
  "ANALYTICALLY_CHECKED",
  "EMPIRICALLY_COMPARED",
  "NOT_VALIDATED",
] as const;
export type M73SimulationValidationStatus = (typeof M73_SIMULATION_STATUSES)[number];

export const M73_COUNTEREXAMPLE_CLASSES = [
  "GENUINE_COUNTEREXAMPLE",
  "NUMERICAL_ARTIFACT",
  "OUT_OF_DOMAIN_INPUT",
  "IMPLEMENTATION_BUG",
  "UNSUPPORTED_INFERENCE",
] as const;
export type M73CounterexampleClass = (typeof M73_COUNTEREXAMPLE_CLASSES)[number];

export type M73ClaimProductionRole =
  | "CORE_CLAIM"
  | "OPTIONAL_EXPLANATORY"
  | "LABELED_HYPOTHESIS"
  | "EXPLICIT_ANALOGY"
  | "UNRESOLVED_QUESTION";

export type M73DownstreamAction =
  | "ALLOW_AS_FACT"
  | "ALLOW_WITH_REQUIRED_QUALIFIER"
  | "ALLOW_AS_LABELED_HYPOTHESIS"
  | "ALLOW_AS_LABELED_ANALOGY"
  | "BLOCK_INVALID_CLAIM"
  | "NEEDS_EVIDENCE_REVIEW";

export interface M73AssumptionRecord {
  assumption_id: string;
  assumption_type: M73AssumptionType;
  description: string;
  source: string;
  reason: string;
  validity_conditions: string[];
  consequences_if_omitted: string;
  sensitivity: "LOW" | "MEDIUM" | "HIGH";
  known_limitations: string[];
  explicitly_stated_in_claim: boolean;
}

export interface M73ReasoningStep {
  step_number: number;
  input_expression: string;
  transformation: string;
  rule_or_method: string;
  conditions: string[];
  output_expression: string;
  verification_method:
    | "SYMBOLIC_EXACT"
    | "NUMERICAL_SPOT_CHECK"
    | "DIMENSIONAL_ALGEBRA"
    | "CONSERVATION_CHECK"
    | "STOICHIOMETRIC_BALANCE"
    | "INVARIANT_VERIFICATION"
    | "PROPERTY_TEST"
    | "EVIDENCE_AUDIT"
    | "CONTEXT_AUDIT"
    | "COUNTEREXAMPLE_SEARCH"
    | "UNSUPPORTED";
  result: "PASS" | "FAIL" | "CONDITIONAL" | "UNVERIFIED" | "WARNING";
  note: string;
}

export interface M73CounterexampleRecord {
  counterexample_id: string;
  classification: M73CounterexampleClass;
  input_conditions: Record<string, unknown>;
  parameter_values: Record<string, unknown>;
  execution_method: string;
  expected_behavior: string;
  actual_behavior: string;
  reproducibility_command_or_seed: string;
  invalidates_universal_claim: boolean;
}

export interface M73IndependentMethodEntry {
  method_id: string;
  method_name: string;
  category: "DETERMINISTIC_SYMBOLIC" | "DETERMINISTIC_NUMERICAL" | "REFERENCE_IMPLEMENTATION" | "DOMAIN_CONSERVATION" | "EVIDENCE_CROSSCHECK" | "HEURISTIC_AUDIT";
  independent_from: string[];
  result: "AGREES" | "DISAGREES" | "CONDITIONAL" | "NOT_APPLICABLE";
  summary: string;
}

export interface M73IndependentValidationSummary {
  independent_methods_count: number;
  methods_agree: boolean;
  same_model_warning: string | null;
  methods: M73IndependentMethodEntry[];
}

export interface M73SimulationValidationReport {
  model_id: string;
  domain: string;
  concept_id: string;
  validation_status: M73SimulationValidationStatus;
  governing_equations: string[];
  parameters: Record<string, unknown>;
  initial_conditions: Record<string, unknown>;
  boundary_conditions: string[];
  numerical_method: string;
  step_size: number | null;
  stability_assessment: string;
  conservation_checks: Array<{ quantity: string; max_drift: number; tolerance: number; passed: boolean }>;
  limiting_behavior_checks: Array<{ limit_case: string; expected: string; actual: string; passed: boolean }>;
  analytical_comparison: { compared: boolean; max_abs_error: number | null; passed: boolean; note: string };
  empirical_comparison: { compared: boolean; note: string };
  visual_plausibility_disclaimer: string;
  limitations: string[];
}

export interface M73DownstreamProductionImpact {
  claim_role: M73ClaimProductionRole;
  action: M73DownstreamAction;
  can_proceed_to_video: boolean;
  required_on_screen_qualifiers: string[];
  recommended_correction: string | null;
}

export interface ScientificReasoningCase {
  schema_version: typeof M73_SCHEMA_VERSION;
  reasoning_case_id: string;
  topic_id: string | null;
  research_plan_id: string | null;
  research_run_id: string | null;
  claim_id: string | null;
  owner_id: string;
  created_at: string;
  domain: string;
  claim_type: M73ClaimType;
  original_claim: string;
  normalized_claim: string;
  premises: string[];
  assumptions: M73AssumptionRecord[];
  missing_assumptions: string[];
  variables: Array<{ symbol: string; meaning: string; unit?: string; domain_constraint?: string }>;
  equations: string[];
  units: Record<string, string>;
  conditions: string[];
  boundary_conditions: string[];
  evidence_references: Array<{
    evidence_id: string;
    source_id: string;
    summary: string;
    scope: string;
  }>;
  validation_methods: string[];
  reasoning_steps: M73ReasoningStep[];
  counterexamples: M73CounterexampleRecord[];
  independent_validation: M73IndependentValidationSummary;
  simulation_validation: M73SimulationValidationReport | null;
  uncertainty: {
    level: "LOW" | "MODERATE" | "HIGH" | "UNKNOWN";
    reasons: string[];
    epistemic_boundary: string;
  };
  verdict: M73ReasoningVerdict;
  verdict_rationale: string;
  limitations: string[];
  recommended_correction: string | null;
  downstream_impact: M73DownstreamProductionImpact;
  m62_workflow: {
    workflow_id: string;
    dag_valid: boolean;
    node_count: number;
    validation_errors: string[];
  };
  persistence: {
    m64_artifact_id: string | null;
    m64_content_hash: string | null;
    m65_claim_id: string | null;
    m65_evidence_ids: string[];
    m68_trace_id: string | null;
  };
}

export interface M73ValidationRequest {
  claim: string;
  domain?: string;
  claim_type?: M73ClaimType;
  claim_role?: M73ClaimProductionRole;
  topic_id?: string;
  research_plan_id?: string;
  research_run_id?: string;
  claim_id?: string;
  premises?: string[];
  assumptions?: string[];
  equations?: string[];
  units?: Record<string, string>;
  conditions?: string[];
  boundary_conditions?: string[];
  evidence_references?: Array<{
    evidence_id: string;
    source_id: string;
    summary: string;
    scope?: string;
  }>;
  /** Structured payload for domain-specific deterministic engines */
  structured_input?: {
    /** Math: symbolic equivalence / derivative / derivation / fourier / limit / series / matrix */
    math_mode?:
      | "EQUIVALENCE"
      | "DERIVATIVE"
      | "DERIVATION"
      | "FOURIER"
      | "LIMIT"
      | "SERIES"
      | "MATRIX_VECTOR";
    expression?: string;
    expected_expression?: string;
    variable?: string;
    derivation_steps?: Array<{ input: string; output: string; rule: string; conditions?: string[] }>;
    fourier_signal?: "square" | "sawtooth" | "triangle";
    fourier_harmonics?: number;
    limit_point?: number;
    claimed_limit?: number;
    series_type?: "geometric" | "p_series";
    series_param?: number;
    claimed_converges?: boolean;
    matrix_a?: number[][];
    matrix_b?: number[][];
    claimed_matrix?: number[][];

    /** Physics: dimensional check / projectile / faraday / general model */
    physics_mode?: "DIMENSIONAL" | "PROJECTILE" | "FARADAY" | "RELATIVITY_LIMIT";
    lhs_unit?: string;
    rhs_unit?: string;
    projectile_params?: { v0: number; angleDeg: number; g: number; claimedRange?: number; claimedMaxHeight?: number; claimedFlightTime?: number };
    faraday_params?: { turnsN: number; phiMax: number; omega: number; signConvention?: "NEGATIVE_LENZ" | "POSITIVE_WRONG"; claimedPeakEmf?: number };

    /** Chemistry: reaction balancing / water VSEPR / molecular model */
    chemistry_mode?: "REACTION_BALANCE" | "MOLECULAR_GEOMETRY";
    reaction?: string;
    molecule_formula?: string;
    claimed_valence_electrons?: number;
    claimed_geometry?: string;
    claimed_bond_angle_deg?: number;
    claimed_model_level?: "LEWIS" | "VSEPR" | "VALENCE_BOND" | "MOLECULAR_ORBITAL" | "QM_EXACT" | "EXPERIMENTAL";

    /** Biology */
    biology_mode?: "PHOTOSYNTHESIS" | "MECHANISM_CAUSAL";
    species_or_context?: string;
    has_experimental_control?: boolean;
    claimed_reaction?: string;

    /** Statistics */
    statistics_mode?: "ASSUMPTION_AUDIT" | "SAMPLE_ANALYSIS";
    sample_values?: number[];
    population_mean_null?: number;
    sample_size?: number;
    sampling_method?: string;
    has_confounding_control?: boolean;
    multiple_comparisons_count?: number;
    claims_causation_from_correlation?: boolean;
    claimed_p_value?: number;

    /** Computer Science / Algorithms */
    cs_mode?: "MERGE_SORT" | "BINARY_SEARCH" | "COMPLEXITY";
    claimed_complexity?: string;
    test_inputs?: number[][];
    inject_buggy_merge?: boolean;

    /** M4.2/M4.4 Simulation validation */
    simulation_domain?: string;
    simulation_concept?: string;
    simulation_params?: Record<string, unknown>;
  };
  owner_id?: string;
  job_id?: string;
  idempotency_key?: string;
  persist?: boolean;
}
