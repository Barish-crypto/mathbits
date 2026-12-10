# M8.7 — Automated Test, End-to-End Demonstration & Validation Report

**Date:** 2026-12-10  
**Verdict:** **126 / 126 PASS (0 fail, 0 skipped)** · Dashboard `tsc --noEmit`: **0 errors**

---

## 1. Automated Test Results

Command executed in `C:\Project\video\server`:

```powershell
npx tsx --test src/m87/m87.test.ts src/m86/m86.test.ts src/m85/m85.test.ts src/m84/m84.test.ts src/m83/m83.test.ts src/m82/m82.test.ts src/m81/m81.test.ts src/m69/m69.test.ts src/m79/m79.test.ts src/m710/m710.test.ts src/m711/m711.test.ts src/domains/domains.test.ts src/pipeline/subtitleTiming.test.ts
```

- **Total tests:** `126` (39 suites)
- **Passed:** `126`
- **Failed:** `0`
- **Skipped / Cancelled:** `0`
- **Total Duration:** `6509.0 ms`

### M8.7 Suite Breakdown (`src/m87/m87.test.ts` — 7 / 7 PASS)

1. **Semantic Composition — Bitcoin Isolation:** Produces 5-scene `algorithm_explanation` experience bound exclusively to `sim_bitcoin_pow` with zero neural-network/backpropagation leakage and explicit `PLAYBACK_COMPLETION_DOES_NOT_EQUAL_LEARNER_MASTERY` honesty notice.
2. **Semantic Composition — Neural Network & DNA Replication:** Neural Network binds to `sim_neural_network_ff` (`ai`); DNA Replication binds to `bio_dna_replication` (`biology_lesson`); all 8 reusable templates verified.
3. **Scene Composition, Traceability & Edit Re-Validation:** Unique `sceneId`s, 100% concept coverage, full traceability chain, scene reordering & narration editing preserving stable `sceneId`s + re-running validation, and validator blocking injected duplicate IDs & semantic contamination.
4. **Unified Timeline Engine & User-Controlled Policy:** Verified `play`, `pause`, `resume`, `set_speed`, `goto_scene`, `next_scene`, `stop`, and confirmed `user_controlled` scenes halt cleanly at `WAITING_FOR_USER` instead of auto-advancing.
5. **Audio Fallback, Subtitle Sync & Failure Isolation:** Verified simulated audio failure & model failure isolation (no crash, structured `failures[]`, zero fabricated audio paths), track mute/volume controls, `0` overlapping cues, `0` overflowing cues, `0` missing final narration segments.
6. **Real Interactivity (Bitcoin, Neural Net, A\*, Physics):** Verified live model recomputation for SHA-256 nonce (`doubleSha256`), NN weights (`yHat`), A\* obstacles (`closedSetCount`), and Physics gravity (`range`).
7. **One-Click Create & Live M6.9 API v1 (`/api/v1/composer/*`):** Verified `GET /templates`, `POST /create` (`201`), `POST /timeline`, `POST /interact`, `DELETE /experiences/{id}`, and zero phantom routes in M6.9 OpenAPI sync.

Dashboard Typecheck (`C:\Project\video\dashboard`): `npx tsc --noEmit` → **Exit code 0 (0 errors)**.

---

## 2. Four Real End-to-End Demonstrations (`scripts/m87-run-demos.mts`)

Artifact: `video/server/data/m87_demos/m87_demos_manifest.json`  
Timeline Diagram: `video/server/data/m87_demos/m87_experience_timeline.svg`

| # | Experience | Scenes | Real Model | Compose / Interact Latency | Live Output Delta | Subtitles (Cues / Overlap / Overflow) | User Gate | Failures |
|---|------------|--------|------------|----------------------------|-------------------|---------------------------------------|-----------|----------|
| 1 | **Bitcoin Proof of Work** | 5 | `sim_bitcoin_pow` | `1211.32 ms` (incl. 1st audio probe) / `2.40 ms` | `doubleSha256`: `823f303a…` → `9050465b…` | `21 / 0 / 0` | Verified | `0` |
| 2 | **Neural Network Forward Propagation** | 4 | `sim_neural_network_ff` | `8.25 ms` / `1.23 ms` | `yHat`: `0.581759` → `0.849412` | `18 / 0 / 0` | Verified | `0` |
| 3 | **A\* Pathfinding** | 3 | `sim_astar_pathfinding` | `22.06 ms` / `1.65 ms` | `closedSetCount`: `8` → `1` (wall reroute) | `12 / 0 / 0` | Verified | `0` |
| 4 | **Physics Projectile Motion** | 3 | `phys_projectile_motion` | `7.51 ms` / `2.77 ms` | `range`: `63.7105 m` → `168.46249 m` (Mars `g=3.71`) | `14 / 0 / 0` | Verified | `0` |

- **Total Subtitle Validation:** `65` cues across 15 scenes, `0` overlaps, `0` overflows, `0` missing final narration cues.
- **Audio Capability Validation:** M7.8 `Scene Narration` track status = `"ready"` with `0` probe failures; optional ambient/SFX tracks honestly reported `"unavailable"`.
- **Total 4-Demo End-to-End Runtime:** `1261.4 ms` (`7.5–22.1 ms` warm compose time; `1.23–2.77 ms` live interaction latency).
