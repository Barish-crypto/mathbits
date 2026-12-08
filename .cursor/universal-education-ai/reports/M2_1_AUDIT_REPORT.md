# M2.1 Audit Report — Real Execution Bridge

Date: 2026-12-09  
Package: `C:/Project/.cursor/universal-education-ai/`  
Baseline: M1 + M2 complete (68 tests, typecheck pass)

## 1. Existing architecture (reuse)

| Layer | Location | Status |
|-------|----------|--------|
| M1 registry/router/execution/contract | `src/{registry,router,execution,contract}.ts` | Intact |
| M2 orchestrator + dispatcher | `src/orchestrator/*` | Intact |
| Sequential adapter | `src/adapters/sequential-adapter.ts` | Always available |
| Cursor Task adapter | `src/adapters/cursor-task-adapter.ts` | Prepare + optional `hostDispatch` |
| Host capability probe | `src/adapters/host-adapter.ts` | Honest defaults (`cursor_task_api_in_node: false`) |

## 2. Capability classification

| Capability | Classification | Evidence |
|------------|----------------|----------|
| Launch Agent/Task from **chat agent** via Cursor `Task` tool | **VERIFIED_NATIVE** | Tool schema present in host (`description`, `prompt`, `subagent_type`, `run_in_background`). Observable in this session. |
| Launch Agent/Task from **Node/tsx package** via Task tool | **UNSUPPORTED** | No importable Task API; env has `CURSOR_AGENT=1` but no Node binding. M2 already documented this. |
| Pass structured task brief | **VERIFIED_SUPPORTED_INTEGRATION** | Task `prompt` accepts full text; M2 `buildCursorTaskPayload` / planned `TaskEnvelope` can fill it. |
| Receive Agent response (chat) | **VERIFIED_NATIVE** | Task tool returns agent final message to parent chat agent. |
| Receive Agent response (Node auto) | **UNSUPPORTED** | No callback channel from Task → Node process without host mediation. |
| Collect generated artifacts (files) | **MANUAL_HOST_ACTION** / **VERIFIED_SUPPORTED_INTEGRATION** | Agents can write files; Node can read paths after host confirms. No automatic artifact bus. |
| Track execution status (chat Task) | **VERIFIED_NATIVE** (limited) | Sync Task blocks until done; background Task notifies parent. No Node poll API. |
| Cancel active Task from Node | **UNSUPPORTED** | Chat has `interrupt` on Task resume; not exposed to package. |
| Parallel independent Tasks (chat) | **VERIFIED_NATIVE** | Host docs: multiple Task tool calls in one message. |
| Parallel from Node | **UNSUPPORTED** without injection | Requires injected executor that itself launches Tasks. |
| `@cursor/sdk` Agent.create / prompt | **VERIFIED_SUPPORTED_INTEGRATION** (optional) | Documented public SDK; requires auth/`CURSOR_API_KEY`. **Not adopted as hard dependency** — conflicts with M2.1 rule “do not introduce paid APIs/services” and free/local preference. |
| Undocumented REST/extension Task API | **UNSUPPORTED** | Must not invent. |

## 3. What is NOT execution

- Prepared prompts / `prepared_only` payloads  
- `skill_ack` from sequential default runner  
- `mockDispatch` unit fixtures  
- HTTP ping to `api2.cursor.sh`  
- An Agent *plan* without a result + receipt  

## 4. Decision (Phase 0 stop rule)

**No undocumented native Node Task API exists.**  
Therefore M2.1 implements a **truthful Execution Bridge**:

1. **real_injected** — trusted host injects `HostExecutor` (+ execution receipts).  
2. **manual_host** — write envelopes + host-action cards; ingest results when human/chat agent returns them.  
3. **sequential / prepared_only / mock** — retained from M2; never labeled real.  
4. **real_native** — reserved; remains unavailable in Node until a verified free local binding appears.

`LIVE_EXECUTION_NOT_AVAILABLE` for autonomous Node launch.  
Live verification (Phase 9), if performed, must be **host-mediated** (chat Task / injection) and labeled accordingly — never as Node-native.

## 5. Integration contract required later (for true native)

```
HostExecutor {
  submit(envelope: TaskEnvelope) => Promise<{ host_run_id: string }>
  status(host_run_id) => Promise<BridgeTaskStatus>
  collect(host_run_id) => Promise<IngestedTaskResult>
  cancel(host_run_id) => Promise<{ ok: boolean; reason?: string }>
  capabilities() => BridgeHostCapabilities  // unknown stays unknown
}
```

Receipts must include: `receipt_id`, `host_identifier`, `host_run_id`, `confirmed_at`, `execution_mode`, `signature_or_token` (host-provided, not forged by package).

## 6. Proceed

Implement bridge modules + wire into M2 dispatcher without deleting M1/M2. No M3. No paid SDK dependency.
