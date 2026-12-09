# M6.2 Known Limitations & Capability Honesty Ledger

**Version:** M6.2  
**Date:** 2026-12-09

| Area | Capability State | Honest Limitation & Explanation |
|---|---|---|
| **`HOST_AGENT` Execution Mode** | `PARTIAL` | Node.js cannot natively invoke Cursor Task subagents without a host-injected executor bridge. If a node declares `HOST_AGENT` without an injected bridge handler, M6.2 explicitly fails with a `PERMANENT` error rather than faking agent execution. |
| **General Research-to-Video Template (`wf-tpl-general-research-v1`)** | `PARTIAL` | Supported domains (`algorithms`, `mathematics`, `physics`, `chemistry`, `biology`, `astronomy`, `computer_science`) run end-to-end; unsupported domains (e.g., History, Law, Literature) honestly halt/block rather than fabricating visualizations. |
| **Human Pedagogical Review** | `NOT_VERIFIED` | Automated technical & domain QC runs on every video (`PASS` / `PASS_WITH_WARNINGS`), while human expert review remains `NOT_VERIFIED` until manually inspected by a reviewer. |
| **Single-Host Local Concurrency** | `IMPLEMENTED` (Local) | Bounded worker pool runs within a single Node.js process with filesystem atomic state persistence (`execution.json`, `events.jsonl`, `checkpoints.json`). Multi-host distributed worker leases/Redis queue belong to a future milestone (not M6.2). |
| **Workflow Version Migration** | `BLOCKED` by design | Resuming an execution against a changed `workflow_version` or `config_hash` marks the execution `BLOCKED` safely rather than auto-migrating running DAG topology. |
| **No M6.3+ Features** | Out of Scope | Deployment, publishing, multi-node cluster orchestration, and paid API providers are intentionally omitted per M6.2 stop boundary. |
