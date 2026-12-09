# M6.2 Conditional Workflows Report (Phase F)

**Source:** `C:/Project/video/server/src/m62/conditionEvaluator.ts`, `workflowEngine.ts`  
**Tests:** `src/m62/m62.test.ts` ("evaluates all typed condition operators safely without JS eval")

## Safe Typed Condition DSL

- Supported operators (9/9): `EQUALS`, `NOT_EQUALS`, `GREATER_THAN`, `LESS_THAN`, `IN`, `EXISTS`, `AND`, `OR`, `NOT`.
- Zero `eval()`, zero `new Function()`, zero arbitrary user JS; strict regex field-path validation (`^[a-zA-Z0-9_-]+(\.[a-zA-Z0-9_-]+)*$`) explicitly blocks `__proto__`, `prototype`, and `constructor` segments; nesting depth capped at `12`.
- Evaluated deterministically on both `CONDITION` nodes (e.g., `scientific_gate` checking `AND(EQUALS(scientific_valid, true), GREATER_THAN(verified_claims_count, 0))`) and conditional `WorkflowEdge`s (`e7: scientific_gate -> explanation_planning`).
- Untaken branches are marked `SKIPPED` with explicit `skipped_reason` and `NODE_SKIPPED` events; downstream nodes whose dependencies are all `SKIPPED` propagate `SKIPPED` cleanly.
