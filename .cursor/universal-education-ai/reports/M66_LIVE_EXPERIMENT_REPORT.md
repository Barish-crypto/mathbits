# M6.6 Live Multi-Job Experiment Report

**Version:** M6.6  
**Date:** 2026-12-09  
**Runner:** `C:/Project/video/server/scripts/m66-live-experiments.mts`  
**Isolated Live Root:** `C:/Project/video/server/outputs/m66_live/`  
**Summary JSON:** `C:/Project/video/server/outputs/m66_live/m66_live_experiments_summary.json`  
**Total Wall Time:** `68,480 ms` (`68.5 s`)  
**Rule Compliance:** Fresh isolated MP4 renders (zero old MP4 reuse), bounded host concurrency (`active_jobs=2`, `render_workers=1`), zero paid APIs, zero leaked allocations.

## EXPERIMENT A — TWO INDEPENDENT REAL MP4 VIDEO JOBS
- **Session ID:** `mjs-1796829080445-db5c9a` → `COMPLETED`, `allocationsReleased: true`
- **Job 1 (`Mathematics — Fourier series`):**
  - M6.6 Job ID: `m6-1796829080452-c438fd` | M6 OS Job ID: `m6-1796829080506-ccb676` | Node Attempt: `natt-1796829080500-daf0cb`
  - Namespace: `ns/default/m66-live/m6-1796829080452-c438fd` | Independent QA: `PASS`
  - M6.4 Artifact: `uart-1796829119386-84a6e093` | MP4: `outputs/m66_live/m6_os/jobs/m6-1796829080506-ccb676/work/m45/m43_jobs/m43-1796829080744-6e1bbf/final.mp4`
  - Media (FFprobe): `1080×1920`, `30fps`, `52.0s`, `h264/aac`, `6,797,034 bytes`
  - SHA-256: `db48e5f67cd7b5e0269c5973e930ca3f4b07636d09a65ba0ea8df3a5a94bbca8`
  - Measured Resource: `38,758 ms` CPU, `107 MB` peak RSS
- **Job 2 (`Biology — Photosynthesis`):**
  - M6.6 Job ID: `m6-1796829080462-b1a97e` | M6 OS Job ID: `m6-1796829080546-4bfbbf` | Node Attempt: `natt-1796829080541-189741`
  - Namespace: `ns/default/m66-live/m6-1796829080462-b1a97e` | Independent QA: `PASS`
  - M6.4 Artifact: `uart-1796829146551-63753597` | MP4: `outputs/m66_live/m6_os/jobs/m6-1796829080546-4bfbbf/work/m45/m43_jobs/m43-1796829119450-839156/final.mp4`
  - Media (FFprobe): `1080×1920`, `30fps`, `52.0s`, `h264/aac`, `4,550,040 bytes`
  - SHA-256: `61cc5e7c03626ac9f5cd27210b1dd0f69a7d39028e0575ca339ce0c0f6ba92a1`
  - Measured Resource: `65,897 ms` CPU, `96 MB` peak RSS

## EXPERIMENT B — THREE-JOB STEM BATCH (`batch-1796829146602-b70f1e`)
- Policy: `FAIR_SHARE`, `concurrencyLimit: 2`, `acceptedCount: 3`, final `batchStatus: COMPLETED`
- **Job 1 (`Physics — Electromagnetic induction`):** `m6-1796829146610-f570e8` (M6 OS `m6-1796829146677-20ee84`, node `natt-1796829146671-cd4dfb`) → `COMPLETED`, artifact `uart-1796829147518-1891738a`, SHA-256 `407f1dcd26ee55a2de7016f04d2d87a1909546a30e64a027ef97138a0e5742e0`, decision `sdec-1796829146643-04a1df` (score `3.002`).
- **Job 2 (`Computer science — Neural networks`):** `m6-1796829146619-3abe93` (M6 OS `m6-1796829146715-6ff995`, node `natt-1796829146710-1df2e7`) → `COMPLETED`, artifact `uart-1796829147577-a518f8f4`, SHA-256 `c4f8ac28bffc0af55ef63c16309fdbd0035dc8137e973b8729e38d8099d4ed0a`, decision `sdec-1796829146682-3d170b` (score `0.503`).
- **Job 3 (`Chemistry — Molecular bonding`):** `m6-1796829146628-e95c3f` (M6 OS `m6-1796829147658-8e4add`, node `natt-1796829147653-112c0f`) → `COMPLETED`, artifact `uart-1796829148048-005aca86`, SHA-256 `a5fe904f8b00f059acb917c3df67dd4d825e8ada5b8983c36e121b9af6e57691`, decision `sdec-1796829147573-c10b3a` (score `0.547`, waited `944ms` under `concurrencyLimit=2`).

## EXPERIMENT C — FAILURE ISOLATION (`mjs-1796829148103-44797e`)
- Injected crash job `m6-1796829148109-a355d4`: `FAILED`, category `RESEARCH_WORKER_CRASH`, event `m66ev-1796829148181-baac07`, `allocationsReleased: true`, `session_action: ISOLATED_CONTINUE_OTHER_JOBS`.
- Sibling job `m6-1796829148117-54978b`: `COMPLETED` cleanly (`sessionStatus: PARTIAL`).

## EXPERIMENT D — ISOLATED CANCELLATION (`mjs-1796829148296-a072f9`)
- Cancelled target `m6-1796829148303-dbf53f`: `CANCELLED`, `allocationsReleased: true`, late worker result rejected (`accepted: false`, `status: REJECTED_CANCELLED`).
- Surviving sibling `m6-1796829148311-92910e`: `COMPLETED` cleanly.

## EXPERIMENT E — DUPLICATE SUBMISSION IDEMPOTENCY
- Key: `m66-live-expE-unique-key` → First call created `m6-1796829148507-a20d93` (`deduplicated: false`); second call returned `m6-1796829148507-a20d93` (`deduplicated: true`, `singleExecutionGuaranteed: true`).
