# M6 Universal Workflow Engine Report (Phase C)

**Source:** `C:/Project/video/server/src/m6/workflowEngine.ts`  
**Default DAG:** `M6_DEFAULT_WORKFLOW_DEFINITION` in `src/m6/os.ts` (version `6.0.0`)  
**Tests:** `src/m6/m6.test.ts` ("Phase C — Workflow Engine")

## 1. Node Contract & Capabilities

Every `M6WorkflowNode` explicitly declares:
- `nodeId`, `label`, `inputContract`, `outputContract`
- `dependencies` (DAG edges)
- `executionMode` (`sequential` | `parallel_safe`)
- `timeoutMs`, `retryPolicy` (`maxRetries`, `backoffMs`, `retryableOnly`)
- `resourceRequirement` (`cpuSlots`, `ramMb`, `requiresRenderSlot`)
- `failureBehavior` (`fail_workflow` | `continue_partial` | `compensate`)
- `validationRules` + optional `condition(ctx)` predicate

## 2. DAG Validation & Execution

- `validateWorkflowDag` checks duplicate node IDs, missing dependency targets, and cycles via Kahn's algorithm, outputting deterministic topological `waves: string[][]`.
- `M6WorkflowEngine.execute`:
  - Executes independent `parallel_safe` nodes inside a wave concurrently (`Promise.all`) while strictly preserving sequential wave boundaries (`validate_input` → `[select_strategy ∥ prepare_isolation]` → `execute_production` → `register_artifacts_and_trace` → `final_quality_gate`).
  - Evaluates `condition` predicates and records `SKIPPED` when false.
  - Enforces per-node timeouts (`Promise.race`) and retries transient errors only — never auto-retrying permanent scientific `BLOCKED` failures.
  - Runs registered reverse-order compensation handlers (`compensations`) when `failureBehavior === "compensate"`.

## 3. Verification Evidence

- Unit tests verified: cyclic DAG rejection (`A → B → A`), valid parallel wave grouping, conditional node skipping, and reverse-order compensation execution on failure.
- Live Phase N telemetry (`os_telemetry.jsonl`) confirmed parallel wave execution of `prepare_isolation` and `select_strategy` followed by sequential production, artifact registration, and final quality gate across all 3 jobs.
