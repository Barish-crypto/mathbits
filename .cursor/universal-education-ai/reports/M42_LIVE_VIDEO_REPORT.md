# M4.2 Live Video Report

**Producer:** `C:\Project\video\server\scripts\m42-live-experiments.mts`  
**Summary JSON:** `C:\Project\video\server\outputs\m42\m42_live_summary.json`

All three experiments produced **actual MP4** files (not manifests-only). Vietnamese narration via edge-tts · ASS burn · 1080×1920 · 30 fps · AAC 48 kHz.

## Experiment A — Mathematics (quadratic)

| Field | Value |
|-------|-------|
| Job | `m42-A-math-quadratic-1796775853298` |
| Topic | Hàm bậc hai y = x² − 2x − 3 |
| Domain/concept | mathematics / quadratic_function |
| final.mp4 | `C:\Project\video\server\outputs\m42\m42-A-math-quadratic-1796775853298\final.mp4` |
| SHA256 | `3A249BA30558F3584C037FF9C7D04109E952A614E78B102E551C6EE8E3458BF4` |
| Duration / size | 45.0 s · 1 274 619 B |
| Container bitrate | ~227 kbps |
| Frames | `...\frames\frame_{open,mid,end}.png` |
| Inspected mid | Plane + parabola + V/r1/r2 + equation panel + simplification note |
| QC overall | NOT_VERIFIED (human voice/sync checks) · scientific PASS |

## Experiment B — Physics (projectile)

| Field | Value |
|-------|-------|
| Job | `m42-B-physics-projectile-1796775933211` |
| Topic | Chuyển động ném xiên |
| Domain/concept | physics / projectile_motion |
| final.mp4 | `C:\Project\video\server\outputs\m42\m42-B-physics-projectile-1796775933211\final.mp4` |
| SHA256 | `0646D565777DD1DFD156C9682B276DB09939FBCB3D66372BE7D621527D9547C9` |
| Duration / size | 45.0 s · 1 419 795 B |
| Container bitrate | ~252 kbps |
| Inspected mid | Trajectory + body + velocity components + kinematics panel + ideal-model note |
| QC overall | NOT_VERIFIED · scientific PASS |

## Experiment C — Biology (DNA)

| Field | Value |
|-------|-------|
| Job | `m42-C-biology-dna-1796776017123` |
| Topic | Nhân bản DNA |
| Domain/concept | biology / dna_replication |
| final.mp4 | `C:\Project\video\server\outputs\m42\m42-C-biology-dna-1796776017123\final.mp4` |
| SHA256 | `4CF27E290651345F3E89DF7CB4FED27811BEED6082E7C11A6DA3A3380C195981` |
| Duration / size | 45.0 s · 1 299 144 B |
| Container bitrate | ~231 kbps |
| Inspected mid | Base pairs A–T/C–G · 2× daughter label · conceptual disclaimer |
| QC overall | NOT_VERIFIED · scientific PASS |

## real_vs_mock

| Step | Mode |
|------|------|
| Domain states | real deterministic models |
| Board frames | real FFmpeg lavfi |
| Narration | real edge-tts |
| Multi-agent Cursor Tasks | not used |
