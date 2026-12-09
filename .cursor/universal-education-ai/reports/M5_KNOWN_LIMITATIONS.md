# M5 — Known Limitations & Honest Capability Boundaries

**Date:** 2026-12-09  
**Milestone:** M5.0 (STOP AFTER M5 — NO M5.1, NO M6)

| Capability | Status | Honest Description |
|------------|--------|--------------------|
| Local Domain Knowledge Grounding (Math, Physics, Biology, Chemistry, CS, Algorithms, Astronomy) | `IMPLEMENTED` | Deterministic M4.2 plugins + M3 local store with consulted provenance and strict scientific blocking for unknown topics. |
| External Live Academic / Web Literature Retrieval | `UNSUPPORTED` | No live web/academic API retrieval is wired in M5 (FREE/LOCAL-FIRST constraint). Arbitrary topics outside local models stay `UNVERIFIED` and are blocked rather than fabricated. |
| Node-to-Cursor Native Multi-Agent Task Invocation | `UNSUPPORTED` | Node.js cannot invoke Cursor Task subagents natively. M5 runs 10-role DAG workflows in `local_deterministic` mode with `realHostSubagent: false`. |
| Audience Analytics & Pedagogical Effectiveness Learning | `UNSUPPORTED` | `audienceAnalyticsConnected: false`. No YouTube/TikTok/LMS analytics are connected; retention, watch time, likes, views, and human learning gain are never claimed. |
| Human Pedagogical, Voice Prosody & Aesthetic Review | `NOT_VERIFIED` | All Independent QA reports explicitly set `humanReviewStatus: "NOT_VERIFIED"`. Automated QA verifies technical, structural, SHA256, receipt, and model invariants only. |
| GPU Hardware Acceleration | `UNSUPPORTED` | All 2D/3D frame synthesis and H.264 encoding execute on local CPU (`gpuUsed: false`, `gpuTimeMs: null`). |
| 2D Derivative Scene `video_freeze_segments` Warning | `PARTIAL` | Experiment A (`mathematics/derivative_tangent`) produced `PASS_WITH_WARNINGS` due to low pixel delta during static-plot intervals on 2D canvases (detected by Production Intelligence across 4 historical math variants). |
| Live Script Score Field Mapping (`overallAutomatedScore` vs M4.5 `overallScore`) | `PARTIAL` | In `scripts/m5-live-experiments.mts`, reading `overallAutomatedScore` yielded `[]` because M4.5 stores `overallScore`, causing the live controlled experiment to fail closed (`REJECT_REGRESSION`) rather than comparing numeric scores. Strategy promotion/rollback itself is fully verified in `m5.test.ts`. |
| Transient `edge-tts` Subtitle Rate-Limiting | `PARTIAL` | During Experiments B & C, `edge-tts` returned exit code 1 and automatically fell back to local Windows SAPI TTS (`$0.00`), preserving 100% completion with valid 48 kHz AAC audio. |
| External Publishing / Deployment / Git Push | `UNSUPPORTED` (By Design) | Blocked by M5 safety boundaries (`FORBIDDEN_AUTONOMOUS_ACTIONS`) and non-negotiable project rules. |
