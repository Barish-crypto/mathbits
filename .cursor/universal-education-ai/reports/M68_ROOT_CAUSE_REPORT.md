# M6.8 Root Cause Analysis (RCA) Report

## Implementation
Implemented in `M68IncidentRcaEngine.diagnose()` (`server/src/m68/incidentRca.ts`, persisted in `m68_diagnoses`).

## 20 Failure Categories Classified
1. `CPU_SATURATION`
2. `RAM_EXHAUSTION`
3. `VRAM_EXHAUSTION`
4. `DISK_FULL`
5. `FFMPEG_FAILURE`
6. `FFPROBE_FAILURE`
7. `AUDIO_GENERATION_FAILURE`
8. `SUBTITLE_TIMING_FAILURE`
9. `WORKER_CRASH`
10. `WORKER_TIMEOUT`
11. `DATABASE_INTERRUPTION`
12. `STORAGE_FAILURE`
13. `INVALID_WORKFLOW`
14. `ARTIFACT_CORRUPTION`
15. `MISSING_EVIDENCE`
16. `SCIENTIFIC_CONTRADICTION`
17. `UNSUPPORTED_DOMAIN`
18. `AUTHENTICATION_FAILURE`
19. `PERMISSION_FAILURE`
20. `LOCAL_MODEL_UNAVAILABLE` (+ explicit `UNKNOWN` fallback)

## Strict Evidence Guard (`CONFIRMED` vs `STRONGLY_SUSPECTED` vs `POSSIBLE` vs `UNKNOWN`)
- `CONFIRMED` is emitted **ONLY** when direct runtime evidence exists (e.g., `ffmpeg_exit_code != 0`, `worker_exit_code != 0`, `sha256_mismatch === true`, `scientific_contradiction === true`, `http_status === 401/403`, or measured resource threshold breach).
- Text-only or ambiguous errors are capped at `STRONGLY_SUSPECTED`, `POSSIBLE`, or `UNKNOWN`, with explicit `supporting_evidence`, `contradicting_evidence`, `unknown_information`, and `recommended_action`.
- No LLM speculation is used as proof.

## Live Evidence
- Exp A: `diag-1796851525384-0cbcd15d` (`WORKER_CRASH`, `CONFIRMED`, exit code 42 + heartbeat age 60,000ms)
- Exp B: `FFMPEG_FAILURE`, `CONFIRMED` (real non-zero FFmpeg exit code)
- Exp E: `ARTIFACT_CORRUPTION`, `CONFIRMED` (real SHA256 mismatch)
- Exp F: `SCIENTIFIC_CONTRADICTION`, `CONFIRMED`, `auto_recovery_eligible: false`
- Unit test verified ambiguous errors classify as `UNKNOWN` and never `CONFIRMED`.
