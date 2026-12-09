/**
 * M6.7.1 Phase F — Unified Executable M6.2 Workflow Definition (`wf-m671-unified-create`).
 *
 * Reuses M6.2 `UniversalWorkflowEngine` directly (ZERO duplicate workflow engines)
 * and wires ALL 19 logical Create→M6→M4 stages PLUS conditional domain-specific
 * verification nodes using M6.2's safe typed `ConditionExpression`.
 */
import type { WorkflowDefinition, WorkflowEdge, WorkflowNode } from "../m62/types.js";

export const M671_WORKFLOW_ID = "wf-m671-unified-create";
export const M671_WORKFLOW_VERSION = "6.7.1";

export const M671_LOGICAL_STAGES: ReadonlyArray<{
  id: string;
  name: string;
  service: "M6" | "M4";
  conditional?: boolean;
}> = [
  { id: "CREATE_VALIDATION", name: "Create Request Validation", service: "M6" },
  { id: "TOPIC_UNDERSTANDING", name: "Topic Understanding", service: "M4" },
  { id: "DOMAIN_DETECTION", name: "Domain Detection (M4.2)", service: "M4" },
  { id: "TEMPLATE_SELECTION", name: "Adaptive Template Selection (M6.7)", service: "M6" },
  { id: "RESEARCH", name: "Scientific Research", service: "M4" },
  { id: "EVIDENCE_VALIDATION", name: "Evidence & Fact Validation", service: "M4" },
  { id: "MATH_FORMULA_CHECK", name: "Math Formula & Graph Check", service: "M4", conditional: true },
  { id: "PHYSICS_SIM_CHECK", name: "Physics Simulation Check", service: "M4", conditional: true },
  { id: "BIOLOGY_PROCESS_CHECK", name: "Biology Process Check", service: "M4", conditional: true },
  { id: "CS_STATE_TRANSITION_CHECK", name: "CS State Transition Check", service: "M4", conditional: true },
  { id: "CONCEPT_PLANNING", name: "Concept & Director Planning (M4.5)", service: "M4" },
  { id: "SCRIPT", name: "Educational Script Generation", service: "M4" },
  { id: "STORYBOARD", name: "Storyboard Planning", service: "M4" },
  { id: "SCENE_GENERATION", name: "Scene Graph Generation (M4.4)", service: "M4" },
  { id: "VISUALIZATION", name: "Domain Visualization (M4.2/M4.4)", service: "M4" },
  { id: "ANIMATION", name: "Motion & Animation Synthesis (M4.4)", service: "M4" },
  { id: "AUDIO", name: "Audio & Narration Production", service: "M4" },
  { id: "SUBTITLES", name: "Subtitle Generation (SRT/ASS)", service: "M4" },
  { id: "TIMELINE", name: "Authoritative Timeline Composition", service: "M4" },
  { id: "RENDER", name: "Final Video Rendering (FFmpeg)", service: "M4" },
  { id: "QUALITY_CONTROL", name: "Scientific & Technical QC", service: "M4" },
  { id: "ARTIFACT_REGISTRATION", name: "M6.4 Artifact Registry & SHA256", service: "M6" },
  { id: "FINAL_PACKAGE", name: "M6.5 Traceability & Final Package", service: "M6" },
] as const;

function makeNode(
  id: string,
  name: string,
  dependencies: string[],
  opts?: {
    type?: WorkflowNode["type"];
    condition?: WorkflowNode["condition"];
    optional?: boolean;
    requiresRenderSlot?: boolean;
    scientificHardGate?: boolean;
    timeoutMs?: number;
  }
): WorkflowNode {
  return {
    id,
    name,
    type: opts?.type ?? "TASK",
    description: `M6.7.1 unified pipeline node: ${name}`,
    handler_key: `m671:${id}`,
    input_contract: { contract_type: "M671StageInput", required_fields: [], description: `Input for ${id}` },
    output_contract: { contract_type: "M671StageOutput", required_fields: ["stage_id", "status"], description: `Output for ${id}` },
    dependencies,
    execution_mode: "LOCAL",
    timeout_ms: opts?.timeoutMs ?? 120_000,
    retry_policy: {
      max_attempts: opts?.scientificHardGate ? 1 : 2,
      initial_delay_ms: 250,
      maximum_delay_ms: 2_000,
      backoff_strategy: "LINEAR",
      retryable_error_categories: ["TRANSIENT", "RESOURCE"],
    },
    condition: opts?.condition,
    resource_requirements: {
      cpu_units: opts?.requiresRenderSlot ? 2 : 1,
      ram_mb: opts?.requiresRenderSlot ? 512 : 64,
      requires_render_slot: opts?.requiresRenderSlot ?? false,
      gpu_required: false,
    },
    failure_policy: opts?.optional ? "SKIP_OPTIONAL_NODE" : "FAIL_FAST",
    validation_policy: {
      required_output_fields: ["stage_id", "status"],
      scientific_hard_gate: opts?.scientificHardGate ?? false,
    },
    optional: opts?.optional ?? false,
  };
}

export function buildM671UnifiedWorkflowDefinition(): WorkflowDefinition {
  const nodes: WorkflowNode[] = [
    makeNode("CREATE_VALIDATION", "Create Request Validation", [], { type: "VALIDATION" }),
    makeNode("TOPIC_UNDERSTANDING", "Topic Understanding", ["CREATE_VALIDATION"]),
    makeNode("DOMAIN_DETECTION", "Domain Detection (M4.2)", ["TOPIC_UNDERSTANDING"], {
      type: "VALIDATION",
      scientificHardGate: true,
    }),
    makeNode("TEMPLATE_SELECTION", "Adaptive Template Selection (M6.7)", ["DOMAIN_DETECTION"]),
    makeNode("RESEARCH", "Scientific Research", ["TEMPLATE_SELECTION"]),
    makeNode("EVIDENCE_VALIDATION", "Evidence & Fact Validation", ["RESEARCH"], {
      type: "VALIDATION",
      scientificHardGate: true,
    }),
    // Conditional domain-specific branches using M6.2 typed ConditionExpression
    makeNode("MATH_FORMULA_CHECK", "Math Formula & Graph Check", ["EVIDENCE_VALIDATION"], {
      type: "TASK",
      optional: true,
      condition: { op: "EQUALS", path: "nodes.DOMAIN_DETECTION.domain_id", value: "mathematics" },
    }),
    makeNode("PHYSICS_SIM_CHECK", "Physics Simulation Check", ["EVIDENCE_VALIDATION"], {
      type: "TASK",
      optional: true,
      condition: { op: "EQUALS", path: "nodes.DOMAIN_DETECTION.domain_id", value: "physics" },
    }),
    makeNode("BIOLOGY_PROCESS_CHECK", "Biology Process Check", ["EVIDENCE_VALIDATION"], {
      type: "TASK",
      optional: true,
      condition: { op: "EQUALS", path: "nodes.DOMAIN_DETECTION.domain_id", value: "biology" },
    }),
    makeNode("CS_STATE_TRANSITION_CHECK", "CS State Transition Check", ["EVIDENCE_VALIDATION"], {
      type: "TASK",
      optional: true,
      condition: { op: "EQUALS", path: "nodes.DOMAIN_DETECTION.domain_id", value: "computer_science" },
    }),
    makeNode(
      "CONCEPT_PLANNING",
      "Concept & Director Planning (M4.5)",
      [
        "EVIDENCE_VALIDATION",
        "MATH_FORMULA_CHECK",
        "PHYSICS_SIM_CHECK",
        "BIOLOGY_PROCESS_CHECK",
        "CS_STATE_TRANSITION_CHECK",
      ],
      { type: "JOIN" }
    ),
    makeNode("SCRIPT", "Educational Script Generation", ["CONCEPT_PLANNING"], { timeoutMs: 300_000 }),
    makeNode("STORYBOARD", "Storyboard Planning", ["SCRIPT"]),
    makeNode("SCENE_GENERATION", "Scene Graph Generation (M4.4)", ["STORYBOARD"]),
    makeNode("VISUALIZATION", "Domain Visualization (M4.2/M4.4)", ["SCENE_GENERATION"]),
    makeNode("ANIMATION", "Motion & Animation Synthesis (M4.4)", ["VISUALIZATION"]),
    makeNode("AUDIO", "Audio & Narration Production", ["SCRIPT"]),
    makeNode("SUBTITLES", "Subtitle Generation (SRT/ASS)", ["AUDIO"]),
    makeNode("TIMELINE", "Authoritative Timeline Composition", ["ANIMATION", "SUBTITLES"], {
      type: "JOIN",
    }),
    makeNode("RENDER", "Final Video Rendering (FFmpeg)", ["TIMELINE"], {
      requiresRenderSlot: true,
      timeoutMs: 600_000,
    }),
    makeNode("QUALITY_CONTROL", "Scientific & Technical QC", ["RENDER"], {
      type: "VALIDATION",
    }),
    makeNode("ARTIFACT_REGISTRATION", "M6.4 Artifact Registry & SHA256", ["QUALITY_CONTROL"], {
      type: "CHECKPOINT",
    }),
    makeNode("FINAL_PACKAGE", "M6.5 Traceability & Final Package", ["ARTIFACT_REGISTRATION"]),
  ];

  const edges: WorkflowEdge[] = [];
  for (const node of nodes) {
    for (const dep of node.dependencies) {
      edges.push({
        id: `${dep}->${node.id}`,
        from: dep,
        to: node.id,
        dependency_type: node.condition ? "CONDITIONAL" : "DATA",
        condition: node.condition,
      });
    }
  }

  return {
    id: M671_WORKFLOW_ID,
    name: "M6.7.1 Unified Educational Video Production Workflow",
    description:
      "Single unified M6.2 DAG connecting Create UI -> M6.1 Control Plane -> M6.7 Templates -> M6.3/M6.6 Scheduler -> M4 Production Adapter -> M6.4 Artifact Registry -> M6.5 Traceability.",
    version: M671_WORKFLOW_VERSION,
    nodes,
    edges,
    input_schema: {
      contract_type: "CreateVideoRequestEnvelope",
      required_fields: ["create_job_id", "request"],
      description: "M6.7.1 CreateVideoRequest envelope",
    },
    output_schema: {
      contract_type: "M671FinalPackage",
      required_fields: ["status"],
      description: "M6.7.1 Final packaged video + provenance + QC",
    },
    execution_policy: {
      max_concurrency: 2,
      allow_parallel: true,
      fallback_to_sequential: true,
      max_subworkflow_depth: 2,
      fail_fast_on_scientific_error: true,
    },
    resource_requirements: {
      cpu_units: 2,
      ram_mb: 512,
      requires_render_slot: true,
      gpu_required: false,
    },
    timeout_policy: {
      workflow_timeout_ms: 900_000,
      default_node_timeout_ms: 120_000,
    },
    retry_policy: {
      max_attempts: 2,
      initial_delay_ms: 250,
      maximum_delay_ms: 2_000,
      backoff_strategy: "LINEAR",
      retryable_error_categories: ["TRANSIENT", "RESOURCE"],
    },
    validation_rules: [
      "no_cycles",
      "scientific_hard_gate_enabled",
      "m64_physical_artifact_integrity",
    ],
    created_at: "2026-12-10T00:00:00.000Z",
    updated_at: "2026-12-10T00:00:00.000Z",
  };
}
