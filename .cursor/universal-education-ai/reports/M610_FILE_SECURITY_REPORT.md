# M6.10 — File & Artifact Security Report (Phase E)

**Scope:** `server/src/m64/registry.ts`, `server/src/m64/storageAdapters.ts`, `server/src/m64/integrityAndMedia.ts`, `server/src/m610/securityGuards.ts`, `server/src/index.ts`.

## 1. Audited & Hardened File Controls
- **Path Traversal Prevention**: `isValidSafeId()` + `assertPathWithinRoot()` reject `..`, `%2e%2e`, absolute paths, and NUL bytes (`400`/`403`).
- **Real-Path Symlink / Junction Escape Guard (SEC-003 Fix)**: Implemented `assertSafeContainedRealpath(candidatePath, allowedRoots)` using `fs.realpathSync()` and wired it into BOTH `UniversalArtifactRegistry.getAuthorizedDownloadInfo()` (`server/src/m64/registry.ts`) AND HTTP `sendFile()` (`server/src/index.ts`).
  - **Verified in isolated temp directory (`m610.test.ts`)**: Created a real OS directory junction inside `allowed_outputs/` pointing to `outside_secret/private.env` — `assertSafeContainedRealpath()` rejected it with `SYMLINK_ESCAPE_BLOCKED`.
- **Upload Validation**: `validateUploadSecurity()` blocks executable/script extensions (`.exe`, `.dll`, `.bat`, `.ps1`, `.sh`, `.js`, `.php`, `.py`, etc.), rejects PE (`MZ`) and ELF (`\x7fELF`) magic bytes even when renamed to `.mp4`, enforces 25 MB upload bound, and sanitizes filenames.
- **Atomic CAS Writes & SHA256 Integrity**: M6.4 writes blobs via temp-file + atomic rename into content-addressed storage, computes SHA256 on register, and detects tampering (`MISMATCH` verified in Phase N Exp #5).
- **Streamed Large-File Downloads**: `sendFile()` in `server/src/index.ts` streams via `fs.createReadStream()` with HTTP `206 Partial Content` byte-range support rather than buffering full files into RAM.
- **Download Authorization**: Verified both in unit tests (`403` on cross-user `/artifacts/:id/download`) and live across all 5 E2E MP4s (`403` when User B requests `/api/v1/jobs/:id/video`).
- **Archive Extraction**: No untrusted archive extraction (`.zip`/`.tar`) endpoint exists in the codebase.
