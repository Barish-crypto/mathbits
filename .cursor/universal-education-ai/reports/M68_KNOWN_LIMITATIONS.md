# M6.8 Known Limitations (Honest Disclosure)

1. **CPU-Only Local Host (GPU/VRAM Metrics `NOT_AVAILABLE`)**:
   - The current host has no NVIDIA/CUDA GPU runtime configured for M4 rendering. M6.8 honestly reports `gpu_utilization_pct`, `vram_used_mb`, and `vram_available_mb` as `value: null`, `status: "NOT_AVAILABLE"` and `infra_gpu_backend` as `NOT_CONFIGURED`. No fake zeros or inferred GPU execution metrics are emitted.
2. **Optional Local Model Runtime (Ollama)**:
   - When Ollama is not running locally, `infra_local_model_runtime` reports `NOT_CONFIGURED` / `UNKNOWN` rather than failing the deterministic M4/M5 production pipeline.
3. **Host-Native External Agent Execution Observability**:
   - External IDE/host agent processes outside the Node.js server cannot be directly traced unless explicit host execution receipts are provided. M6.8 creates trace spans strictly for real observed API, DB, M6, M4, and FFmpeg work.
4. **Per-Process External OS Child CPU Sampling**:
   - Node.js natively measures host CPU deltas (`os.cpus()`) and the server process CPU (`process.cpuUsage()`). Fine-grained CPU percentages for transient short-lived external FFmpeg child processes are not continuously polled per-PID on Windows without OS-level WMI overhead; subprocess counts, durations, and exit codes are measured directly instead.
5. **Single-Host Local SQLite Persistence**:
   - All telemetry, traces, structured logs, incidents, diagnoses, and recovery runs persist locally in SQLite (`reel_factory.db`) + rotated local JSONL files (`outputs/m68_logs/`). Distributed multi-node fleet aggregation is outside the free/local-first M6.8 scope.
6. **Human Review Status**:
   - Automated technical and scientific QC never auto-promote `human_review_status`; it remains honestly `"NOT_VERIFIED"` until a human reviewer approves.
7. **Experiment G Technical QC Verdict Nuance**:
   - In Experiment G (`create-1796851528416-d94f0a`), `scientific_qc_status` passed (`SCIENTIFICALLY_VERIFIED`) and final MP4 integrity passed 5-way SHA256 verification, while `technical_qc_status` reported `PARTIAL` due to M4.3's strict non-human-reviewed check policy — faithfully preserved without inflation.
