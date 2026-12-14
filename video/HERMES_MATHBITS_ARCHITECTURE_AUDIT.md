# HERMES MATHBITS — MASTER ARCHITECTURE AUDIT

**Project root:** `C:\Project\video`  
**Audit date:** 2026-12-13 (Asia/Saigon, UTC+7)  
**Audit mode:** READ-ONLY. No project source, data, video, config, or runtime file was modified. The only new file is this report.  
**Model:** `upstage/solar-mini-4.5-free` via Nous Portal  
**Execution:** Host: Windows 10, 28 CPU cores, GTX 1660 6 GB, CUDA 13.4, 931 GB disk (542 GB available).  
**Scope:** M8.11 autonomous creator, M8.10 universal creator, M8.8 quality gate, M8.9 export/render, the 17 canonical Skills, rendering technologies, quality defects, Hermes agent capabilities, Remotion/3D feasibility, recommended architecture, roadmap, risks, and agent assignments.

---

## Executive summary

1. **M8.11 is operational end-to-end.** A real completed job, `m811_job_1797105371126_f606ba` (“Glass Is a Liquid Myth”), has 6 verified artifacts, a 18.00 s 1080×1920/60 MP4, a 97.3/100 M8.8 report, 0 critical/0 warnings, and a complete provenance bundle. It also has a music-only fallback, a `WARN` unified verification from freeze/duplicate-frame detection, and no Grok Vision QA result.

2. **The 17 Skills are real files, but not 17 live agents.** All 17 `SKILL.md` files exist and M8.10 exposes them as `LOCAL_NODE_SPEC_ONLY`. M8.10 builds a 11-step routing plan for the audited 18 s job (13 with MP4), selecting a relevant subset. M8.11 executes only 9 agents: manager, trend hunter, research, scriptwriter, storyboard, visual generator, QA inspector, video generator, and growth optimizer. The 17 Skills are a routing/spec layer, not a parallel agent fleet.

3. **The 40 s capability is real but currently belongs to M8.9/M8.10, not M8.11.** `m89-expjob-f77b4479da` is a valid 39.983333 s, 11,372,292-byte, 1080×1920/60 H.264/AAC MP4 with 10 SRT cues, music-only `Dramatic Action`/Pixabay, loudnorm −14 LUFS, and safe-zone compliance. It was copied to `C:/Users/admin/Downloads/mathbits_light_75_40s_source.mp4`. However, M8.11 hardcodes `agentDurationTargetSec = 18` and `agentLanguage = "vi"` (`autonomousCreator.ts:727-738`), so a user-facing 40 s/English path is not available through the current M8.11 API.

4. **The newest `targetDurationSec` change is correct in isolation but uncommitted.** `resolveExportSceneDurations()` in `server/src/m89/videoExporter.ts:289-312` scales authored scene durations to a requested total, defaults to the historical 6 s cap, and enforces a 1.5 s minimum. Four tests pass; `tsc --noEmit` is clean. The 40 s export demonstrates the scaling behavior, but the change has not been committed or covered by a full gate.

5. **Quality gate and media QA are not aligned.** M8.8 reports `APPROVED`, 97.3, 0 critical, 0 warnings, and 0 repairs. Unified verification reports `WARN` because MP4 deep inspection found 2 freeze events and 4 duplicate pairs. Auto-publish was nevertheless attempted and recorded as `published: true` with `SELF_ONLY`; M31 reports `publishedLive: false`, `publishingDisabled: true`, and `accountAuthStatus: NOT_CONNECTED`. This is a false-positive completion/publish risk, not just a warning.

6. **Rendering is operational, but not Remotion/Three.js.** The active path is M8.9 `renderExperienceToMp4()` plus either the Python/Pillow viral renderer or an FFmpeg lavfi fallback, with FFprobe validation. `server/package.json` has no runtime dependencies; `dashboard` is Next.js 14/React 18; `@remotion/*`, `three`, `framer-motion`, and `react-three-fiber` are absent. The directed-sequence renderer is explicitly disabled (`renderJobManager.ts:22-24` throws “Directed sequence renderer is not enabled in M8.11-only build”). The legacy `FFmpegRenderer` remains the M41 path.

7. **Verification state:** `tsc --noEmit` passes (0 errors). The new `videoExporter.targetDuration.test.ts` passes 4/4. The full `npm test` was not completed in this audit; a prior full gate recorded 89/89 before the uncommitted `targetDurationSec` work. Loop 5 is stopped with reason `rollback-threshold` and `bestScore 95`, `scoreDrop 33`.

8. **Working tree is dirty.** Uncommitted source changes include `server/src/m89/types.ts`, `server/src/m89/videoExporter.ts`, and `server/src/agents/selfImproveRails.ts`; the new test is untracked. Runtime/data/export files and many generated reports are also untracked. No commit or push was made.

---

## 1. System architecture map

```text
Dashboard (Next.js 14 / React 18 / Tailwind)
        │  HTTP/JWT
        ▼
M69 API router  ── /api/v1/autonomous-creator/*
        │
        ├── M8.11 Autonomous Creator (15 states, 9 agents, persistent JSON job store)
        │        │
        │        ├── M8.10 One-Click Universal Creator (11-step plan / 13 with MP4)
        │        │        ├── M7.9/M7.10 semantic truth
        │        │        ├── M8.1–M8.6 algorithms / simulations / controllers
        │        │        ├── M8.7 experience composition / audio / subtitles
        │        │        ├── M8.8 15-validator quality gate + bounded repair
        │        │        └── M8.9 exporter / version store / formats
        │        │
        │        └── M8.9 MP4 render ── viralMotionBridge.ts
        │                                 ├── Python/Pillow viralMotionRenderer.py
        │                                 └── FFmpeg lavfi fallback
        │
        ├── M8.9 export manager / format registry / profiles / ZIP validators
        ├── M31 TikTok integration / M28 distribution governance / M29 analytics
        └── M811 agent layer (agents, lessons, Grok Vision, dynamic QA)

Data: server/data/m811_autonomous/m811_jobs.json
      server/data/m810_creator/m810_jobs.json / m810_versions.json
      server/data/m89_exports/<jobId>/{experience.mp4, subtitles.srt, frame_preview.png, quality JSON}
      server/data/m811_autonomous/artifacts/<jobId>/{tiktok_ready.mp4, SRT, zip, cover.png, provenance JSON}
```

### Layers

| Layer | Actual implementation | Status | Notes |
|---|---|---|---|
| Frontend | `dashboard/` Next.js 14.2.35, React 18.3.1, Tailwind 3.4 | Live | Home/Create/Jobs/Knowledge/Settings; UI locale VI/EN. `client/` is an empty directory with no tracked files. No Remotion/Three in the dashboard. |
| API/backend | `server/` Node 24.22.1/TypeScript, M69 router, SQLite/JSON persistence | Live | `server/package.json` has no runtime dependencies; dev tooling is TypeScript/tsx. |
| Creation orchestration | M8.11 `autonomousCreator.ts` (1,859 lines) and M8.10 `orchestrator.ts` (810 lines) | Live | M8.11 is the zero-config front door; M8.10 is the reusable universal creator engine. |
| Domain engines | M8.1–M8.6 under `server/src/m81…m86`, M8.7 composer, curated STEM registry | Live for supported topics | Curated registry covers many physics/math/biology/chemistry/astronomy topics; broad domains are contracts/scaffolding. |
| Quality gate | M8.8 `quality_engine` / 15 validators, 3-iteration safe repair | Live | M8.8 is the mandatory gate for M8.10/M8.11 exports. |
| Export/render | M8.9 `videoExporter.ts` + `viralMotionBridge.ts` + `viralMotionRenderer.py` + FFmpeg/FFprobe | Live | M8.9 also generates HTML/PDF/PPTX/structured/source packages and ZIPs. |
| Legacy rendering | `server/src/rendering/ffmpegRenderer.ts`, `encodeProfiles.ts`, `renderJobManager.ts`, `m41*` | Partial/legacy | `renderJobManager.ts` disables the directed renderer; `FFmpegRenderer` remains the M41 path. |
| AI/local models | Ollama `qwen2.5-coder:7b`, `qwen3.8:27b`, `qwen3.5:4b`; optional Grok/xAI vision; no paid Grok/xAI by policy | Partial | Local models are used for rails/quality; 27b for source/quality; 7b for tests/docs/rails. Live LLM credentials are not configured on this host. |
| QA | M8.8 validators + M8.11 logic/visual/subtitle/science/unified verification | Live but uneven | Pixel/layout/subtitle/science checks exist; semantic visual understanding is absent. |
| Publishing | TikTok OAuth adapter + real Content Posting file upload; M31 integration; M28 governance | Optional/opt-in | M28 is disabled by default (`publishingDisabled`, `publishedLive: false`); M8.11 auto-publish is a separate opt-in. Analytics are not connected. |
| Storage | Local JSON/artifact files under `server/data` | Live | No S3/R2/cloud storage on the critical path. |

### M8.11 job lifecycle (source of truth)

`server/src/m811/types.ts:14-67` defines 15 states: `IDLE`, `QUEUED`, `SELECTING_TOPIC`, `RESEARCHING`, `PLANNING`, `GENERATING`, `COMPOSING`, `VALIDATING`, `REPAIRING`, `RENDERING`, `EXPORTING`, `SAVING`, `COMPLETED`, `FAILED`, `CANCELLED`. Valid transitions are enforced by `assertValidM811Transition`; `FAILED` may retry up to 2 times (`autonomousCreator.ts:593-606`); backend restart recovery transitions stale active jobs honestly to `FAILED`/queued (`autonomousCreator.ts:246-320`). `triggerAutonomousCreate` acquires a synchronous per-tenant lock and enforces idempotency (`autonomousCreator.ts:487-591`).

---

## 2. Complete 17-Skill inventory

All 17 Skills are under `/c/Project/.cursor/skills/<skill-id>/SKILL.md`, with `reference.md` for I/O examples/contracts. `server/src/m810/skillRouter.ts:22-40` is the canonical list; `inspectCanonical17SkillsOnDisk()` (`skillRouter.ts:54-67`) checks every file and reports `executionMode: "LOCAL_NODE_SPEC_ONLY"` for all of them. M8.10’s `buildTraceableRoutingPlan()` (`skillRouter.ts:1216-1446`) selects only relevant skills; the audited `m810-job-eb7c38a15f` has 11 steps, and a video request would add `route_video_render` and `route_video_workflow` (13 total).

| # | Skill / path | Responsibility and I/O | Current integration | Missing / duplication |
|---|---|---|---|---|
| 1 | `algorithm-video-creator` — workflow orchestration | In: job/request, experience, output format. Out: stage plan, final MP4/SRT packaging. | M8.10 `route_video_workflow` only when `outputFormat === video_mp4`; M8.11 orchestrates the same end-to-end flow. | Not a separate executable agent; overlaps with supreme orchestrator. |
| 2 | `algorithm-researcher` — algorithm/scientific research | In: topic, domain, language. Out: semantic truth, verified claims, uncertainties, source provenance. | M8.10 `route_research` always; M8.11 `research` agent; M88 fact check. | No full-text/PDF ingestion; rule-based claim extraction. Overlaps with ResearchAgent/QA. |
| 3 | `algorithm-animator` — algorithm state visualization | In: algorithm, real execution outputs, scene count. Out: scene visuals, state deltas, captions. | M8.10 `route_domain_engine` for algorithm domains; M8.11 delegates to M8.10 and uses `visual_generator`. | Not a separate process; overlap with math/physics visualizers. |
| 4 | `mathematics-visualizer` — equations/curves | In: math domain, formulas, curves. Out: equations, plots, animated math. | M8.10 `route_domain_engine` when domain is mathematics; M8.9 Python/Pillow drawing. | No interactive 3D/math engine; overlap with algorithm animator. |
| 5 | `physics-simulator` — physical/numerical simulation | In: scientific model, parameters, duration. Out: simulation states, outputs, safety checks. | M8.10 `route_domain_engine` for physics/biology/chemistry/astronomy; M811 Glass chemistry uses M810. | Inventory is partial for broad multi-physics; overlap with math/general viz. |
| 6 | `ai-visualization-engineer` — AI/ML/neural networks | In: AI model/architecture, tensors/layers. Out: network diagrams, forward/backward passes. | M8.10 `route_domain_engine` when domain is `ai`; not used in the audited Glass job. | No dedicated neural engine in the audited path; overlap with algorithm animator. |
| 7 | `3d-motion-designer` — 3D/camera | In: spatial scene, camera preset, M8.3 mode. Out: 3D scene/camera plan or 2D fallback. | Conditional M8.3 `route_spatial` only when recommended mode is 3D/2D-with-optional-3D; not in the audited 18 s job. | No Three.js/WebGL runtime; 2D/CPU true-3D plates. Overlaps with virtual camera. |
| 8 | `educational-scriptwriter` — script/narration | In: topic, research summary, language, duration, format. Out: hook/body/CTA, narration timing. | M8.10 and M8.11 scriptwriter; M811 passes 18 s and hardcoded Vietnamese. | No M811 duration/language options; overlap with storyboard. |
| 9 | `storyboard-architect` — scene planning/visual storytelling | In: script, duration, scene count, format. Out: scenes, visual prompts, transitions. | M8.10 and M8.11 storyboard; M8.7 composition. | No M811 duration/scene-count options; overlap with scriptwriter. |
| 10 | `video-rendering-engineer` — FFmpeg/media encoding | In: experience, output format, audio mode, dimensions/fps/bitrate. Out: MP4, SRT, frame preview, validation/provenance. | M8.9 `videoExporter.ts`; M8.10 `exportFromJob`; M8.11 render/export. | 40 s path not exposed by M8.11; legacy/directed renderer distinctions need cleanup. |
| 11 | `audio-narration-engineer` — TTS/mixing/subtitles | In: script, scene timeline, audio mode, locale. Out: narration/music mix, SRT, loudness/sync. | M8.9/M8.10 audio/subtitle engine; M8.11 `audio_subtitle_generation` and export. | No reliable TTS/voice path on audited jobs; falls back to music-only. Overlap with video QA. |
| 12 | `scientific-accuracy-fact-checker` — fact checking | In: claims, narration, stat pills, equations. Out: issues/severity/evidence. | M8.8 scientific/semantic validators; M8.11 `runScientificFactCheck`/QA inspector. | No live PDF/claim mining; rule-based; overlap with QA. |
| 13 | `interactive-learning-experience-designer` — interactive controls/assessments | In: experience, parameters, presets. Out: controls, interaction model, assessment metadata. | M8.10 `route_interactive_design` → M8.6 controller; offline HTML package includes interactive web entry. The MP4 is a recording and does not preserve controls. | No interactive controls in the MP4; overlap with platform architect. |
| 14 | `educational-platform-architect` — schemas/packaging/platform | In: experience, quality report, format, version. Out: version, export jobs, ZIP/package validation. | M8.10 version store/export; M8.11 offline ZIP, provenance, post-ready copy. | No cloud/multi-tenant packaging audit; overlap with video renderer. |
| 15 | `supreme-ai-orchestrator` — overall orchestration/quality | In: job/topic/request. Out: plan, dependencies, quality/export decisions. | M8.10 orchestrator; M8.11 manager/orchestrator; `route_orchestrate`. | Not a separate agent; overlaps with M8.11 manager and video creator. |
| 16 | `universal-debugger` — root-cause/safe repair | In: failure details, quality report, subtitle cues. Out: safe repairs, unresolved reasons, revalidation. | M8.8 repair loop; M8.11 Vietnamese compound repair and optional Grok-driven re-render. | Audited job had 0 repairs; Grok Vision was null, so no visual repair path ran. Overlap with QA. |
| 17 | `universal-qa-engineer` — independent QA/acceptance | In: experience/video, live results, QA checks. Out: pass/fail, evidence, warnings. | M8.8 gate; M8.11 QA inspector; `runQaInspector` 22 checks, logic 15/15. | Pixel/layout checks, not semantic vision; overlap with fact checker/debugger. |

**Key inventory conclusion:** the 17 Skills are real and traceable, but `executionMode` is uniformly `LOCAL_NODE_SPEC_ONLY`. M8.11’s `agentExecution` reports `totalCatalogAgents: 9`, not 17. Any claim that “17 Skills execute” would be inaccurate; 17 Skills drive routing/specs, while 9 agents execute the M8.11 flow.

---

## 3. M8.11 execution flow

### 3.1 Entry points and persistence

- HTTP: `GET /api/v1/autonomous-creator/status`, `POST /api/v1/autonomous-creator/create`, `GET /api/v1/autonomous-creator/jobs`, and job actions `GET /jobs/{id}`, `POST /jobs/{id}/video`, `POST /jobs/{id}/download`, `POST /jobs/{id}/cancel`, `POST /jobs/{id}/retry` (`server/src/m69/routes/experienceCreatorRoutes.ts:697-793`).
- Service: `M811AutonomousCreatorService` (`autonomousCreator.ts:217-1859`); `triggerAutonomousCreate` is the single-click entry (`:487-591`).
- Storage: `server/data/m811_autonomous/m811_jobs.json`, `m811_topic_queue.json`, `artifacts/<jobId>/`; atomic JSON writes; per-tenant lock; idempotency key replay; crash recovery.
- Audit evidence: job `m811_job_1797105371126_f606ba`, `state: COMPLETED`, 3 scenes, 11 cues, 6 artifacts, 365,437 ms total, 9/9 agents, M8.8 97.3, 0 repairs, `tiktokAutoPublish` attempted/published `SELF_ONLY`, M31 `publishedLive: false`.

### 3.2 Stage-by-stage flow

| Stage | What actually happens | Evidence |
|---|---|---|
| `IDLE → QUEUED` | Create job, acquire tenant lock, record idempotency, persist; async returns 202 or sync returns job. | `triggerAutonomousCreate:487-591` |
| `SELECTING_TOPIC` | Evaluate queue/backlog/configured series/brand niche/curated catalog; deduplicate against produced topics/knowledge graph; select topic; resolve audio mode; initialize manager/trend agents. | `autonomousCreator.ts:685-745`; Glass job: 39 candidates, 9 duplicate/near-duplicate filtered, score 0.9865, `trendingClaimed: false`. |
| `RESEARCHING` | Build canonical semantic truth, run `conductAutonomousResearch`, run ResearchAgent; capture verified claims/summary. | `autonomousCreator.ts:747-765`; Glass: 4 claims, 4 verified, summary 274 chars. |
| `PLANNING` | Scriptwriter + StoryboardAgent at 18 s/Vietnamese; then M8.10 `createOneClick` (output `none`) for domain models/scenes/experience; M8.10 routing plan. | `autonomousCreator.ts:768-849`; Glass script 51/135 chars, storyboard 3 scenes/18 s, M810 job `m810-job-846e039f49`. |
| `GENERATING` | M8.10 executes domain models/visuals; M8.11 refreshes experience, `modelsExecuted`, scene count, audio status, version. | `autonomousCreator.ts:793-899`; M810 job has 3 scenes and M88 97.3. |
| `COMPOSING` | Finalize scenes/timeline; record audio/subtitle status; detect viral 3-scene mismatch; optional visual generation. | `autonomousCreator.ts:851-901`; M811 `agentExecution` shows visual_generator 2 ms and `clips=1`. |
| `VALIDATING` | Read M8.8 report; if repairs exist, transition `REPAIRING → VALIDATING`; apply Vietnamese compound split repair if needed; run QA inspector (22 checks, logic 15/15, science 0 high). | `autonomousCreator.ts:903-1037`; Glass: 97.3, 0 critical/0 warnings, 0 repairs, QA passed. |
| `RENDERING` | Export `video_mp4` from M8.10 via M8.9: 1080×1920/60/5500 kbps, subtitles, audio, locale `vi`, recent music exclusion, acknowledge warnings; validate FFprobe; copy artifacts; run visual frame QA; optional deep inspect/Grok Vision; optional one-pass Grok subtitle repair/re-render. | `autonomousCreator.ts:1039-1495`; Glass: 18.00 s, 10,561,337 B, AAC 2ch, music-only `Clash Defiant`/incompetech, loudnorm −14, safe zone, 11 cues, freeze 2/duplicate 4, Grok null. |
| `EXPORTING` | Export `standalone_offline` ZIP; copy primary artifact; warn if export invalid. | `autonomousCreator.ts:1512-1569`; Glass: standalone ZIP 24,515 B. |
| `SAVING` | GrowthOptimizer; M31 TikTok integration; cover PNG; knowledge/learning; optional TikTok auto-publish; write `quality_and_provenance.json`, `post_ready.txt`, artifact hashes; persist; transition `COMPLETED`. | `autonomousCreator.ts:1571-1810`; Glass: 6 artifacts, cover, provenance, post-ready copy, auto-publish record. |
| Terminal | `COMPLETED` if lifecycle reaches saving; `FAILED`/`CANCELLED` on error; retry only from `FAILED` up to 2 times. | `types.ts:14-67`, `autonomousCreator.ts:1804-1843`. |

### 3.3 M8.10 routing and M8.9 render path

- M8.10 `STAGE_DEFS` (`orchestrator.ts:38-50`) has 11 stages: input validation, semantic understanding, domain concept planning, engine/skill routing, visualization/model execution, scene composition, audio/subtitle generation, experience assembly, 15-validator quality gate, automatic repair/revalidation, preview/export prep.
- `createOneClick` (`orchestrator.ts:239+`) builds a job, runs stages with retry/cache/versioning, runs M8.8 at `quality_validation`, repairs up to 3 iterations, then versions/exports if requested. `exportFromJob` (`:652-678`) requires an experience and quality report and delegates to M8.9.
- M8.10 audited job `m810-job-eb7c38a15f` (“Light Travels Earth 7.5 Laps Number”) has 3 scenes, M88 97.3/0.921, two exports: 18.00 s `m89-expjob-37d2619910` (5,001,322 B) and 39.983333 s `m89-expjob-f77b4479da` (11,372,292 B).
- M8.9 `resolveExportSceneDurations()` (`videoExporter.ts:289-312`) defaults to the 6 s cap when no target is supplied, scales authored proportions when `targetDurationSec` is valid, and enforces 1.5 s per scene. The 40 s export is [13.33, 13.33, 13.34] for a 3-scene 18 s authored experience; uneven [4,8,18] → 30 s stays [4,8,18] (scale-invariant).
- M8.9 `renderExperienceToMp4()` (`:318-750`) calls `renderViralMotionVideoOnly()` first; if unavailable/fails, falls back to per-scene FFmpeg lavfi segments, xfade/fade assembly, audio mix, SRT, frame extraction, and FFprobe validation. `validateExportedMp4()` (`:755-904`) checks codec, dimensions, pixel format, duration ±1.2 s, audio, non-empty frame, and SRT timecodes.

### 3.4 Self-repair and failure behavior

- M8.10 bounded repair: `validateAndRepair` max 3 iterations, safe deterministic fixes, independent revalidation; `repairAppliedCount` is recorded. The audited 18 s Glass job had 0 repairs; the 40 s Light job had 0 repairs.
- M8.11 subtitle repair: `repairVietnameseCueBoundaries` on Vietnamese compound splits; records a lesson; re-audits; fails closed if unresolved (`autonomousCreator.ts:966-1011`).
- Optional Grok Vision: if enabled and findings exist, it can learn compounds/labels, repair cues, re-render once, clear/re-extract QA frames, and re-run Grok once (`:1233-1495`). In the audited job `grokVisionQa` is `null`, so this path did not run.
- `FAILED` retry is bounded to 2; a retry is not allowed from `COMPLETED`; cancellation is honored between stages. Full restart recovery is implemented, but the audit did not exercise a crash/restart.

---

## 4. Rendering technology inventory

| Technology | Actual role | Operational? | Evidence / limits |
|---|---|---|---|
| SVG | Static diagrams/icons/scene assets; M43/M44 SVG samples; offline ZIP contains local SVG/JS/CSS | Partial/asset use | `server/src/layers/types.ts` says rendering is partial; M43/M44 have SVG sample paths. SVG is not the M8.11 motion engine. |
| Canvas / 2D | FFmpeg `lavfi`, `zoompan`, `xfade/fade`, drawbox/overlay; Pillow/Python frames | Operational | `ffmpegRenderer.ts:39-83` Ken Burns/safe zones; `viralMotionRenderer.py` draws text/cards with Pillow. No browser canvas renderer in the M8.11 path. |
| React / Next.js | Dashboard UI only | Live for UI | `dashboard/package.json` Next 14/React 18. No React video/scene renderer. |
| Remotion | Not installed | Absent | No `@remotion/*` in `package.json` or `node_modules`; dashboard has no Remotion runtime. |
| Three.js / WebGL / WebGPU | Absent from dependencies; planned for web preview per `layers/types.ts` | Absent/planned | `layers/types.ts:47-51`: “FFmpeg lavfi algorithm boards + CPU true-3D plates; Three.js/WebGL planned for web preview.” No `three` package. |
| FFmpeg | Primary video/audio encode, concat/xfade, loudnorm, subtitle burn/frame extraction | Operational | `ffmpegRenderer.ts`, `encodeProfiles.ts`, `videoExporter.ts`; 40 s/18 s exports validated by FFprobe. NVENC encoders are available (`h264_nvenc`, `hevc_nvenc`, `av1_nvenc`), but current pipeline uses libx264 and CPU fallback. |
| FFprobe | Independent validation/probe | Operational | `validateExportedMp4()` checks codec, dimensions, duration, audio, frame, SRT; 40 s job valid. |
| Image generation | Pillow procedural frames/cards; curated STEM assets/stock in legacy path; no AI image model on M8.11 critical path | Partial | `viralMotionRenderer.py` is procedural; `findCuratedStemSpec` provides scene cards/keys. M43/M44 use SVG/stock. No image-generation dependency in server package. |
| Animation engines | Python/Pillow drawing + FFmpeg zoompan/xfade + Ken Burns; no Remotion/Three | Operational for 2D/3.5D | `viralMotionBridge.ts:539-769` builds payload and invokes Python; `ffmpegRenderer.ts:39-83` Ken Burns. Directed renderer disabled. |
| Directed sequence renderer | Intended shot sequence path | Disabled | `renderJobManager.ts:22-24` throws “Directed sequence renderer is not enabled in M8.11-only build.” Legacy per-scene concat remains active. |

### Actual MP4 evidence

- **18 s Glass job:** `tiktok_ready.mp4`, 10,561,337 B, 18.000000 s, 1080×1920, 60/1, H.264, AAC 2ch, music-only `Clash Defiant`/incompetech, loudnorm −14, safe zone true, 11 SRT cues.
- **40 s Light job:** `m89-expjob-f77b4479da/experience.mp4`, 11,372,292 B, 39.983333 s, 1080×1920, 60/1, H.264, AAC 2ch, music-only `Dramatic Action`/Pixabay/AtlasAudio, loudnorm −14, safe zone true, 10 SRT cues to 00:00:39,990. Copied to `C:/Users/admin/Downloads/mathbits_light_75_40s_source.mp4` and `.srt`.
- **18 s Light export:** `m89-expjob-37d2619910`, 5,001,322 B, 18.00 s, music-only `Crusade`/incompetech, valid.
- **Legacy profile:** `PROFILE_VERTICAL_1080p30` is 1080×1920/30 fps, libx264, CRF 18/medium, 2.5M target, 350 kbps floor. M8.9 overrides with 60 fps/5500 kbps for the audited exports.
- **Performance:** 40 s export took 102,541.86 ms; 18 s export took 87,888.87 ms; Glass M8.11 job took 365,437.39 ms, with rendering 106,682.2 ms. These are single-host CPU/FFmpeg numbers, not benchmarked throughput.

---

## 5. Existing defects with evidence

| # | Defect / risk | Evidence | Impact | Recommended fix |
|---|---|---|---|---|
| 1 | M8.11 hardcodes 18 s and Vietnamese for every job | `autonomousCreator.ts:727-738` (`agentLanguage = "vi"`, `agentDurationTargetSec = 18`) | English/topics/longer formats are not selectable; 40 s M8.9 capability is not exposed through M8.11. | Add `durationTargetSec`, `language`, `sceneCount`, `audioMode`, `preferViralFormats` to trigger options; propagate to M8.10/M8.9; default sensibly. |
| 2 | Requested voice+music silently falls back to music-only | `autonomousCreator.ts:1117-1135`; Glass `audioSubtitleStatus` shows requested `voice_and_music`, actual `music_only`, `voiceUsed:false`, status `DEGRADED_OPTIONAL_AUDIO`, warning `create_voice_fallback`; M811 job 18 s MP4 has no narration track. | Voice-dependent hooks/lessons lose narration; users may think TTS ran. | Make voice availability explicit; either block/warn before render or provide a clear `MUSIC_ONLY` product mode; do not label as voice+ music. |
| 3 | Visual freeze/duplicate frames produce `WARN`, but auto-publish still succeeds | Glass `unifiedVerification` status `WARN`, `freezeEvents=2`, `duplicatePairs=4`, medium issue; `visualFrameQa` returns `WARN` (`visualFrameQa.ts:556-574`); `tiktokAutoPublish.published=true`; M31 `publishedLive=false`. | Completion/publish semantics are weak; a static/duplicate section can be published. | Make freeze/duplicate above threshold a critical QA gate for auto-publish; block or require explicit override; verify post URL/status. |
| 4 | M8.8 score does not reflect media freeze/duplicate warnings | M8.8 Glass `overallScore 97.3`, `warningCount 0`, `criticalFailureCount 0`; unified verification has 1 medium. | A high score can mask a retention/visual defect; score and acceptance disagree. | Add media integrity (freeze/duplicate/black/blackout) to M8.8 or make unified verification the release gate; show both. |
| 5 | Auto-publish success record conflicts with M28 “not published live” | Job `tiktokAutoPublish.published:true`, `publishId`, `SELF_ONLY`, `url: https://www.tiktok.com/`; M31 `publishedLive:false`, `publishingDisabled:true`, `accountAuthStatus:NOT_CONNECTED`, honesty note; `TikTokOAuthAdapter.publish` returns generic `https://www.tiktok.com/` (`tiktok.ts:295-300`). | Operators may think a live post exists; actual post URL/status is not verifiable. | Return real post URL/status from API; align M28/M8.11 flags; treat upload-init success as “submitted/uploaded” until platform status confirms; block analytics-driven optimization without connection. |
| 6 | 17 Skills vs 9 agents; spec-only execution | `CANONICAL_17_SKILLS` and `LOCAL_NODE_SPEC_ONLY`; M811 `agentExecution.totalCatalogAgents=9`; Glass `executedCount=9`, `succeededCount=9`. | Documentation/UI may overstate parallelism/agent coverage; routing and execution are conflated. | Rename/explain “17 Skills / 9 execution agents”; add a matrix; do not count all 17 as executed. |
| 7 | No Remotion/Three/WebGL; directed renderer disabled | `dashboard/package.json`; no remotion/three deps; `renderJobManager.ts:22-24`; `layers/types.ts` says Three/WebGL planned. | Cinematic 3D/React scene ambitions are not met; legacy/directed paths are inconsistent. | Define rendering roadmap; keep M8.9/Pillow/FFmpeg primary; add a declared 3D/Remotion path only with acceptance criteria. |
| 8 | No semantic vision model; visual QA is pixel/layout based | `visualFrameQa.ts` uses decoded frames/luma/motion/layout; `KNOWN_LIMITATIONS.md` says no vision model, lexical asset relevance; Hermes `vision_analyze` was unavailable due credits. | Cannot detect misleading visuals, text meaning, or subject framing; false negatives possible. | Add optional vision/credit-aware QA; retain pixel QA; log what was not evaluated. |
| 9 | Full test suite not completed after uncommitted changes | Prior full gate 89/89 before `targetDurationSec`; targeted 4/4; `tsc` 0; full `npm test` was running and was not finished. | Regression risk in the dirty worktree; cannot claim full green. | Commit source/test separately, run full gate, then update status; do not let the loop pick up dirty work. |
| 10 | `targetDurationSec` change uncommitted | `git diff` shows 29 lines in `videoExporter.ts`, 2 in `types.ts`; new test untracked; 40 s export demonstrates it. | Work can be lost or picked up by the loop without review; production default remains 6 s cap unless option passed. | Review/commit as a separate infrastructure commit; run full gate; keep runtime/data uncommitted. |
| 11 | 18 s/3 scenes/6 s cap and 40 s scaling are separate paths | M8.11 fixed 18 s/3 scenes; M8.9 default 6 s cap; 40 s export requires target; `resolveExportSceneDurations` min 1.5 s. | Users cannot request 40 s through M8.11; long experiences truncate unless explicitly targeted. | Expose duration/scene count in M8.11; propagate `targetDurationSec`; test 18/40/60 and uneven scenes. |
| 12 | Subtitle issues and QA calibration are not fully resolved | Glass: 11 cues, subtitleSync calibrated 91, 3 issues; Grok Vision null, so no dynamic subtitle repair; M8.11 dynamic learner only runs with Grok findings. | Vietnamese compound/truncation risks can remain; audio/subtitle quality is not fully verified. | Add deterministic subtitle checks/compound split to the blocking gate; exercise dynamic learner with injected findings; keep one repair pass. |
| 13 | Voice/TTS and analytics are not connected | M811 music-only fallback; M31 `accountAuthStatus:NOT_CONNECTED`, analytics `NOT_CONNECTED`, views/watch time null; no live TikTok analytics. | No retention/engagement feedback; voiceover product unavailable. | Define TTS/voice provider policy; connect analytics or explicitly keep “no data” semantics; do not fabricate metrics. |
| 14 | 40 s export is music-only and 60 fps/5500 kbps | `m89-expjob-f77b4479da` metadata: `audioMode: music_only`, `voiceUsed:false`, fps 60, 5500 kbps requested, actual ~2.275 Mbps, 39.983 s. | Quality/size okay for TikTok, but no voice; bitrate is content-dependent, not guaranteed 5.5 Mbps. | Accept for music-only; if voice required, re-render with voice and verify bitrate/audio; keep bitrate floor/ceiling and file-size limits. |

---

## 6. Hermes agent capabilities (actual tool environment)

- **File access:** `read_file`, `search_files`, `write_file`, `patch`; workspace persists across calls; `$BH_AGENT_WORKSPACE`; scratch under `$TMPDIR`/`hermes/cache/scratch`. Read-only audit respected: no source/data writes except the permitted report.
- **Terminal:** bash through git-bash on Windows (not PowerShell/cmd); POSIX syntax; MSYS/native path caveats; background jobs with `process_manage`; output truncation and auto-save; `npx tsc`/`tsx`; `ffmpeg`/`ffprobe`; no `free` command on this host.
- **Subagent execution:** `delegate_task` gives isolated conversations/terminals/toolsets and returns only a final summary. Children cannot ask the user, cannot call `delegate_task`/`clarify`/`memory`/`cronjob`, and their claims are self-reports. External side effects must be verified by the parent (URL, path, hash, command exit).
- **Parallel execution:** independent tool calls can run concurrently; `execute_code` loops/aggregates; multiple children can run in parallel. Shared filesystem concurrency is safe only with disjoint files/allowlists; concurrent writes to the same file can race. Use one writer per file, snapshots/allowlists, and verify after writes.
- **Shared filesystem/state:** `browser_exec` browser session/workspace persists; Python variables do not persist across `browser_exec` calls, but `execute_code` kernel state persists across calls. Files written to workspace/scratch persist; runtime/log files are dirty and not committed by convention.
- **Context/execution limits:** `execute_code` 5-minute timeout, 50 tool calls per call, 50 KB output truncation with full text auto-saved; `browser_exec` default 300 s/max 1800 s; large outputs pruned; vision analysis failed with insufficient credits for a paid model, so pixel/OCR/ffprobe were used.
- **Recovery:** `process_manage` poll/kill; background notifications; `session_search` for prior context; scratch/partial artifacts; no automatic resume of an interrupted full test. Loop 5 is stopped (`rollback-threshold`, best 95, drop 33). The full `npm test` was killed, not completed; rerun the gate after committing source/test changes.
- **Concurrency caution:** do not let multiple agents modify the same config/route/job store simultaneously. The loop has allowlist/metrics/rollback/freeze remediation; current worktree is dirty, so a separate source commit and gate are needed before any loop wave.

---

## 7. Remotion integration feasibility

**Current feasibility: medium, but not a drop-in replacement.**

- **Evidence:** `@remotion/*`, `remotion`, `three`, `framer-motion`, `react-three-fiber` are absent from `package.json`/`node_modules`; dashboard is Next 14/React 18. M8.9 uses Python/Pillow + FFmpeg and is already producing valid 18 s/40 s MP4s. `layers/types.ts` describes FFmpeg lavfi/CPU true-3D and Three/WebGL as later/web-preview.
- **What Remotion would add:** React scene components, a declarative composition timeline, `@remotion/renderer`/CLI frame rendering, and a familiar React/TS stack for motion graphics/UI. It can render 1080×1920/60 and hand off audio/subtitles/final encode.
- **What it would not solve:** research provenance, TTS/voice, M8.8 gate semantics, freeze/duplicate detection, M8.11 duration/language options, or the 17-Skill/9-agent mismatch.
- **Risks:** new dependencies/build worker/bundle size; duplicate scene/render pipeline; provenance/versioning complexity; CPU/GPU limits (GTX 1660 6 GB, 28 cores, 542 GB); no existing React scene components to reuse; regression risk against the validated M8.9 path.
- **Recommendation:** do not replace M8.9 now. Add a declarative scene DSL or a thin Remotion adapter only if React-based scene components/3D are a confirmed product need. Evaluate after P0 fixes; keep FFmpeg final encode and M8.8/M8.11 gates authoritative.

**Three.js/WebGL:** absent; `layers/types.ts` says planned for web preview, not M8.11 render. The current CPU true-3D plates are procedural, not topic-specific 3D. A 6 GB GPU can support some Three rendering, but cloud/GPU/Docker NVENC is unproven; CPU raster/FFmpeg is the safe fallback.

---

## 8. AI cinematic production feasibility

**Feasible now:** deterministic 9:16 educational explainers/myth-vs-fact/surprising-number videos, 18–40 s, 1080×1920/60 H.264/AAC, SRT, safe zones, loudnorm, local/free providers, quality gate, provenance, ZIP/offline package. The 40 s Light export and 18 s Glass job are real evidence. The pipeline is operational for curated topics with reliable domain models.

**Not feasible today:** high-end photoreal/3D cinematic, true voiceover/TTS, semantic visual understanding, live PDF/claim research, live TikTok analytics, multi-tenant cloud rendering, and “17 agents” parallelism. M8.11’s script/storyboard are generated then delegated to M8.10; the agent timings show `visual_generator` 2 ms, `qa_inspector` 1 ms, and `video_generator` 1 ms while actual rendering takes ~106.7 s. That is an orchestration delegation pattern, not 17 independent generation processes.

**Capacity/cost:** 28 CPU cores, 6 GB GPU, 542 GB disk; 40 s export ~102.5 s, 18 s ~87.9 s, Glass job ~365 s. NVENC encoders exist but the current path uses libx264/CPU; Docker GPU/NVENC is unproven. Local Ollama has 7b/27b/4b; no paid Grok/xAI; Grok Vision is optional. Research is local/rule-based; no live PDF/claim mining.

**Recommended cinematic direction:** fix M8.11 duration/language/audio options and the media QA gate first; add a voice path with explicit music-only fallback; then evaluate 3D/Remotion and optional vision. Do not promise “cinematic AI” while the active renderer is 2D/3.5D Pillow/FFmpeg and voice is absent.

---

## 9. Recommended architecture

```text
UI/API
  → M8.11 orchestrator (15 states, 9 agents, options: duration/language/sceneCount/audioMode)
      → M8.10 universal creator (11/13-step routing, M8.1–M8.8, version store)
          → M8.7 experience (scenes/durations/cues/audio plan)
          → M8.8 gate + bounded repair
          → M8.9 exporter (MP4/SRT/frame; targetDurationSec; audio mode; metadata)
              → M8.9 viral Python/Pillow + FFmpeg fallback
              → FFprobe/QA/SRT/loudnorm/safe-zone validation
      → M8.11 QA (logic/visual/subtitle/science/unified; freeze/duplicate critical)
      → M31/M28/M29/M30 (metadata/distribution/analytics; publish only when authorized)
  → artifacts + provenance + post-ready copy; no default live publish
```

**Responsibilities / contracts:**

- **M8.11:** job lifecycle, options, agent orchestration, M8.10 delegation, final artifact assembly, M31/publish decision. Should not duplicate M8.10 engines or M8.9 rendering.
- **M8.10:** semantic truth, routing, domain execution, composition, M8.8 gate/repair, versioning, export delegation. Should be reusable for `interactive_web`, `standalone_offline`, `video_mp4`, etc.
- **M8.8:** release gate; must include media integrity (freeze/duplicate/black/blackout), audio-mode truth, duration/SRT, scientific/semantic checks; critical failures must block export/publish.
- **M8.9:** deterministic FFmpeg/Python render, target duration, audio mode, metadata, independent validation, ZIP/package validators. Should not silently substitute music-only for a requested voice mode without recording it.
- **M8.11 agents:** thin orchestration/QA/growth; 9 agents, not 17. Skills are routing/specs.
- **Publishing:** default off; if enabled, require real post URL/status and align M28/M8.11 flags; never treat upload-init success as live analytics.

**Completion semantics:** `COMPLETED` should mean M8.8 approved, unified QA passed or explicitly waived, expected audio mode met or recorded degradation, artifacts hashed, and publish state explicit. Use `COMPLETED_WITH_WARNINGS` / `READY_FOR_HUMAN_REVIEW` for media warnings and music-only fallback; block auto-publish on critical media/audio failures.

---

## 10. Dependency graph

```text
Dashboard/Next.js
   └─ M69 routes
        ├─ M8.11 ── M8.10 ── M8.1/M8.3/M8.4/M8.5/M8.6
        │           │        ├─ M8.7 composer ── M8.8 quality/repair
        │           │        └─ M8.9 exporter ── viralMotionBridge ── viralMotionRenderer.py
        │           │                                  └─ FFmpeg/FFprobe
        │           ├─ M8.11 agents (manager/trend/research/script/storyboard/visual/QA/video/growth)
        │           ├─ M8.11 Grok Vision / dynamic QA learner (optional)
        │           └─ M31/M28/M29/M30 (metadata/distribution/analytics; optional)
        └─ M8.9 export manager/format registry/ZIP validators

Local skills (/c/Project/.cursor/skills) ── M8.10 skillRouter ── M8.10 routing
Local JSON stores ── M8.11/M8.10/M8.9 ── artifacts/version history
Ollama models ── M8.11/M8.10 agents (7b/27b/4b; 27b quality/source)
No Remotion/Three/GL runtime; no paid Grok/xAI; no cloud storage on critical path.
```

---

## 11. Prioritized implementation roadmap

### P0 — correctness/evidence (0–2 weeks)
1. Add M8.11 job options: `durationTargetSec`, `language`, `sceneCount`, `audioMode`, `preferViralFormats`; remove hardcoded 18/vi; propagate to M8.10/M8.9. Acceptance: 18/40/60 s and VI/EN produce expected duration/script language; 40 s export validates.
2. Make freeze/duplicate/black/blackout and audio-mode mismatch critical/auto-publish blockers; add explicit `COMPLETED_WITH_WARNINGS`/`READY_FOR_HUMAN_REVIEW`; record actual audio mode. Acceptance: Glass-like WARN job cannot auto-publish; override is audited.
3. Fix publish truth: return real post URL/status; align M28/M8.11; treat upload init as submitted until platform confirms. Acceptance: no `publishedLive:true` without verified status; analytics remain null when disconnected.
4. Review/commit `targetDurationSec` and test separately; run full gate after source/test commit; keep runtime/data/video uncommitted. Acceptance: tsc 0, full suite green, 4/4 targeted, 40 s export reproducible.

### P1 — production quality (2–4 weeks)
5. Add deterministic subtitle blocking checks (compound splits, truncation, duration/SRT alignment), exercise the dynamic learner with injected Grok findings, and keep the one-pass repair. Acceptance: no unresolved compound/truncation in exported SRT.
6. Add voice/TTS path with explicit music-only fallback, loudness/sync checks, and attribution; define provider/license policy. Acceptance: voice+music and music-only jobs both report actual mode; no silent fallback.
7. Add optional semantic visual QA (credit-aware) while retaining pixel/layout QA; log “not evaluated” rather than passing unseen content. Acceptance: no semantic pass without evidence; metrics documented.
8. Performance: parallel/adaptive scene encoding, NVENC/CPU selection, caching, provenance; benchmark 18/40 s and job latency. Acceptance: p50/p95 and GPU/CPU usage recorded; no regression in valid exports.

### P2 — cinematic/3D/Remotion evaluation (4–8 weeks)
9. Prototype a declarative scene DSL or thin Remotion adapter; keep M8.9/FFmpeg authoritative; benchmark 1080×1920/60 and audio/subtitles. Acceptance: parity/tolerance tests, provenance, rollback path.
10. Evaluate 3D/Three or CPU true-3D plates for specific topics; do not replace M8.9 broadly. Acceptance: topic coverage, render time, file size, visual QA, and rollback.

### P3 — analytics/monetization (after P0/P1)
11. Connect analytics/read-only metrics or keep explicit `NOT_CONNECTED`; build retention/hook feedback from real data, not fabricated scores. Acceptance: no fake metrics; clear data provenance.
12. Packaging/cloud/multi-tenant and storage/RBAC hardening if the product moves beyond local single-host. Acceptance: security/tenant/path tests.

---

## 12. Risks and regression concerns

- **Dirty worktree / uncommitted source:** `targetDurationSec`, `selfImproveRails.ts`, and runtime/data changes are uncommitted. A loop or automated commit could pick them up unpredictably. Use a separate source commit + full gate; do not commit runtime/data/video.
- **Full test not green in this session:** prior 89/89 predates the uncommitted change; targeted 4/4 and tsc 0 are not a full gate. Rerun `npm test` before declaring production-ready.
- **Loop 5 stopped:** `rollback-threshold`, best 95, drop 33; do not restart until dirty work and full suite are understood.
- **Auto-publish/legal/licensing:** TikTok app/token/credential status, SELF_ONLY, actual post URL, music licenses (incompetech CC BY 4.0, Pixabay Content License) must be verified. No live Stripe/paid Grok/xAI.
- **Quality score semantics:** M8.8 97.3/0 warnings can coexist with `WARN` media integrity. Do not treat 97.3 as a universal quality guarantee; use the unified gate and explicit acceptance criteria.
- **Audio fallback:** a requested voice mode that silently becomes music-only can mislead users and reduce retention; expose actual mode and block/override appropriately.
- **Rendering performance:** 60 fps/5500 kbps is CPU-heavy; 40 s ~102.5 s, 18 s ~87.9 s, M8.11 job ~365 s. GPU/Docker NVENC is unproven; CPU fallback may scale poorly under concurrency.
- **Remotion/Three scope creep:** new renderer could duplicate M8.9 and regress valid outputs; require parity/rollback and a clear use case.
- **Secrets/tokens:** `.env`/token files must remain gitignored; no token values in reports/summaries; keep OAuth/encryption checks and path containment.
- **Scope creep:** 17 Skills vs 9 agents, 18 s vs 40 s, M8.11 vs M8.10, and legacy/directed renderer confusion are architectural documentation defects; align names/flags before adding features.

---

## 13. Recommended agent assignments

1. **Architecture/QA owner:** own this report, acceptance matrix, and full-gate sign-off; verify external side effects.
2. **M8.11 flow agent:** implement duration/language/scene/audio options, 40 s path, completion states, publish status; keep 15-state machine/retry/idempotency.
3. **M8.9 renderer agent:** stabilize `targetDurationSec`, audio-mode truth, FFmpeg/Pillow parity, 40 s/60 s tests, bitrate/file-size limits, no silent fallback.
4. **M8.8 QA agent:** add freeze/duplicate/black/blackout/audio-mode/duration/SRT checks; make critical failures block export/publish; re-run 15 validators.
5. **Research/fact-check agent:** improve claim verification/provenance/PDF limitation handling; no live claims without evidence.
6. **Visual/3D/Remotion agent:** evaluate declarative scene DSL/Remotion/Three only after P0; benchmark/parity/rollback; do not replace M8.9 by default.
7. **Publishing agent:** align M28/M31/M8.11, return real post URL/status, test SELF_ONLY/opt-in, keep analytics explicit.
8. **Performance agent:** benchmark NVENC/CPU/parallel/caching; record p50/p95, GPU/CPU/disk, file size; avoid concurrency regressions.
9. **Docs/status agent:** update `KNOWN_LIMITATIONS`/`PROJECT_STATUS`/architecture docs; distinguish 17 Skills vs 9 agents, 18 s vs 40 s, legacy vs M8.9.
10. **Security/secret agent:** audit tokens/env/licensing/path containment; no secrets in reports; verify `.env`/token gitignore.

---

## Appendix A — Evidence collected

- **Environment:** Node v24.22.1, npm 12.0.2, Python 3.13.14, FFmpeg/FFprobe 9.1-full_build-www.gyan.dev, Ollama `qwen2.5-coder:7b` (4.7 GB), `qwen3.8:27b` (17 GB), `qwen3.5:4b` (3.3 GB), disk 931 GB/390 GB used/542 GB available (42%), GTX 1660 6144 MB (5610 MiB used) with CUDA 13.4, 28 CPU cores.
- **Skills:** 17 canonical IDs; `CANONICAL_17_SKILLS` at `server/src/m810/skillRouter.ts:22-40`; `inspectCanonical17SkillsOnDisk` at `:54-67`; all `SKILL.md`/`reference.md` present; `LOCAL_NODE_SPEC_ONLY`; M811 `totalCatalogAgents=9`; M810 11-step routing for the audited job.
- **M8.11:** `types.ts:14-67` states/transitions; `autonomousCreator.ts:487-591` trigger/lock/idempotency; `:650-1859` lifecycle; `:727-738` 18 s/vi; `:810-1037` M8.10/validation; `:1039-1495` render/Grok repair; `:1512-1810` export/save/completion.
- **M8.10:** `orchestrator.ts:38-50` stages; `:239+` create; `:437-477` M8.8/repair; `:652-678` export; `skillRouter.ts:1216-1446` routing; `skillRouter.ts:22-40` 17 skills.
- **M8.9:** `videoExporter.ts:289-312` durations; `:318-750` render; `:705-709` SRT; `:755-904` validation; `viralMotionBridge.ts:539-769` Python payload/exec; `viralMotionRenderer.py` procedural renderer.
- **Jobs:** M811 `m811_job_1797105371126_f606ba` (18 s, 6 artifacts, 97.3, 0 repairs, music-only, WARN freeze 2/duplicate 4, Grok null, auto-publish SELF_ONLY, M31 publishedLive false, 365,437 ms, 9/9 agents). M810 `m810-job-eb7c38a15f` (3 scenes, 97.3, exports 18 s and 39.983333 s).
- **Files:** `m89-expjob-f77b4479da/experience.mp4` 11,372,292 B / 39.983333 s / 1080×1920/60 / AAC 2ch / music-only / loudnorm −14 / safe zone; `subtitles.srt` 10 cues to 00:00:39,990; copy in `C:/Users/admin/Downloads/mathbits_light_75_40s_source.mp4` and `.srt`.
- **Tests/tooling:** `npx tsc --noEmit` 0; `videoExporter.targetDuration.test.ts` 4/4; prior full gate 89/89 before uncommitted work; full `npm test` not completed. Loop 5 stopped (`rollback-threshold`, best 95, drop 33).
- **Git:** HEAD around `2bbc6f1`/`c5e01ff`; modified source/data; untracked reports/runtime/exports; no commit/push. Working tree dirty.

## Appendix B — Unresolved questions

1. Should M8.11 support 40 s/60 s and English, or is 18 s/Vietnamese the intended product constraint?
2. Is music-only acceptable for the MathBits TikTok channel, or is voiceover mandatory? If mandatory, which TTS/voice provider and license?
3. Should auto-publish be enabled at all, and how should M28 `publishedLive:false` and M8.11 `published:true` be reconciled?
4. What is the actual TikTok post URL/status for the Glass job? The current record has a generic `https://www.tiktok.com/` and no verified live status.
5. Does the full `npm test` pass after the uncommitted `targetDurationSec`/selfImproveRails changes? It was not completed in this audit.
6. Is the 40 s export an M8.10/M8.9 proof, or should it be replicated through M8.11 with job options?
7. Does the business need Remotion/Three/3D, or is 2D/3.5D Pillow/FFmpeg sufficient? What is the acceptance/visual bar?
8. Are there live LLM/credentials/analytics/TikTok token requirements not configured on this host?
9. Should the 40 s file be treated as the canonical source, or is the 18 s Glass job the canonical product sample?
10. What is the desired completion state for media warnings/music-only fallback: `COMPLETED_WITH_WARNINGS`, `READY_FOR_HUMAN_REVIEW`, or block?

---

**Report path:** `C:\Project\video\HERMES_MATHBITS_ARCHITECTURE_AUDIT.md`  
**Audit result:** READ-ONLY; only this report was created. No source, data, video, config, or runtime file was modified; no commit/push/deploy/publish.