# M6 Resource Scheduler Report (Phase D)

**Source:** `C:/Project/video/server/src/m6/resourceScheduler.ts`  
**Tests:** `src/m6/m6.test.ts` ("Phase D — Resource Scheduler")

## 1. Measured Host Telemetry (Zero Fabricated Metrics)

`measureHostResources()` reads real runtime values via `node:os` and `process.memoryUsage()`:
- Measured during Phase N live batch:
  - `cpuCores`: **28**
  - `totalRamMb`: **65,372 MB**
  - `freeRamMb`: **42,633 MB** (`usedRamMb: 22,739 MB`)
  - `processRssMb`: **248 MB**
  - `gpuAvailable`: **`false`** (`"CPU-only local execution; GPU acceleration UNSUPPORTED"`) — never claims GPU acceleration while executing on CPU.

## 2. Scheduling Policy & Backpressure

- Separate bounded pools for `job` leases (`maxConcurrentJobs`) and `render` leases (`maxConcurrentRenders`).
- Priority weights (`urgent=4`, `high=3`, `normal=2`, `low=1`) plus starvation-preventing aging (`+1` priority per 30s queued).
- Backpressure rejects new acquisitions when `freeRamMb < minFreeRamMb` or `queue.length >= maxQueueDepth`, incrementing `totalRejectedBackpressure`.
- Cancellation (`cancelQueued(jobId)`) removes queued waiters cleanly without leaking slots.

## 3. Live Concurrency & Fair Queueing Evidence (Phase N)

Batch configuration: `maxConcurrentJobs: 3`, `maxConcurrentRenders: 2`, `maxQueueDepth: 8`, `minFreeRamMb: 256`.

| Job | Priority | Render Slot Wait (`queueWaitMs`) | Execution Duration | Behavior Verified |
|---|---|---|---|---|
| Job A (`m6-1796824597956-1cb790`) | `high` | **0 ms** | 68,510 ms | Acquired render slot #1 immediately |
| Job B (`m6-1796824597962-6f9bd2`) | `normal` | **0 ms** | 120,708 ms | Acquired render slot #2 concurrently |
| Job C (`m6-1796824597966-05a852`) | `low` | **68,253 ms** | 147,895 ms | Queued cleanly behind slots #1–#2; dispatched immediately when Job A released slot #1 |

Total batch wall time: **147,909 ms** (vs ~268s sequential sum), `totalCompletedLeases: 6` (3 job + 3 render), `activeJobLeases: []`, `activeRenderLeases: []` at completion (0 leaks).
