# M6.5 Live Experiment Report

**Version:** M6.5  
**Date:** 2026-12-09  
**Runner:** `C:/Project/video/server/scripts/m65-live-experiments.mts`  
**Isolated Live Root:** `C:/Project/video/server/outputs/m65_live/`  
**Summary JSON:** `C:/Project/video/server/outputs/m65_live/m65_live_experiments_summary.json`  
**Total Execution Wall Time:** `112,029 ms` (`112.0 s`)  
**Rule Compliance:** 3 fresh isolated end-to-end M6 video renders (zero reuse of previous MP4 files; zero fabricated source verification; `human_review_status: "NOT_VERIFIED"`).

## 1. Summary Matrix

| Experiment | Domain & Topic | Job ID | M6 Status | Independent QA | MP4 Size (bytes) | FFprobe Media | SHA-256 |
|---|---|---|---|---|---|---|---|
| **A** | Mathematics — Fourier series | `m6-1796827826172-2d4528` | `COMPLETED` | `PASS` | `6,780,522` | `1080×1920`, `30fps`, `52.0s`, `h264/aac` | `eda0d27143195ef84edfbc04e195f34dfdf8dca90de9bec9da9df05b9e729d83` |
| **B** | Physics — Electromagnetic induction | `m6-1796827866546-3ae774` | `COMPLETED` | `PASS_WITH_WARNINGS` | `5,245,329` | `1080×1920`, `30fps`, `52.0s`, `h264/aac` | `2c6c8611f6654d6e93485713a40117d291f5a85c841f213769e154619f206972` |
| **C** | Biology — Photosynthesis | `m6-1796827907822-c2b1f9` | `COMPLETED` | `PASS` | `4,554,134` | `1080×1920`, `30fps`, `52.0s`, `h264/aac` | `73af75d7a8f8a18356650201bb11bdee9b8390986047b8af367db1e01e743604` |

## 2. Detailed Traceability Evidence

### EXPERIMENT A — MATHEMATICS (`Fourier series`)
- **MP4 Artifact:** `uart-1796827866373-dfe1b917` (`outputs/m65_live/m6_os/jobs/m6-1796827826172-2d4528/work/m45/m43_jobs/m43-1796827826352-f16f34/final.mp4`)
- **Graph IDs:** Topic `ent-1796827866384-8e44ac`, Model `ent-1796827866390-863e39`, Source `src-1796827866396-02360c`, Evidence `[ev-1796827866402-f99ee0, ev-1796827866451-3ec367]`, Claims `[clm-1796827866408-1ff84a, clm-1796827866457-a89a54]`, Trace Mappings `6`.
- **Visual Validation (`mathematics:fourier_series`):** `VERIFIED`, `statesMatchModel: true`, `geometryConsistent: true`, `assumptions: 3`, units `{x: "1", y: "1"}`.
- **Validation & Scientific Gate:** Script `0`, Scene `0`, Temporal `0`, Contradictions `0` → `PASS` (`VERIFIED`, `human_review_status: "NOT_VERIFIED"`).
- **Historical Snapshot v1 & Impact v2:** Snapshot `ksnap-1796827866531-988957` reconstructs `v1` after claim `clm-1796827866408-1ff84a` versions to `v2`; M6.4 impact marks `2` artifacts stale (`uart-1796827866263-0cd384cb`, `uart-1796827866373-dfe1b917`), `auto_modified_artifacts: false`.

### EXPERIMENT B — PHYSICS (`Electromagnetic induction`)
- **MP4 Artifact:** `uart-1796827907667-5bdf50a9` (`outputs/m65_live/m6_os/jobs/m6-1796827866546-3ae774/work/m45/m43_jobs/m43-1796827866731-940dbc/final.mp4`)
- **Graph IDs:** Topic `ent-1796827907674-a2b8d5`, Model `ent-1796827907679-cc0c4e`, Source `src-1796827907685-f47a61`, Evidence `[ev-1796827907690-4d0c15, ev-1796827907735-e880c5]`, Claims `[clm-1796827907696-d20dff, clm-1796827907741-bfae1d]`, Trace Mappings `6`.
- **Visual Validation (`physics:electromagnetic_induction`):** `VERIFIED` (following M6.5 Phase G fix in `src/domains/plugins/physics.ts`), `statesMatchModel: true`, `geometryConsistent: true`, `assumptions: 3`, units `{Phi: "Wb", emf: "V", N: "turns", omega: "rad/s"}`.
- **Validation & Scientific Gate:** Script `0`, Scene `0`, Temporal `0`, Contradictions `0` → `PASS` (`VERIFIED`, `human_review_status: "NOT_VERIFIED"`). Note: M5 independent video QA flagged `PASS_WITH_WARNINGS` (non-blocking visual/bitrate warning preserved honestly).
- **Historical Snapshot v1 & Impact v2:** Snapshot `ksnap-1796827907807-abca46` reconstructs `v1` after claim `clm-1796827907696-d20dff` versions to `v2`; M6.4 impact marks `2` artifacts stale (`uart-1796827907563-38126416`, `uart-1796827907667-5bdf50a9`), `auto_modified_artifacts: false`.

### EXPERIMENT C — BIOLOGY (`Photosynthesis`)
- **MP4 Artifact:** `uart-1796827938045-aba61b65` (`outputs/m65_live/m6_os/jobs/m6-1796827907822-c2b1f9/work/m45/m43_jobs/m43-1796827907994-5a2631/final.mp4`)
- **Graph IDs:** Topic `ent-1796827938052-dcf0e2`, Model `ent-1796827938057-009518`, Source `src-1796827938062-67dc18`, Evidence `[ev-1796827938068-234fef, ev-1796827938112-13df70]`, Claims `[clm-1796827938074-c69a9e, clm-1796827938118-8cb950]`, Trace Mappings `6`.
- **Visual Validation (`biology:photosynthesis`):** `PARTIALLY_VERIFIED` (honestly preserves schematic chloroplast simplification caveats), `statesMatchModel: true`, `geometryConsistent: true`, `assumptions: 4`, units `{co2: "mol", h2o: "mol", o2: "mol", glucose: "mol"}`.
- **Validation & Scientific Gate:** Script `0`, Scene `0`, Temporal `0`, Contradictions `0` → `PASS` (`VERIFIED`, `human_review_status: "NOT_VERIFIED"`).
- **Historical Snapshot v1 & Impact v2:** Snapshot `ksnap-1796827938184-eb8275` reconstructs `v1` after claim `clm-1796827938074-c69a9e` versions to `v2`; M6.4 impact marks `2` artifacts stale (`uart-1796827937940-313761a8`, `uart-1796827938045-aba61b65`), `auto_modified_artifacts: false`.
