# Skill 17 — Routing & Discovery Test Report

**Date:** 2026-12-10

## Verified Routing Scenarios

- **Debugger routing (`16`)**: `"Debug FFmpeg error and stack trace in video rendering"` → selects Skill `16`.
- **QA routing (`17`)**: `"Verify generated video with media QA and acceptance test"` → selects Skill `17`.
- **Multi-Skill routing (`16` + `17`)**: `"Debug rendering failure and run end-to-end test for video rendering"` → selects both `16` and `17`.
- **Post-fix verification (`16` → `17`)**: `routePostFixVerificationToQA()` routes repaired defects to Skill `17` for independent retest.
- **QA Report Schema Validation**: `validateUniversalQaReport()` enforces count consistency, independent evidence, and forbids `PASS` when failures or open P0/P1 defects exist.
