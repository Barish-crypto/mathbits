# M6.4 Storage Adapters Report (Phase G)

**Source:** `C:/Project/video/server/src/m64/storageAdapters.ts`, `dbAdapter.ts`

## Implemented Adapters

1. **`LocalFilesystemStorageAdapter` (`local_cas`)**:
   - Content-addressed 2-hex sharded storage (`blobs/<aa>/<sha256>.blob`) + isolated `tmp/` staging directory.
   - Atomic write via temporary `.tmp` file (`0o600`) + `fs.renameSync`, automatic `.tmp` cleanup on error, orphan temp reaper (`cleanupOrphanTempFiles`), and `fs.statfsSync` free disk space check (observed `656,465,641,472 bytes` free in Phase N live run).
   - Strict `assertPathWithinRoot` containment rejects `../../` traversal.
2. **`ExistingProjectStorageAdapter` (`existing_project_fs`)**:
   - Safe read/reference adapter for verified project files under explicitly authorized roots (e.g., `outputs/`) without duplicating multi-megabyte MP4s.
   - Marks every referenced file `external_protected = true` so registry deletion never removes user-created or production source files.
3. **`dbAdapter.ts` (SQLite Metadata Adapter)**:
   - Additive `m64_*` schema inside `node:sqlite` (`DatabaseSync`) with `SAVEPOINT`-safe nested transactions.
