# M6 Known Limitations

**Version:** M6.0  
**Date:** 2026-12-09

1. **CPU-Only Rendering (No GPU Acceleration):** M4.4 3D software rasterization and FFmpeg libx264 encoding execute strictly on CPU (`gpuAvailable: false` reported honestly in `M6ResourceScheduler`). Real-time WebGL/CUDA PBR rendering is not implemented.
2. **Three Template Domains Explicitly Unsupported:** Production templates exist for all 10 requested categories, but `engineering`, `geography`, and `economics` are explicitly marked `domainSupportStatus: "UNSUPPORTED"` and are blocked at planning rather than fabricating domain models.
3. **Human Pedagogical & Aesthetic Review Remains `NOT_VERIFIED`:** Automated QC verifies scientific model invariants, timeline/subtitle bounds, SHA256 integrity, FFprobe specs, and FFmpeg signal checks, but human learning gain, Vietnamese voice prosody naturalness, and aesthetic appeal remain explicitly labeled `NOT_VERIFIED`.
4. **Job C Freeze-Segment Warning:** Job C (`neural_learning`) passed all hard-blocker checks (`PASS_WITH_WARNINGS`) with `freezedetect(d=2.0s) segments=8` due to low pixel-delta segments during slow weight-convergence epochs in the 3D neural visualization. The warning is preserved honestly.
5. **Host-Native Multi-Agent Execution Boundary:** Local Node processes execute deterministically (`local_deterministic`) and cannot spawn native Cursor Task subagents without an explicitly injected host execution bridge (M2.1/M2.2 contract preserved honestly).
6. **Single-Host Local File Persistence:** M6 Control Plane state (`job.json`, `job.lock`, `job_audit.jsonl`) and Artifact Registry (`registry.json`, `blobs/`) use local filesystem persistence suitable for single-host local execution rather than distributed multi-node consensus.
7. **Free Edge-TTS Dependency:** Vietnamese voice narration uses free Microsoft Edge-TTS (`vi-VN-HoaiMyNeural`) with local Windows SAPI fallback; offline environments fall back to SAPI.
8. **Not an LMS:** By design, no student management, grading, classrooms, learner profiles, or school administration features are included.
