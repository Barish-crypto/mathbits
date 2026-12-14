# 10 — 15-Topic Benchmark Report (Including 5 Real Create-to-MP4 E2E Renders)

All 15 required benchmark topics were evaluated through `buildM810SemanticTruth` + `conductAutonomousResearch`, and **5 representative topics across 5 domains** were executed end-to-end through `M811AutonomousCreatorService.triggerAutonomousCreate({ topic, async: false, produceVideo: true })`:

| # | Topic | Domain | Facts | E2E MP4 State | MP4 Artifact Size | M8.8 Score | Visual Frame QA | Elapsed |
|---|-------|--------|-------|---------------|-------------------|------------|-----------------|---------|
| 1 | **Bitcoin Proof of Work** | `cryptography` | 4 | `COMPLETED` | 7,591,027 B (7.59 MB) | 97.3 | `PASSED` | 53.3 s |
| 2 | Neural Networks | `ai` | 3 | Semantic+Research | — | — | — | 2 ms |
| 3 | **Backpropagation** | `ai` | 3 | `COMPLETED` | 9,004,403 B (9.00 MB) | 97.3 | `PASSED` | 44.0 s |
| 4 | **Fourier Transform** | `mathematics` | 3 | `COMPLETED` | 7,418,832 B (7.42 MB) | 97.3 | `PASSED` | 36.2 s |
| 5 | Quantum Entanglement | `physics` | 3 | Semantic+Research | — | — | — | 2 ms |
| 6 | **Photosynthesis** | `biology` | 3 | `COMPLETED` | 4,389,747 B (4.39 MB) | 97.3 | `PASSED` | 35.5 s |
| 7 | DNA Replication | `biology` | 3 | Semantic+Research | — | — | — | 1 ms |
| 8 | Molecular Orbitals | `astronomy`* | 3 | Semantic+Research | — | — | — | 1 ms |
| 9 | General Relativity | `general_science` | 3 | Semantic+Research | — | — | — | 1 ms |
| 10 | **Projectile Motion** | `physics` | 3 | `COMPLETED` | 3,017,275 B (3.02 MB) | 98.3 | `PASSED` | 35.8 s |
| 11 | Merge Sort | `algorithms` | 3 | Semantic+Research | — | — | — | 1 ms |
| 12 | Database Indexing | `general_science` | 3 | Semantic+Research | — | — | — | 1 ms |
| 13 | Blockchain Consensus | `cryptography_blockchain` | 3 | Semantic+Research | — | — | — | 1 ms |
| 14 | Natural Selection | `biology` | 3 | Semantic+Research | — | — | — | 1 ms |
| 15 | Chemical Bonding | `chemistry` | 3 | Semantic+Research | — | — | — | 1 ms |

*\*Observed non-blocking warning:* `Molecular Orbitals` currently routes to `astronomy` because of the `"orbital"` substring; logged for chemistry-domain refinement.
