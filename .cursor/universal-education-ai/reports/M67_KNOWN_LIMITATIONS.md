# M6.7 — Known Limitations

**Date:** 2026-12-09

1. **Three Disciplines Are Honestly `UNSUPPORTED` (18/68 Templates):**
   - `ENGINEERING` (6 templates), `EARTH_SCIENCE_GEOGRAPHY` (6 templates), and `ECONOMICS` (6 templates) have no domain plugins or verified visual renderers in M4.2/M4.4 yet. All 18 are explicitly flagged `capability_status: "UNSUPPORTED"`, stored in `DISABLED` state, and return `executable: false` / `BLOCKED` if execution is attempted.
2. **CPU-Only Local Host (No GPU 3D Rendering):**
   - `measureHostResources()` reports `gpuAvailable: false`. Templates requiring GPU/VRAM are rejected by the `RESOURCE` validation layer. All 4 live experiments rendered crisp 2D/lavfi visualizations via local CPU FFmpeg (`1080×1920 @ 30fps`).
3. **Human Pedagogical & Audience Engagement Metrics Are `UNKNOWN`:**
   - Because M6.7 does not publish to external platforms (no YouTube/TikTok deployment), `audience_engagement_rate`, `viewer_retention_curve`, and `human_pedagogical_rating` are strictly reported as `"UNKNOWN"` and `human_review_status` defaults to `"NOT_VERIFIED"`.
4. **Partial & Experimental Templates Inside Supported Disciplines:**
   - Within the 6 supported disciplines (`MATHEMATICS`, `PHYSICS`, `CHEMISTRY`, `BIOLOGY`, `ASTRONOMY`, `COMPUTER_SCIENCE`), `25` templates are `IMPLEMENTED`, `19` are `PARTIAL`, and `6` are `EXPERIMENTAL` (relying on schematic domain visualizations with mandatory limitations disclaimers).
5. **Pre-existing Skipped Test in `video/server`:**
   - `1` pre-existing skipped test remains unchanged from prior milestones (`1,388` total / `1,387` pass / `0` fail / `1` skipped).
6. **Experiment D Scientific QC Warning:**
   - Live Experiment D (`Neural network backpropagation`) completed with technical QC `PASS` and independent scientific QC `PASS_WITH_WARNINGS` (preserved transparently rather than hidden).
7. **Scope Boundary:**
   - Stopped strictly after M6.7. No M6.8 work, no deployment, no publishing, no `git push`, and zero changes to `trade/`.
