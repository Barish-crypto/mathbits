# M6.10 — Final Evidence-Backed System Capability Scorecard (Phase P)

**Scoring Legend:** `VERIFIED` | `PARTIALLY_VERIFIED` | `NOT_VERIFIED` | `BLOCKED` | `UNSUPPORTED`

| # | Capability | Status | Concrete Verification Evidence |
|---|---|---|---|
| 1 | **Create** | **VERIFIED** | 5/5 live Create requests accepted (`201`) across Math, Physics, Bio, Chem, CS via `:3002/api/v1/jobs` |
| 2 | **Job Control Plane (M6.1)** | **VERIFIED** | `m6.test.ts` + `m610.test.ts` state transitions, idempotency, persistence, cancel refusal guards |
| 3 | **Workflow Engine (M6.2)** | **VERIFIED** | `m62.test.ts` + `m610.test.ts` DAG validation, cycle/depth/node limits, checkpoints, 5/5 live `wfexec-*` runs |
| 4 | **Resource Scheduler (M6.3)** | **VERIFIED** | `m6.test.ts` + `m68.test.ts` + Phase N Exp #4 admission control under critical pressure |
| 5 | **Artifact Registry (M6.4)** | **VERIFIED** | `m64.test.ts` + 65 live artifacts (13×5 E2E), 5/5 3-way SHA256 match, Phase N Exp #5 corruption detection |
| 6 | **Knowledge Traceability (M6.5)** | **VERIFIED** | `m65.test.ts` + `KNOWLEDGE_GRAPH` & `RESEARCH_DOCUMENT` registered for all 5 live jobs |
| 7 | **Multi-Job Execution (M6.6)** | **VERIFIED** | `m66.test.ts` + `m610.test.ts` Phase J & N Exp #7 isolated failure/cancellation & batch caps |
| 8 | **Template Intelligence (M6.7)** | **VERIFIED** | `m67.test.ts` (68 templates) + 5/5 exact domain templates matched live (`tpl-math-fourier-signal`, etc.) |
| 9 | **M4 Production Pipeline** | **VERIFIED** | 69/69 M4.2–M5 tests + 5/5 live MP4 renders (`1080×1920`, 30fps, H.264/AAC, decode OK) |
| 10 | **AI Director (M4.5)** | **VERIFIED** | `m45.test.ts` deterministic narrative/visual planning, multi-variant scoring, hard scientific blocker |
| 11 | **Research** | **VERIFIED** | Local-first deterministic research engine + M6.10 untrusted-input sanitization & SSRF/DOI validation |
| 12 | **Scientific Validation** | **VERIFIED** | M4.2 domain checks + M6.5 evidence gate + M6.8 hard refusal on contradictions (Phase N Exp #6) |
| 13 | **Visualization** | **VERIFIED** | M4.2/M4.4 domain visualizations rendered across Math, Physics, Bio, Chem, CS (`SCENE_GRAPH` + `VIDEO_CLIP`) |
| 14 | **Animation** | **VERIFIED** | M4.4 2D/3D software animation engine verified in `m44.test.ts` & live 30fps MP4 outputs |
| 15 | **Audio** | **VERIFIED** | Local TTS + AAC audio muxed and decode-verified in all 5 live MP4s (`AUDIO` artifact registered) |
| 16 | **Subtitles** | **VERIFIED** | `SUBTITLE` artifact generated & duration-bounded for all 5 live jobs |
| 17 | **Rendering** | **VERIFIED** | 5/5 brand-new `final.mp4` files decoded cleanly with zero FFmpeg errors (`24.2s–25.2s` each) |
| 18 | **Technical QC** | **VERIFIED** | Automated FFprobe, resolution, FPS, codec, decode integrity, 3-way SHA256 passed 5/5 |
| 19 | **Scientific QC** | **PARTIALLY_VERIFIED** | Automated claim/model/contradiction checks **VERIFIED**; **Human SME review** remains **`NOT_REVIEWED`** |
| 20 | **Observability (M6.8)** | **VERIFIED** | `m68.test.ts` + live CPU/RAM/Disk metrics, honest GPU=`NOT_AVAILABLE`, logs, health, incidents |
| 21 | **Autonomous Recovery (M6.8)** | **VERIFIED** | 8/8 Phase N recovery experiments passed (worker crash, transient render, checkpoint, pressure, tamper, sci refusal, cancel, restart) |
| 22 | **Unified API (M6.9)** | **VERIFIED** | 54+ `/api/v1/*` routes, 14 error codes, OpenAPI 3.1, SSE + polling, live security verified |
| 23 | **Unified Dashboard (M6.9)** | **VERIFIED** | 158/158 FE tests, `/create`, `/dashboard`, and all 5 `/jobs/<id>` pages served HTTP `200` live |
| 24 | **Authentication** | **VERIFIED** | HS256 JWT + mandatory finite `exp` + live token revocation (`POST /api/v1/auth/logout` → `401`) |
| 25 | **Authorization** | **VERIFIED** | RBAC (`admin`/`owner`/`viewer`), admin-only incident transitions, viewer mutation `403` |
| 26 | **Multi-user isolation** | **VERIFIED** | Per-user `owner_id` isolation across jobs, workflows, artifacts, downloads, logs, traces, incidents (5/5 live `403`); enterprise multi-org SSO is **UNSUPPORTED** (honestly disclosed) |
| 27 | **Artifact security** | **VERIFIED** | Path traversal block, real OS symlink/junction escape block (`realpathSync`), upload magic-byte block, SHA256 verify |
| 28 | **Worker security** | **VERIFIED** | Zero `shell: true` across entire `server/src/`, binary allowlist, sanitized env helper, zero zombie processes |
| 29 | **Data persistence** | **VERIFIED** | SQLite transactional persistence + `VACUUM INTO` backup copy integrity verified (`PRAGMA integrity_check = ok`) |
| 30 | **Restart recovery** | **VERIFIED** | Phase N Exp #8 closed/reopened SQLite DB & restored job `create-1796854227301-edf7a3` in `914 ms` |
