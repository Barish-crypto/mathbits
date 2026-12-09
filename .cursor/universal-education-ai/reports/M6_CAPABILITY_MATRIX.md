# M6 — System Capability Matrix (Phase A Pre-M6 Baseline)

**Date:** 2026-12-09

| Capability Area | Pre-M6 Status | Target M6 Status | Notes / Honesty Boundary |
|-----------------|---------------|------------------|--------------------------|
| M1–M2.2 Skill Registry & Host Bridge | `IMPLEMENTED` | `IMPLEMENTED` (preserved) | 15 canonical skills; Node cannot natively invoke Cursor Task (`realHostSubagent: false`). |
| M3 Universal Knowledge Engine | `IMPLEMENTED` | `IMPLEMENTED` (integrated) | Local consulted sources, versioned claims, CONTESTED preservation. |
| M4.1–M4.5 Video Production & AI Director | `IMPLEMENTED` | `IMPLEMENTED` (extended for Fourier, EM Induction, Neural Learning) | CPU-only rendering (`gpuUsed: false`), FREE/LOCAL-FIRST (`$0.00`). |
| M5 Research, Gaps, Explanation, Memory, QA | `IMPLEMENTED` | `IMPLEMENTED` (integrated into M6 OS) | Local deterministic grounding; external web academic APIs `UNSUPPORTED`. |
| M6 Unified Job Control Plane | `UNSUPPORTED` | `IMPLEMENTED` | 10-stage lifecycle + 8 alternative states, idempotency, locking, audit events. |
| M6 Universal DAG Workflow Engine | `UNSUPPORTED` | `IMPLEMENTED` | Acyclic validation, conditional + parallel waves, retries, timeouts, compensation. |
| M6 Central Resource Scheduler | `UNSUPPORTED` | `IMPLEMENTED` | Measured `os` CPU/RAM/disk reservations, bounded concurrency, priority/fairness, backpressure. |
| M6 Universal Artifact Registry | `UNSUPPORTED` | `IMPLEMENTED` | Content-addressed SHA256 deduplication, versioned immutability, dependency DAG, integrity check. |
| M6 End-to-End Knowledge Traceability | `PARTIAL` | `IMPLEMENTED` | Full 10-link `SOURCE -> FINAL VIDEO` lineage with per-scene unsupported claim flagging. |
| M6 Multi-Job Isolated Execution | `UNSUPPORTED` | `IMPLEMENTED` | Per-job workDirs, locks, failure & cancellation isolation, bounded parallel/queued execution. |
| M6 Production Template System (10 Categories) | `UNSUPPORTED` | `IMPLEMENTED` | 10 versioned templates with honest `domainSupportStatus` (`IMPLEMENTED` / `PARTIAL` / `UNSUPPORTED`). |
| M6 Centralized Observability & Recovery | `PARTIAL` | `IMPLEMENTED` | Runtime metrics, traces, diagnostic bundles, stale lock release, transient retry (never retries permanent scientific blockers). |
| M6 Security & Path/Ownership Isolation | `PARTIAL` | `IMPLEMENTED` | AuthZ, job ownership, strict path-traversal rejection, secret redaction in logs, command-safety validation. |
| External Audience Analytics / Paid APIs / Publishing | `UNSUPPORTED` | `UNSUPPORTED` (by policy) | Explicitly blocked; human QA remains `NOT_VERIFIED`. |
