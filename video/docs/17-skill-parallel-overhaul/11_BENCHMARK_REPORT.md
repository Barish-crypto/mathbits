# 11 — Benchmark and Failure-Injection Report

- **Automated Test Suite:** `C:/Project/video/server/src/m811/masterCampaignBenchmark.test.ts` (**14 / 14 PASSED**, 0 failures, deterministic zero-network).

## 15-Topic Multi-Domain Benchmark (All 15 PASS across 7+ Distinct Domains)
| # | Topic | Domain | Subdomain | Status |
|---|-------|--------|-----------|--------|
| 1 | Bitcoin Proof of Work | `cryptography` | `proof_of_work_hashing` | VERIFIED |
| 2 | Neural networks | `ai` | `feedforward_neural_networks` | VERIFIED |
| 3 | Backpropagation | `ai` | `feedforward_neural_networks` | VERIFIED |
| 4 | Fourier Transform | `mathematics` | `harmonic_and_spectral_analysis` | VERIFIED |
| 5 | Quantum entanglement | `physics` | `quantum_information_and_entanglement` | VERIFIED |
| 6 | Photosynthesis | `biology` | `plant_biochemistry` | VERIFIED |
| 7 | DNA replication | `biology` | `molecular_genetics` | VERIFIED |
| 8 | Molecular orbitals | `chemistry` | `molecular_orbitals_and_chemical_bonding` | VERIFIED |
| 9 | Relativity | `physics` | `general_relativity_and_spacetime` | VERIFIED |
| 10 | Projectile motion | `physics` | `classical_kinematics` | VERIFIED |
| 11 | Merge Sort | `algorithms` | `divide_and_conquer_sorting` | VERIFIED |
| 12 | Database indexing | `algorithms` | `database_indexing_btree` | VERIFIED |
| 13 | Blockchain consensus | `cryptography_blockchain` | consensus | VERIFIED |
| 14 | Natural selection | `biology` | evolutionary_biology | VERIFIED |
| 15 | Chemical bonding | `chemistry` | `molecular_orbitals_and_chemical_bonding` | VERIFIED |

## 13 Failure-Injection Scenarios (All 13 PASS on Real Modules)
1. Wrong topic classification (`BITCOIN_NEURAL_SUBSTITUTION` / `SHA256_CALLED_ENCRYPTION` → `BLOCKED`) — **PASS**
2. Wrong domain routing (`Molecular orbitals` → `chemistry`; `astronomy` → `physics-simulator`) — **PASS**
3. Irrelevant visual selection (`WRONG_MODEL_FOR_TOPIC` + `UNRELATED_VISUAL_OBJECT`) — **PASS**
4. Unsupported scientific claims (`unmatched_topic_guard` `passed: false` + `uncertainties`) — **PASS**
5. Incorrect mathematical formulas (`MATH_Y_MISMATCH` / `MATH_DY_MISMATCH` / `F <-> K`) — **PASS**
6. Incorrect algorithm steps (forged 64-hex SHA-256 → `critical` `CORRUPTED_ALGORITHM_OUTPUT`; `linear_search` finds target) — **PASS**
7. Narration & visual mismatch (`M8.7 editExperience` resync + `reorderSceneIds` `entryCondition`) — **PASS**
8. Subtitle timing mismatch (`val_subtitle_sync` + `runControlledM88RepairLoop` auto-repair) — **PASS**
9. Missing artifacts (`evaluateFinalMp4Gate` fails; `runVisualFrameQa` returns `SKIPPED`) — **PASS**
10. Corrupted render output (`runVisualFrameQa` & `evaluateFinalMp4Gate` reject non-MP4 file) — **PASS**
11. Inflated quality scores (`MISSING_MASTERY_HONESTY_NOTICE` + `UNKNOWN_INTERACTION_MODEL`) — **PASS**
12. False Skill execution receipts (`universal-education-ai/src/bridge/execution-receipt.ts` rejects forged receipts) — **PASS**
13. Interrupted jobs & incomplete checkpoints (`DurableOverhaulStateManager` atomic save & recovery) — **PASS**
