# M6.4 Artifact Security Report (Phase L)

**Sources:** `C:/Project/video/server/src/m64/storageAdapters.ts`, `registry.ts`, `src/api/routes.ts`  
**Tests:** `src/m64/m64.test.ts` ("extracts subtitle & image metadata and blocks path traversal, executables, and unauthorized access")

## Security Controls Verified

| Control | Implementation | Verified Result |
|---|---|---|
| Job ownership & tenant authorization | `authorizeAccess` delegating to M6.1 `authorizeM6JobAccess` | `user-bob` (`viewer`) denied `403` on Alice's artifact; Alice permitted `200` |
| RBAC on mutating endpoints | `routes.ts` blocks `viewer` on `POST /artifacts` and `POST /action` | HTTP `403` verified |
| Path traversal defense | `assertSafeId` (`400`) + `assertPathWithinRoot` (`403`) on both `LocalFilesystemStorageAdapter` & `ExistingProjectStorageAdapter` | `../../etc/passwd` & `../secret.txt` rejected |
| Executable upload blocking & MIME validation | Magic-byte PE (`MZ`) / ELF (`\x7fELF`) & extension blocklist (`.exe`, `.dll`, `.bat`, `.ps1`, `.sh`, etc.) + `maxUploadBytes` cap | `malware.exe` (`application/x-msdownload`) rejected `400` |
| Filename sanitization | `sanitizeArtifactFilename` strips paths, control chars, `..` | `../../evil.sh` → `evil.sh` |
| Raw path non-disclosure | `sanitizeArtifactForApi` strips `storage_location.absolute_path` | `"absolute_path" in sanitized.storage_location === false` |
| External file protection | `external_protected = true` prevents unlinking user/project source files | Source file remains untouched on disk after `deleteArtifactSafely` |
