# Supreme AI Orchestrator — reference (Master Workflow v2.0 / M2)

## M1 + M2 integration package

Machine-readable registry, router, execution planner, contracts, and M2 orchestrator live in:

`C:/Project/.cursor/universal-education-ai/`

- Registry: `data/skills.registry.json`
- M2 entry: `src/orchestrator/orchestrator.ts` → `runOrchestrator`
- Adapters: `src/adapters/{host,sequential,cursor-task}-adapter.ts`
- Tests: `npm test` in that package (M1 + M2)
- Reports: `reports/M2_AUDIT_REPORT.md`, `reports/M2_IMPLEMENTATION_REPORT.md`
- Do not duplicate skill markdown; load this registry when coordinating.
- Do not claim parallel Cursor Task runs from Node unless `hostDispatch` was injected and `real_host_dispatches > 0`.

## Skill id ↔ folder

| # | Folder under `.cursor/skills/` |
|---|------------------------------|
| 01 | `algorithm-video-creator` |
| 02 | `algorithm-researcher` |
| 03 | `algorithm-animator` |
| 04 | `mathematics-visualizer` |
| 05 | `physics-simulator` |
| 06 | `ai-visualization-engineer` |
| 07 | `3d-motion-designer` |
| 08 | `educational-scriptwriter` |
| 09 | `storyboard-architect` |
| 10 | `video-rendering-engineer` |
| 11 | `audio-narration-engineer` |
| 12 | `scientific-accuracy-fact-checker` |
| 13 | `interactive-learning-experience-designer` |
| 14 | `educational-platform-architect` |
| 15 | `supreme-ai-orchestrator` |

Before executing a specialist task: read that skill’s `SKILL.md` (and `reference.md` if needed).

## Phase map (diagram ↔ procedure)

| Master diagram | Phases | Specialists |
|----------------|--------|-------------|
| USER INPUT | 0 | 15 |
| ORCHESTRATOR | 0 plan / assign | 15 |
| Phase A Research | 1 | 02 + 04/05/06 |
| Phase B Verification | 2 | 12 |
| Phase C Creation | 3–4 | 08, 09, 03, 07 (+01) |
| Phase D Production | 5–6 | 11, 10 (+01, `review-video`) |
| Phase E Interactive Education | 7–8 | 13, 14 |
| FINAL GATE & DELIVERY | 9–10 | 15 (+12 delta, `review-video`) |

## Dependency graph (default)

```mermaid
flowchart TD
  P0[Phase0 Requirements] --> P1[Phase1 Research]
  P1 --> G1[Gate1]
  G1 --> P2[Phase2 Fact-check]
  P2 --> G2[Gate2]
  G2 --> P3[Phase3 Script/Storyboard]
  G2 --> P4[Phase4 Visual/Sim]
  G2 --> P7[Phase7 Interactive]
  P3 --> G3[Gate3]
  P4 --> G4[Gate4]
  G3 --> P5[Phase5 Audio]
  G4 --> P5
  P5 --> P6[Phase6 Render]
  G4 --> P6
  P6 --> G5[Gate5 Sync]
  G5 --> G6[Gate6 Media]
  P7 --> G7[Gate7 LX]
  G6 --> P8[Phase8 Platform opt]
  G7 --> P8
  P8 --> G8[Gate8 Delivery]
  G6 --> G8
  G2 --> G8
```

## Task record schema

```yaml
task_id: T-02
title: "Research black hole teaching model"
assigned_skill: "02-algorithm-researcher"  # or skill folder name
input_artifacts: ["req/R1.md"]
expected_output: "research/black-hole-pack.md"
dependencies: ["T-01"]
status: PENDING  # PENDING|READY|RUNNING|COMPLETED|PARTIAL|FAILED|BLOCKED|NEEDS_REVIEW
validation_criteria:
  - "Definitions + formulas + assumptions + references present"
  - "Unresolved questions listed"
  - "No fabricated DOIs"
error_report: null
```

## Gate → fail action

| Gate | Fail → |
|------|--------|
| 1 | Expand research / domain specialist; BLOCK dependents |
| 2 | Return to 02/05/… ; no script approval |
| 3 | Rework 08/09 |
| 4 | Rework 03–07; re-run 12 on visuals |
| 5 | Rework 11 timings / 10 mux |
| 6 | Re-encode; `review-video` inspect; never claim done |
| 7 | Fix 13 controls/quizzes |
| 8 | Fill missing files/reports |

Critical scientific errors (skill 12 S0) **block approval**.

## Reasonable defaults (when user omits)

| Field | Default |
|-------|---------|
| Language | VI if user writes VI; else EN |
| Short video | 60s if asked “60 giây”; else MathBits M8.11 curated ~18s (3×6s) |
| Aspect | 9:16 1080×1920 **60 FPS** for shorts |
| Audio | `voice_and_music` when viral path enabled; else `music_only` |
| Tools | FFmpeg local, seeded/lavfi music, Edge/SAPI TTS free path |
| 3D | procedural_3d / schematic; label limits |
| Platform redesign | skip unless asked |
| Singularity | **`singularity_real`** aggressive closed-loop (soft brakes off when user says không phanh); HARD rails + kill switch; never Skynet |
| Revenue | **1+3**: funnel digital product + SaaS credits (`m811/revenueMode.ts`); Stripe live charges off until wired |

## Singularity profiles (Skill 15)

Durable state: `C:/Project/video/.evolution/singularity/`  
Engine: `video/server/src/m811/singularityEngine.ts` · CLI: `npx tsx src/m811/singularityCli.ts plan|status`  
Loop: `pwsh C:/Project/video/.evolution/singularity/singularity-loop.ps1` (writes `loop.json` PID; dedupes)

| Profile | Interval | Improvements / wave | Use when |
|---------|----------|---------------------|----------|
| **`singularity_real`** (current default, softBrakes=false) | **60s** | **4** evidence-ranked targets | User asks singularity thật / **không phanh luôn** |
| **Safe Fast** (soft brakes) | 2–3 min | 1 concrete change | User wants cautious ticks |
| **Safe Dense** | 5 min | 2–3 related changes | Dense but soft-braked |
| **Maintenance** | 10 min | hygiene only | Ops ticks; not skill self-rewrite |

### Wave contract (Singularity Real tick)

```text
1. npx tsx src/m811/singularityCli.ts plan  → writes latest_plan.json + plans.jsonl
2. If armed=false → IDLE / loop exits (kill switch)
3. Implement selectedTargets (≤ improvementsPerWave); never touch trade/
4. Never arm M811_XAI_VISION_PAID without separate user ask; never invent revenue $
5. Tests must pass; else do not commit; log FAILURE to waves.jsonl
6. Commit locally; append SUCCESS wave with targets+scores+commit
7. Never push / publish / paid spend; single loop PID (dedupe)
```

### Priority targets (evidence-ranked)

| Target | Owner |
|--------|-------|
| `viral_visual_atoms_engage` | `m89/viralVisualAtoms.py` + Scene-1 `concept_map` hook — generate→slice→animate |
| `agent_suite_reliability` | 9-agent CREATE spine (Manager→…→Growth) recursive harden |
| `revenue_mode_1_plus_3` | funnel + SaaS credits |
| `viral_formats_myth_quiz_number` | curated myth/quiz/number specs |
| `free_local_qa_layout` | layout truncation without paid vision |
| `skill_15_docs_registry` | Skill 15 docs |

Doc: `docs/project-knowledge/VIRAL_VISUAL_ATOMS.md` · kill atoms: `M811_VISUAL_ATOMS=0`

### HARD rails vs soft brakes (2026-12-12)

| Control | Soft brakes OFF (không phanh) | Always (HARD) |
|---------|------------------------------|---------------|
| Interval / wave density | 60s / up to 4 targets | — |
| scoreThreshold | ~15 | — |
| Paid Grok/xAI | — | **OFF** unless user sets `M811_XAI_VISION_PAID=1` |
| trade/ · git push · deploy · TikTok | — | **forbidden** |
| Kill switch | — | `tạm dừng` / pause / stop singularity / stop loop |
| Invent revenue $ | — | **forbidden** |

### Kill switch phrases

`tạm dừng` · `pause` · `stop singularity` · `stop loop` → stop the shell loop PID, set `config.json` `armed=false`, confirm stopped.

### Honesty labels

| Say | Do not say |
|-----|------------|
| aggressive closed-loop / no soft brakes (user override) | Skynet / unbounded OS privilege |
| kill switch still works | human no longer needed |
| N verified improvements/wave | recursive capability explosion without tests |
| paid Grok off / local QA | auto-spend xAI because key exists |

## Black Hole runbook (quick)

1. P0 — R: 60s video, 3D anim, interactive gravity/horizon, audience as stated.  
2. P1 — 02+05 research; Newtonian demo + schematic GR labels.  
3. P2 — 12 verify; block if −η/force law wrong or unlabeled GR claims.  
4. P3 — 08 VI script; 09 storyboard 9:16.  
5. P4 — 05 sim + 07 3D look; 03 only if algorithm board used.  
6. P5 — 11 VI narration if required.  
7. P6 — 10 render; verify MP4; optional 01 free-produce if spine fits.  
8. P7 — 13 mass/distance/horizon explore + quizzes.  
9. P8 — 14 only if packaging into KO/CMS.  
10. P9–10 — gates + delivery manifest.

## Delivery package layout

```text
delivery/<projectId>/
  00_requirements.md
  01_skill_selection.md
  02_execution_plan.md
  03_dependency_graph.md
  04_research/
  05_factcheck/
  06_script_storyboard/
  07_animation_simulation/
  08_audio/
  09_video/
  10_interactive/
  11_platform/          # optional
  12_qa_report.md
  13_execution_summary.md
```

Mark each artifact: COMPLETED | PARTIAL | BLOCKED | UNVERIFIED.

## Execution summary must include

- Requirement coverage table  
- Skills invoked (numbers)  
- Gates passed/failed  
- File paths + job ids  
- Limitations / approximations  
- Free vs paid tools used  
- Residual risks  

## M2 module map

| Capability | Module |
|------------|--------|
| Live Skill Loading | `src/orchestrator/skill-loader.ts` |
| Task Decomposition | `src/orchestrator/task-decomposer.ts` |
| Dependencies / waves | `src/orchestrator/dependency-manager.ts` |
| Dispatch | `src/orchestrator/agent-dispatcher.ts` |
| Artifacts | `src/orchestrator/artifact-manager.ts` |
| Supervisor | `src/orchestrator/supervisor.ts` + `src/validation/quality-gates.ts` |
| Recovery | `src/orchestrator/recovery-manager.ts` |
| Execution state | `src/orchestrator/execution-state.ts` |
| Host boundary | `src/adapters/host-adapter.ts`, `cursor-task-adapter.ts`, `sequential-adapter.ts` |
| Execution Bridge (M2.1) | `src/bridge/execution-bridge.ts` |
| TaskEnvelope | `src/bridge/task-envelope.ts` |
| Receipts / ingestion | `src/bridge/execution-receipt.ts`, `result-ingestion.ts` |

## MathBits notes

- Free spine often single `algorithm_viz` + music_only — still run full master workflow artifacts when user asks for lesson package.  
- Shared sim state between interactive (13) and video (10/01).  
- Do not call 2D zoom/pan true 3D (07 honesty).  
