# M6.8 Test & Regression Comparison Report (Phase P)

## TypeScript & Build Verification
| Target | Command | Result |
|---|---|---|
| Backend TypeScript | `npx tsc --noEmit` (`C:\Project\video\server`) | **PASS (Exit 0, 0 errors)** |
| Dashboard Production Build | `npm run build` (`C:\Project\video\dashboard`) | **PASS (Exit 0, 204 routes/pages + 9 M6.8 proxies)** |

## Regression Comparison vs M6.7.1 Baseline

| Test Suite | M6.7.1 Baseline | M6.8 Result | Delta | Regressions |
|---|---|---|---|---|
| Backend M4.2–M4.5 + M5 + M6–M6.7.1 + M6.8 (`14` test files) | 114 / 114 | **126 / 126** | **+12 tests** (8 M6.8 + 4 domain tests included in full run) | **0** |
| Dashboard unit & wiring smoke (`25` suites) | 156 / 156 | **157 / 157** | **+1 M6.8 smoke suite** | **0** |
| Live Failure & Recovery Experiments (Phase O) | 4 / 4 (M6.7.1 E2E) | **7 / 7 (A–G)** | **+7 live failure/recovery experiments** | **0** |

## M6.8 Focused Test Coverage (`server/src/m68/m68.test.ts` — 8/8 PASS)
1. **Telemetry & Distributed Tracing**: `TelemetryEvent` persistence, `trace_id`/`correlation_id` propagation, parent/child spans, separated `queue_wait_ms` vs `execution_duration_ms`, artifact refs.
2. **Structured Logging & Redaction**: Bearer JWT, `sk-proj-...` API keys, passwords, nested secret objects redacted; multi-field search; bounded retention preserving `is_audit=true` records.
3. **Resource & M4 Production Metrics**: Real CPU/RAM/Disk measurements, honest GPU/VRAM `NOT_AVAILABLE` + `null` (never fake `0`), separated Scientific vs Technical QC verdicts.
4. **Multi-Layer Health Monitoring**: All 7 M6 + 11 M4 + 9 Infrastructure probes, 4-dimension capability booleans, TTL cache (`cached: true`).
5. **Incident Lifecycle & Evidence-Based RCA**: `DETECTED -> TRIAGED -> RESOLVED -> CLOSED`, recurrence counting without suppression, direct-evidence guard for `CONFIRMED`, `UNKNOWN` fallback for ambiguous errors.
6. **Autonomous Recovery Engine**: Exponential backoff bounds, stale attempt rejection, hard policy refusal on `SCIENTIFIC_CONTRADICTION`, verified checkpoint recovery, strict refusal to mark unverified recovery as `VERIFIED_RECOVERED`, cancellation safety (`CANCELLED` job refused).
7. **Resource Pressure Protection**: Synthetic CPU/RAM pressure escalation to `CRITICAL`, admission hold, render throttling, hysteresis cooldown hold, recovery to `NORMAL`.
8. **Create Observability & Security Isolation**: Real `M671UnifiedCreateService` job emits trace/observability data; cross-job ownership isolation returns HTTP 403 for non-owner users.

## Real Bugs Caught & Fixed During Testing
1. `telemetryStore.ts`: defaulted `span.kind` to `"WORKFLOW_NODE"` to prevent SQLite binding error if omitted.
2. `recoveryEngine.ts`: added missing `!checkpoint.job_state_ok || !checkpoint.workflow_checkpoint_ok` gate check so `CANCELLED` jobs/workflows can never slip past checkpoint recovery.
3. `M68ObservabilityPanel.tsx`: aligned all 15 dashboard views to exact backend JSON schemas (`resources.metrics`, `pressure.level`, `component.name`, `m4_production_metrics[i].rendering/quality_control`).
