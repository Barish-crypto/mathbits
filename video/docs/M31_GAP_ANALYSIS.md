# M31 — Gap Analysis & Prioritized Gap-Only Execution Plan (Phases 4 & 5)

**Date:** 2026-12-10  
**Principle:** REUSE FIRST. Do NOT duplicate M1–M30 engines, Skills, orchestrators, or dashboards. Implement ONLY verified, necessary gap changes on the real production path, preserving strict 1-button `CREATE` UI, local-first `$0` policy, Vietnamese default localization, `music_only` audio policy, `MathBits` brand, and multi-tenant security.

---

## 1. Gap Classification Matrix (Phase 4)

| # | Missing / Disconnected Capability | Existing Reusable Code | Actual Gap | Required Change | Classification | Priority |
|---|---|---|---|---|---|---|
| **G1** | **Retention scripting, hook evaluation & story/CTA structure on M8.11** | `server/src/content/hookEngine.ts`, `retentionEngine.ts`, `storyArchitect.ts`, `contentScore.ts` (M15) | M8.11 runs M8.7 scene scripts directly without evaluating hook strength, anti-clickbait risk, retention pacing, visual change cues, or closing educational CTA. | Integrate M15 `generateHooks`, `selectBestHook`, `analyzeRetention`, and `scoreContent` into M8.11 `PLANNING`/`COMPOSING` via a small helper module (`m811/tiktokIntegration.ts`), storing structured non-fabricated content intelligence + hook/CTA metadata on the job and provenance artifact. | **INTEGRATE** | **P0** |
| **G2** | **TikTok 9:16 Safe Zones, real model telemetry on screen, scene variety & CTA overlay** | `server/src/m89/motionGraphics.ts`, `videoLocalization.ts`, `m82` real outputs in `experience.controllerSessions` | (a) Portrait captions sit at `y=0.80*h` inside TikTok's bottom UI zone and extend into right-side button zone; (b) Bitcoin centerpiece displays a hardcoded fake hash string instead of real M8.2 SHA-256 digest; (c) A* Pathfinding renders a generic bar chart instead of an A* grid; (d) all scenes look identical without hook/CTA framing or per-scene visual progression. | Upgrade `m89/motionGraphics.ts` + `videoLocalization.ts`: enforce TikTok safe zones (`bottom >= 20%`, right action margin on portrait), render real computed M8.2 model outputs (actual SHA-256 digest & nonce for Bitcoin, actual `z1/a1/yHat/MSE` for Neural Net, real A* grid visualization with Start/Goal/Obstacles/Open/Closed/Path for A*), add Hook banner on Scene 0, scene-phase focus variation, and educational CTA footer on the final scene. | **UPGRADE** | **P0** |
| **G3** | **Audio loudness normalization (`-14 LUFS`), fades & M14 Audio Quality Gates on M8.9/M8.11 MP4** | `server/src/audio/musicLibrary.ts`, `audioMixEngine.ts`, `audioScore.ts` (`runAudioGates`, `detectSilenceRatio`, `detectClipping`) | `m89/videoExporter.ts` muxes raw music tracks without `-14 LUFS` loudnorm or smooth fade-in/out, and M8.11 never executes M14 audio gates on the exported MP4. | Upgrade `m89/videoExporter.ts` audio mux filter to apply `loudnorm=I=-14:TP=-1.5:LRA=11`, smooth `afade=t=in` and `afade=t=out`, and 30fps default in M8.11; integrate M14 `detectSilenceRatio` + `detectClipping` + `runAudioGates` in MP4 validation. | **INTEGRATE + UPGRADE** | **P0** |
| **G4** | **M15.3 Deep MP4 Inspection, Subtitle Sync Audit & TikTok Export Readiness Gate** | `server/src/analysis/mp4DeepInspect.ts`, `analysis/subtitleCalibrated.ts`, `m89/videoExporter.ts::validateExportedMp4` | M8.11 only verifies 1 decoded frame and basic FFprobe dimensions; it does not run multi-timestamp MP4 inspection, black/freeze/A-V sync verification, calibrated subtitle-vs-media audit, or a TikTok format/safe-zone readiness check. | Integrate M15.3 `inspectMp4Deep` (or lightweight multi-frame + A/V + silence/clipping verification) and subtitle-vs-duration sync audit into M8.11 post-render validation, attaching a measured `tiktokExportValidation` checklist to the job & `quality_and_provenance.json`. | **INTEGRATE** | **P1** |
| **G5** | **M28 Distribution Packaging Handoff (Zero Auto-Publish)** | `server/src/distribution/platformMetadataEngine.ts`, `platformCapabilityRegistry.ts`, `distributionCore.ts` | M8.11 never invokes M28 to produce TikTok-ready metadata (title, description, ≤5 hashtags) or record honest M28 platform connection status (`AUTH_REQUIRED` / `publishingDisabled: true`). | Integrate read-only M28 `platformMetadataEngine.buildForPlatform("tiktok", ...)` and `platformCapabilityRegistry.get("tiktok")` into M8.11 `EXPORTING`/`SAVING` stage. Strictly NO auto-publish; always records `publishingDisabled: true`, `publishedLive: false`, and honest `connection` label. | **INTEGRATE** | **P1** |
| **G6** | **M29 BI Telemetry Bridge & M30 Autopilot Feedback Link** | `server/src/businessIntelligence/businessIntelligenceDataLayer.ts`, `businessIntelligenceCore.ts`, `autopilot/m28DistributionGovernance.ts`, `autopilot/m29FeedbackBridge.ts`, `autopilot/autopilotCore.ts` | M29 BI only inspects SQLite `video_jobs` and ignores M8.11 completed jobs; M8.11 does not record M29/M30 status or surface its production efficiency telemetry to M29/M30. | Add a clean, additive read-only method `m811AutonomousStats()` on `BusinessIntelligenceDataLayer` (labeled `MEASURED` from `m811_jobs.json`) while keeping TikTok platform analytics strictly `NOT_CONNECTED` (`null` counters). Record honest `m28Distribution`, `m29BusinessIntelligence`, and `m30Autopilot` status snapshots in M8.11 job provenance. | **INTEGRATE** | **P1** |
| **G7** | **Live TikTok OAuth, Real Video Upload & Real TikTok Analytics Ingestion** | `server/src/publishing/oauth/`, `distribution/publishingAdapterFramework.ts`, `businessIntelligence/videoPerformanceAnalyzer.ts` | Requires real approved TikTok Developer App credentials, user OAuth consent, and published TikTok post IDs. | **Do NOT fabricate or build mock bypasses.** Keep honest `AUTH_REQUIRED` / `NOT_CONNECTED` reporting across M28/M29/M8.11. | **DEFER (BLOCKED)** | **DEFER** |
| **G8** | **Unchanged Reused Core Systems** | M8.1–M8.6 engines, M8.7 composer, M8.8 15-validator engine, M8.10 17-Skill router & versioning, M8.11 1-button `CREATE` UI, M12 AuthN/AuthZ, M14 Pixabay local music library, M30.1–M30.4 labs, all 17 Skills | Already implemented and verified working. | Reuse unmodified; preserve all invariants and backward compatibility. | **REUSE** | **N/A** |

---

## 2. Prioritized Implementation Plan (Phase 5 — Approved Before Coding)

Execution order for Phase 6 (strictly gap-only, small additive changes, zero duplication):

1. **Step 1 (P0 — G2 & G3): Upgrade `m89/motionGraphics.ts`, `m89/videoLocalization.ts`, and `m89/videoExporter.ts`**
   - Enforce TikTok 9:16 safe zones (raise portrait caption band into mobile safe zone above bottom 20%; keep right margin clear of TikTok engagement buttons).
   - Bind real M8.2 computational outputs from `experience.controllerSessions` into `motionGraphics.ts`:
     - **Bitcoin Proof of Work:** show real computed `doubleSha256` digest, `nonce`, `leadingZeros`, and step-specific visual highlight (block payload -> nonce perturbation -> SHA-256 avalanche -> target check -> O(1) verification).
     - **Neural Network Forward Propagation:** show real `z1/a1/yHat/mseLoss` telemetry with per-scene active layer highlight (input -> hidden sum/activation -> output & MSE -> gradient update).
     - **A* Pathfinding:** render a dedicated 2D A* navigation grid centerpiece (`Start`, `Goal`, `Obstacles`, `Open Set`, `Closed Set`, `Shortest Path` cells) driven by real `sim_astar_pathfinding` state, varying focus across scenes (heuristic f=g+h -> frontier expansion -> obstacle detour).
   - Add subtle Hook opener badge on Scene 0 and educational CTA takeaway prompt on the final scene (localized in Vietnamese by default, English when `locale === "en"`).
   - Upgrade `m89/videoExporter.ts` audio muxing to apply M14-aligned `-14 LUFS` `loudnorm` + smooth `afade` in/out, and support `fps: 30` cleanly without breaking any existing M8.9 tests.

2. **Step 2 (P0 & P1 — G1, G3, G4, G5, G6): Create `server/src/m811/tiktokIntegration.ts` & wire cleanly into `m811/autonomousCreator.ts` and `businessIntelligence/businessIntelligenceDataLayer.ts`**
   - **G1 (M15 Content Intelligence):** Reuse `generateHooks`, `selectBestHook`, `analyzeRetention`, `scoreContent` on the composed experience script/scenes to produce an honest, non-fabricated `M811TikTokContentReport` (selected hook, misleading risk, retention issues, visual change cues, story beats, CTA check, explainable content score).
   - **G3 & G4 (M14 Audio Gates + M15.3 Deep MP4 & Subtitle Sync Audit + TikTok Export Validator):** Reuse `detectSilenceRatio`, `detectClipping`, `runAudioGates` (M14) and `inspectMp4Deep` (M15.3) + SRT timestamp-vs-media verification on the rendered MP4 to produce measured `mediaVerification` & `tiktokExportReadiness` evidence.
   - **G5 (M28 Distribution Packaging):** Reuse `platformMetadataEngine.buildForPlatform("tiktok", ...)` and `platformCapabilityRegistry.get("tiktok")` to attach TikTok packaging metadata with `publishingDisabled: true`, `publishedLive: false`, `connection: "AUTH_REQUIRED"`.
   - **G6 (M29 BI & M30 Autopilot Integration):**
     - Add read-only `m811AutonomousStats()` to `BusinessIntelligenceDataLayer` (reading `m811_jobs.json` with `MEASURED` provenance, while keeping TikTok performance `NOT_CONNECTED` with `null` counters).
     - Attach honest `m28Distribution`, `m29BusinessIntelligence`, and `m30Autopilot` status records to `M811AutonomousJob` and `quality_and_provenance.json` (consulting M30 `assertDistributionGovernance()` and `autopilotCore.policy()` without duplicating autopilot execution).
   - Update `m811/autonomousCreator.ts` video export options to `fps: 30` (preserving `720x1280` 9:16 portrait so existing M8.11 tests remain 100% green and render time stays fast).

3. **Step 3 (Tests — AGENTS.md):**
   - Add/update focused unit & integration tests in `m89/m89.test.ts`, `m811/m811.test.ts`, and `businessIntelligence/businessIntelligence.test.ts` verifying safe zones, real model data rendering, A* grid centerpiece, loudnorm/audio gates, M15 content integration, M15.3 deep MP4 verification, M28 packaging (no live publish), M29 M8.11 telemetry (`NOT_CONNECTED` for TikTok), and strict 1-button `CREATE` UI preservation.

4. **Step 4 (Phase 7 — Regression & Real 3-Topic E2E MP4 Validation):**
   - Run full regression suite (`video/server` tests for `m811`, `m89`, `m88`, `m87`, `m810`, `audio`, `content`, `analysis`, `distribution`, `businessIntelligence`, `autopilot`, `visual`, and `video/dashboard` `npm test` + `npx tsc --noEmit`).
   - Run real E2E production through `M811AutonomousCreatorService` for ALL THREE required topics:
     1. **Bitcoin Proof of Work**
     2. **Neural Network Forward Propagation**
     3. **A* Pathfinding**
   - Independently validate every MP4 via FFprobe, multi-timestamp frame extraction, SHA-256 hashing, M8.8 quality evidence, M13–M15 evidence, and M28–M30 status.
   - Write `docs/M31_REUSE_INTEGRATION_REPORT.md` and `docs/M31_END_TO_END_VALIDATION.md`.
   - Create clean local Git commit(s) with only relevant files (never `trade/`, never push).
