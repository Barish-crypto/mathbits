# M7.3 Live Scientific Reasoning Experiments Report

**Runner Script:** `C:/Project/video/server/scripts/m73-live-experiments.mts`  
**Raw Evidence File:** `C:/Project/video/server/data/m73_live_experiments_evidence.json`  
**Target:** Live local backend `http://127.0.0.1:3000/api/v1/reasoning/validate` (`AUTH_REQUIRED=true`, `COST_MODE=free_only`)  
**Result:** **16 / 16 PASSED** (8 valid/qualified experiments + 8 deliberately incorrect negative claims).

## Experiment Summary Table

| ID | Domain / Topic | Polarity | Verdict | Counterexamples | M4 Downstream Action | M6.4 Artifact ID | M6.5 Claim ID |
|---|---|---|---|---:|---|---|---|
| `EXP-A1` | Math — Fourier Series (Square Wave) | Valid/Qualified | `CONDITIONALLY_VALID` | 0 | `ALLOW_WITH_REQUIRED_QUALIFIER` | `uart-1796858959146-47afb242` | `clm-1796858959140-3314b9` |
| `EXP-A2` | Math — Fourier Universal Pointwise | Incorrect | `INVALID` | 1 | `BLOCK_INVALID_CLAIM` | `uart-1796858959169-a6022875` | `clm-1796858959166-6d3cb2` |
| `EXP-B1` | Math — Chain Rule `sin(3*x^2+1)` | Valid | `VALIDATED` | 0 | `ALLOW_AS_FACT` | `uart-1796858959191-e61b7ba1` | `clm-1796858959188-b8e8d7` |
| `EXP-B2` | Math — Dropped Chain Factor `cos(3*x^2+1)` | Incorrect | `INVALID` | 3 | `BLOCK_INVALID_CLAIM` | `uart-1796858959209-577289c0` | `clm-1796858959206-15a05c` |
| `EXP-C1` | Physics — Projectile Motion (`20 m/s, 45 deg`) | Valid/Qualified | `CONDITIONALLY_VALID` | 0 | `ALLOW_WITH_REQUIRED_QUALIFIER` | `uart-1796858959229-c75eff43` | `clm-1796858959225-662b45` |
| `EXP-C2` | Physics — Wrong Projectile Range (`99 m`) | Incorrect | `INVALID` | 1 | `BLOCK_INVALID_CLAIM` | `uart-1796858959247-32a58659` | `clm-1796858959243-a95c7d` |
| `EXP-D1` | Physics — Faraday's Law (`-N dPhi/dt`) | Valid/Qualified | `CONDITIONALLY_VALID` | 0 | `ALLOW_WITH_REQUIRED_QUALIFIER` | `uart-1796858959265-1f93b8ce` | `clm-1796858959262-1aeb05` |
| `EXP-D2` | Physics — Wrong Positive Sign (`+N dPhi/dt`) | Incorrect | `INVALID` | 1 | `BLOCK_INVALID_CLAIM` | `uart-1796858959300-64af7a25` | `clm-1796858959297-e18b59` |
| `EXP-E1` | Chemistry — Water `H2O` (VSEPR `104.5 deg`) | Valid/Qualified | `CONDITIONALLY_VALID` | 0 | `ALLOW_WITH_REQUIRED_QUALIFIER` | `uart-1796858959319-4b2630be` | `clm-1796858959316-33699f` |
| `EXP-E2` | Chemistry — `H2O` `180 deg` Linear + `QM_EXACT` | Incorrect | `INVALID` | 2 | `BLOCK_INVALID_CLAIM` | `uart-1796858959337-cb84d24b` | `clm-1796858959333-9e1f75` |
| `EXP-F1` | Chemistry — `2 H2 + O2 -> 2 H2O` | Valid | `VALIDATED` | 0 | `ALLOW_WITH_REQUIRED_QUALIFIER` | `uart-1796858959355-6ba89f1c` | `clm-1796858959352-9d085d` |
| `EXP-F2` | Chemistry — Unbalanced `H2 + O2 -> H2O` | Incorrect | `INVALID` | 1 | `BLOCK_INVALID_CLAIM` | `uart-1796858959371-98530cbd` | `clm-1796858959368-30b051` |
| `EXP-G1` | Biology — Oxygenic Photosynthesis | Valid/Qualified | `CONDITIONALLY_VALID` | 0 | `ALLOW_WITH_REQUIRED_QUALIFIER` | `uart-1796858959389-c0807197` | `clm-1796858959385-72c55b` |
| `EXP-G2` | Biology — `O2` from `CO2` + Dark-Only Calvin | Incorrect | `INVALID` | 2 | `BLOCK_INVALID_CLAIM` | `uart-1796858959405-d12b527c` | `clm-1796858959402-e53ccf` |
| `EXP-H1` | CS — Merge Sort (`O(n log n)`) | Valid | `VALIDATED` | 0 | `ALLOW_WITH_REQUIRED_QUALIFIER` | `uart-1796858959427-d518f4d9` | `clm-1796858959424-1ee7a1` |
| `EXP-H2` | CS — Merge Sort (`O(n)` + Buggy Merge) | Incorrect | `INVALID` | 3 | `BLOCK_INVALID_CLAIM` | `uart-1796858959448-f231a428` | `clm-1796858959444-3ff446` |

All 16 live cases validated their M6.2 workflow DAG (`dag_valid: true`), persisted immutable SHA256 M6.4 artifacts, and registered M6.5 source->evidence->claim provenance.
