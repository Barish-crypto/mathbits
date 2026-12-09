# M6 — Subsystem Dependency Graph (Phase A)

```
                 ┌─────────────────────────────────────────┐
                 │  Dashboard (/m6) + REST API (/api/m6/*) │
                 │     + Security & Path/Ownership Guard   │
                 └────────────────────┬────────────────────┘
                                      ↓
        ┌──────────────────────────────────────────────────────────┐
        │         M6 Knowledge-to-Video OS (src/m6/os.ts)          │
        ├──────────────────┬──────────────────┬────────────────────┤
        │ Job Control Plane│ Workflow Engine  │ Resource Scheduler │
        │ (state machine,  │ (DAG, parallel,  │ (CPU/RAM/disk,     │
        │  locks, idemp.)  │  retries, comp.) │  priority, queues) │
        ├──────────────────┼──────────────────┼────────────────────┤
        │ Artifact Registry│ Traceability     │ Template System    │
        │ (SHA256 dedup,   │ (Source→Video    │ (10 versioned      │
        │  versions, DAG)  │  scene lineage)  │  domain templates) │
        ├──────────────────┼──────────────────┼────────────────────┤
        │ Observability    │ Recovery Engine  │ Strategy Reuse     │
        │ (metrics, traces,│ (stale locks,    │ (M5 memory lookup, │
        │  diagnostics)    │  transient retry)│  obsolete filter)  │
        └──────────────────┴────────┬─────────┴────────────────────┘
                                    ↓
         ┌──────────────────────────────────────────────────┐
         │  M5 Autonomous Video Intelligence (src/m5/)      │
         │  (Research, Gaps, Explanation, Memory, QA, Audit)│
         └──────────────────────────┬───────────────────────┘
                                    ↓
         ┌──────────────────────────────────────────────────┐
         │  M4.5 AI Director → M4.3 Orchestrator → M4.4 3D  │
         │  → M4.2 Domain Plugins + Local TTS + FFmpeg/QC   │
         └──────────────────────────────────────────────────┘
```
