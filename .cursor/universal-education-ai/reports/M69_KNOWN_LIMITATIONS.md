# M6.9 — Known Limitations & Honest Boundaries

1. **In-Memory Real-Time Event Ring Buffer**:
   - `M69RealtimeEventBus` stores the most recent 500 live events in-process for sub-millisecond SSE fan-out and `Last-Event-ID` replay; across a full server process restart, older real-time notifications are not replayed from the ring buffer (clients cleanly recover full ground-truth state from persisted SQLite endpoints `/api/v1/jobs`, `/api/v1/jobs/:id/events`, and `/api/v1/observability/*`).
2. **CPU-Only Local Host (No Dedicated GPU)**:
   - GPU / VRAM metrics remain honestly reported as `NOT_AVAILABLE` across `/api/v1/scheduler`, `/api/v1/observability/metrics`, and the Operations Dashboard. All rendering executes locally via CPU FFmpeg.
3. **Technical QC Soft Warnings on Static-Board Educational Videos**:
   - In live E2E runs A, B, and C, Technical QC honestly reported `PARTIAL` (scores 90–95) due to flat educational visual boards compressing below the M4.1.1 soft bitrate floor (`305–323 kbps < 350 kbps`) and `freezedetect` flagging intentionally held explanatory diagram frames (`d=2.0s`). These warnings are surfaced verbatim — never masked as `PASSED`.
4. **Human Review Always Separate (`NOT_REVIEWED`)**:
   - Automated pipeline execution never marks `human_approved = "APPROVED"`. Voice naturalness, scientific peer review, and classroom pedagogical clarity remain explicitly `NOT_REVIEWED` until a human operator records approval.
5. **Single-Node Local Rate Limiter**:
   - Global rate limiting (`server/src/security/rateLimiter.ts`) is in-memory per process (appropriate for local single-node deployment; horizontal multi-node scaling would require a shared store such as Redis in a future milestone).
6. **Dashboard Login UI**:
   - Local dashboard proxies authenticate automatically against the backend using JWT Bearer tokens (`BACKEND_API_TOKEN` / `.nightly_api_token` with automatic demo-token reminting in local dev mode) rather than a multi-user cloud SSO portal.
7. **Legacy Route Envelopes Preserved**:
   - Pre-M6.9 routes (`/api/create/*`, `/api/m6/*`, `/api/jobs/*`) retain their original non-enveloped schemas for 100% backward compatibility; new clients should consume `/api/v1/*`.
