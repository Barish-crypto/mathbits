# 04 — Architecture and Shared Contracts

## Existing M1–M8.11 Architecture Preserved
- **No M9 created.** All improvements were integrated directly into M1–M8.11 and `C:/Project/.cursor/universal-education-ai/`.
- **Single-source composer wiring:** `M88InteractiveExperienceQualityEngine` (`m88/qualityEngine.ts`) now defaults to `getSharedM87Composer()` instead of creating a split-brain `new M87ExperienceComposerEngine()`, preserving M8.7 <-> M8.8 <-> M8.9 experience lookup continuity while keeping `opts?.composer` override for isolated unit tests.
- **M8.11 Optional Topic Contract:** `M811TriggerOptions` (`m811/types.ts`), `POST /api/v1/autonomous-creator/create` (`m69/routes/experienceCreatorRoutes.ts`), `M811AutonomousCreatorService` (`m811/autonomousCreator.ts`), and `selectAutonomousTopic` (`m811/topicAndResearch.ts`) now accept optional `topic?: string` while preserving 100% zero-config autonomous mode when omitted/blank.
- **M8.10 Routing Contract:** `buildTraceableRoutingPlan` (`m810/skillRouter.ts`) routes `"astronomy"` to `physics-simulator` + `M8.5 Science Lab` and enforces monotonic `parallelGroup` ordering (`route_video_workflow` in group 9 after `route_video_render` in group 8).

## Shared Contracts Verified Across Workstreams
- `CanonicalTopic` / `M810SemanticTruth` (`m810/types.ts`, `m810/skillRouter.ts`)
- `ResearchEvidence` / `M811ResearchPackage` (`m811/types.ts`, `m811/topicAndResearch.ts`)
- `M87Experience` / `M87Scene` / `NarrationSegment` / `SubtitleCue` (`m87/types.ts`, `m87/composerEngine.ts`)
- `M88QualityReport` / `M88DefectRecord` / `M88RepairPlan` (`m88/types.ts`, `m88/validators.ts`, `m88/repairLoop.ts`)
- `DomainSceneFrame` (`domains/types.ts`, `domains/render/domainLavfi.ts`, `domains/render/domainClip.ts`)
- `M811JobRecord` / `M811ArtifactRecord` (`m811/types.ts`, `m811/autonomousCreator.ts`)
