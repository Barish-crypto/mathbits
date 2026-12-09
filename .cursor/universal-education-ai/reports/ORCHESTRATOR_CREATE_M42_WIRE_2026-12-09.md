# Orchestrator — Create ↔ M4.2 wire + A/V encode fixes

Date: 2026-12-09  
Intent: user `làm đi` on deferred items  
Mode: sequential; **no local produce run** (operator self-run)

## Done

| Item | Evidence |
|------|----------|
| Create domain wire | `attachDomainVisuals` + `pipelineIntegration` prefer IMPLEMENTED domains; algo kinds stay on `algorithm_viz` |
| Create chips | navGroups adds quadratic / projectile / DNA / H₂O / orbit |
| Domain bitrate | `domainClip` uses `-b:v 2.5M` (no CRF+bitrate) |
| Lab A/V pad | `m42-live-experiments.mts` → music_only + `apad=whole_dur` |
| Docs/UI/inventory | PROJECT_STATUS, KNOWN_LIMITATIONS, AGENT, SYSTEM_ARCHITECTURE, uiLocale |
| Tests | attachDomainVisuals 3, domains suite, nav/uiLocale, shotRenderer 19 |

## Not done

| Item | Reason |
|------|--------|
| M30.5 | Knowledge execution-engines wave — greenfield; still NOT STARTED |
| Epidemic HQ | Subscription blocker |
| Re-produce A/B/C | Operator local; script fixed for next run |

## real_vs_mock

Code/docs/tests real; live MP4 re-encode not executed this wave.
