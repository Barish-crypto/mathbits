# M8.10 — Failure Recovery, Cancellation & Quality Gating

## 1. Failure Classification & Behavior

| Failure Class | Example | System Behavior |
|---|---|---|
| **Input Security / Validation** | Empty topic, `<script>`, prompt injection | Fails immediately at `input_validation` (`SECURITY_INPUT_BLOCKED` / `VALIDATION_ERROR`). |
| **Optional Audio Degradation** | TTS unavailable / `simulateAudioFailure: true` | `audio_subtitle_generation` completes as `COMPLETED_WITH_WARNING`; text & synchronized subtitles remain intact; experience completes cleanly with visible warning. |
| **Core Model / Engine Failure** | `simulateCoreModelFailure: true` | Retries once safely; if still failing, job terminates as `FAILED` with no version persisted and no false READY status. |
| **Low-Risk Auto-Fixable Defect** | Subtitle exceeding scene duration, invalid SI unit (`"miles/hour"`) | M8.8 bounded repair (`maxIterations = 3`) fixes the defect and independently revalidates to `APPROVED` (`COMPLETED`). |
| **Critical Semantic / Scientific Blocker** | Neural-network poison inside `"Thuật toán Bitcoin"` | Hard `BLOCKED` (`QUALITY_GATE_BLOCKED`); `preview_and_export_prep` is `BLOCKED`; all M8.9 export buttons remain locked (`ready: false`); cannot be bypassed. |
| **User Cancellation** | `POST /jobs/{id}/cancel` or mid-stage cancel | Stops cleanly before dependent stages run, records `CANCELLED` stage & job status. |
| **Cross-Tenant / RBAC Violation** | Viewer mutation or Bob accessing Alice's job/version | Returns `403 PERMISSION_DENIED` via M6.9 + `assertTenantOwnership`. |
