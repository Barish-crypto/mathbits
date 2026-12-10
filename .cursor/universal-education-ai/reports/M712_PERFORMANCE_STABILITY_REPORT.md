# M7.12 — Performance & Stability Report

**Date:** 2026-12-10  
**Host:** `win32` (28 logical CPUs, 65,372 MB total RAM)  
**Evidence:** `C:/Project/video/server/data/m712_acceptance/m712_live_evidence.json` + M6.6/M6.8/M6.10 test runs

| Metric | Value | Status |
|---|---|---|
| Total Host RAM | 65,372 MB | `MEASURED` |
| Free Host RAM (post-run) | 41,800 MB | `MEASURED` |
| Node Process RSS (start → end of 15-scenario + 6-video run) | 137 MB → 191 MB (+54 MB) | `MEASURED` |
| Logical CPUs | 28 | `MEASURED` |
| GPU Utilization / VRAM | No GPU accelerator bound (CPU software render active) | `NOT_AVAILABLE` |
| Full One-Click Video Duration (52s 1080×1920 MP4) | 25.6s – 29.6s typical (50.4s with live Edge-TTS → SAPI fallback) | `MEASURED` |
| Total Wall Time (Phase H + 6 full MP4 renders) | 206.4s (3m 26s) | `MEASURED` |
| Final MP4 Storage per 52s Video | 1.68 MB – 2.15 MB | `MEASURED` |
| Failure Rate (Phase I 6-topic full video) | 0 / 6 (0.0%) | `MEASURED` |
| Transient Provider Fallback (Chemistry `edge-tts` error) | 1 / 6 automatically recovered via local `SAPI TTS` | `MEASURED` |
| Multi-Job Isolation, Reconnect, Restart Recovery | Verified via `m66.test.ts`, `m68.test.ts`, `m671.test.ts`, `m712-acceptance-audit.mts` | `MEASURED` |
