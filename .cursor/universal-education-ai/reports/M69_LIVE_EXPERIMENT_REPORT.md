# M6.9 — Live End-to-End Experiments Report (Phase N)

**Run Tag:** `m69-live-1796852970514`  
**Executed At:** `2026-12-09T21:50:26.581Z`  
**Live Stack:** Dashboard `http://127.0.0.1:3002` → Backend `http://127.0.0.1:3000`  
**Raw Evidence JSON:** `C:/Project/video/server/data/m69_live_e2e_evidence.json`  
**Runner Scripts:** `server/scripts/m69-live-e2e.mts`, `server/scripts/m69-verify-mp4s.mts`

## 1. Platform & Real-Time Checks
- Direct unauthenticated `GET http://127.0.0.1:3000/api/v1/overview`: HTTP **401** (`error.code = "AUTHENTICATION_REQUIRED"`)
- `GET http://127.0.0.1:3002/api/v1`: HTTP **200**, `apiVersion = "v1"`, `routeCount = 51`
- `GET http://127.0.0.1:3002/api/v1/openapi.json`: HTTP **200**, OpenAPI `3.1.0`
- Live SSE `GET http://127.0.0.1:3002/api/v1/events/stream`: HTTP **200**, `text/event-stream`, verified connected frame `retry: 3000\n: connected subscriber=sub-1 latestSeq=0`
- Live Dashboard `GET http://127.0.0.1:3002/dashboard`: HTTP **200**
- Live Overview `GET http://127.0.0.1:3002/api/v1/overview`: HTTP **200** (`totalJobs: 10`, `completedJobs: 10`, `artifacts: 64`, `claims: 26`, `templates: 68`, `activeWorkers: 6`)

## 2. Three Brand-New Distinct-Domain E2E Runs (Zero Reused MP4s)

### Experiment A — Mathematics: "Fourier Series and Signal Reconstruction"
- **Request ID:** `m69-live-1796852970514-exp-a`
- **Job ID:** `create-1796852971420-e8b258` (`m6JobId`: `m6-1796852971414-1ea4c6`)
- **Workflow Execution ID:** `wfexec-1796852971471-b3d0fa`
- **Template:** `tpl-math-fourier-signal@1.0.0`
- **Trace ID:** `tr-1796852971458-d9a0204716b9`
- **Artifacts Registered:** 13 (`uart-1796852989085-76a4cedb` .. `uart-1796852971529-fc984f99`)
- **API Responses:** plan `200`, submit `201`, detail `200`, download `200`, events `200`, UI `/jobs/[id]` `200`
- **Real-Time Events:** `JOB_CREATED`, `QC_COMPLETED`, `JOB_COMPLETED` (3 persisted events)
- **Final MP4 Path:** `C:\Project\video\server\outputs\m43\m43-1796852971683-aa3ecd\final.mp4`
- **Size & 3-Way SHA256 (API == Streamed Download == Disk):** `1,145,345` bytes | `cc7ebd93d963062240a2bd212858d8d70443e22470771eb7573a0bd566229567` (**MATCH = TRUE**)
- **FFprobe Metadata:** `1080x1920`, `30/1 fps`, `30.00s`, `h264 / aac (48000 Hz)`
- **QC & Verification Matrix:** Technical QC = `PARTIAL` (score `90`, honest soft bitrate `305 kbps` & freeze warnings), Scientific Validation = `SCIENTIFICALLY_VERIFIED` (`2/2` claims traced SOURCE→TIMELINE), Human Review = `NOT_REVIEWED`.

### Experiment B — Physics: "Electromagnetic Induction"
- **Request ID:** `m69-live-1796852970514-exp-b`
- **Job ID:** `create-1796852989603-520cd4` (`m6JobId`: `m6-1796852989598-ce6ce9`)
- **Workflow Execution ID:** `wfexec-1796852989649-01833b`
- **Template:** `tpl-phys-electromagnetism@1.0.0`
- **Trace ID:** `tr-1796852989637-5996e707228d`
- **Artifacts Registered:** 13 (`uart-1796853007737-c54ceafd` .. `uart-1796852989699-9b337e3f`)
- **API Responses:** plan `200`, submit `201`, detail `200`, download `200`, events `200`, UI `/jobs/[id]` `200`
- **Real-Time Events:** `JOB_CREATED`, `QC_COMPLETED`, `JOB_COMPLETED` (3 persisted events)
- **Final MP4 Path:** `C:\Project\video\server\outputs\m43\m43-1796852989843-39ecb7\final.mp4`
- **Size & 3-Way SHA256 (API == Streamed Download == Disk):** `1,310,675` bytes | `62acd6a307595504fbaece13de48c5d2adfa7db5e8357ac3aa2b9dc39cd2ce9a` (**MATCH = TRUE**)
- **FFprobe Metadata:** `1080x1920`, `30/1 fps`, `30.00s`, `h264 / aac (48000 Hz)`
- **QC & Verification Matrix:** Technical QC = `PARTIAL` (score `95`, honest freeze segment notice), Scientific Validation = `SCIENTIFICALLY_VERIFIED` (`2/2` claims traced SOURCE→TIMELINE), Human Review = `NOT_REVIEWED`.

### Experiment C — Biology: "Photosynthesis and Energy Conversion"
- **Request ID:** `m69-live-1796852970514-exp-c`
- **Job ID:** `create-1796853008165-c377cc` (`m6JobId`: `m6-1796853008161-709fc7`)
- **Workflow Execution ID:** `wfexec-1796853008227-a47b4b`
- **Template:** `tpl-bio-photosynthesis@1.0.0`
- **Trace ID:** `tr-1796853008202-a2abdd22c05f`
- **Artifacts Registered:** 13 (`uart-1796853025887-1060c467` .. `uart-1796853008278-820f4d8e`)
- **API Responses:** plan `200`, submit `201`, detail `200`, download `200`, events `200`, UI `/jobs/[id]` `200`
- **Real-Time Events:** `JOB_CREATED`, `QC_COMPLETED`, `JOB_COMPLETED` (3 persisted events)
- **Final MP4 Path:** `C:\Project\video\server\outputs\m43\m43-1796853008434-fe1146\final.mp4`
- **Size & 3-Way SHA256 (API == Streamed Download == Disk):** `1,209,458` bytes | `c28d38dcc2ec43404b8f02912fe00346f2c57def979f072be99959d720542586` (**MATCH = TRUE**)
- **FFprobe Metadata:** `1080x1920`, `30/1 fps`, `30.00s`, `h264 / aac (48000 Hz)`
- **QC & Verification Matrix:** Technical QC = `PARTIAL` (score `90`, honest soft bitrate `323 kbps` & freeze warnings), Scientific Validation = `SCIENTIFICALLY_VERIFIED` (`2/2` claims traced SOURCE→TIMELINE), Human Review = `NOT_REVIEWED`.

## 3. Verdict
**3/3 Live End-to-End Experiments PASSED** across Mathematics, Physics, and Biology with physically distinct, freshly rendered, 3-way SHA256-verified MP4 files and full Dashboard/API visibility.
