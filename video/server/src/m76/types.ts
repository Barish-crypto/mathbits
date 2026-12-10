/**
 * M7.6 — Advanced Simulation Intelligence Engine (`m7.6.v1`)
 *
 * Strongly typed contracts for universal simulation definition, routing,
 * schema-driven model construction, audited numerical solvers, multi-status
 * validation, convergence/stability diagnostics, sensitivity analysis,
 * visualization bridging, resource-aware execution, and Create integration.
 */

export const M76_SCHEMA_VERSION = "m7.6.v1" as const;

export type M76CapabilityStatus =
  | "IMPLEMENTED"
  | "PARTIAL"
  | "EXPERIMENTAL"
  | "UNSUPPORTED"
  | "BLOCKED";

export type M76SimulationDomain =
  | "mathematics"
  | "classical_mechanics"
  | "electromagnetism"
  | "thermodynamics"
  | "fluid_mechanics"
  | "quantum_physics"
  | "relativity"
  | "chemistry"
  | "molecular_systems"
  | "biology"
  | "ecology"
  | "evolution"
  | "neuroscience"
  | "astronomy"
  | "computer_science"
  | "artificial_intelligence"
  | "engineering"
  | "earth_science"
  | "economics"
  | "complex_systems"
  | "network_science"
  | "information_theory";

export type M76SimulationCategory =
  | "ANALYTICAL_MODEL"
  | "ORDINARY_DIFFERENTIAL_EQUATION"
  | "PARTIAL_DIFFERENTIAL_EQUATION"
  | "DISCRETE_EVENT"
  | "AGENT_BASED"
  | "MONTE_CARLO"
  | "STOCHASTIC_PROCESS"
  | "CELLULAR_AUTOMATON"
  | "PARTICLE_SYSTEM"
  | "NETWORK_SIMULATION"
  | "OPTIMIZATION_MODEL"
  | "NEURAL_NETWORK_SIMULATION"
  | "MOLECULAR_MODEL"
  | "PHYSICAL_SIMULATION"
  | "ECONOMIC_MODEL"
  | "HYBRID_SIMULATION";

export type M76ModelType =
  | "CONTINUOUS_DETERMINISTIC"
  | "CONTINUOUS_STOCHASTIC"
  | "DISCRETE_DETERMINISTIC"
  | "DISCRETE_STOCHASTIC"
  | "HYBRID_CONTINUOUS_DISCRETE"
  | "SPATIAL"
  | "NON_SPATIAL"
  | "STATIC"
  | "DYNAMIC";

export type M76ApproximationLevel =
  | "EXACT_ANALYTICAL"
  | "NEWTONIAN_APPROXIMATION"
  | "POST_NEWTONIAN_APPROXIMATION"
  | "GENERAL_RELATIVISTIC_MODEL"
  | "CLASSICAL_APPROXIMATION"
  | "QUANTUM_MECHANICAL_MODEL"
  | "EDUCATIONAL_SCHEMATIC"
  | "EMPIRICAL_PARAMETERIZATION"
  | "CONCEPTUAL_MODEL"
  | "QUANTITATIVELY_CALIBRATED";

export type M76NumericalMethodId =
  | "ANALYTICAL_CLOSED_FORM"
  | "EULER"
  | "MIDPOINT"
  | "RK4"
  | "ADAPTIVE_RK45"
  | "SYMPLECTIC_VERLET"
  | "FINITE_DIFFERENCE_1D"
  | "FINITE_VOLUME"
  | "FINITE_ELEMENT"
  | "SPECTRAL_METHOD"
  | "MONTE_CARLO"
  | "RANDOM_WALK"
  | "MARKOV_CHAIN"
  | "STOCHASTIC_SDE"
  | "DISCRETE_EVENT"
  | "STATE_TRANSITION"
  | "CELLULAR_AUTOMATON"
  | "GRADIENT_DESCENT"
  | "BACKPROPAGATION"
  | "NEWTON_METHOD"
  | "CONSTRAINED_OPTIMIZATION";

export type M76ValidationStatus =
  | "MODEL_SCHEMA_VALID"
  | "EQUATION_VALIDATED"
  | "DIMENSIONALLY_CONSISTENT"
  | "NUMERICALLY_STABLE"
  | "CONVERGENCE_CHECKED"
  | "CONSERVATION_CHECKED"
  | "ANALYTICALLY_COMPARED"
  | "EMPIRICALLY_COMPARED"
  | "PARTIALLY_VALIDATED"
  | "NOT_VALIDATED"
  | "INVALID";

export type M76ValidationDimension =
  | "MATHEMATICAL_CONSISTENCY"
  | "DIMENSIONAL_CONSISTENCY"
  | "INITIAL_CONDITION_VALIDITY"
  | "BOUNDARY_CONDITION_VALIDITY"
  | "NUMERICAL_STABILITY"
  | "CONVERGENCE_BEHAVIOR"
  | "CONSERVATION_PROPERTIES"
  | "LIMITING_CASE_BEHAVIOR"
  | "ANALYTICAL_COMPARISON"
  | "REFERENCE_DATA_COMPARISON"
  | "PARAMETER_SENSITIVITY"
  | "UNCERTAINTY"
  | "REPRODUCIBILITY";

export type M76ExecutionProfile =
  | "QUICK_PREVIEW"
  | "EDUCATIONAL"
  | "STANDARD"
  | "HIGH_ACCURACY"
  | "RESEARCH_GRADE";

export type M76RunStatus =
  | "QUEUED"
  | "RUNNING"
  | "PAUSED"
  | "COMPLETED"
  | "CANCELLED"
  | "FAILED"
  | "INVALID";

export interface M76VariableDefinition {
  variable_id: string;
  name: string;
  description: string;
  unit: string;
  data_type: "float64" | "int64" | "vector" | "boolean";
  initial_value: number | number[];
  allowed_range: { min: number; max: number };
  constraints: string[];
}

export interface M76ParameterDefinition {
  parameter_id: string;
  name: string;
  value: number;
  unit: string;
  source: string;
  is_illustrative: boolean;
  uncertainty: number | null;
  valid_range: { min: number; max: number };
  sensitivity_status: "NOT_EVALUATED" | "HIGH" | "MEDIUM" | "LOW";
}

export interface M76ConstantDefinition {
  symbol: string;
  name: string;
  value: number;
  unit: string;
  source: string;
}

export interface M76EquationSpec {
  equation_id: string;
  expression: string;
  lhs_unit: string;
  rhs_unit: string;
  description: string;
  is_conserved_quantity?: boolean;
}

export interface M76SolverConfiguration {
  method: M76NumericalMethodId;
  solver_version: string;
  dt: number;
  max_steps: number;
  tolerance_abs?: number;
  tolerance_rel?: number;
  random_seed?: number | null;
  sample_count?: number;
  prng_algorithm?: "mulberry32" | "none";
  profile: M76ExecutionProfile;
  max_runtime_ms: number;
  max_memory_mb: number;
}

export interface M76DomainRange {
  t_start: number;
  t_end: number;
  unit: string;
}

export interface M76SpatialDomain {
  dimensions: 0 | 1 | 2 | 3;
  bounds: Array<{ axis: string; min: number; max: number; unit: string; grid_points?: number }>;
}

export interface M76ResourceRequirements {
  estimated_cpu_ms: number;
  estimated_ram_mb: number;
  estimated_disk_kb: number;
  requires_gpu: boolean;
  gpu_status: "NOT_REQUIRED" | "UNSUPPORTED_FALLBACK_CPU";
  profile: M76ExecutionProfile;
  fallback_applied: string[];
}

export interface M76Provenance {
  created_at: string;
  created_by: string;
  model_catalog_id: string;
  source_references: string[];
  topic_understanding_id?: string | null;
  explanation_plan_id?: string | null;
  visual_plan_id?: string | null;
  scientific_reasoning_id?: string | null;
  m64_artifact_ids: string[];
}

export interface SimulationDefinition {
  schema_version: typeof M76_SCHEMA_VERSION;
  simulation_id: string;
  topic_id: string;
  title: string;
  domain: M76SimulationDomain;
  category: M76SimulationCategory;
  objective: string;
  model_type: M76ModelType;
  model_version: string;
  approximation_level: M76ApproximationLevel;
  capability_status: M76CapabilityStatus;
  variables: M76VariableDefinition[];
  parameters: M76ParameterDefinition[];
  constants: M76ConstantDefinition[];
  equations: M76EquationSpec[];
  assumptions: string[];
  limitations: string[];
  validity_domain: string;
  initial_conditions: Record<string, number>;
  boundary_conditions: Array<{
    boundary_id: string;
    type: "DIRICHLET" | "NEUMANN" | "PERIODIC" | "FREE" | "REFLECTIVE" | "ABSORBING" | "NONE";
    description: string;
    value?: number;
    unit?: string;
  }>;
  constraints: string[];
  units: Record<string, string>;
  numerical_method: M76NumericalMethodId;
  solver_configuration: M76SolverConfiguration;
  time_domain: M76DomainRange;
  spatial_domain: M76SpatialDomain;
  expected_outputs: string[];
  validation_requirements: M76ValidationDimension[];
  resource_requirements: M76ResourceRequirements;
  provenance: M76Provenance;
  status: "DRAFT" | "VALIDATED" | "INVALID" | "UNSUPPORTED";
}

export interface SimulationOutputStep {
  output_id: string;
  simulation_id: string;
  step_index: number;
  timestamp_or_step: number;
  state_variables: Record<string, number>;
  measurements: Record<string, number>;
  derived_quantities: Record<string, number>;
  diagnostics: {
    local_error_estimate?: number;
    energy_drift_rel?: number;
    cfl_number?: number;
    finite_ok: boolean;
  };
  warnings: string[];
  validation_status: M76ValidationStatus;
}

export interface M76NumericalMethodDescriptor {
  method: M76NumericalMethodId;
  family: "ANALYTICAL" | "ODE" | "PDE" | "STOCHASTIC" | "DISCRETE" | "OPTIMIZATION";
  status: M76CapabilityStatus;
  mathematical_basis: string;
  supported_model_types: M76ModelType[];
  order_of_accuracy: number | null;
  is_adaptive: boolean;
  is_symplectic: boolean;
  stability_limitations: string;
  step_size_requirements: string;
  error_estimates: string;
  runtime_complexity: string;
  known_failure_modes: string[];
}

export interface M76ValidationDimensionResult {
  dimension: M76ValidationDimension;
  passed: boolean;
  status: M76ValidationStatus;
  evidence: string;
  metric_value?: number | null;
  tolerance?: number | null;
}

export interface M76ConvergenceCheck {
  checked: boolean;
  method: M76NumericalMethodId;
  step_sizes_tested: number[];
  errors_vs_reference: number[];
  observed_order: number | null;
  expected_order: number | null;
  reference_type: "ANALYTICAL" | "FINE_STEP_SELF_CONVERGENCE" | "SAMPLE_SIZE_MC" | "NONE";
  converged: boolean;
  note: string;
}

export interface M76ValidationReport {
  report_id: string;
  simulation_id: string;
  run_id: string | null;
  checked_at: string;
  statuses: M76ValidationStatus[];
  overall_valid: boolean;
  is_empirically_validated: boolean;
  dimensions: M76ValidationDimensionResult[];
  convergence: M76ConvergenceCheck | null;
  conservation: {
    checked: boolean;
    quantity_name: string | null;
    initial_value: number | null;
    final_value: number | null;
    max_relative_drift: number | null;
    tolerance: number;
    passed: boolean;
  };
  analytical_comparison: {
    compared: boolean;
    metric_name: string | null;
    max_abs_error: number | null;
    max_rel_error: number | null;
    rmse: number | null;
    tolerance: number;
    passed: boolean;
    reference_formula: string | null;
  };
  gradient_check?: {
    checked: boolean;
    max_rel_error: number;
    tolerance: number;
    passed: boolean;
    method: "CENTRAL_FINITE_DIFFERENCE";
  };
  warnings: string[];
  errors: string[];
}

export interface M76SensitivityEntry {
  parameter_id: string;
  baseline_value: number;
  perturbation_fraction: number;
  low_value: number;
  high_value: number;
  metric_name: string;
  baseline_metric: number;
  low_metric: number;
  high_metric: number;
  normalized_sensitivity: number;
  sensitivity_class: "HIGH" | "MEDIUM" | "LOW";
}

export interface M76SensitivityReport {
  report_id: string;
  simulation_id: string;
  metric_name: string;
  method: "ONE_AT_A_TIME_LOCAL";
  entries: M76SensitivityEntry[];
  dominant_parameter: string | null;
  generated_at: string;
}

export interface M76ParameterSweepResult {
  sweep_id: string;
  simulation_id: string;
  parameter_id: string;
  values: number[];
  metric_name: string;
  results: Array<{
    value: number;
    run_id: string;
    metric_value: number;
    final_state: Record<string, number>;
    stable: boolean;
  }>;
  generated_at: string;
}

export interface M76ObservationRecord {
  observation_id: string;
  observation: string;
  simulation_reference: string;
  time_or_state_interval: string;
  variable: string;
  measured_value: string;
  comparison_baseline: string;
  interpretation: string;
  validation_status: M76ValidationStatus;
  limitation: string;
  is_simulation_observation_not_experiment: true;
}

export interface M76StateFrameMapping {
  video_frame_index: number;
  video_time_sec: number;
  simulation_time: number;
  source_step_index: number;
  is_interpolated: boolean;
  interpolation_method: "EXACT" | "LINEAR_STATE_INTERP";
  state_variables: Record<string, number>;
  derived_quantities: Record<string, number>;
}

export interface M76VisualizationBridgePackage {
  bridge_id: string;
  simulation_id: string;
  run_id: string;
  visual_plan_id: string | null;
  simulation_time_span: { start: number; end: number; unit: string };
  video_duration_sec: number;
  video_fps: number;
  time_scale_ratio: number;
  chart_series: Array<{
    variable: string;
    unit: string;
    points: Array<{ t: number; v: number }>;
  }>;
  frame_mappings: M76StateFrameMapping[];
  mp4_path: string | null;
  mp4_sha256: string | null;
  preview_png_path: string | null;
  m64_video_artifact_id: string | null;
  provenance_note: string;
}

export interface M76RunCheckpoint {
  checkpoint_id: string;
  run_id: string;
  simulation_id: string;
  step_index: number;
  sim_time: number;
  state: Record<string, number>;
  rng_state: number | null;
  saved_at: string;
}

export interface SimulationRun {
  run_id: string;
  simulation_id: string;
  owner_id: string;
  model_version: string;
  solver_version: string;
  configuration_hash: string;
  input_hash: string;
  output_hash: string;
  random_seed: number | null;
  start_time: string;
  end_time: string | null;
  progress_0_to_1: number;
  steps_completed: number;
  steps_total: number;
  resource_usage: {
    wall_time_ms: number;
    peak_rss_mb: number;
    cpu_cores_host: number;
    gpu_used: false;
  };
  execution_status: M76RunStatus;
  summary_metrics: Record<string, number>;
  outputs: SimulationOutputStep[];
  validation_report: M76ValidationReport;
  observations: M76ObservationRecord[];
  checkpoint: M76RunCheckpoint | null;
  m64_artifact_ids: string[];
  error_message: string | null;
}

export interface M76RoutingDecision {
  topic: string;
  should_simulate: boolean;
  recommended_alternative: string | null;
  domain: M76SimulationDomain;
  category: M76SimulationCategory;
  model_catalog_id: string | null;
  capability_status: M76CapabilityStatus;
  recommended_method: M76NumericalMethodId;
  key_variables: string[];
  governing_equations: string[];
  acceptable_assumptions: string[];
  outputs_to_visualize: string[];
  possible_validations: M76ValidationDimension[];
  reason: string;
}

export interface M76CreateSimulationConfig {
  mode: "AUTO" | "OFF" | "CUSTOM";
  detail: "LOW" | "STANDARD" | "HIGH";
  time_scale: number;
  spatial_detail: "COARSE" | "STANDARD" | "FINE";
  precision: M76ExecutionProfile;
  scenario_comparison: boolean;
  random_seed: number | null;
}
