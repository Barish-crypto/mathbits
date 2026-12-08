# M2.1 Execution Report

Date: 2026-12-09  
Package version: 2.1.0

## Live verification status

**`LIVE_EXECUTION_NOT_AVAILABLE`** for autonomous Node → Cursor Task launch.

Evidence:
- No importable Task API from `tsx`/Node.
- Default bridge capabilities: `canLaunchTask=false`, `cursor_task_api_in_node` equivalent unsupported.
- Chat-session `Task` tool is VERIFIED_NATIVE **only for the conversation agent**, not for the package process.

No fabricated dual-agent live run. No performance/token claims.

## Classification of runs exercised in tests

| Class | Count / notes |
|-------|----------------|
| Verified real_native | **0** — unavailable |
| Injected real (`real_injected` + host token) | Exercised in unit tests with trusted mock HostExecutor + `HOST_TOKEN_*` receipts |
| Manual host | Envelope + `host_action` written; `autonomous: false` |
| Prepared / sequential | Bridge sequential ack; `real_host_execution=false` |
| Mock | Only with `allowMock: true`; labeled `mock` |
| Failed / timeout / disconnect | Submission timeout, collect failure, cancel unsupported |

## Observability fields implemented

`execution_id`, `task_id`, `host`, `agent`, `skill`, `execution_mode`, timestamps, queue/execution duration when known, retries, result status, artifact count, error classification, `real_vs_mock`.

## Host integration contract needed later

```ts
HostExecutor {
  capabilities(): BridgeHostCapabilities
  submit(envelope: TaskEnvelope): Promise<{ host_run_id: string }>
  status(host_run_id: string): Promise<BridgeTaskStatus>
  collect(host_run_id: string): Promise<IngestedTaskResult>
  cancel?(host_run_id: string): Promise<{ ok: boolean; reason?: string }>
}
```

Receipts for `real_*` require non-forged `host_confirmation` from the host.
