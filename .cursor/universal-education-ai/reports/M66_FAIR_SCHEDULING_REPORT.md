# M6.6 Fair Scheduling Report

**Version:** M6.6  
**Date:** 2026-12-09  
**Source:** `video/server/src/m66/fairScheduler.ts` (`rankQueuedJobs`)

## 1. Supported Policies (5/5)

1. **`FIFO`**: Ranks strictly by queue wait duration (`waitMs / 1000`).
2. **`PRIORITY`**: `baseWeight (urgent=4, high=3, normal=2, low=1) + agingBoost`.
3. **`FAIR_SHARE`**: `baseWeight + agingBoost - (activeJobsForOwner * 1.5)` so an owner running active jobs cannot monopolize workers.
4. **`RESOURCE_AWARE`**: Scores whether a job's CPU/RAM budget fits currently available host capacity (`+3.0` fit bonus, `-5.0` overflow penalty) minus size penalty (`max_ram_mb / 2048`).
5. **`DEADLINE_AWARE`**: Adds urgency bonus up to `+10` as `deadline_at` approaches or passes.

## 2. Starvation Prevention & Explainable Decisions

- **Priority Aging:** Every job accrues `+1.0` score per `aging_seconds_per_boost` (default `20s`) waited. Verified in `m66.test.ts`: a `normal` job waiting 120s (`aging_boost = 6.0`) overtakes a newly submitted `high` job (`base = 3`).
- **Persisted Explanations (`m66_scheduler_decisions`):** Every selection and deferral logs `decision_id`, `policy`, `outcome`, `effective_score`, `base_priority_weight`, `aging_boost`, `fairness_penalty`, `queue_wait_ms`, and human-readable `explanation`.
- **Live Experiment B Proof (`batch-1796829146602-b70f1e`):**
  - `sdec-1796829146643-04a1df`: `m6-1796829146610-f570e8` (`high`, score `3.002`, active=`0`)
  - `sdec-1796829146682-3d170b`: `m6-1796829146619-3abe93` (`normal`, score `0.503`, owner penalty `-1.5` with active=`1`)
  - `sdec-1796829147573-c10b3a`: `m6-1796829146628-e95c3f` (`normal`, score `0.547`, waited `944ms`, aging `+0.047`)
