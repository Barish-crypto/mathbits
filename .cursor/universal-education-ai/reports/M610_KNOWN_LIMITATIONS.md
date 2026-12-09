# M6.10 — Disclosed Known Limitations & Residual Risks

In accordance with M6.10 non-negotiable honesty rules, all remaining limitations and residual low/informational items are explicitly disclosed:

1. **Human Review Not Performed (`NOT_REVIEWED`)**: Automated technical QC, decode checks, 3-way SHA256, and domain scientific checks passed on all 5 live videos, but **no human educator reviewed** pronunciation, visual comprehension, or pedagogical clarity. Human review status stays explicitly `NOT_REVIEWED`.
2. **Enterprise Multi-Tenancy / SSO Not Implemented**: The system enforces **per-user ownership isolation** (`owner_id` + `admin`/`owner`/`viewer` RBAC), NOT enterprise multi-organization tenancy (SAML/OIDC/org-scoped database RLS).
3. **In-Memory JWT Revocation Set**: `POST /api/v1/auth/logout` immediately revokes tokens via SHA256 digest in memory; revocation state resets on backend process restart (mitigated by short-lived JWT TTLs; persisting revocations to SQLite is a future hardening option).
4. **CPU-Only Local Infrastructure**: Host has no CUDA/NVENC GPU; GPU/VRAM telemetry honestly reports `NOT_AVAILABLE`. All renders run on local CPU (~24.6s per 52s vertical video).
5. **Local-Only Backup & No Cloud DR**: SQLite online backup (`VACUUM INTO`) was verified locally, but automated off-host cloud replication / disaster recovery is not configured (local-first design).
6. **Unsupported Academic Domains**: Geography, Economics, and Engineering remain honestly marked **`UNSUPPORTED`** in M4.2/M6.7 and are blocked without fabricating output.
7. **Legacy Subprocess Env Propagation (LOW)**: All subprocesses use safe argument arrays with zero `shell: true`, and `buildSanitizedSubprocessEnv()` is implemented and verified; propagating `env: buildSanitizedSubprocessEnv()` into every legacy FFmpeg/TTS call site remains an incremental defense-in-depth task.
8. **No Sustained Multi-Hour Soak Test**: Performance measurements reflect bounded experiments (10 API/DB samples + 5 sequential live renders); no sustained 24-hour videos/day throughput guarantee is claimed.
9. **Local Development Auth Bootstrap**: `/api/auth/token` demo minting is enabled in local dev (`NODE_ENV !== "production"`) and automatically disabled when `NODE_ENV=production` (`DEMO_AUTH_ENABLED=false`, `DEMO_AUTH_ALLOW_ADMIN=false`).
