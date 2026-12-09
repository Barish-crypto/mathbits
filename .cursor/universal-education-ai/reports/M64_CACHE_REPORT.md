# M6.4 Cache & Reuse Report (Phase K)

**Source:** `C:/Project/video/server/src/m64/registry.ts` (`putCache`, `checkCache`, `invalidateCache`, `getCacheStats`)  
**Tests:** `src/m64/m64.test.ts` ("enforces lifecycle transitions, referenced-artifact deletion protection, and 5-condition cache validation")

## 5-Condition Strict Cache Invariants Enforced

A cache hit returns `hit: true` **only** when all 5 checks pass:
1. Input dependency hashes match exactly (`input_dependency_hashes`).
2. Configuration hash matches (`config_hash`).
3. Live on-disk SHA256 verification (`verifyArtifact`) returns `VERIFIED`.
4. Producer and `producer_version` match.
5. Required semantic/scientific `validation_status` matches.

## Verified Fault Behavior & M6.0/M6.3 Scheduler Integration

- Mutating `config_hash` returns `hit: false` (`Configuration hash mismatch`).
- Tampering with the cached blob on disk returns `hit: false`, logs `Integrity verification failed (MISMATCH)`, and automatically invalidates the cache entry.
- `getCacheStats()` surfaces real `M6ResourceScheduler.getSnapshot().host.freeRamMb` alongside hit/miss/invalidation counters and configured `max_cache_bytes`.
