# M7.2 Live Research Experiments Report (Phase Q)

- **Execution Timestamp:** `2026-12-09T23:06:29.705Z`
- **Backend Endpoint:** `http://127.0.0.1:3000/api/v1/research/runs` (`COST_MODE=free_only`, `AUTH_REQUIRED=true`, `offline=false`, `persist=true`)
- **Harness:** `C:/Project/video/server/scripts/m72-live-experiments.mts`
- **Raw Evidence File:** `C:/Project/video/server/data/m72_live_experiments_evidence.json`
- **Result:** **6 / 6 Live Real-Retrieval Experiments Succeeded** (`HTTP 201`, 0 fabricated citations, 0 mocked records).

## Summary Matrix

| Exp | Domain | Topic | `research_run_id` | `research_plan_id` | Sources (Indep) | Retrieval Breakdown | Evidence | Claims | Contras | Completeness | Citations Valid | M6.4 Artifact ID |
|---|---|---|---|---|---:|---|---:|---:|---:|---|---|---|
| A | Mathematics | Fourier Series and Signal Reconstruction | `m72run-1796857561461-31bf48` | `rplan-1796857555007-9f051d` | 13 (13) | 11 `PARTIALLY_RETRIEVED`, 2 `DISCOVERED` | 22 | 22 (6V/16PV) | 0 | `PARTIAL` | `true` (37 refs) | `uart-1796857561566-7efb3f37` |
| B | Physics | Spacetime Curvature and General Relativity | `m72run-1796857567999-0eb67c` | `rplan-1796857561825-baeda3` | 11 (11) | 9 `PARTIALLY_RETRIEVED`, 2 `DISCOVERED` | 18 | 18 (3V/15PV) | 0 | `PARTIAL` | `true` (28 refs) | `uart-1796857568096-15700b6e` |
| C | Biology | Photosynthesis and Cellular Energy Conversion | `m72run-1796857573007-e8d961` | `rplan-1796857568129-3106e5` | 12 (11) | 7 `PARTIALLY_RETRIEVED`, 5 `DISCOVERED` | 14 | 14 (2V/12PV) | **1** | `CONTRADICTORY` | `true` (23 refs) | `uart-1796857573096-c26fc352` |
| D | Chemistry | Molecular Orbitals and Chemical Bonding | `m72run-1796857577232-a00e11` | `rplan-1796857573139-f1e813` | 11 (11) | 8 `PARTIALLY_RETRIEVED`, 3 `DISCOVERED` | 15 | 15 (0V/15PV) | 0 | `PARTIAL` | `true` (19 refs) | `uart-1796857577312-968d060d` |
| E | Computer Science | Neural Network Backpropagation | `m72run-1796857582115-32fcce` | `rplan-1796857577352-52a38d` | 13 (13) | 10 `PARTIALLY_RETRIEVED`, 3 `DISCOVERED` | 20 | 20 (5V/15PV) | 0 | `PARTIAL` | `true` (62 refs) | `uart-1796857582220-4c172787` |
| F | Interdisciplinary | Information Theory, Entropy and Biological Systems | `m72run-1796857589590-20e2b5` | `rplan-1796857582265-a2165e` | 11 (11) | 10 `PARTIALLY_RETRIEVED`, 1 `DISCOVERED` | 19 | 19 (4V/15PV) | 0 | `PARTIAL` | `true` (32 refs) | `uart-1796857589695-84eea507` |

## Notable Live Findings

- **Experiment A (Math):** Verified all 9 sub-endpoints (`plan`, `sources`, `evidence`, `claims`, `contradictions`, `compare`, `gaps`, `synthesis`, `annotate`) live at `HTTP 200`. Retrieved real primary math/signal papers including `10.1090/s0025-5718-09-02204-2` (*Mathematics of Computation*, 2009) and `10.15622/ia.21.5.7` (2022).
- **Experiment B (Physics):** Retrieved real GR geometry/curvature papers (`10.4310/sdg.2005.v10.n1.a5`, `10.22541/essoar.176208350.00601717/v1`, `10.1017/9781108770385.004`).
- **Experiment C (Biology):** Automatically caught duplicate Crossref records (`10.1016/0013-7480(73)90074-0` vs `10.1016/0013-7480(73)90071-5`), retrieved live PubMed record `pubmed-42821656` (`10.1021/acsami.6c15751`), and detected real `TIME_DEPENDENT_DIFFERENCE` contradiction `contra-d99954dde0` (marked `UNRESOLVED` → completeness `CONTRADICTORY`).
- **Experiment D (Chemistry):** Retrieved Robert S. Mulliken's foundational 1967 *Science* paper (`10.1126/science.157.3784.13`, honestly marked `DISCOVERED` / `METADATA_ONLY`), plus `10.1021/ct400247p` and `10.1021/acs.jpcc.8b08934`.
- **Experiment E (CS):** Retrieved IEEE IJCNN (`10.1109/ijcnn.2001.938792`), SIAM (`10.1137/22m1523765`), and MIT Press (`10.7551/mitpress/4931.003.0015`).
- **Experiment F (Interdisciplinary):** Multi-domain classification (`computer_science` + `mathematics`, `interdisciplinary`, `physics`, `biology`) combined primary literature (`10.48550/arxiv.2608.15462`, `10.3390/e18020046`, `10.1017/s0960129512000783`) with clearly labeled tertiary Wikipedia summaries (`wikipedia-9891`, `wikipedia-7815174`).

Honesty note: Because remote free APIs returned abstracts/summaries/metadata rather than full-text PDFs, NO experiment falsely claimed `COMPLETE`; 5 reported `PARTIAL` and 1 reported `CONTRADICTORY`.
