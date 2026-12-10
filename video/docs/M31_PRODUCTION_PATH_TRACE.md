# M31 — End-to-End Production Path Trace

**Date:** 2026-12-10  
**Scope:** Exact code-level trace from Website `CREATE` click through every stage to saved artifacts and downstream M28 / M29 / M30 integration, plus disconnected modules, duplicates, and dead paths.

---

## 1. Active Website `CREATE` Production Path (M8.11 Spine)

When a user visits `/` (`dashboard/src/app/page.tsx`) or `/create` (`dashboard/src/app/create/page.tsx`):

```
[1] UI: M811AutonomousCreator.tsx
    - Strictly ONE <button data-testid="m811-create-button">CREATE</button>
    - Zero <input>, <select>, <textarea>, or config forms
    - Sends POST /api/v1/autonomous-creator/create with Idempotency-Key header and empty "{}" body
          |
          v
[2] Next.js API Proxy: dashboard/src/app/api/v1/[...path]/route.ts
    - Forwards to backend :3000 with Bearer JWT (BACKEND_API_TOKEN)
          |
          v
[3] M6.9 API v1 Router: server/src/m69/router.ts (lines 4436–4530)
    - Authenticates user, enforces RBAC (viewer -> 403) & tenant scoping
    - Calls getSharedM811AutonomousCreator().triggerAutonomousCreate({ tenantId, ownerId, idempotencyKey })
          |
          v
[4] M8.11 Service: server/src/m811/autonomousCreator.ts (15-State Machine)
    - Acquires synchronous per-tenant atomic lock (`activeJobByTenant`) + idempotency dedup
    - State: IDLE -> QUEUED
    |
    +-> [4a] SELECTING_TOPIC (`m811/topicAndResearch.ts::selectAutonomousTopic`)
    |         Priority: USER_TOPIC_QUEUE > SAVED_BACKLOG > CONFIGURED_SERIES > AUTONOMOUS_CURATED_CATALOG > BRAND_NICHE_CANDIDATES
    |         Reuses: `readBrandPreference`, `brandTopicCandidates`, M15 `topicSimilarity` (Jaccard >= 0.65 rejected)
    |         Enforces: Cross-domain diversity bonus, `trendingClaimed: false`
    |
    +-> [4b] RESEARCHING (`m811/topicAndResearch.ts::conductAutonomousResearch`)
    |         Reuses: `buildM810SemanticTruth`, M15 `nicheSpokenFacts`
    |         Produces: `establishedFacts`, `modelAssumptions`, `uncertainties`, `sourceProvenance`, `domainVerificationChecks`, `fabricatedCitations: false`
    |
    +-> [4c] PLANNING -> GENERATING (`m810/orchestrator.ts::createOneClick`)
    |         11 stages with parallel wave (stages 3 & 4):
    |           1. input_validation (injection guard)
    |           2. semantic_understanding (`buildM810SemanticTruth`: anti-neural guard for Bitcoin, coreConcepts, excludedConcepts)
    |           3. domain_concept_planning (learning objectives, concept dependency DAG)
    |           4. engine_skill_routing (`buildTraceableRoutingPlan`: dynamic subset of 17 canonical Skills on disk)
    |           5. visualization_model_execution (`M87ExperienceComposerEngine::composeFromTopic`)
    |                -> Executes REAL computational engines (M8.1–M8.6):
    |                   * Bitcoin PoW: `sim_bitcoin_pow` (real Node crypto double SHA-256)
    |                   * Neural Net: `sim_neural_network_ff` (real z=Wx+b, ReLU/Sigmoid, MSE loss, gradient step)
    |                   * A* Pathfinding: `sim_astar_pathfinding` (real open/closed sets, Manhattan heuristic, obstacle detour)
    |                   * DNA: `bio_dna_replication` (M8.5)
    |                   * Projectile: `phys_projectile_motion` (M8.5 RK4 solver)
    |           6. scene_composition (`m87/templatesAndPlanner.ts`: concept-ordered scenes)
    |           7. audio_subtitle_generation (`m87/audioAndSubtitles.ts`: M7.8 probe + M14 `buildVoiceSyncedSubtitles` + `clampSubtitleCuesToMediaCap`)
    |           8. experience_assembly
    |           9. quality_validation (`M88InteractiveExperienceQualityEngine`: 15 modular validators)
    |          10. automatic_repair_revalidation (bounded max 3 iterations, safe repairs only, hard critical block)
    |          11. preview_and_export_prep (immutable version in `m810_versions.json`)
    |
    +-> [4d] COMPOSING -> VALIDATING -> [REPAIRING -> VALIDATING]
    |         Records modelsExecuted, sceneCount, audioSubtitleStatus (`music_only`), M8.8 quality summary.
    |         Blocks release if `qr.releaseGate.decision === "BLOCKED"`.
    |
    +-> [4e] RENDERING (`m810.exportFromJob({ formatId: "video_mp4" })` -> `m89/videoExporter.ts`)
    |         - Calls `buildSceneMotionGraphics` (`m89/motionGraphics.ts` + `m89/videoLocalization.ts`, locale=`vi`, brand=`MathBits`)
    |         - Encodes per-scene MP4 segments via FFmpeg (`gradients`, `drawbox`, UTF-8 `drawtext textfile=`, `fade`), concatenates
    |         - Resolves background music via M14 `resolveTrendEpicMusic` (`data/music/` Pixabay local -> Epidemic -> lavfi) rotating away from last 6 tracks
    |         - Muxes H.264 + AAC (`-shortest`, `+faststart`), writes companion `subtitles.srt`, extracts `frame_preview.png`
    |         - Validates via `validateExportedMp4` (FFprobe stream check + duration check + frame check + SRT check)
    |
    +-> [4f] EXPORTING (`m810.exportFromJob({ formatId: "standalone_offline" })`)
    |         - Generates portable offline HTML5 interactive bundle
    |
    +-> [4g] SAVING -> COMPLETED
              - Copies artifacts into `server/data/m811_autonomous/artifacts/<jobId>/`
              - Writes `quality_and_provenance.json`
              - Computes SHA-256 for every artifact
              - Persists job record in `server/data/m811_autonomous/m811_jobs.json`
```

---

## 2. Parallel Legacy Path (`free-produce` at `/studio`)

The legacy M1–M30 path remains preserved at `/studio` (`POST /api/pipeline/free-produce` -> `server/src/workflows/freeLivePipeline.ts`):
- Executes the 9-agent spine (`AGENT_CATALOG`) through M15 Content Intelligence (`contentEngine.ts`), M17.1 Prompt Intelligence, M13 Visual Intelligence + M30.1 Cinematic Direction (`direction/` + `algorithmViz.ts` + M4.2 `domains/`), M14 Audio Intelligence (`musicLibrary.ts` + `musicMotionSync.ts` + `audioScore.ts`), M15.3 Analysis / M20 Production QA, and persists to SQLite `video_jobs` + `outputs/free/<jobId>/final.mp4`.

---

## 3. Disconnected Modules, Gaps & Non-Duplication Findings (Pre-M31)

Tracing the real M8.11 execution path exposed **6 concrete disconnections** between existing M1–M30 engines and the active M8.11 `CREATE` pipeline:

| # | Disconnected / Unwired Existing Module | Current Behavior on Active `CREATE` Path | Impact |
|---|---|---|---|
| 1 | **M15 Content Intelligence** (`content/hookEngine.ts`, `storyArchitect.ts`, `retentionEngine.ts`, `contentScore.ts`) | Only `nicheFacts.ts` and `topicSimilarity` are called by M8.11. M15 hook scoring, retention pacing analysis, anti-clickbait check, and CTA structure are NOT evaluated on M8.11 scenes/scripts. | No measured hook/retention/story-structure evidence on M8.11 jobs; scenes lack explicit 1–3s hook framing and closing CTA cue. |
| 2 | **M14 Audio Normalization & Quality Gates** (`audio/audioMixEngine.ts`, `audio/audioScore.ts`: `runAudioGates`, `detectSilenceRatio`, `detectClipping`) | M8.9 `videoExporter.ts` reuses `resolveTrendEpicMusic` but muxes raw track audio directly without `-14 LUFS` `loudnorm`, smooth fade-out, or post-render M14 audio gates. | Potential loudness variance across Pixabay tracks; no measured silence/clipping/peak audio evidence on final MP4. |
| 3 | **M15.3 Analysis Intelligence** (`analysis/mp4DeepInspect.ts`, `analysis/subtitleCalibrated.ts`) | M8.11 only runs basic FFprobe dimension/duration checks in `validateExportedMp4`. It does NOT run M15.3 deep MP4 inspection (multi-frame extraction, luma/black/freeze check, A/V duration alignment) or calibrated subtitle sync verification. | Incomplete media QA evidence compared to M15.3 / M20 standards. |
| 4 | **M8.9 TikTok Safe Zones, Model-Driven Visuals & Scene Variety** (`m89/motionGraphics.ts`) | Portrait captions sit at `y = 0.80*h` (overlapping TikTok bottom metadata overlay); right edge lacks TikTok action-column safe margin; Bitcoin centerpiece prints a hardcoded dummy hash string (`0000a9f3e7c1...`) instead of the real M8.2 SHA-256 digest; A* Pathfinding uses a generic bar chart instead of an A* grid; all scenes share identical centerpiece visuals. | Weak mobile TikTok framing, visual repetition across scenes, and missed opportunity to show real computed SHA-256 / NN / A* data on screen. |
| 5 | **M28 Distribution Packaging & Format Readiness** (`distribution/platformMetadataEngine.ts`, `platformCapabilityRegistry.ts`) | M8.11 never invokes M28 to generate a TikTok distribution metadata package (title, description, hashtags, 9:16 readiness check, `AUTH_REQUIRED` / `publishingDisabled: true` status). | M28 cannot consume M8.11 outputs automatically (packaging-only; zero auto-publish). |
| 6 | **M29 BI Telemetry & M30 Autopilot Feedback** (`businessIntelligence/businessIntelligenceDataLayer.ts`, `autopilot/`) | M29 `BusinessIntelligenceDataLayer` only reads legacy SQLite `video_jobs`; M8.11 completed runs and quality/timing metrics are invisible to M29 BI and M30 Autopilot feedback loops. | Fragmented operational visibility between legacy `free-produce` and active M8.11 autonomous runs. |

---

## 4. Duplicate / Dead Code Audit

- **No duplicate engines should be created.** Existing M13, M14, M15, M20, M28, M29, M30 modules are clean, well-tested, and directly importable from TypeScript.
- **Pre-existing test/code drift observed (recorded honestly):**
  - `server/src/creatorStudio/creatorStudio.test.ts:276` still expects `/create/page.tsx` to reference `free-produce` (now at `/studio/page.tsx` since M8.11).
  - `dashboard/src/lib/startupBatSmoke.test.ts:25` expects legacy phrasing `/Freeing FE port/` in `MO-DASHBOARD.bat`.
  - `server/src/autopilot/autopilot.test.ts:110` failed at line 136 during baseline verification.
  - `video/client` is an empty legacy directory (Vite app removed in commit `47414cb`).
  - `m89/motionGraphics.ts` contains a hardcoded decorative hash `0000a9f3e7c1...` for cryptography scenes even though `experience.controllerSessions` already contains the real computed SHA-256 digest from M8.2!
