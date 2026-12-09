# M4.5 Live End-to-End Production Report (Phase N)

**Date:** 2026-12-09
**Script:** `C:/Project/video/server/scripts/m45-live-experiments.mts`
**Verification Script:** `C:/Project/video/server/scripts/m45-verify-live-qc.mts`
**Summary Artifact:** `C:/Project/video/server/outputs/m45/m45_live_experiments_summary.json`

All 3 live production experiments ran end-to-end on local CPU (`$0.00` paid spend, `gpuUsed: false`), producing **6 new distinct 1080×1920 @ 30fps, H.264, AAC 48kHz, 52.0s Vietnamese MP4s** with verified SHA256 hashes, FFprobe/FFmpeg QC reports, and M4.3 traceability manifests.

## Experiment A — Mathematics: "Understanding derivatives geometrically"

- **Director Job ID:** `m45-1796819264368-9beda1` (`COMPLETED`)
- **Domain / Concept:** `mathematics / derivative_tangent` (2D `2d_geometric_construction`, `uses3D: false`)
- **Selected Final Variant:** `var-1-scientific` (`weightedScore: 91.24/100`)

| Variant | M4.3 Job ID | MP4 Path | Size / Bitrate | Spec | SHA256 (Verified) | Automated QC | Human Review |
|---------|-------------|----------|----------------|------|-------------------|--------------|--------------|
| `var-1-scientific` | `m43-1796819264384-cb4a0f` | `outputs/m45/m43_jobs/m43-1796819264384-cb4a0f/final.mp4` | `5,704,333 B` / `878 kbps` | `1080x1920 @ 30fps`, H.264, AAC `48kHz`, `52s` | `68f3d44fea2a6579e89d5cc9970c267f9a4d078169033927f41c2367e1855e4b` | `WARNING` (`36` checks, `0` fail, `freezedetect segments=8`) | `NOT_VERIFIED` |
| `var-2-cinematic` (refined) | `m43-1796819369782-3ce388` | `outputs/m45/m43_jobs/m43-1796819369782-3ce388/final.mp4` | `6,180,080 B` / `951 kbps` | `1080x1920 @ 30fps`, H.264, AAC `48kHz`, `52s` | `286f414eeca75e9c794e491bb675655e4c35dfc4003c8cfdcecccd4c29f80c12` | `WARNING` (`36` checks, `0` fail, `freezedetect segments=8`) | `NOT_VERIFIED` |

- **Traceability Manifest:** `outputs/m45/m43_jobs/m43-1796819264384-cb4a0f/artifacts/traceability_manifest.v1.json` (verified on disk)
- **Resource Usage:** `193,491 ms` total render, `154 MB` peak RAM, `3,120` frames, `1` refinement pass, `0` paid calls.

## Experiment B — Physics: "Einstein's spacetime curvature"

- **Director Job ID:** `m45-1796819457897-13b779` (`COMPLETED`)
- **Domain / Concept:** `physics / spacetime_curvature` (3D `3d_curved_manifold_analogy`, `uses3D: true`, explicit 4D Lorentz GR analogy disclaimer included)
- **Selected Final Variant:** `var-1-scientific` (`weightedScore: 92.72/100`)

| Variant | M4.3 Job ID | MP4 Path | Size / Bitrate | Spec | SHA256 (Verified) | Automated QC | Human Review |
|---------|-------------|----------|----------------|------|-------------------|--------------|--------------|
| `var-1-scientific` (auto-refined) | `m43-1796819569554-1384bd` | `outputs/m45/m43_jobs/m43-1796819569554-1384bd/final.mp4` | `13,494,856 B` / `2,076 kbps` | `1080x1920 @ 30fps`, H.264, AAC `48kHz`, `52s` | `c32e8fac798658970fc9780c5bd141b1bc3707741763c0aff33c9931dfdb1087` | **PASS** (`37/37` checks, `0` warn, `0` fail) | `NOT_VERIFIED` |
| `var-2-documentary` (auto-refined) | `m43-1796819709382-5096b0` | `outputs/m45/m43_jobs/m43-1796819709382-5096b0/final.mp4` | `13,133,130 B` / `2,020 kbps` | `1080x1920 @ 30fps`, H.264, AAC `48kHz`, `52s` | `67763d05a251e92264b162a6c9ccbb4c918543038cb9ac0194b488b1fbc6e3d1` | **PASS** (`37/37` checks, `0` warn, `0` fail) | `NOT_VERIFIED` |

- **Traceability Manifest:** `outputs/m45/m43_jobs/m43-1796819569554-1384bd/artifacts/traceability_manifest.v1.json` (verified on disk)
- **Resource Usage:** `296,602 ms` total render, `266 MB` peak RAM, `6,240` frames, `2` autonomous refinement iterations, `0` paid calls.

## Experiment C — Biology: "How a cell produces proteins"

- **Director Job ID:** `m45-1796819754533-eeb5a0` (`COMPLETED`)
- **Domain / Concept:** `biology / protein_synthesis` (3D `3d_molecular_process`, `uses3D: true`, DNA→mRNA→Ribosome→Polypeptide Central Dogma with codon validation)
- **Selected Final Variant:** `var-1-scientific` (`weightedScore: 93.20/100`)

| Variant | M4.3 Job ID | MP4 Path | Size / Bitrate | Spec | SHA256 (Verified) | Automated QC | Human Review |
|---------|-------------|----------|----------------|------|-------------------|--------------|--------------|
| `var-1-scientific` | `m43-1796819754541-5aacc4` | `outputs/m45/m43_jobs/m43-1796819754541-5aacc4/final.mp4` | `4,045,207 B` / `622 kbps` | `1080x1920 @ 30fps`, H.264, AAC `48kHz`, `52s` | `73d08c00cd4bdade9e083da065e90c8881f559149f1001a7be8984f6b333f2af` | **PASS** (`37/37` checks, `0` warn, `0` fail) | `NOT_VERIFIED` |
| `var-2-conceptual` (refined) | `m43-1796819831101-ed3038` | `outputs/m45/m43_jobs/m43-1796819831101-ed3038/final.mp4` | `4,069,458 B` / `626 kbps` | `1080x1920 @ 30fps`, H.264, AAC `48kHz`, `52s` | `c771e9497293d431e6485fe3547122a05c8899c17682f3519be7b0124ce3d3d4` | **PASS** (`37/37` checks, `0` warn, `0` fail) | `NOT_VERIFIED` |

- **Traceability Manifest:** `outputs/m45/m43_jobs/m43-1796819754541-5aacc4/artifacts/traceability_manifest.v1.json` (verified on disk)
- **Resource Usage:** `101,392 ms` total render, `259 MB` peak RAM, `3,120` frames, `1` refinement pass, `0` paid calls.
