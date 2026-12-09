# M6.2 DAG Validation Engine Report (Phase C)

**Source:** `C:/Project/video/server/src/m62/dagValidator.ts`  
**Tests:** `src/m62/m62.test.ts` ("Phase B, C & K — Templates, Schema & DAG Validation")

## Validation Rules Enforced Before Execution

| Rule | Error Code(s) | Verified |
|---|---|---|
| Unique node IDs & edge IDs | `DUPLICATE_NODE_ID`, `DUPLICATE_EDGE_ID` | PASS |
| Valid node references in dependencies & edges | `MISSING_DEPENDENCY_NODE`, `INVALID_EDGE_SOURCE`, `INVALID_EDGE_TARGET` | PASS |
| No self-dependencies | `SELF_DEPENDENCY`, `SELF_DEPENDENCY_EDGE` | PASS |
| Cycle detection (Kahn + cycle node set) | `DAG_CYCLE_DETECTED` | PASS |
| Reachable entry & terminal nodes / orphan check | `NO_ENTRY_NODE`, `NO_TERMINAL_NODE`, `UNREACHABLE_NODE` | PASS |
| Input/output contract schemas & upstream compatibility | `INVALID_INPUT_CONTRACT`, `INVALID_OUTPUT_CONTRACT`, `INCOMPATIBLE_DEPENDENCY_CONTRACT` | PASS |
| Safe condition ASTs (zero eval, no prototype paths) | `INVALID_NODE_CONDITION`, `INVALID_EDGE_CONDITION` | PASS |
| Retry policy, timeout & failure policy sanity | `INVALID_RETRY_POLICY`, `FORBIDDEN_AUTO_RETRY_CATEGORY`, `INVALID_NODE_TIMEOUT`, `INVALID_FAILURE_POLICY` | PASS |
| Subworkflow spec, version pinning & recursion check | `INVALID_SUBWORKFLOW_SPEC`, `RECURSIVE_SUBWORKFLOW`, `MISSING_SUBWORKFLOW_DEFINITION` | PASS |

Every diagnostic returns `{ severity, error_code, node_id, edge_ref, explanation, suggested_correction }`. Deterministic lexicographic tie-breaking inside Kahn's algorithm guarantees identical `topological_order` and `parallel_waves` on every run. Invalid workflows are rejected before execution (`WorkflowExecutionError("VALIDATION")`).
