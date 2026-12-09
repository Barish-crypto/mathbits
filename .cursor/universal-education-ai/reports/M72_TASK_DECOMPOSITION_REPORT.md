# M7.2 Task Decomposition & M6.2 DAG Integration Report

- **Milestone:** M7.2 — Deep Research Intelligence Engine
- **Module:** `C:/Project/video/server/src/m72/planner.ts` (`decomposeResearchTasks`, `buildAndValidateM62ResearchDag`)
- **Reused DAG Validator:** `C:/Project/video/server/src/m62/dagValidator.ts` (`validateWorkflowDefinition` — ZERO second DAG engine created)

## 1. Decomposition & Deduplication Rules

- Each unique `(question_type, normalized_question)` produces one `ResearchTask` (`task_id`, `question_id`, `objective`, `search_queries`, `target_source_types`, `target_providers`, `required_evidence`, `dependencies`, `priority`, `maximum_sources`, `status`, `attempts`, `checkpoint_at`, `discovered_source_ids`).
- Duplicate tasks for identical research questions with identical provider strategies are suppressed deterministically.
- Root tasks (foundational definition / derivation / mechanism) run with bounded concurrency (`max_concurrency`); synthesis/limitation/comparison tasks declare dependencies on root tasks and run sequentially after root checkpoints complete.
- Every decomposed task set is compiled into a real M6.2 `WorkflowDefinition` (`wf-m72-<research_plan_id>`) with a terminal `m72_synthesize_and_validate` validation node and statically checked by `validateWorkflowDefinition` (`dag_valid: true`, `validation_errors: []`).

## 2. Live Execution Verification (6/6 Valid M6.2 DAGs)

| Exp | M6.2 Workflow ID | `dag_valid` | Tasks | All Tasks Completed |
|---|---|---|---|---|
| A | `wf-m72-rplan-1796857555007-9f051d` | `true` | `rtask-1-rq-1` .. `rtask-4-rq-4` | 4/4 `COMPLETED` |
| B | `wf-m72-rplan-1796857561825-baeda3` | `true` | `rtask-1-rq-1` .. `rtask-4-rq-4` | 4/4 `COMPLETED` |
| C | `wf-m72-rplan-1796857568129-3106e5` | `true` | `rtask-1-rq-1` .. `rtask-4-rq-4` | 4/4 `COMPLETED` |
| D | `wf-m72-rplan-1796857573139-f1e813` | `true` | `rtask-1-rq-1` .. `rtask-4-rq-4` | 4/4 `COMPLETED` |
| E | `wf-m72-rplan-1796857577352-52a38d` | `true` | `rtask-1-rq-1` .. `rtask-4-rq-4` | 4/4 `COMPLETED` |
| F | `wf-m72-rplan-1796857582265-a2165e` | `true` | `rtask-1-rq-1` .. `rtask-4-rq-4` | 4/4 `COMPLETED` |

## 3. Retry, Cancellation & Checkpointing

- Transient provider failures (e.g., HTTP 503) trigger a bounded 1-retry policy and emit M6.8 WARN logs (`server/src/m72/m72.test.ts` Test 9 proves live retry recovery on OpenAlex HTTP 503).
- `AbortSignal` cancellation marks remaining tasks `CANCELLED` and plan `CANCELLED` without corrupting previously checkpointed tasks.
