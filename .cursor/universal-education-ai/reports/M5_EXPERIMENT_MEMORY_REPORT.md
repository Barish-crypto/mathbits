# M5 — Experiment & Knowledge Memory Report (Phase I)

**Source:** `C:/Project/video/server/src/m5/experimentMemory.ts`  
**Persistent Store:** `C:/Project/video/server/outputs/m5/memory/experiments.json`

## 1. Capabilities
- Append-only versioned persistence: re-running an experiment for the same `experimentId` increments `memoryVersion` (`1, 2, ...`) while preserving every historical record verbatim.
- Failed and blocked experiments are **permanently preserved** for failure-pattern analysis (`getKnownFailurePatterns()`).
- Supports search by topic substring, `domainId`, and `outcome` (`search(...)`), plus lookup of validated production configs (`findValidatedConfigForDomain`).

## 2. Live & Test Evidence
- **Unit tests:** confirmed `memoryVersion` increments (`1 -> 2`) without overwriting, failed record with `subtitle_overlap` stays retrievable via `getKnownFailurePatterns()`, and both `COMPLETED` + `BLOCKED` workflow runs are recorded.
- **Live runs (`outputs/m5/memory/experiments.json`):** `3` live experiment records persisted (`exp-mathematics-derivative_tangent`, `exp-physics-energy_conservation`, `exp-biology-photosynthesis`) with exact SHA256 hashes, resource telemetry, and evidence-backed lessons.
