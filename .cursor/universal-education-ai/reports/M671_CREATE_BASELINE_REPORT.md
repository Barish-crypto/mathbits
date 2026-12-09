# M6.7.1 — Existing Create Feature Baseline Report

**Version:** M6.7.1  
**Date:** 2026-12-10  
**Files Audited:**
- `video/dashboard/src/app/create/page.tsx`
- `video/dashboard/src/components/CreateM4M6Panel.tsx`
- `video/dashboard/src/lib/createEngineCatalog.ts`
- `video/dashboard/src/lib/createSubjectCatalog.ts`
- `video/dashboard/src/lib/createProduceUx.ts`
- `video/dashboard/src/lib/dashboardSmoke.test.ts`

---

## 1. Pre-M6.7.1 Create Baseline

1. **Entry Point:** `/create` (`video/dashboard/src/app/create/page.tsx`) is the primary production creation page linked from `AppNav` and `/` Home.
2. **Existing UX Features That Must Be Preserved:**
   - Bilingual VI/EN language switch (`LangSwitch`, `useUiLang`, `uiCopy.create`)
   - VN Grade 6–12 & Subject Catalog browser (`createSubjectCatalog.ts`)
   - Duration numeric input + presets + `clampCreateDurationSec`
   - Brand/Niche pack preview (`fetchBrandSummaries`, `fetchBrandPreference`, `fetchBrand`)
   - Existing `dashboardSmoke.test.ts` contracts (including `evidenceMode`, `/api/m43/jobs`, `/m43?jobId=`, `FREE_PRODUCE_ACCEPT_TIMEOUT_MS`, `PROGRESS_KEYS`, no `hookStyle`, no `15s` framing).
3. **Critical Baseline Limitations Identified:**
   - **Fragmented submission paths:** `/create` previously asked users to pick between 6 separate backend endpoints (`free-produce`, `m43`, `m45`, `m6_os`, `m6_workflow`, `m6_batch`) instead of running ONE unified M6→M4 production pipeline.
   - **No strongly typed `CreateVideoRequest`:** Missing structured `description`, `learning_objectives`, `resolution`, `visual_style`, `narration_preferences`, `subtitle_preferences`, `quality_requirements`, `resource_preferences`, `template_preference`.
   - **No real-time backend-driven stage progress:** Previous progress bar used a 2-second `setInterval` timer on the client instead of reading real persisted workflow node states via SSE/polling.
   - **No browser refresh recovery:** Refreshing `/create` lost the active job state and progress view.
   - **No production controls on `/create`:** Pause, Resume, Cancel, Retry Job, Retry Stage, Workflow DAG inspection, Artifact integrity table, and Knowledge Traceability were only on `/m6`.
   - **No unified Result Experience:** Users had to navigate across `/jobs/[id]`, `/m43`, `/m45`, and `/m6` to see the MP4, FFprobe metadata, download link, script, subtitles, storyboard, Scientific vs Technical QC, and source provenance.
