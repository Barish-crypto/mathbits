# M6.10 — Security Asset Inventory (Phase A)

| Asset ID | Asset | Location / Persistence | Sensitivity | Current Controls |
|---|---|---|---|---|
| AST-01 | JWT Signing Secret (`JWT_SECRET`) | Process env (`server/src/security/jwt.ts`) | **CRITICAL** | Placeholder rejection (`>=16 chars`), never logged, stripped from subprocess env (M6.10) |
| AST-02 | Encryption Key (`ENCRYPTION_KEY`) | Process env (`security/tokenCrypto.ts`) | **CRITICAL** | 64-hex validation, AES-256-GCM at-rest OAuth wrapping, stripped from subprocess env (M6.10) |
| AST-03 | Bootstrap Dev Token (`.nightly_api_token`) | `server/data/.nightly_api_token` | **HIGH** | Local-only file, auto-reminted via local demo mint (disabled when `NODE_ENV=production`) |
| AST-04 | SQLite Platform DB (`reel_factory.db`) | `server/data/reel_factory.db` | **HIGH** | Parameterized prepared statements, transactional writes, owner_id columns, backup verify |
| AST-05 | User Job Records & Audit History | `m671_create_jobs`, `video_jobs`, `m66_*` | **HIGH** | Owner/Admin authorization on read/write/action |
| AST-06 | Artifact Blobs & Final MP4s | `server/outputs/m6/`, `server/outputs/m43/` | **HIGH** | Owner/Admin download auth, SHA256 CAS verification, lexical + realpath symlink containment |
| AST-07 | Knowledge Claims, Sources & Evidence | `m65_*` SQLite tables | **MEDIUM** | Consulted-source tracking, contradiction detection, untrusted research sanitization (M6.10) |
| AST-08 | Telemetry, Traces, Logs & Incidents | `m68_*` SQLite tables + `outputs/m68_logs/` | **HIGH** | Secret redaction + M6.10 cross-user job-scoped filtering |
| AST-09 | Local Subprocess Binaries (`ffmpeg`/`ffprobe`) | Host PATH | **HIGH** | Argument-array `execFile`/`spawn` (zero `shell: true`), timeouts, allowlisted binaries |
