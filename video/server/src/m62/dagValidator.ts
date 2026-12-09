/**
 * M6.2 Phase C — DAG Validation Engine.
 *
 * Performs strict pre-execution static validation of WorkflowDefinitions:
 * - Unique node IDs & unique edge IDs
 * - Valid node references across dependencies & edges
 * - No self-dependencies
 * - Cycle detection with concrete cycle path explanation
 * - Contract schema checks & dependency contract compatibility
 * - Reachability from entry nodes to terminal nodes (detects orphan/unreachable nodes)
 * - Safe condition expression AST validation
 * - Retry policy, timeout policy, failure policy & subworkflow checks
 * - Deterministic Kahn topological ordering + parallel wave computation
 */
import { validateConditionExpression } from "./conditionEvaluator.js";
import type {
  BackoffStrategy,
  ErrorCategory,
  FailurePolicy,
  WorkflowDefinition,
  WorkflowExecutionMode,
  WorkflowNode,
  WorkflowNodeType,
  WorkflowValidationDiagnostic,
  WorkflowValidationResult,
} from "./types.js";

const VALID_NODE_TYPES = new Set<WorkflowNodeType>([
  "TASK",
  "CONDITION",
  "PARALLEL",
  "JOIN",
  "VALIDATION",
  "APPROVAL",
  "CHECKPOINT",
  "SUBWORKFLOW",
]);

const VALID_EXECUTION_MODES = new Set<WorkflowExecutionMode>([
  "LOCAL",
  "HOST_AGENT",
  "EXTERNAL_FREE_SERVICE",
  "MANUAL_APPROVAL",
  "SEQUENTIAL_FALLBACK",
]);

const VALID_FAILURE_POLICIES = new Set<FailurePolicy>([
  "FAIL_FAST",
  "CONTINUE_INDEPENDENT_BRANCHES",
  "SKIP_OPTIONAL_NODE",
  "REQUIRE_APPROVAL",
  "MARK_PARTIAL",
]);

const VALID_BACKOFF = new Set<BackoffStrategy>(["FIXED", "LINEAR", "EXPONENTIAL"]);

const VALID_ERROR_CATEGORIES = new Set<ErrorCategory>([
  "TRANSIENT",
  "RESOURCE",
  "VALIDATION",
  "SCIENTIFIC",
  "SECURITY",
  "PERMANENT",
  "CANCELLED",
  "UNKNOWN",
]);

const FORBIDDEN_AUTO_RETRY_CATEGORIES = new Set<ErrorCategory>(["SCIENTIFIC", "SECURITY", "PERMANENT", "CANCELLED"]);

export function validateWorkflowDefinition(
  def: WorkflowDefinition,
  subworkflowLookup?: (id: string, version: string) => WorkflowDefinition | undefined
): WorkflowValidationResult {
  const diagnostics: WorkflowValidationDiagnostic[] = [];

  const pushErr = (
    error_code: string,
    node_id: string | null,
    edge_ref: string | null,
    explanation: string,
    suggested_correction: string
  ) => {
    diagnostics.push({ severity: "ERROR", error_code, node_id, edge_ref, explanation, suggested_correction });
  };

  if (!def || !def.id || !def.version) {
    pushErr(
      "WF_INVALID_METADATA",
      null,
      null,
      "WorkflowDefinition must define non-empty id and version.",
      "Provide a stable id (e.g. wf-math-v1) and semantic version (e.g. 1.0.0)."
    );
  }

  if (!Array.isArray(def.nodes) || def.nodes.length === 0) {
    pushErr(
      "WF_EMPTY_NODES",
      null,
      null,
      "WorkflowDefinition contains zero nodes.",
      "Add at least one valid WorkflowNode."
    );
    return {
      valid: false,
      workflow_id: def?.id ?? "unknown",
      workflow_version: def?.version ?? "0.0.0",
      diagnostics,
      topological_order: [],
      parallel_waves: [],
      terminal_nodes: [],
      entry_nodes: [],
    };
  }

  if (!def.execution_policy || def.execution_policy.max_concurrency < 1) {
    pushErr(
      "WF_INVALID_CONCURRENCY",
      null,
      null,
      `execution_policy.max_concurrency must be >= 1 (got ${def.execution_policy?.max_concurrency}).`,
      "Set execution_policy.max_concurrency to a positive integer (e.g. 2)."
    );
  }

  if (!def.timeout_policy || def.timeout_policy.workflow_timeout_ms <= 0) {
    pushErr(
      "WF_INVALID_TIMEOUT_POLICY",
      null,
      null,
      "timeout_policy.workflow_timeout_ms must be > 0.",
      "Set timeout_policy.workflow_timeout_ms to a positive millisecond budget."
    );
  }

  // 1. Unique node IDs + node-level contracts & policies
  const byId = new Map<string, WorkflowNode>();
  for (const n of def.nodes) {
    if (!n.id || typeof n.id !== "string") {
      pushErr("NODE_MISSING_ID", null, null, "A node is missing a valid string id.", "Assign a unique string id to every node.");
      continue;
    }
    if (byId.has(n.id)) {
      pushErr(
        "DUPLICATE_NODE_ID",
        n.id,
        null,
        `Duplicate node id "${n.id}" detected in workflow "${def.id}".`,
        `Rename the duplicate node id "${n.id}" so every node id is unique.`
      );
    } else {
      byId.set(n.id, n);
    }

    if (!VALID_NODE_TYPES.has(n.type)) {
      pushErr(
        "INVALID_NODE_TYPE",
        n.id,
        null,
        `Node "${n.id}" has unsupported type "${String(n.type)}".`,
        `Use one of: ${Array.from(VALID_NODE_TYPES).join(", ")}.`
      );
    }

    if (!VALID_EXECUTION_MODES.has(n.execution_mode)) {
      pushErr(
        "INVALID_EXECUTION_MODE",
        n.id,
        null,
        `Node "${n.id}" has unsupported execution_mode "${String(n.execution_mode)}".`,
        `Use one of: ${Array.from(VALID_EXECUTION_MODES).join(", ")}.`
      );
    }

    if (!VALID_FAILURE_POLICIES.has(n.failure_policy)) {
      pushErr(
        "INVALID_FAILURE_POLICY",
        n.id,
        null,
        `Node "${n.id}" has invalid failure_policy "${String(n.failure_policy)}".`,
        `Use one of: ${Array.from(VALID_FAILURE_POLICIES).join(", ")}.`
      );
    }

    if (typeof n.timeout_ms !== "number" || !Number.isFinite(n.timeout_ms) || n.timeout_ms <= 0) {
      pushErr(
        "INVALID_NODE_TIMEOUT",
        n.id,
        null,
        `Node "${n.id}" has invalid timeout_ms (${String(n.timeout_ms)}).`,
        "Set timeout_ms to a finite positive number of milliseconds."
      );
    }

    // Retry policy checks
    const rp = n.retry_policy;
    if (!rp || typeof rp.max_attempts !== "number" || rp.max_attempts < 1) {
      pushErr(
        "INVALID_RETRY_POLICY",
        n.id,
        null,
        `Node "${n.id}" retry_policy.max_attempts must be >= 1.`,
        "Set retry_policy.max_attempts to at least 1."
      );
    } else {
      if (rp.initial_delay_ms < 0 || rp.maximum_delay_ms < rp.initial_delay_ms) {
        pushErr(
          "INVALID_RETRY_DELAYS",
          n.id,
          null,
          `Node "${n.id}" retry delays are invalid (initial=${rp.initial_delay_ms}, max=${rp.maximum_delay_ms}).`,
          "Ensure 0 <= initial_delay_ms <= maximum_delay_ms."
        );
      }
      if (!VALID_BACKOFF.has(rp.backoff_strategy)) {
        pushErr(
          "INVALID_BACKOFF_STRATEGY",
          n.id,
          null,
          `Node "${n.id}" has unsupported backoff_strategy "${String(rp.backoff_strategy)}".`,
          "Use FIXED, LINEAR, or EXPONENTIAL."
        );
      }
      for (const cat of rp.retryable_error_categories ?? []) {
        if (!VALID_ERROR_CATEGORIES.has(cat)) {
          pushErr(
            "INVALID_ERROR_CATEGORY",
            n.id,
            null,
            `Node "${n.id}" references unknown error category "${String(cat)}".`,
            `Use valid categories: ${Array.from(VALID_ERROR_CATEGORIES).join(", ")}.`
          );
        } else if (FORBIDDEN_AUTO_RETRY_CATEGORIES.has(cat)) {
          pushErr(
            "FORBIDDEN_AUTO_RETRY_CATEGORY",
            n.id,
            null,
            `Node "${n.id}" configures automatic retry on forbidden error category "${cat}".`,
            `Remove "${cat}" from retryable_error_categories; scientific/security/permanent errors must never auto-retry.`
          );
        }
      }
    }

    // Contract schema checks
    if (!n.input_contract?.contract_type || !Array.isArray(n.input_contract?.required_fields)) {
      pushErr(
        "INVALID_INPUT_CONTRACT",
        n.id,
        null,
        `Node "${n.id}" is missing a valid input_contract.`,
        "Define input_contract with contract_type and required_fields array."
      );
    }
    if (!n.output_contract?.contract_type || !Array.isArray(n.output_contract?.required_fields)) {
      pushErr(
        "INVALID_OUTPUT_CONTRACT",
        n.id,
        null,
        `Node "${n.id}" is missing a valid output_contract.`,
        "Define output_contract with contract_type and required_fields array."
      );
    }

    // Condition AST validation
    if (n.condition) {
      const cErrs = validateConditionExpression(n.condition);
      for (const ce of cErrs) {
        pushErr(
          "INVALID_NODE_CONDITION",
          n.id,
          null,
          `Node "${n.id}" has invalid condition expression: ${ce}`,
          "Use valid typed ConditionExpression operators (EQUALS, NOT_EQUALS, GREATER_THAN, LESS_THAN, IN, EXISTS, AND, OR, NOT)."
        );
      }
    }

    // Subworkflow checks
    if (n.type === "SUBWORKFLOW") {
      if (!n.subworkflow?.subworkflow_id || !n.subworkflow?.subworkflow_version) {
        pushErr(
          "INVALID_SUBWORKFLOW_SPEC",
          n.id,
          null,
          `SUBWORKFLOW node "${n.id}" must define subworkflow_id and pinned subworkflow_version.`,
          "Specify subworkflow.subworkflow_id, subworkflow_version, input_mapping, and output_mapping."
        );
      } else if (n.subworkflow.subworkflow_id === def.id) {
        pushErr(
          "RECURSIVE_SUBWORKFLOW",
          n.id,
          null,
          `SUBWORKFLOW node "${n.id}" directly invokes parent workflow "${def.id}" (recursive cycle).`,
          "Reference a distinct acyclic child workflow definition."
        );
      } else if (subworkflowLookup) {
        const childDef = subworkflowLookup(n.subworkflow.subworkflow_id, n.subworkflow.subworkflow_version);
        if (!childDef) {
          pushErr(
            "MISSING_SUBWORKFLOW_DEFINITION",
            n.id,
            null,
            `Referenced subworkflow "${n.subworkflow.subworkflow_id}@${n.subworkflow.subworkflow_version}" was not found.`,
            "Register the pinned child workflow version before validation."
          );
        }
      }
    }
  }

  // 2. Validate edges & dependencies + build adjacency
  const seenEdgeIds = new Set<string>();
  const depsByNode = new Map<string, Set<string>>();
  const childrenByNode = new Map<string, Set<string>>();
  for (const id of byId.keys()) {
    depsByNode.set(id, new Set());
    childrenByNode.set(id, new Set());
  }

  for (const n of def.nodes) {
    if (!byId.has(n.id)) continue;
    for (const dep of n.dependencies ?? []) {
      const edgeRef = `${dep}->${n.id}`;
      if (dep === n.id) {
        pushErr(
          "SELF_DEPENDENCY",
          n.id,
          edgeRef,
          `Node "${n.id}" depends on itself.`,
          `Remove "${n.id}" from node "${n.id}".dependencies.`
        );
        continue;
      }
      if (!byId.has(dep)) {
        pushErr(
          "MISSING_DEPENDENCY_NODE",
          n.id,
          edgeRef,
          `Node "${n.id}" depends on nonexistent node "${dep}".`,
          `Add node "${dep}" or remove "${dep}" from "${n.id}".dependencies.`
        );
        continue;
      }
      depsByNode.get(n.id)!.add(dep);
      childrenByNode.get(dep)!.add(n.id);
    }
  }

  for (const e of def.edges ?? []) {
    const edgeRef = e.id ?? `${e.from}->${e.to}`;
    if (e.id) {
      if (seenEdgeIds.has(e.id)) {
        pushErr(
          "DUPLICATE_EDGE_ID",
          e.to,
          edgeRef,
          `Duplicate edge id "${e.id}".`,
          "Assign a unique id to every WorkflowEdge."
        );
      }
      seenEdgeIds.add(e.id);
    }
    if (e.from === e.to) {
      pushErr(
        "SELF_DEPENDENCY_EDGE",
        e.from,
        edgeRef,
        `Edge "${edgeRef}" connects node "${e.from}" to itself.`,
        "Remove the self-loop edge."
      );
      continue;
    }
    if (!byId.has(e.from)) {
      pushErr(
        "INVALID_EDGE_SOURCE",
        null,
        edgeRef,
        `Edge "${edgeRef}" references unknown source node "${e.from}".`,
        `Ensure edge.from matches an existing node id.`
      );
      continue;
    }
    if (!byId.has(e.to)) {
      pushErr(
        "INVALID_EDGE_TARGET",
        null,
        edgeRef,
        `Edge "${edgeRef}" references unknown target node "${e.to}".`,
        `Ensure edge.to matches an existing node id.`
      );
      continue;
    }
    if (e.condition) {
      const cErrs = validateConditionExpression(e.condition);
      for (const ce of cErrs) {
        pushErr(
          "INVALID_EDGE_CONDITION",
          e.to,
          edgeRef,
          `Edge "${edgeRef}" has invalid condition: ${ce}`,
          "Fix the edge condition expression AST."
        );
      }
    }
    depsByNode.get(e.to)!.add(e.from);
    childrenByNode.get(e.from)!.add(e.to);
  }

  // 3. Contract compatibility check: every required input field on a node must be
  // provided either by workflow input_schema or by at least one upstream ancestor's output_contract.
  const workflowInputFields = new Set([
    ...(def.input_schema?.required_fields ?? []),
    ...(def.input_schema?.optional_fields ?? []),
  ]);

  // 4. Deterministic Kahn topological ordering + cycle detection
  const indeg = new Map<string, number>();
  for (const [id, deps] of depsByNode.entries()) {
    indeg.set(id, deps.size);
  }

  const topological_order: string[] = [];
  const parallel_waves: string[][] = [];
  const visited = new Set<string>();
  const totalNodes = byId.size;

  while (visited.size < totalNodes) {
    const wave = Array.from(indeg.entries())
      .filter(([id, d]) => d === 0 && !visited.has(id))
      .map(([id]) => id)
      .sort();

    if (wave.length === 0) {
      const cycleNodes = Array.from(byId.keys())
        .filter((id) => !visited.has(id))
        .sort();
      pushErr(
        "DAG_CYCLE_DETECTED",
        cycleNodes[0] ?? null,
        cycleNodes.join(" -> "),
        `Workflow "${def.id}" contains a dependency cycle involving nodes: ${cycleNodes.join(", ")}.`,
        `Break the circular dependency among [${cycleNodes.join(", ")}] so the graph is a DAG.`
      );
      break;
    }

    parallel_waves.push(wave);
    for (const id of wave) {
      visited.add(id);
      topological_order.push(id);
      for (const ch of childrenByNode.get(id) ?? []) {
        indeg.set(ch, (indeg.get(ch) ?? 1) - 1);
      }
    }
  }

  const entry_nodes = Array.from(depsByNode.entries())
    .filter(([, deps]) => deps.size === 0)
    .map(([id]) => id)
    .sort();

  const terminal_nodes = Array.from(childrenByNode.entries())
    .filter(([, ch]) => ch.size === 0)
    .map(([id]) => id)
    .sort();

  if (entry_nodes.length === 0 && totalNodes > 0) {
    pushErr(
      "NO_ENTRY_NODE",
      null,
      null,
      "Workflow has no entry node with zero dependencies.",
      "Ensure at least one root node has empty dependencies."
    );
  }

  if (terminal_nodes.length === 0 && totalNodes > 0) {
    pushErr(
      "NO_TERMINAL_NODE",
      null,
      null,
      "Workflow has no reachable terminal node.",
      "Ensure the DAG terminates at one or more sink nodes."
    );
  }

  // 5. Reachability & upstream contract compatibility (only when acyclic)
  if (visited.size === totalNodes) {
    const reachableFromEntries = new Set<string>();
    const bfs: string[] = [...entry_nodes];
    while (bfs.length > 0) {
      const cur = bfs.shift()!;
      if (reachableFromEntries.has(cur)) continue;
      reachableFromEntries.add(cur);
      for (const ch of childrenByNode.get(cur) ?? []) bfs.push(ch);
    }

    for (const id of byId.keys()) {
      if (!reachableFromEntries.has(id)) {
        pushErr(
          "UNREACHABLE_NODE",
          id,
          null,
          `Node "${id}" is unreachable from workflow entry nodes.`,
          `Connect "${id}" to an entry node or remove the orphan node.`
        );
      }
    }

    // Check upstream contract availability in topological order
    const availableFieldsByNode = new Map<string, Set<string>>();
    for (const id of topological_order) {
      const node = byId.get(id)!;
      const available = new Set<string>(workflowInputFields);
      for (const dep of depsByNode.get(id) ?? []) {
        const depFields = availableFieldsByNode.get(dep);
        if (depFields) for (const f of depFields) available.add(f);
        const depNode = byId.get(dep);
        if (depNode) {
          for (const f of depNode.output_contract.required_fields ?? []) available.add(f);
          for (const f of depNode.output_contract.optional_fields ?? []) available.add(f);
        }
      }

      for (const reqField of node.input_contract?.required_fields ?? []) {
        if (!available.has(reqField)) {
          pushErr(
            "INCOMPATIBLE_DEPENDENCY_CONTRACT",
            id,
            null,
            `Node "${id}" requires input field "${reqField}", which is not provided by workflow input_schema or any upstream dependency.`,
            `Add "${reqField}" to workflow input_schema or to an upstream node's output_contract.required_fields.`
          );
        }
      }

      const nextAvailable = new Set<string>(available);
      for (const f of node.output_contract?.required_fields ?? []) nextAvailable.add(f);
      for (const f of node.output_contract?.optional_fields ?? []) nextAvailable.add(f);
      availableFieldsByNode.set(id, nextAvailable);
    }
  }

  const hasErrors = diagnostics.some((d) => d.severity === "ERROR");

  return {
    valid: !hasErrors,
    workflow_id: def.id,
    workflow_version: def.version,
    diagnostics,
    topological_order: hasErrors ? [] : topological_order,
    parallel_waves: hasErrors ? [] : parallel_waves,
    terminal_nodes,
    entry_nodes,
  };
}
