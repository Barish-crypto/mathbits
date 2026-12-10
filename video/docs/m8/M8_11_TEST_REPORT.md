# M8.11 — Test & Verification Report

## 1. Automated Test Results

- **Backend Suite (`m811`, `m810`, `m89`, `m88`, `m87`, `m86`, `m85`, `m84`, `m83`, `m82`, `m81`, `m69`, `m79`, `m710`, `m711`, `domains`, `subtitleTiming`):**
  - **137 passed / 0 failed** across 46 suites (`7,447 ms`).
- **Dashboard TypeScript (`npx tsc --noEmit`):**
  - **PASS (0 errors).**
- **Dashboard UI & Smoke Tests (`m811OneButtonUi.test.ts`, `dashboardSmoke.test.ts`, `navGroups.test.ts`):**
  - **77 passed / 0 failed** across 3 suites (`452 ms`).

## 2. Live Browser Website Acceptance Verification (`http://127.0.0.1:3002/` & `/create`)

- Inspected real rendered DOM in Cursor IDE Browser on both `/` and `/create`:
  - `buttonCount: 1`, `buttonLabels: ["CREATE"]`, `inputCount: 0`, `textareaCount: 0`, `selectCount: 0`, `formCount: 0`.
- Clicked `CREATE` once on `/`:
  - Completed `Bitcoin Proof of Work` (`m811_job_1796879152491_adc68b`) in `4.19s`, M8.8 `APPROVED (97.3)`, live `<video>` streaming validated `720×1280` `30.02s` `h264/aac` MP4 (`546.7 KB`), 5 SHA-256 verified artifacts saved.
- Clicked `CREATE` once on `/create`:
  - Autonomously deduplicated Bitcoin (2 duplicate/near-duplicate filtered) and completed `A* Pathfinding` (`algorithms`) in `2.06s`, M8.8 `APPROVED (97.3, Evidence 92.1%)`, live `<video>` streaming validated `720×1280` `18.02s` `h264/aac` MP4 (`330.4 KB`), 2 rows in history.

## 3. Five Real End-to-End Autonomous Demonstrations (`scripts/m811-run-demos.mts`)

| Run | Topic (Auto-Selected) | Domain | State | M8.8 Score | Validated MP4 (9:16) | Decoded | Duration |
|---:|---|---|---|---:|---|---|---:|
| 1 | Bitcoin Proof of Work | `cryptography` | `COMPLETED` | `97.3` | `720×1280` · `559,774 B` · `30.02s` | `true` | `4,101 ms` |
| 2 | A\* Pathfinding | `algorithms` | `COMPLETED` | `97.3` | `720×1280` · `338,283 B` · `18.02s` | `true` | `1,950 ms` |
| 3 | Neural Network Forward Propagation | `ai` | `COMPLETED` | `97.3` | `720×1280` · `447,496 B` · `24.02s` | `true` | `2,503 ms` |
| 4 | Projectile Motion | `physics` | `COMPLETED` | `98.3` | `720×1280` · `342,321 B` · `18.02s` | `true` | `1,997 ms` |
| 5 | DNA Replication | `biology` | `COMPLETED` | `98.3` | `720×1280` · `345,837 B` · `18.02s` | `true` | `2,026 ms` |

## 4. Controlled Defect Verification

- `bitcoin_neural_poison` (`Thuật toán Bitcoin`) → **`FAILED` (`QUALITY_GATE_BLOCKED`)**, `0` repairs, `0` artifacts released.
- `subtitle_overflow` (`DNA Replication`) → **`COMPLETED` (`APPROVED`)**, `2` safe repairs applied & revalidated.
- `invalid_si_unit` (`Projectile Motion`) → **`COMPLETED` (`APPROVED`)**, `1` safe repair applied & revalidated.

## 5. Known Limitations

- Local Node orchestrator marks the 17 on-disk `SKILL.md` specs `LOCAL_NODE_SPEC_ONLY` (honest boundary; never fabricates host-native Cursor subagent receipts).
- Local research uses verified offline fact banks and executable models (`fabricatedCitations: false`, `trendingClaimed: false`) without paid web APIs.
- Acoustic LUFS metering on unmaterialized TTS waveforms remains `NOT_TESTED` in M8.8 (`Evidence 92.1%–94.6%`).
