/**
 * M6.7 Phase F — Composable Scene Component Catalog (14 Typed Components) & DAG Compiler.
 *
 * Compiles validated scene components into real M6.2 `WorkflowDefinition` DAGs
 * with strictly typed input/output contracts and zero arbitrary untyped edges.
 */
import type { WorkflowDefinition, WorkflowEdge, WorkflowNode } from "../m62/types.js";
import type { M67ComponentId, TemplateSceneComponent } from "./types.js";

export const M67_SCENE_COMPONENTS: Record<M67ComponentId, TemplateSceneComponent> = {
  opening_hook: {
    component_id: "opening_hook",
    name: "Opening Hook",
    description: "Presents a clear, scientifically accurate motivating question without clickbait distortion.",
    version: "1.0.0",
    dependencies: [],
    input_contract: { contract_type: "TopicSpec", required_fields: ["topic"] },
    output_contract: { contract_type: "HookSceneSpec", required_fields: ["hook_prompt", "topic"] },
    resource_requirements: { cpu_units: 1, ram_mb: 64 },
    duration_estimate_sec: 4,
    validation_requirements: ["no_clickbait_false_claim"],
  },
  context_introduction: {
    component_id: "context_introduction",
    name: "Context Introduction",
    description: "Establishes domain definitions, units, and boundary conditions.",
    version: "1.0.0",
    dependencies: ["opening_hook"],
    input_contract: { contract_type: "HookSceneSpec", required_fields: ["topic"] },
    output_contract: { contract_type: "ContextSpec", required_fields: ["definitions", "domain_id"] },
    resource_requirements: { cpu_units: 1, ram_mb: 64 },
    duration_estimate_sec: 6,
    validation_requirements: ["verified_definitions"],
  },
  concept_explanation: {
    component_id: "concept_explanation",
    name: "Concept Explanation",
    description: "Core structured pedagogical breakdown linked to verified claims.",
    version: "1.0.0",
    dependencies: ["context_introduction"],
    input_contract: { contract_type: "ContextSpec", required_fields: ["definitions"] },
    output_contract: { contract_type: "ConceptScriptSpec", required_fields: ["claims", "script_segments"] },
    resource_requirements: { cpu_units: 1, ram_mb: 96 },
    duration_estimate_sec: 10,
    validation_requirements: ["all_claims_traced"],
  },
  mathematical_derivation: {
    component_id: "mathematical_derivation",
    name: "Mathematical Derivation",
    description: "Step-by-step symbolic/analytic derivation with explicit assumptions.",
    version: "1.0.0",
    dependencies: ["concept_explanation"],
    input_contract: { contract_type: "ConceptScriptSpec", required_fields: ["claims"] },
    output_contract: { contract_type: "DerivationSpec", required_fields: ["equations", "assumptions"] },
    resource_requirements: { cpu_units: 1, ram_mb: 96 },
    duration_estimate_sec: 10,
    validation_requirements: ["symbolic_consistency", "explicit_assumptions"],
  },
  scientific_mechanism: {
    component_id: "scientific_mechanism",
    name: "Scientific Mechanism",
    description: "Stepwise causal physical, chemical, or biological mechanism.",
    version: "1.0.0",
    dependencies: ["concept_explanation"],
    input_contract: { contract_type: "ConceptScriptSpec", required_fields: ["claims"] },
    output_contract: { contract_type: "MechanismSpec", required_fields: ["stages", "causal_links"] },
    resource_requirements: { cpu_units: 1, ram_mb: 96 },
    duration_estimate_sec: 10,
    validation_requirements: ["verified_causal_direction"],
  },
  visual_demonstration: {
    component_id: "visual_demonstration",
    name: "Visual Demonstration",
    description: "Renders deterministic domain-plugin visual states synchronized with narration.",
    version: "1.0.0",
    dependencies: ["concept_explanation"],
    input_contract: { contract_type: "ConceptScriptSpec", required_fields: ["script_segments"] },
    output_contract: { contract_type: "VisualFramesSpec", required_fields: ["frame_count", "model_id"] },
    resource_requirements: { cpu_units: 2, ram_mb: 256 },
    duration_estimate_sec: 10,
    validation_requirements: ["finite_geometry", "state_model_sync"],
  },
  simulation: {
    component_id: "simulation",
    name: "Deterministic Simulation",
    description: "Executes parameterized state-transition simulation with SI units.",
    version: "1.0.0",
    dependencies: ["visual_demonstration"],
    input_contract: { contract_type: "VisualFramesSpec", required_fields: ["model_id"] },
    output_contract: { contract_type: "SimulationTraceSpec", required_fields: ["states", "units"] },
    resource_requirements: { cpu_units: 2, ram_mb: 256 },
    duration_estimate_sec: 8,
    validation_requirements: ["monotonic_timeline", "unit_consistency"],
  },
  comparison: {
    component_id: "comparison",
    name: "Comparison",
    description: "Contrasts competing models, complexities, or regimes side by side.",
    version: "1.0.0",
    dependencies: ["concept_explanation"],
    input_contract: { contract_type: "ConceptScriptSpec", required_fields: ["claims"] },
    output_contract: { contract_type: "ComparisonSpec", required_fields: ["baseline", "target"] },
    resource_requirements: { cpu_units: 1, ram_mb: 96 },
    duration_estimate_sec: 6,
    validation_requirements: ["fair_comparison_basis"],
  },
  experiment: {
    component_id: "experiment",
    name: "Experiment & Observation",
    description: "Walks through controlled experimental setup and observed outcome.",
    version: "1.0.0",
    dependencies: ["context_introduction"],
    input_contract: { contract_type: "ContextSpec", required_fields: ["definitions"] },
    output_contract: { contract_type: "ExperimentSpec", required_fields: ["variables", "observation"] },
    resource_requirements: { cpu_units: 1, ram_mb: 96 },
    duration_estimate_sec: 8,
    validation_requirements: ["no_fabricated_experimental_data"],
  },
  real_world_application: {
    component_id: "real_world_application",
    name: "Real-World Application",
    description: "Connects verified scientific principle to a concrete engineering or natural system.",
    version: "1.0.0",
    dependencies: ["visual_demonstration"],
    input_contract: { contract_type: "VisualFramesSpec", required_fields: ["model_id"] },
    output_contract: { contract_type: "ApplicationSpec", required_fields: ["example_domain", "mapping"] },
    resource_requirements: { cpu_units: 1, ram_mb: 64 },
    duration_estimate_sec: 5,
    validation_requirements: ["grounded_application"],
  },
  misconception_correction: {
    component_id: "misconception_correction",
    name: "Misconception Correction",
    description: "Explicitly labels and corrects common student misconceptions.",
    version: "1.0.0",
    dependencies: ["concept_explanation"],
    input_contract: { contract_type: "ConceptScriptSpec", required_fields: ["claims"] },
    output_contract: { contract_type: "MisconceptionSpec", required_fields: ["misconception", "correction"] },
    resource_requirements: { cpu_units: 1, ram_mb: 64 },
    duration_estimate_sec: 5,
    validation_requirements: ["clearly_labeled_misconception"],
  },
  limitations: {
    component_id: "limitations",
    name: "Model Assumptions & Limitations",
    description: "Discloses idealized assumptions, scale simplifications, and boundaries of validity.",
    version: "1.0.0",
    dependencies: ["visual_demonstration"],
    input_contract: { contract_type: "VisualFramesSpec", required_fields: ["model_id"] },
    output_contract: { contract_type: "LimitationsSpec", required_fields: ["assumptions", "limitations"] },
    resource_requirements: { cpu_units: 1, ram_mb: 48 },
    duration_estimate_sec: 5,
    validation_requirements: ["explicit_limitations_present"],
  },
  summary: {
    component_id: "summary",
    name: "Summary & Key Takeaway",
    description: "Consolidates verified learning objectives and formulas.",
    version: "1.0.0",
    dependencies: ["limitations"],
    input_contract: { contract_type: "LimitationsSpec", required_fields: ["limitations"] },
    output_contract: { contract_type: "SummarySpec", required_fields: ["takeaways"] },
    resource_requirements: { cpu_units: 1, ram_mb: 48 },
    duration_estimate_sec: 4,
    validation_requirements: ["aligned_with_verified_claims"],
  },
  closing: {
    component_id: "closing",
    name: "Closing & Final Render Gate",
    description: "Triggers final MP4 encoding, FFprobe/SHA-256 verification, and artifact registration.",
    version: "1.0.0",
    dependencies: ["summary"],
    input_contract: { contract_type: "SummarySpec", required_fields: ["takeaways"] },
    output_contract: { contract_type: "FinalVideoPackage", required_fields: ["artifact_ids", "qa_verdict"] },
    resource_requirements: { cpu_units: 2, ram_mb: 512 },
    duration_estimate_sec: 3,
    validation_requirements: ["ffprobe_valid", "sha256_verified", "scientific_gate_pass"],
  },
};

export function listSceneComponents(): TemplateSceneComponent[] {
  return Object.values(M67_SCENE_COMPONENTS);
}

/**
 * Compiles an ordered set of scene component IDs into a typed, acyclic M6.2
 * `WorkflowDefinition` DAG with validated edges and contracts.
 */
export function composeWorkflowFromComponents(opts: {
  templateId: string;
  name: string;
  version: string;
  componentIds: M67ComponentId[];
  cpuUnits?: number;
  ramMb?: number;
}): { ok: true; workflow: WorkflowDefinition; totalEstimatedDurationSec: number } | { ok: false; errors: string[] } {
  const errors: string[] = [];
  const selected = new Set<M67ComponentId>();
  for (const cid of opts.componentIds) {
    if (!M67_SCENE_COMPONENTS[cid]) {
      errors.push(`Unknown component_id: ${cid}`);
      continue;
    }
    if (selected.has(cid)) {
      errors.push(`Duplicate component_id in composition: ${cid}`);
      continue;
    }
    selected.add(cid);
  }
  if (opts.componentIds.length === 0) {
    errors.push("Composition must include at least one scene component");
  }

  // Verify every component's declared dependencies are satisfied inside the composed template
  for (const cid of opts.componentIds) {
    const comp = M67_SCENE_COMPONENTS[cid];
    if (!comp) continue;
    for (const dep of comp.dependencies) {
      if (!selected.has(dep)) {
        errors.push(`Component '${cid}' requires missing dependency '${dep}'`);
      }
    }
  }

  if (errors.length > 0) {
    return { ok: false, errors };
  }

  const now = "2026-12-09T00:00:00.000Z";
  const nodes: WorkflowNode[] = [];
  const edges: WorkflowEdge[] = [];
  let totalDuration = 0;

  for (const cid of opts.componentIds) {
    const comp = M67_SCENE_COMPONENTS[cid]!;
    totalDuration += comp.duration_estimate_sec;
    const nodeType: WorkflowNode["type"] =
      cid === "limitations" || cid === "closing" ? "VALIDATION" : "TASK";

    nodes.push({
      id: cid,
      name: comp.name,
      type: nodeType,
      description: comp.description,
      handler_key: `m67_component_${cid}`,
      input_contract: comp.input_contract,
      output_contract: comp.output_contract,
      dependencies: [...comp.dependencies],
      execution_mode: "LOCAL",
      timeout_ms: cid === "closing" ? 300_000 : 60_000,
      retry_policy: {
        max_attempts: cid === "closing" ? 1 : 2,
        initial_delay_ms: 100,
        maximum_delay_ms: 1_000,
        backoff_strategy: "EXPONENTIAL",
        retryable_error_categories: ["TRANSIENT", "RESOURCE"],
      },
      resource_requirements: {
        cpu_units: comp.resource_requirements.cpu_units,
        ram_mb: comp.resource_requirements.ram_mb,
      },
      failure_policy: "FAIL_FAST",
      validation_policy: {
        required_output_fields: [...comp.output_contract.required_fields],
        scientific_hard_gate: cid === "limitations" || cid === "closing",
      },
    });

    for (const dep of comp.dependencies) {
      edges.push({
        from: dep,
        to: cid,
        dependency_type: "DATA",
      });
    }
  }

  const workflow: WorkflowDefinition = {
    id: `wf-${opts.templateId}`,
    name: `${opts.name} Workflow`,
    description: `Compiled typed M6.2 workflow DAG for template ${opts.templateId} v${opts.version}`,
    version: opts.version,
    input_schema: { contract_type: "TopicSpec", required_fields: ["topic"] },
    output_schema: { contract_type: "FinalVideoPackage", required_fields: ["artifact_ids", "qa_verdict"] },
    execution_policy: {
      max_concurrency: 2,
      allow_parallel: true,
      fallback_to_sequential: true,
      max_subworkflow_depth: 3,
      fail_fast_on_scientific_error: true,
    },
    resource_requirements: {
      cpu_units: opts.cpuUnits ?? 2,
      ram_mb: opts.ramMb ?? 512,
    },
    timeout_policy: {
      workflow_timeout_ms: 600_000,
      default_node_timeout_ms: 60_000,
    },
    retry_policy: {
      max_attempts: 2,
      initial_delay_ms: 100,
      maximum_delay_ms: 1_000,
      backoff_strategy: "EXPONENTIAL",
      retryable_error_categories: ["TRANSIENT", "RESOURCE"],
    },
    validation_rules: ["typed_component_contracts", "scientific_hard_gate", "sha256_artifact_integrity"],
    nodes,
    edges,
    created_at: now,
    updated_at: now,
  };

  return { ok: true, workflow, totalEstimatedDurationSec: totalDuration };
}
