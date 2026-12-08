# M2.1 Test Report

Date: 2026-12-09

## Commands

```powershell
cd C:\Project\.cursor\universal-education-ai
npm test
npm run typecheck
npm run audit-fs
```

## Results

| Check | Result |
|-------|--------|
| `npm test` | **89 pass / 0 fail** |
| `tsc --noEmit` | **pass** |
| `npm run audit-fs` | **ok** (15 skills, no missing SKILL.md) |

## Coverage map (requested scenarios)

| # | Scenario | Covered |
|---|----------|---------|
| 1 | Capability detection | ✔ |
| 2 | Unknown host capabilities | ✔ |
| 3 | TaskEnvelope validation | ✔ |
| 4 | Real adapter injection | ✔ |
| 5 | Native adapter if verified | ✔ (asserted **unavailable**) |
| 6 | Manual host workflow | ✔ |
| 7 | Prepared-only / sequential labeling | ✔ |
| 8 | Mock labeling | ✔ |
| 9 | Real execution receipt validation | ✔ |
| 10 | Result ingestion | ✔ |
| 11 | Invalid task ID | ✔ |
| 12 | Missing artifacts | ✔ |
| 13 | Duplicate submissions | ✔ |
| 14 | Idempotency | ✔ |
| 15 | Dependency ordering | ✔ |
| 16 | Concurrency limits | ✔ |
| 17 | Timeout | ✔ |
| 18 | Retry exhaustion | ✔ (via M2 recovery suite; bridge timeouts) |
| 19 | Cancellation | ✔ (unsupported + injected supported) |
| 20 | Host disconnection | ✔ |
| 21 | Partial completion | ✔ |
| 22 | M1/M2 backward compatibility | ✔ (M1+M2 suites + bridge orchestrator test) |

## Mock vs real

- All CI HostExecutor tests that set `real_injected` use **injected test doubles** with explicit host confirmation tokens.
- They are **not** Cursor chat Task runs.
- `LIVE_EXECUTION_NOT_AVAILABLE` documented in execution report.

## Compatibility

- Existing M1 tests: pass
- Existing M2 tests: pass
- Skills filesystem: intact
