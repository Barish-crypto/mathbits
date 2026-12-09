# M6.8 — Observability & Recovery Gap Analysis

**Date:** 2026-12-10

| Required M6.8 Capability | Pre-M6.8 State | Gap Severity | M6.8 Implementation Plan |
|---|---|---|---|
| **Unified `TelemetryEvent` Store** | Fragmented (`os_telemetry.jsonl`, M6.1 audit, M6.2 events) | High | Add append-only SQLite `m68_telemetry_events` bridging M6.1/M6.2/M6.4/M6.7.1/M4 with full schema |
| **End-to-End Distributed Tracing** | Missing | High | Add `m68_trace_spans` with `trace_id`, `correlation_id`, `span_id`, `parent_span_id`, queue vs exec timing |
| **System & Resource Metrics (`MEASURED`/`UNKNOWN`/`NOT_AVAILABLE`)** | RAM & CPU core count only | High | Add real CPU utilization sampling, disk capacity (`fs.statfsSync`), artifact storage bytes, honest GPU `NOT_AVAILABLE`, process counts |
| **M4 Per-Stage Production Metrics** | Scattered in M4.3 JSON files | High | Record real per-stage metrics across Research, Script, Visualization, Animation, Audio, Subtitles, Rendering, and separate QC axes |
| **Searchable Secret-Redacted Structured Logging** | Unindexed JSONL, 3 levels | Medium | Add SQLite `m68_structured_logs` (`DEBUG`–`CRITICAL`), multi-field search, rotation/retention cap, duplicate window, strict secret redaction |
| **Multi-Layer Health Monitoring** | Single RAM check (`HEALTHY`/`DEGRADED`) | High | Probe all 7 M6 + 11 M4 + 9 Infrastructure checks separating alive/responsive/dependency/capability with timeouts & TTL cache |
| **Incident Management Lifecycle** | Missing | High | Add `m68_incidents` (`DETECTED`→`CLOSED`, `P0`–`P3`), correlation preserving recurring occurrences, resolution evidence |
| **Evidence-Based Root Cause Analysis** | Simple regex (`classifyRetryableFailure`) | High | Add 20-category deterministic evidence-based RCA engine (`CONFIRMED`/`STRONGLY_SUSPECTED`/`POSSIBLE`/`UNKNOWN`) |
| **Safe Bounded Autonomous Recovery** | Stale-lock sweep only | Critical | Add 8-gate policy engine with exponential backoff + jitter + cooldown, checkpoint/node recovery, stale-attempt rejection, hard scientific/artifact immutability guards |
| **Resource Pressure Protection** | Static `minFreeRamMb` throw | High | Add configurable thresholds + hysteresis + cooldown + admission control + concurrency throttling + expired lease cleanup |
| **Create & Ops Dashboard Integration** | No M6.8 panels on `/create` or `/m6` | High | Surface live M6.8 recovery/incidents/trace/resources in `CreateUnifiedStudio.tsx` + build 15-view `M68ObservabilityPanel.tsx` on `/m6` |
