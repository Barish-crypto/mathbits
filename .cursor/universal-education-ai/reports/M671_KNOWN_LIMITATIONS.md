# M6.7.1 — Known Limitations & Honest Boundaries

**Date:** 2026-12-10

1. **Host Hardware (CPU-Only):** This local host has no discrete CUDA/NVENC GPU (`gpu_available: false`). FFmpeg renders run on CPU (`libx264`, `yuv420p`) under M6.3 concurrency cap (`maxConcurrentRenders = 1`). Requests setting `resource_preferences.allow_cpu_fallback = false` are honestly rejected with `RESOURCE_UNAVAILABLE`.
2. **Domain Capability Coverage (12 Categories):**
   - **Full M4.2 + M4.4 models verified:** Mathematics, Physics, Biology, Computer Science, Chemistry, Astronomy.
   - **Partial / template-level or concept-dependent:** Engineering, Earth Science, Economics, General Knowledge, Cross-domain Topics (only supported when a grounded M4.2/M3 model resolves; otherwise blocked honestly).
   - **Unsupported:** Geography (`UNSUPPORTED` — explicitly labeled in `/create` UI and blocked with `UNSUPPORTED_DOMAIN` if submitted, never fabricated).
3. **Human QC Items Remain `NOT_VERIFIED`:** M4.3 automated QC checks verify video/audio/subtitle/scientific invariants (`90–95/100` automated score), while subjective human aesthetic inspection checks remain honestly labeled `NOT_VERIFIED` (`technical_qc.status = "PARTIAL"`).
4. **Progress Transport Mechanism:** Real-time progress currently uses persistent SQLite-backed polling (`2200ms` active interval) rather than SSE/WebSocket push, ensuring zero state loss across page refresh, reconnect, or server restart.
5. **Local Single-User Dashboard Session:** When `DEMO_AUTH_ENABLED=true` locally, the Next.js proxy attaches the local owner JWT (`user-1`) automatically because the dashboard has no multi-user login UI. Backend cross-user isolation (`403`) and `viewer` RBAC (`403`) are fully enforced and tested whenever distinct JWT identities are provided.
6. **Resolution Overrides:** `resolution: "720p"` requests are validated and recorded on the Create request, while M4.3's `m44_cinematic` vertical pipeline currently outputs native `1080×1920` (as verified by FFprobe in all 4 live experiments).
7. **Scope Stop:** Per M6.7.1 instructions, work stops cleanly at M6.7.1 — M6.8 is not implemented, nothing is deployed or published, and no `git push` was executed.
