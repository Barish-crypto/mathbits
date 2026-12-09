# M4.3 Architecture Report — Universal Topic-to-Video Orchestrator

Date: 2026-12-09
Status: IMPLEMENTED (local deterministic execution; human voice/pedagogical review remains NOT_VERIFIED)

## 1. Architectural Principle
M4.3 introduces ONE unified, dependency-aware 16-stage Topic-to-Video Orchestrator (`C:/Project/video/server/src/m43/`) that coordinates existing validated subsystems without duplicating registries, databases, or rendering engines:

```
TOPIC
  → topic_understanding
  → domain_detection             (reuses M4.2 src/domains/registry.ts — single registry)
  → research_plan
  → source_collection            (real M3 KnowledgeService via dynamic file URL bridge)
  → knowledge_validation         (claim status + contradictions + assumption checks)
  → video_concept
  → educational_script           (excludes unsupported/contradicted claims)
  → storyboard
  ├─[parallel_safe branch A]─ domain_visualization → animation_simulation (M4.2 lavfi → intermediate MP4)
  └─[parallel_safe branch B]─ narration_audio (Edge-TTS/SAPI + rotated music) → subtitle_generation (M4.1.1 SRT/ASS)
  → timeline_synchronization     (single authoritative M43AuthoritativeTimeline + Traceability Manifest)
  → video_rendering              (1080×1920@30fps H.264 + AAC 48kHz + bottom ASS + @xnct.official watermark)
  → automated_qc                 (M4.1.1 gates + FFprobe + blackdetect/freezedetect/silencedetect/volumedetect + human NOT_VERIFIED)
  → final_video_package          (SHA256-indexed final manifest)
```

## 2. Preserved Milestones & Non-Duplication
- **M1–M2.2**: All 15 canonical skills, router, task decomposer, bridge, and host protocol remain untouched in `C:/Project/.cursor/universal-education-ai/`.
- **M3**: Real `KnowledgeService` is invoked directly via `src/m43/knowledgeBridge.ts` and persists a real `knowledge-store.json` per job.
- **M4.1.1**: Reuses `encodeProfileFor`, `srtToAssBottom`, `checkResolution`, `checkDurationBand`, and `checkAvSyncSkew` without weakening any threshold.
- **M4.2**: Reuses `detectDomain`, `listDomainPlugins`, `domainCapabilityMatrix`, and `domainFrameToLavfi` directly (no second registry).
- **Storage**: Extends the single existing SQLite database (`data/reel_factory.db`) with additive tables `m43_production_jobs`, `m43_stage_runs`, and `m43_artifacts` (no second database).

## 3. Checkpoint, Versioning & Integrity Design
- Every stage persists start/end timestamps, duration, attempts, input/output summaries, validation status, and registered artifact IDs.
- Every artifact stores real disk `sha256`, `size_bytes`, monotonic `version`, `produced_by_stage`, and `dependencies`. Writing a new artifact for the same logical ID increments `version` and writes a new `.v{N}.json` file (no silent overwriting).
- Resume validates SHA256 on disk for all artifacts of completed stages; valid stages are skipped without regenerating, while missing/tampered or failed stages re-execute cleanly.
