# M6.2 Subworkflow Execution Report (Phase H)

**Source:** `C:/Project/video/server/src/m62/workflowEngine.ts`, `templates.ts`  
**Tests:** `src/m62/m62.test.ts` ("executes nested subworkflows with input/output mapping and enforces depth/recursion guards")

## Implemented Reusable Subworkflows

1. `subwf-research-v1@1.0.0` — Research & Source Collection Subworkflow
2. `subwf-scientific-validation-v1@1.0.0` — Scientific Validation Subworkflow
3. `subwf-independent-qa-v1@1.0.0` — Independent QA Subworkflow

## Safety & Governance Guarantees

- **Explicit I/O Mapping**: `input_mapping` & `output_mapping` isolate parent/child namespaces.
- **Version Pinning**: Every `SUBWORKFLOW` node pins an exact `subworkflow_version` verified at DAG validation and runtime.
- **Depth Limit & Recursion Guard**: `max_subworkflow_depth` (default `4`) + `callStack: Set<string>` prevents direct and indirect recursive cycles (`RECURSIVE_SUBWORKFLOW` at validation + runtime stack guard).
- **Independent Execution Records & Propagation**: Each child execution gets its own `wfexec-*` directory with `parent_execution_id` and `depth`, propagates errors/categories back to the parent node, and receives cancellation propagation from `cancelExecution()`.

## Live Evidence

All 3 Phase O live workflows invoked all 3 pinned reusable subworkflows (`research_collection`, `evidence_validation`, `independent_qa`), storing linked `child_execution_id` references on parent nodes.
