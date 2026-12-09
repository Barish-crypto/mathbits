# M6.9 — API Performance Report (Phase L)

See also `M69_API_VERSIONING_REPORT.md` — dedicated performance metrics below:

## Query, Memory & Streaming Guarantees
- **Pagination Caps**: All list endpoints under `/api/v1/*` enforce `limit <= 100` (`parseBoundedPagination` in `server/src/m69/contracts.ts`).
- **SQLite Indexes Added** (`ensureM69SqliteIndexes` in `server/src/m69/router.ts`):
  - `idx_m671_jobs_owner_updated` on `m671_create_jobs(owner_id, updated_at DESC)`
  - `idx_m671_jobs_status_updated` on `m671_create_jobs(status, updated_at DESC)`
  - `idx_m64_artifacts_job_key` on `m64_artifacts(job_id, logical_key)`
- **Streamed Binary Delivery**:
  - `GET /api/v1/jobs/:id/video`, `GET /api/v1/jobs/:id/download`, and `GET /api/v1/artifacts/:id/download` stream directly via `fs.createReadStream` with HTTP `Range` (`206 Partial Content`) support — zero full-file RAM buffering.
  - Verified live downloads: Exp A `1,145,345 B`, Exp B `1,310,675 B`, Exp C `1,209,458 B`, all 3 matching SHA256 100%.
- **Health Probe Caching**: Reuses M6.8 TTL health cache (`?refresh=1` forces live re-probe when explicitly requested).
- **SSE Backpressure**: Bounded ring buffer (500 events), max 64 concurrent SSE streams, 64 KB socket write-buffer guard, automatic disconnect cleanup.
