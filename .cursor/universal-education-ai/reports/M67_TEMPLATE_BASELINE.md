# M6.7 Template Baseline Report

**Version:** M6.7 (Baseline from M6.6 commit `c354311`)  
**Date:** 2026-12-09

## 1. Pre-M6.7 Regression Baseline

| Workspace | Check | Baseline Result | Status |
|---|---|---|---|
| `video/server` | `npx tsc --noEmit` | `0` errors | PASS |
| `video/server` | `npm test` | `1,381` tests (`1,380` pass, `0` fail, `1` skip) | PASS |
| `video/dashboard` | `npx tsc --noEmit` | `0` errors | PASS |
| `video/dashboard` | `npm test` | `149` pass, `0` fail | PASS |
| `video/dashboard` | `npm run build` | Exit `0` (`191` routes) | PASS |
| `UEAI` | `npm run audit-fs` + `npm test` | `15/15` skills, `135/135` pass | PASS |

## 2. Existing Reusable Production Assets Preserved & Reused

- **Workflow DAG Validator:** `video/server/src/m62/dagValidator.ts` (`validateWorkflowDefinition`)
- **Reusable Subworkflows:** `SUBWORKFLOW_RESEARCH`, `SUBWORKFLOW_SCIENTIFIC_VALIDATION`, `SUBWORKFLOW_INDEPENDENT_QA` (`src/m62/templates.ts`)
- **Render Profile Baseline:** CPU `libx264` + `aac` `48kHz`, `30fps`, `1080×1920` (9:16) or `1920×1080` (16:9)
- **Audio Profile Baseline:** Local free `edge-tts` / Windows SAPI fallback (`no paid APIs`)
- **Independent QC Baseline:** FFprobe media integrity, SHA-256 verification, scientific consistency, subtitle sync, `human_review_status: "NOT_VERIFIED"`
