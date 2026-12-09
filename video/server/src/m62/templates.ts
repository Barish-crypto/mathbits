/**
 * M6.2 Phase K — Versioned Workflow Templates & Reusable Subworkflows.
 *
 * Implements all 8 required educational video workflow templates:
 * 1. Algorithm Educational Video
 * 2. Mathematics Educational Video
 * 3. Physics Educational Video
 * 4. Chemistry Educational Video
 * 5. Biology Educational Video
 * 6. Astronomy Educational Video
 * 7. Computer Science Educational Video
 * 8. General Research-to-Video
 *
 * Plus reusable nested subworkflows (`subwf-research-v1`,
 * `subwf-scientific-validation-v1`, `subwf-independent-qa-v1`).
 *
 * Every domain template calls existing M4.2/M4.3/M4.4/M4.5/M5 components instead
 * of duplicating production logic, and includes a safe bounded parallel branch:
 *   research_plan → (research_collection ∥ domain_analysis) → evidence_validation
 */
import type {
  CapabilityStatus,
  NodeRetryPolicy,
  WorkflowDefinition,
  WorkflowEdge,
  WorkflowNode,
  WorkflowTemplateDescriptor,
} from "./types.js";

const CREATED_TS = "2026-12-09T00:00:00.000Z";

const TRANSIENT_RETRY_POLICY: NodeRetryPolicy = {
  max_attempts: 3,
  initial_delay_ms: 150,
  maximum_delay_ms: 1_500,
  backoff_strategy: "EXPONENTIAL",
  retryable_error_categories: ["TRANSIENT", "RESOURCE"],
};

const NO_RETRY_POLICY: NodeRetryPolicy = {
  max_attempts: 1,
  initial_delay_ms: 0,
  maximum_delay_ms: 0,
  backoff_strategy: "FIXED",
  retryable_error_categories: [],
};

// ── Reusable Subworkflows (Phase H) ─────────────────────────────────────────

export const SUBWORKFLOW_RESEARCH: WorkflowDefinition = {
  id: "subwf-research-v1",
  name: "Research & Source Collection Subworkflow",
  description: "Reusable nested subworkflow executing structured topic research and local evidence retrieval.",
  version: "1.0.0",
  input_schema: { contract_type: "ResearchInput", required_fields: ["topic"] },
  output_schema: { contract_type: "ResearchOutput", required_fields: ["research_summary", "verified_claims_count"] },
  execution_policy: {
    max_concurrency: 2,
    allow_parallel: true,
    fallback_to_sequential: true,
    max_subworkflow_depth: 3,
    fail_fast_on_scientific_error: true,
  },
  resource_requirements: { cpu_units: 1, ram_mb: 128 },
  timeout_policy: { workflow_timeout_ms: 60_000, default_node_timeout_ms: 30_000 },
  retry_policy: TRANSIENT_RETRY_POLICY,
  validation_rules: ["consulted_sources_required", "no_fabricated_citations"],
  created_at: CREATED_TS,
  updated_at: CREATED_TS,
  nodes: [
    {
      id: "sub_collect_sources",
      name: "Collect Local Verified Sources",
      type: "TASK",
      description: "Runs M5ResearchEngine against verified local M3/M4.2 knowledge stores.",
      handler_key: "research_collection",
      input_contract: { contract_type: "ResearchInput", required_fields: ["topic"] },
      output_contract: { contract_type: "ResearchOutput", required_fields: ["research_summary", "verified_claims_count"] },
      dependencies: [],
      execution_mode: "LOCAL",
      timeout_ms: 30_000,
      retry_policy: TRANSIENT_RETRY_POLICY,
      resource_requirements: { cpu_units: 1, ram_mb: 128 },
      failure_policy: "FAIL_FAST",
      validation_policy: { required_output_fields: ["research_summary", "verified_claims_count"] },
    },
  ],
  edges: [],
};

export const SUBWORKFLOW_SCIENTIFIC_VALIDATION: WorkflowDefinition = {
  id: "subwf-scientific-validation-v1",
  name: "Scientific Validation Subworkflow",
  description: "Verifies scientific claims against consulted sources and domain consistency invariants.",
  version: "1.0.0",
  input_schema: { contract_type: "ValidationInput", required_fields: ["topic", "domain_id", "verified_claims_count"] },
  output_schema: { contract_type: "ValidationOutput", required_fields: ["scientific_valid", "evidence_summary"] },
  execution_policy: {
    max_concurrency: 1,
    allow_parallel: false,
    fallback_to_sequential: true,
    max_subworkflow_depth: 3,
    fail_fast_on_scientific_error: true,
  },
  resource_requirements: { cpu_units: 1, ram_mb: 64 },
  timeout_policy: { workflow_timeout_ms: 30_000, default_node_timeout_ms: 15_000 },
  retry_policy: NO_RETRY_POLICY,
  validation_rules: ["scientific_hard_blocker", "zero_contradictions"],
  created_at: CREATED_TS,
  updated_at: CREATED_TS,
  nodes: [
    {
      id: "sub_validate_evidence",
      name: "Verify Evidence & Consistency Invariants",
      type: "VALIDATION",
      description: "Enforces M4.2 consistency checks and consulted-source grounding.",
      handler_key: "evidence_validation",
      input_contract: { contract_type: "ValidationInput", required_fields: ["topic", "domain_id", "verified_claims_count"] },
      output_contract: { contract_type: "ValidationOutput", required_fields: ["scientific_valid", "evidence_summary"] },
      dependencies: [],
      execution_mode: "LOCAL",
      timeout_ms: 15_000,
      retry_policy: NO_RETRY_POLICY,
      resource_requirements: { cpu_units: 1, ram_mb: 64 },
      failure_policy: "FAIL_FAST",
      validation_policy: { required_output_fields: ["scientific_valid", "evidence_summary"], scientific_hard_gate: true },
    },
  ],
  edges: [],
};

export const SUBWORKFLOW_INDEPENDENT_QA: WorkflowDefinition = {
  id: "subwf-independent-qa-v1",
  name: "Independent QA Subworkflow",
  description: "Executes independent automated 6-dimension QA + FFprobe/SHA256 verification.",
  version: "1.0.0",
  input_schema: { contract_type: "QaInput", required_fields: ["production_status"] },
  output_schema: { contract_type: "QaOutput", required_fields: ["qa_verdict", "human_review_status"] },
  execution_policy: {
    max_concurrency: 1,
    allow_parallel: false,
    fallback_to_sequential: true,
    max_subworkflow_depth: 3,
    fail_fast_on_scientific_error: true,
  },
  resource_requirements: { cpu_units: 1, ram_mb: 128 },
  timeout_policy: { workflow_timeout_ms: 60_000, default_node_timeout_ms: 30_000 },
  retry_policy: NO_RETRY_POLICY,
  validation_rules: ["never_weaken_qc", "honest_not_verified_human_review"],
  created_at: CREATED_TS,
  updated_at: CREATED_TS,
  nodes: [
    {
      id: "sub_run_qa",
      name: "Independent 6-Dimension QA Verification",
      type: "VALIDATION",
      description: "Validates scientific, educational, visual, audio, technical (SHA256/FFprobe), and autonomy gates.",
      handler_key: "independent_qa",
      input_contract: { contract_type: "QaInput", required_fields: ["production_status"] },
      output_contract: { contract_type: "QaOutput", required_fields: ["qa_verdict", "human_review_status"] },
      dependencies: [],
      execution_mode: "LOCAL",
      timeout_ms: 30_000,
      retry_policy: NO_RETRY_POLICY,
      resource_requirements: { cpu_units: 1, ram_mb: 128 },
      failure_policy: "FAIL_FAST",
      validation_policy: { required_output_fields: ["qa_verdict", "human_review_status"] },
    },
  ],
  edges: [],
};

export const REUSABLE_SUBWORKFLOWS: WorkflowDefinition[] = [
  SUBWORKFLOW_RESEARCH,
  SUBWORKFLOW_SCIENTIFIC_VALIDATION,
  SUBWORKFLOW_INDEPENDENT_QA,
];

// ── Domain Educational Video Workflow Builder ───────────────────────────────

function buildEducationalVideoWorkflow(opts: {
  id: string;
  name: string;
  description: string;
  domainId: string | null;
  version?: string;
}): WorkflowDefinition {
  const version = opts.version ?? "1.0.0";

  const nodes: WorkflowNode[] = [
    {
      id: "topic_understanding",
      name: "Topic Understanding & Input Validation",
      type: "TASK",
      description: "Normalizes topic, checks safety rules, and extracts target language/duration constraints.",
      handler_key: "topic_understanding",
      input_contract: { contract_type: "TopicRequest", required_fields: ["topic"] },
      output_contract: { contract_type: "NormalizedTopic", required_fields: ["normalized_topic", "target_duration_sec"] },
      dependencies: [],
      execution_mode: "LOCAL",
      timeout_ms: 15_000,
      retry_policy: NO_RETRY_POLICY,
      resource_requirements: { cpu_units: 1, ram_mb: 32 },
      failure_policy: "FAIL_FAST",
      validation_policy: { required_output_fields: ["normalized_topic", "target_duration_sec"] },
    },
    {
      id: "research_plan",
      name: "Research Plan & Parallel Branch Setup",
      type: "TASK",
      description: "Builds structured research questions and prepares parallel research + domain analysis.",
      handler_key: "research_plan",
      input_contract: { contract_type: "NormalizedTopic", required_fields: ["normalized_topic"] },
      output_contract: { contract_type: "ResearchPlan", required_fields: ["research_questions"] },
      dependencies: ["topic_understanding"],
      execution_mode: "LOCAL",
      timeout_ms: 15_000,
      retry_policy: TRANSIENT_RETRY_POLICY,
      resource_requirements: { cpu_units: 1, ram_mb: 32 },
      failure_policy: "FAIL_FAST",
      validation_policy: { required_output_fields: ["research_questions"] },
    },
    // Safe parallel branch 1 (SUBWORKFLOW)
    {
      id: "research_collection",
      name: "Research & Source Collection (Parallel Branch A)",
      type: "SUBWORKFLOW",
      description: "Executes reusable subwf-research-v1 concurrently with domain analysis.",
      input_contract: { contract_type: "ResearchPlan", required_fields: ["research_questions"] },
      output_contract: { contract_type: "ResearchOutput", required_fields: ["research_summary", "verified_claims_count"] },
      dependencies: ["research_plan"],
      execution_mode: "LOCAL",
      timeout_ms: 45_000,
      retry_policy: TRANSIENT_RETRY_POLICY,
      resource_requirements: { cpu_units: 1, ram_mb: 128 },
      failure_policy: "FAIL_FAST",
      validation_policy: { required_output_fields: ["research_summary", "verified_claims_count"] },
      subworkflow: {
        subworkflow_id: "subwf-research-v1",
        subworkflow_version: "1.0.0",
        input_mapping: { topic: "normalized_topic" },
        output_mapping: {
          research_summary: "research_summary",
          verified_claims_count: "verified_claims_count",
        },
      },
    },
    // Safe parallel branch 2 (TASK)
    {
      id: "domain_analysis",
      name: "Domain Model & Simulation Analysis (Parallel Branch B)",
      type: "TASK",
      description: "Runs M4.2 domain plugin detection, deterministic state simulation, and scientific consistency check.",
      handler_key: "domain_analysis",
      input_contract: { contract_type: "ResearchPlan", required_fields: ["research_questions"] },
      output_contract: { contract_type: "DomainAnalysis", required_fields: ["domain_id", "concept_id", "domain_supported"] },
      dependencies: ["research_plan"],
      execution_mode: "LOCAL",
      timeout_ms: 30_000,
      retry_policy: TRANSIENT_RETRY_POLICY,
      resource_requirements: { cpu_units: 1, ram_mb: 128 },
      failure_policy: "FAIL_FAST",
      validation_policy: { required_output_fields: ["domain_id", "concept_id", "domain_supported"] },
    },
    // Join + Scientific Validation Subworkflow
    {
      id: "evidence_validation",
      name: "Evidence & Scientific Validation",
      type: "SUBWORKFLOW",
      description: "Joins parallel branches and executes subwf-scientific-validation-v1.",
      input_contract: {
        contract_type: "JoinedResearchDomain",
        required_fields: ["research_summary", "verified_claims_count", "domain_id", "domain_supported"],
      },
      output_contract: { contract_type: "ValidationOutput", required_fields: ["scientific_valid", "evidence_summary"] },
      dependencies: ["research_collection", "domain_analysis"],
      execution_mode: "LOCAL",
      timeout_ms: 30_000,
      retry_policy: NO_RETRY_POLICY,
      resource_requirements: { cpu_units: 1, ram_mb: 64 },
      failure_policy: "FAIL_FAST",
      validation_policy: { required_output_fields: ["scientific_valid", "evidence_summary"], scientific_hard_gate: true },
      subworkflow: {
        subworkflow_id: "subwf-scientific-validation-v1",
        subworkflow_version: "1.0.0",
        input_mapping: {
          topic: "normalized_topic",
          domain_id: "domain_id",
          verified_claims_count: "verified_claims_count",
        },
        output_mapping: {
          scientific_valid: "scientific_valid",
          evidence_summary: "evidence_summary",
        },
      },
    },
    // Typed CONDITION gate
    {
      id: "scientific_gate",
      name: "Scientific Validation Gate",
      type: "CONDITION",
      description: "Deterministic typed condition allowing production only if scientific_valid === true.",
      input_contract: { contract_type: "ValidationOutput", required_fields: ["scientific_valid"] },
      output_contract: { contract_type: "GateResult", required_fields: ["condition_passed", "branch"] },
      dependencies: ["evidence_validation"],
      execution_mode: "LOCAL",
      timeout_ms: 5_000,
      retry_policy: NO_RETRY_POLICY,
      condition: {
        op: "AND",
        conditions: [
          { op: "EQUALS", path: "scientific_valid", value: true },
          { op: "GREATER_THAN", path: "verified_claims_count", value: 0 },
        ],
      },
      resource_requirements: { cpu_units: 1, ram_mb: 16 },
      failure_policy: "FAIL_FAST",
      validation_policy: { required_output_fields: ["condition_passed", "branch"] },
    },
    {
      id: "explanation_planning",
      name: "Pedagogical Explanation Planning",
      type: "TASK",
      description: "Plans explanation steps, epistemic labels, and misconceptions via M5 Explanation Planner.",
      handler_key: "explanation_planning",
      input_contract: { contract_type: "GateResult", required_fields: ["condition_passed"] },
      output_contract: { contract_type: "ExplanationPlan", required_fields: ["explanation_strategy", "step_count"] },
      dependencies: ["scientific_gate"],
      execution_mode: "LOCAL",
      timeout_ms: 20_000,
      retry_policy: TRANSIENT_RETRY_POLICY,
      condition: { op: "EQUALS", path: "condition_passed", value: true },
      resource_requirements: { cpu_units: 1, ram_mb: 64 },
      failure_policy: "FAIL_FAST",
      validation_policy: { required_output_fields: ["explanation_strategy", "step_count"] },
    },
    {
      id: "production_and_render",
      name: "AI Director, 3D Visualization, Audio & FFmpeg Rendering",
      type: "TASK",
      description: "Executes isolated M5 → M4.5 → M4.4 → M4.3 storyboard, 3D animation, Edge-TTS/SAPI audio, subtitles, and CPU libx264 MP4 render.",
      handler_key: "production_and_render",
      input_contract: { contract_type: "ExplanationPlan", required_fields: ["explanation_strategy"] },
      output_contract: {
        contract_type: "ProductionOutput",
        required_fields: ["production_status", "m5_job_id", "mp4_rendered"],
        optional_fields: ["mp4_sha256", "mp4_size_bytes"],
      },
      dependencies: ["explanation_planning"],
      execution_mode: "EXTERNAL_FREE_SERVICE",
      timeout_ms: 480_000,
      retry_policy: {
        max_attempts: 2,
        initial_delay_ms: 500,
        maximum_delay_ms: 2_000,
        backoff_strategy: "EXPONENTIAL",
        retryable_error_categories: ["TRANSIENT", "RESOURCE"],
      },
      resource_requirements: { cpu_units: 4, ram_mb: 512, requires_render_slot: true },
      failure_policy: "FAIL_FAST",
      validation_policy: { required_output_fields: ["production_status", "m5_job_id", "mp4_rendered"] },
    },
    {
      id: "checkpoint_production",
      name: "Production Checkpoint",
      type: "CHECKPOINT",
      description: "Persists verified production artifact checkpoint prior to final independent QA.",
      input_contract: { contract_type: "ProductionOutput", required_fields: ["production_status"] },
      output_contract: { contract_type: "CheckpointMarker", required_fields: ["synchronized"] },
      dependencies: ["production_and_render"],
      execution_mode: "LOCAL",
      timeout_ms: 10_000,
      retry_policy: NO_RETRY_POLICY,
      resource_requirements: { cpu_units: 1, ram_mb: 16 },
      failure_policy: "FAIL_FAST",
      validation_policy: { required_output_fields: ["synchronized"] },
    },
    {
      id: "independent_qa",
      name: "Independent QA & Final Verification",
      type: "SUBWORKFLOW",
      description: "Executes subwf-independent-qa-v1 to validate scientific, visual, audio, and SHA256/FFprobe integrity.",
      input_contract: { contract_type: "CheckpointMarker", required_fields: ["synchronized", "production_status"] },
      output_contract: { contract_type: "QaOutput", required_fields: ["qa_verdict", "human_review_status"] },
      dependencies: ["checkpoint_production"],
      execution_mode: "LOCAL",
      timeout_ms: 45_000,
      retry_policy: NO_RETRY_POLICY,
      resource_requirements: { cpu_units: 1, ram_mb: 128 },
      failure_policy: "FAIL_FAST",
      validation_policy: { required_output_fields: ["qa_verdict", "human_review_status"] },
      subworkflow: {
        subworkflow_id: "subwf-independent-qa-v1",
        subworkflow_version: "1.0.0",
        input_mapping: { production_status: "production_status" },
        output_mapping: {
          qa_verdict: "qa_verdict",
          human_review_status: "human_review_status",
        },
      },
    },
  ];

  const edges: WorkflowEdge[] = [
    { id: "e1", from: "topic_understanding", to: "research_plan", dependency_type: "DATA" },
    { id: "e2", from: "research_plan", to: "research_collection", dependency_type: "DATA" },
    { id: "e3", from: "research_plan", to: "domain_analysis", dependency_type: "DATA" },
    { id: "e4", from: "research_collection", to: "evidence_validation", dependency_type: "DATA" },
    { id: "e5", from: "domain_analysis", to: "evidence_validation", dependency_type: "DATA" },
    { id: "e6", from: "evidence_validation", to: "scientific_gate", dependency_type: "CONTROL" },
    {
      id: "e7",
      from: "scientific_gate",
      to: "explanation_planning",
      dependency_type: "CONDITIONAL",
      condition: { op: "EQUALS", path: "condition_passed", value: true },
    },
    { id: "e8", from: "explanation_planning", to: "production_and_render", dependency_type: "DATA" },
    { id: "e9", from: "production_and_render", to: "checkpoint_production", dependency_type: "CONTROL" },
    { id: "e10", from: "checkpoint_production", to: "independent_qa", dependency_type: "DATA" },
  ];

  return {
    id: opts.id,
    name: opts.name,
    description: opts.description,
    version,
    nodes,
    edges,
    input_schema: {
      contract_type: "EducationalVideoInput",
      required_fields: ["topic"],
      optional_fields: ["language", "orientation", "targetDurationSec", "runMediaRender", "enableRefinement"],
    },
    output_schema: {
      contract_type: "EducationalVideoOutput",
      required_fields: ["qa_verdict", "human_review_status"],
      optional_fields: ["mp4_sha256", "mp4_size_bytes"],
    },
    execution_policy: {
      max_concurrency: 2,
      allow_parallel: true,
      fallback_to_sequential: true,
      max_subworkflow_depth: 4,
      fail_fast_on_scientific_error: true,
    },
    resource_requirements: { cpu_units: 4, ram_mb: 512, requires_render_slot: true },
    timeout_policy: { workflow_timeout_ms: 600_000, default_node_timeout_ms: 60_000 },
    retry_policy: TRANSIENT_RETRY_POLICY,
    validation_rules: [
      "acyclic_dag",
      "scientific_validation_required",
      "bounded_parallelism",
      "independent_qa_non_bypassable",
    ],
    created_at: CREATED_TS,
    updated_at: CREATED_TS,
  };
}

function makeDescriptor(opts: {
  template_id: string;
  name: string;
  category: string;
  domain_id: string | null;
  capability_status: CapabilityStatus;
  domain_dependencies: string[];
  known_limitations: string[];
}): WorkflowTemplateDescriptor {
  const def = buildEducationalVideoWorkflow({
    id: opts.template_id,
    name: opts.name,
    description: `${opts.name} — versioned M6.2 DAG template calling verified M4.2–M5 components.`,
    domainId: opts.domain_id,
  });
  return {
    template_id: opts.template_id,
    name: opts.name,
    category: opts.category,
    domain_id: opts.domain_id,
    capability_status: opts.capability_status,
    workflow_version: def.version,
    required_inputs: [...def.input_schema.required_fields],
    required_nodes: def.nodes.filter((n) => !n.optional).map((n) => n.id),
    optional_nodes: def.nodes.filter((n) => Boolean(n.optional)).map((n) => n.id),
    domain_dependencies: opts.domain_dependencies,
    known_limitations: opts.known_limitations,
    definition: def,
  };
}

export const M62_WORKFLOW_TEMPLATES: WorkflowTemplateDescriptor[] = [
  makeDescriptor({
    template_id: "wf-tpl-algorithm-v1",
    name: "Algorithm Educational Video",
    category: "algorithm",
    domain_id: "algorithms",
    capability_status: "IMPLEMENTED",
    domain_dependencies: ["M4.2:algorithms", "M4.4:3d_motion", "M4.5:director", "M5:qa"],
    known_limitations: ["CPU software rendering only (no GPU PBR); human pedagogy NOT_VERIFIED."],
  }),
  makeDescriptor({
    template_id: "wf-tpl-mathematics-v1",
    name: "Mathematics Educational Video",
    category: "mathematics",
    domain_id: "mathematics",
    capability_status: "IMPLEMENTED",
    domain_dependencies: ["M4.2:mathematics", "M4.4:fourier_series/calculus", "M4.5:director", "M5:qa"],
    known_limitations: ["Covers implemented M4.2 math concepts (Fourier series, derivatives, quadratic, etc.); symbolic proofs beyond M4.2 are blocked."],
  }),
  makeDescriptor({
    template_id: "wf-tpl-physics-v1",
    name: "Physics Educational Video",
    category: "physics",
    domain_id: "physics",
    capability_status: "IMPLEMENTED",
    domain_dependencies: ["M4.2:physics", "M4.4:electromagnetic_induction/mechanics", "M4.5:director", "M5:qa"],
    known_limitations: ["Idealized educational physics approximations; no finite-element Maxwell solver."],
  }),
  makeDescriptor({
    template_id: "wf-tpl-chemistry-v1",
    name: "Chemistry Educational Video",
    category: "chemistry",
    domain_id: "chemistry",
    capability_status: "IMPLEMENTED",
    domain_dependencies: ["M4.2:chemistry", "M4.4:molecular_motion", "M4.5:director", "M5:qa"],
    known_limitations: ["Schematic molecular models; no quantum ab-initio orbital solver."],
  }),
  makeDescriptor({
    template_id: "wf-tpl-biology-v1",
    name: "Biology Educational Video",
    category: "biology",
    domain_id: "biology",
    capability_status: "IMPLEMENTED",
    domain_dependencies: ["M4.2:biology", "M4.4:dna/cell_motion", "M4.5:director", "M5:qa"],
    known_limitations: ["Teaching-level molecular/cellular schematics; not clinical or molecular-dynamics simulation."],
  }),
  makeDescriptor({
    template_id: "wf-tpl-astronomy-v1",
    name: "Astronomy Educational Video",
    category: "astronomy",
    domain_id: "astronomy",
    capability_status: "IMPLEMENTED",
    domain_dependencies: ["M4.2:astronomy", "M4.4:orbital_3d", "M4.5:director", "M5:qa"],
    known_limitations: ["Keplerian & schematic GR illustrations; not N-body relativistic raytracing."],
  }),
  makeDescriptor({
    template_id: "wf-tpl-computer-science-v1",
    name: "Computer Science Educational Video",
    category: "computer_science",
    domain_id: "computer_science",
    capability_status: "IMPLEMENTED",
    domain_dependencies: ["M4.2:computer_science", "M4.4:neural_learning", "M4.5:director", "M5:qa"],
    known_limitations: ["Educational small-network backprop/memory visuals; not GPU deep-learning cluster training."],
  }),
  makeDescriptor({
    template_id: "wf-tpl-general-research-v1",
    name: "General Research-to-Video",
    category: "general",
    domain_id: null,
    capability_status: "PARTIAL",
    domain_dependencies: ["M5:research", "M4.2:domain_router", "M4.5:director", "M5:qa"],
    known_limitations: [
      "PARTIAL: automatically routes supported STEM domains; topics outside implemented M4.2 plugins are honestly BLOCKED rather than fabricated.",
    ],
  }),
];

export function listM62WorkflowTemplates(): WorkflowTemplateDescriptor[] {
  return M62_WORKFLOW_TEMPLATES;
}

export function getM62WorkflowTemplate(templateId: string): WorkflowTemplateDescriptor | undefined {
  return M62_WORKFLOW_TEMPLATES.find((t) => t.template_id === templateId);
}

export function selectM62TemplateForDomain(domainId: string | null): WorkflowTemplateDescriptor {
  if (domainId) {
    const exact = M62_WORKFLOW_TEMPLATES.find((t) => t.domain_id === domainId);
    if (exact) return exact;
  }
  return M62_WORKFLOW_TEMPLATES.find((t) => t.template_id === "wf-tpl-general-research-v1")!;
}
