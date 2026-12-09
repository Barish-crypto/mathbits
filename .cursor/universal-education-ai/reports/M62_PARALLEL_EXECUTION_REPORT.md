# M6.2 Bounded Parallel Execution Report (Phase E)

**Source:** `C:/Project/video/server/src/m62/workflowEngine.ts`  
**Tests:** `src/m62/m62.test.ts` ("enforces max_concurrency cap across parallel branches, avoids duplicates, and supports conditional skip")

## Concurrency Control & Safety

- Replaces unbounded `Promise.all` with an explicit active-promise worker pool strictly capped at `max_concurrency` (`capacity = max_concurrency - runningPromises.size`, scheduling via `Promise.race` as slots free up).
- Deduplication set (`dispatched`) ensures no node can ever be dispatched twice concurrently.
- When `allow_parallel === false` or `max_concurrency === 1`, the engine cleanly activates `SEQUENTIAL_FALLBACK` and emits a `SEQUENTIAL_FALLBACK_ACTIVATED` event.
- **Unit Proof**: 4 parallel nodes (`p1..p4`) with `max_concurrency = 2` observed `maxObservedConcurrency === 2` (never 3 or 4) and `callCounts[id] === 1` for every executed node.
- **Live Phase O Proof**: All 3 live workflows (`wf-tpl-mathematics-v1`, `wf-tpl-physics-v1`, `wf-tpl-computer-science-v1`) executed Wave 3 (`domain_analysis ∥ research_collection`) in `PARALLEL_BOUNDED` mode (`max_concurrency = 2`), joined cleanly at `evidence_validation`.
