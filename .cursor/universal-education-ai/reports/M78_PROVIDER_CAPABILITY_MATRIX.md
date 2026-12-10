# M7.8 Provider Capability Matrix

**Probed Date:** 2026-12-10  
**Host:** `win32-x64` (Windows 10.0.19045), CPU-local execution (`gpuAccelerationClaimed = false`).

---

## 1. Verified Installed Providers & Voice Inventory

| Provider | Status | Mode | Voices Probed | Languages | Measured Latency | Limitations |
|---|---|---|---|---|---:|---|
| **`edge_tts`** | `AVAILABLE` | Free neural TTS (online) | `en-US-JennyNeural`, `en-US-GuyNeural`, `en-US-AriaNeural`, `vi-VN-HoaiMyNeural`, `vi-VN-NamMinhNeural` | `en`, `vi` | `2020–2913 ms` (live) | Requires outbound internet; naturalness `NOT_VERIFIED` without human listening |
| **`sapi_tts`** | `AVAILABLE` | Offline local Windows SAPI | `Microsoft David Desktop` (en-US Male), `Microsoft Zira Desktop` (en-US Female) | `en` | `~450–700 ms` (local) | Desktop concatenative quality; English only on this host |
| **`ffmpeg_local`** | `AVAILABLE` | Local FFmpeg 9.1 `lavfi` + `amix` + `loudnorm` + `ebur128` | Procedural music beds & tonal SFX/sonification | N/A | `<500 ms` | Procedural synthesis (not orchestral recordings); 100% project-owned free license |

---

## 2. Unsupported / Unconfigured Providers (Never Fabricated)

| Provider / Capability | Status | Reason |
|---|---|---|
| `piper` | `UNSUPPORTED` | Python `piper` package not installed |
| `kokoro` | `UNSUPPORTED` | Python `kokoro` package not installed |
| `elevenlabs` | `NOT_CONFIGURED` | Paid cloud API disabled by free/local-first policy |
| `whisper_asr` | `UNSUPPORTED` | No local Whisper ASR model configured |
| `lip_sync` | `UNSUPPORTED` | No lip-sync validator installed |

---

## 3. Fallback Policy

`edge_tts` (primary for `en`/`vi`) → `sapi_tts` (offline local fallback for `en` only; **never silently switches language** if `vi` or another language is unavailable) → `BLOCKED` if no valid provider exists. Every fallback event is recorded in `plan.providerSelection.fallbackEvents`.
