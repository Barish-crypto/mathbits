# 11 — Resource and Performance Report

## Host Hardware & Runtime Profile
- **CPU:** Intel Xeon E5-2680 v4 @ 2.40 GHz (14 physical cores / 28 logical processors)
- **RAM:** 63.84 GB total / 42.95 GB free at campaign start
- **Disk (`C:`):** 606.41 GB free
- **FFmpeg:** 9.1 full build (`Gyan.FFmpeg`)
- **Node.js:** v24.22.1

## Concurrency & Performance Discipline
- **Bounded Concurrency:** Capped parallel subagents at `6` (staged waves 6 + 6 + 5 for Layer A, 4 for Layer B).
- **Performance Improvements Applied:**
  - Purged 10 hot-path `fetch('http://127.0.0.1:7321/ingest/...')` calls that previously fired dead localhost HTTP requests on every rendered frame/poll.
  - Short-circuited `findCuratedStemSpec()` in `m810/skillRouter.ts` above `buildCanonicalSemanticContext` / `planM83RenderMode`.
  - Eliminated redundant re-runs of already-resolved issues within `m88/repairLoop.ts`.
- **Zero Paid Services:** 100% local/free execution (`$0.00`).
