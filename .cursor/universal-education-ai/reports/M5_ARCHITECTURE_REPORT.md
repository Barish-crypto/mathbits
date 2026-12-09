# M5 — Architecture Report

**Date:** 2026-12-09  
**Milestone:** M5.0 — Autonomous Educational Video Intelligence System  
**Scope:** Video Creation Intelligence System (strictly NOT an LMS)  
**Default Execution Profile:** `FREE / LOCAL-FIRST` (`paidProviderCalls: 0`, `allowPaidProviders: false`)

## 1. Layered System Architecture

M5 extends M1–M4.5 cleanly without rewriting working modules:

```
USER / API (/api/m5/*) / DASHBOARD (/m5)
  ↓
M5AutonomousIntelligenceSystem (video/server/src/m5/autonomousSystem.ts)
  ├─ Phase B: Research Engine         (src/m5/researchEngine.ts)        → M4.2 plugins + local provenance
  ├─ Phase C: Knowledge Gap Detector  (src/m5/knowledgeGapDetector.ts)  → blocking gate + 6 actions
  ├─ Phase D: Explanation Planner     (src/m5/explanationPlanner.ts)    → 11 strategies + epistemic labels
  ├─ Phase E: Production Planner      (src/m5/productionPlanner.ts)     → decision trace + FREE budget
  ├─ Phase F: Multi-Agent Runtime     (src/m5/multiAgentOrchestrator.ts)→ 10 roles, independent review
  ├─ Phase J: 16-Stage Workflow       (src/m5/autonomousSystem.ts)      → checkpoints, resume, cancel
  │     └─ Delegates rendering & refinement to M4.5 AI Director (src/m45/) → M4.3 → M4.4 → M4.2
  ├─ Phase K: Independent QA          (src/m5/independentQa.ts)         → 6 dimensions, disk SHA256 check
  ├─ Phase G: Production Intelligence (src/m5/productionIntelligence.ts)→ scans outputs/m45 & outputs/m5
  ├─ Phase H: Strategy Optimizer      (src/m5/strategyOptimizer.ts)     → prod vs exp lanes, n>=3, rollback
  ├─ Phase I: Experiment Memory       (src/m5/experimentMemory.ts)      → append-only versioned JSON
  └─ Phase L: Safety & Audit Chain    (src/m5/safetyGovernance.ts)      → allowlist + SHA256 audit_log.jsonl
```

## 2. M4.2 & M4.4 Prerequisites Added for M5 Live Coverage
- `video/server/src/domains/plugins/biology.ts`: added `photosynthesis` (`PARTIAL`, stoichiometry `6 CO2 + 6 H2O + light -> C6H12O6 + 6 O2`, chloroplast Thylakoid + Calvin cycle, scientific disclaimer).
- `video/server/src/domains/plugins/physics.ts`: refined `detectConcept` so biological/chemical energy topics (`photosynthesis`, `chloroplast`, `chemical energy`) route to `biology/photosynthesis` rather than colliding with generic `"energy"`.
- `video/server/src/m44/scientificMotionM5.ts` + `scientificMotion.ts`: added 3D Z-buffer scenes `buildEnergyConservationScene` (`physics/energy_conservation`) and `buildPhotosynthesisScene` (`biology/photosynthesis`), both verified by `verifyScientificMotionSync`.
- `video/server/src/m45/visualPlanner.ts`: mapped `energy_conservation -> 3d_spatial_simulation` and `photosynthesis -> 3d_molecular_process`.

## 3. Data & Artifact Storage Layout
- `video/server/outputs/m5/<jobId>/m5_run.json` — checkpointed 16-stage state.
- `video/server/outputs/m5/<jobId>/artifacts/01_*.json … 16_*.json` — SHA256-indexed stage artifacts.
- `video/server/outputs/m5/m45_runs/m43_jobs/<m43Id>/final.mp4` — rendered final MP4 media + narration + subtitles + QC.
- `video/server/outputs/m5/memory/experiments.json` — append-only versioned experiment memory.
- `video/server/outputs/m5/audit_log.jsonl` — SHA256 hash-chained immutable safety/execution audit log.
