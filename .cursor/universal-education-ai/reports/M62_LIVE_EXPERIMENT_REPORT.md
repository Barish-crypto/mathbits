# M6.2 Live Workflow Experiments Report (Phase O)

**Runner Script:** `C:/Project/video/server/scripts/m62-live-experiments.mts`  
**Summary JSON:** `C:/Project/video/server/outputs/m62_live/m62_live_experiments_summary.json`  
**Total Wall Duration:** `136,948 ms` | **Paid API Spend:** `$0.00` (100% local/free)

## 1. Three Full Live Educational Video Workflows

| Metric | Experiment A — Fourier Series | Experiment B — Electromagnetic Induction | Experiment C — Neural Network Learning |
|---|---|---|---|
| **Template** | `wf-tpl-mathematics-v1@1.0.0` | `wf-tpl-physics-v1@1.0.0` | `wf-tpl-computer-science-v1@1.0.0` |
| **M6.1 Job ID** | `m6-1796825891885-7b212a` (`COMPLETED`) | `m6-1796825934493-bf67ff` (`COMPLETED`) | `m6-1796825974539-906507` (`COMPLETED`) |
| **Workflow Execution ID** | `wfexec-1796825891891-a343b9` (`COMPLETED`) | `wfexec-1796825934495-54acc0` (`COMPLETED`) | `wfexec-1796825974542-083941` (`COMPLETED`) |
| **Parallel Branch (`domain_analysis ∥ research_collection`)** | `PARALLEL_BOUNDED` — **VERIFIED** | `PARALLEL_BOUNDED` — **VERIFIED** | `PARALLEL_BOUNDED` — **VERIFIED** |
| **Nodes Succeeded / Checkpoints / Events** | `10/10` · `10` ckpts · `49` events | `10/10` · `10` ckpts · `49` events | `10/10` · `10` ckpts · `49` events |
| **Wall Duration** | `42,592 ms` | `40,038 ms` | `53,035 ms` |
| **QA Decision / Human Review** | `PASS` / `NOT_VERIFIED` | `PASS` / `NOT_VERIFIED` | `PASS_WITH_WARNINGS` / `NOT_VERIFIED` |
| **Fresh MP4 Path** | `C:\Project\video\server\outputs\m62_live\jobs\m6-1796825891885-7b212a\work\m45\m43_jobs\m43-1796825892209-fd40c0\final.mp4` | `C:\Project\video\server\outputs\m62_live\jobs\m6-1796825934493-bf67ff\work\m45\m43_jobs\m43-1796825934763-a20595\final.mp4` | `C:\Project\video\server\outputs\m62_live\jobs\m6-1796825974539-906507\work\m45\m43_jobs\m43-1796826001261-0b97e1\final.mp4` |
| **Independent SHA256** | `c3d4b25cea725163d9a922b77494ccb5ea131e54df0060d1af3cf3886bbba5f7` | `4a254085dcdeced3162483841cd44645c453f9b0830a0ad1dbc0c2625ceb6596` | `dda202286ebb2449d63302bfea26d4b4d1e11ca893f0242dab025fc0cf7d36f1` |
| **Independent FFprobe** | `h264`, `1080x1920`, `30 fps`, `52.00 s`, `6,766,748 B`, `aac 48kHz` | `h264`, `1080x1920`, `30 fps`, `52.00 s`, `5,245,413 B`, `aac 48kHz` | `h264`, `1080x1920`, `30 fps`, `52.00 s`, `3,738,095 B`, `aac 48kHz` |

## 2. Controlled Fault, Resume & Cancellation Live Experiments

| Test | M6.1 Job ID | Execution ID | Verified Result |
|---|---|---|---|
| **Controlled Transient Retry** | `m6-1796826027590-ff631f` | `wfexec-1796826027593-6447f3` | `COMPLETED` · `researchPlanAttempts: 2` · `retryEventLogged: true` |
| **Controlled Pause & Resume** | `m6-1796826028273-6cce38` | `wfexec-1796826028275-d620ea` | `PAUSED → COMPLETED` · `resumedTopicUnderstandingAttempts: 1` (no rerun) |
| **Controlled Cancel + Late Worker** | `m6-1796826028798-6394b2` | `wfexec-1796826028800-7e8994` | `finalWorkflowStatus: CANCELLED` · `m61JobStatus: CANCELLED` · `lateResultIgnoredOrCancelled: true` |
