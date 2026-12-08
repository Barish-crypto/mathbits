# M2.2 Audit Report — Host-Native Multi-Agent Execution

Date: 2026-12-09  
Baseline: M1 + M2 + M2.1 accepted (89 tests, typecheck pass, 15/15 skills)

## Scope of inspection

M1 registry/router · M2 orchestrator/dispatcher/supervisor/recovery · M2.1 ExecutionBridge, HostExecutor, TaskEnvelope, ResultIngestion, ExecutionReceipt · Cursor `Task` tool schema in this session · 15 Skills on disk.

## Capability classification

| Capability | Classification | Evidence |
|------------|----------------|----------|
| Launch Cursor Task from **chat/Agent host** | **VERIFIED_HOST_CAPABILITY** | `Task` tool schema available this session (`description`, `prompt`, `subagent_type`, parallel multi-call). |
| Launch Cursor Task from **Node/tsx** | **UNSUPPORTED** | No public Node binding (M2.1 unchanged). |
| Load real SKILL.md into briefs | **VERIFIED_CODE_CAPABILITY** | `skill-loader.ts` / `buildTaskEnvelope`. |
| Decompose objective → task graph | **VERIFIED_CODE_CAPABILITY** | M1 router + M2 decomposer. |
| Dependency-aware waves | **VERIFIED_CODE_CAPABILITY** | `dependency-manager.ts`. |
| Parallel independent Tasks **in chat host** | **VERIFIED_HOST_CAPABILITY** | Host docs: multiple Task tool uses in one message. |
| Parallel from Node without host | **UNSUPPORTED** | — |
| Receive Agent final message (chat parent) | **VERIFIED_HOST_CAPABILITY** | Task returns to parent agent. |
| Persist Agent result into Orchestrator | **VERIFIED_CODE_CAPABILITY** + **MANUAL_HOST_WORKFLOW** | Ingestion exists; host must write/feed results. |
| ExecutionReceipt for real claims | **VERIFIED_CODE_CAPABILITY** | M2.1 receipts; host must supply confirmation. |
| Supervisor 6 gates | **VERIFIED_CODE_CAPABILITY** | `supervisor.ts` / `quality-gates.ts`. |
| Bounded recovery | **VERIFIED_CODE_CAPABILITY** | `recovery-manager.ts`. |
| Cancel Task from Node | **UNSUPPORTED** | Chat `interrupt` not exposed to package. |
| Infer RUNNING from submit alone | **UNSUPPORTED** (forbidden) | Must wait for host evidence. |
| Infer COMPLETED from skill_ack | **UNSUPPORTED** (forbidden) | — |

## Separation of concerns

| Layer | Owner | Allowed actions |
|-------|-------|-----------------|
| Host-side Agent | Cursor chat agent via `Task` | Launch Tasks, collect agent text/files, issue host confirmation |
| Local Orchestrator | Node package | Plan, load Skills, envelopes, ingest, supervise, recover |
| Human approval | Operator | Approve manual_host when chat agent not driving |

## Gap for M2.2

M2.1 provides bridge + injection but no **host-mediated multi-agent protocol** that:

1. Emits a host session plan (waves A∥B → C).
2. Records lifecycle without inferring RUNNING/COMPLETED.
3. Accepts host-confirmed Task results as first-class (`host_mediated` / injected confirmation).
4. Drives the mandatory live 3-agent Merge Sort experiment.

## Decision

Proceed with **host-mediated protocol** on top of M2.1:

- Do **not** invent Node→Task API.
- Chat host launches real Tasks; package validates/ingests/supervises.
- Live Phase 7 **required** in this session because Task is VERIFIED_HOST_CAPABILITY.
- Label: `host_mediated` with receipts; `real_host_execution=true` only after Task completion evidence + host confirmation — never from mocks.

If live Task launch fails mid-session → report `HOST_EXECUTION_BLOCKED` with exact failure — do not substitute mocks.
