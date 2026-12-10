# M8.9 — Security & Multi-Tenancy Controls

## 1. Threat Model & Enforced Protections (`video/server/src/m89/security.ts`)

| Threat | Control Implemented | Verified In |
|---|---|---|
| **Cross-Tenant IDOR** | `assertTenantOwnership()` checks `actor.role === "admin" \|\| actor.id === resourceOwnerId` on `GET /jobs/{id}`, `POST /jobs/{id}/cancel`, `GET /jobs/{id}/download`, and profile mutations. | `m89.test.ts` (Bob accessing Alice's export returns `403 PERMISSION_DENIED`) |
| **RBAC Privilege Escalation** | Viewers are blocked (`403`) from initiating exports, cancelling jobs, or mutating profiles. | `m89.test.ts` (`POST /api/v1/exports/jobs` as viewer returns `403`) |
| **Zip-Slip / Path Traversal** | `assertSafeRelativeArchivePath()` rejects `../`, `./`, null bytes, drive letters (`C:\`), leading `/`, and sensitive filenames (`.env*`, `.pem`, `.key`, `.sqlite`, `.db`) during both archive creation and inspection. `assertContainedPath()` guarantees downloads stay strictly inside `exportRootDir`. | `m89.test.ts` (`../etc/passwd`, `C:\Windows\win.ini`, `config/.env.local`) |
| **Secret & Internal Path Leakage** | `scrubSecretsFromObject()` removes sensitive keys (`apiKey`, `secret`, `token`, `password`, etc.) and redacts bearer/API tokens and internal host paths (`C:\Users\...`, `/home/...`). `detectSecretLeakage()` fails validation if any leak is detected. `sanitizePublicJob()` strips `internalPath` before API responses. | `m89.test.ts` + every format validator |
| **Denial of Service (Oversized / Runaway Jobs)** | `assertSizeWithinLimit()` enforces `maxArtifactBytes` (default 250 MB, configurable per job); FFmpeg invocations run via `trackedExecFile` with `timeoutMs` caps. | `m89.test.ts` (`ARTIFACT_SIZE_EXCEEDED`) |
| **Partial / Cancelled Temp File Leaks** | Video segment temp dirs are removed in `finally {}`; cancelled or failed export job directories are deleted via `fs.rmSync(..., { recursive: true, force: true })`. | `m89.test.ts` (cancelled job directory verified removed) |
| **Quality Gate Bypass** | `exportExperience()` always enforces M8.8 critical release gates before artifact generation; `acknowledgeWarnings: true` cannot bypass `BLOCKED` or `FAIL`. | `m89.test.ts` (poisoned Bitcoin returns `QUALITY_GATE_BLOCKED` with 0 artifacts) |
