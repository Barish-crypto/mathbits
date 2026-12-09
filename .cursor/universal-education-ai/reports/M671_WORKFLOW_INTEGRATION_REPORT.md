# M6.7.1 — Production Workflow Integration Report

**Files:** `C:/Project/video/server/src/m671/workflow.ts`, `C:/Project/video/server/src/m671/service.ts`, `C:/Project/video/server/src/m62/workflowEngine.ts`

## 1. Zero Duplicate Workflow Engine

M6.7.1 registers a single executable M6.2 `WorkflowDefinition` (`wf-m671-unified-create`, version `6.7.1`) directly inside the existing `UniversalWorkflowEngine` (`m62`). It passes `validateWorkflowDefinition` cleanly with zero cycles, typed contracts, and explicit scientific hard-gate enforcement (`fail_fast_on_scientific_error: true`).

## 2. 23-Node DAG Structure (19 Required Logical Stages + 4 Conditional Domain Branches)

1. `CREATE_VALIDATION` (VALIDATION)
2. `TOPIC_UNDERSTANDING` (TASK)
3. `DOMAIN_DETECTION` (VALIDATION)
4. `TEMPLATE_SELECTION` (TASK — resolves M6.7 template & version)
5. `RESEARCH` (TASK)
6. `EVIDENCE_VALIDATION` (VALIDATION, `scientificHardGate: true`)
7. **Conditional Domain Branches** (M6.2 typed `ConditionExpression` on `nodes.DOMAIN_DETECTION.domain_id`):
   - `MATH_FORMULA_CHECK` (`domain_id === "mathematics"`)
   - `PHYSICS_SIM_CHECK` (`domain_id === "physics"`)
   - `BIOLOGY_PROCESS_CHECK` (`domain_id === "biology"`)
   - `CS_STATE_TRANSITION_CHECK` (`domain_id === "computer_science"`)
8. `CONCEPT_PLANNING` (JOIN — merges active domain check + skipped sibling checks, runs M4.5 AI Director)
9. `SCRIPT` (TASK)
10. `STORYBOARD` (TASK) → `SCENE_GENERATION` → `VISUALIZATION` → `ANIMATION`
11. `AUDIO` (TASK, parallel-capable branch from `SCRIPT`) → `SUBTITLES`
12. `TIMELINE` (JOIN of `ANIMATION` + `SUBTITLES`)
13. `RENDER` (TASK, `requiresRenderSlot: true`)
14. `QUALITY_CONTROL` (VALIDATION — separates Scientific QC from Technical QC)
15. `ARTIFACT_REGISTRATION` (CHECKPOINT — M6.4 physical registration + FFprobe + SHA256)
16. `FINAL_PACKAGE` (TASK — M6.5 10-link traceability + final completion check)

## 3. Verified M6.2 Concurrency Bug Fix

During M6.7.1 integration testing, running 4 parallel conditional nodes under `max_concurrency: 2` exposed a real read-modify-write race in `m62/workflowEngine.ts`: synchronous `SKIPPED` condition completions were overwritten back to `READY` when the dispatch loop persisted a stale `rec` snapshot for the next node in the same batch.  
**Fix applied in `server/src/m62/workflowEngine.ts`:**
- Batch-persist `READY` for all nodes in the dispatch slice **before** launching `executeNode`.
- Persist node updates via scoped `saveNodeState(updatedNs, contextOutput)` merging only `latest.node_states[node.id]`.

Verified across all 9 existing M6.2 tests + all 4 M6.7.1 live E2E runs (`20 SUCCEEDED + 3 SKIPPED + 0 FAILED` per domain).
