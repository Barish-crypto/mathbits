# MILESTONE 14 — Audio Intelligence Engine

**Updated:** 2026-12-06 ~09:00 Asia/Saigon (UTC+7)  
**Branch:** `cursor/wire-free-12-agent-pipeline-3cb0` — **commit local only, not pushed**  
**Cost:** `$0` · `COST_MODE=free_only` · `spentCents=0` · no TikTok publish / no deploy

## Security ancestry verification (inspected, not assumed)

All of the following are **ancestors of HEAD** (`git merge-base --is-ancestor` → 0):

| Commit | Topic |
|--------|--------|
| `d0aa11b` | nightly hardening AuthN JWT SigV4 pipeline OAuth |
| `1d853bd` | multi-tenant AuthZ, CORS/secrets, render retry UX |
| `9186e7d` | P0 block demo admin mint; harden AuthZ leaks |
| `ae97309` | production-safe DEMO_AUTH default off |
| `805bad8` | SECURITY + MULTI_TENANT docs |
| `a00a447` | M13 Visual Intelligence |

**No reset / rebase / discard performed.** No missing security hardening commits detected on this branch relative to the documented M7–M13 hardening chain.

## Verdict

**Audio Intelligence Engine landed and verified locally.** Voice planning (VN/EN selection, pacing, pronunciation) → free TTS (edge-tts → FreeLLM `/audio/speech` → SAPI) → mood BGM with attribution → voice-first ducking + loudnorm + limiter → phrase/word timestamps → audio quality gates (fail ≠ success). **3/3 real samples** produced.

## Delivered

| Area | Status | Notes |
|------|--------|-------|
| Voice selection by content | ✅ | tech→male neural, education/product→warm female |
| Pacing / pauses / pronunciation | ✅ | VN expansions (API/AI/WASM…), pause markers |
| Word/phrase timestamps | ✅ | edge VTT when available; proportional grapheme fallback |
| Mood BGM + attribution | ✅ | FFmpeg lavfi beds; project-owned commercial-safe |
| Voice-first mix | ✅ | sidechain duck + loudnorm −14 LUFS + alimiter + fades |
| FreeLLM audio discovery | ✅ | `/audio/speech` live; ready models tagged audio/omni listed on dashboard (not claimed as TTS unless speech works) |
| Free TTS fallback + quotas | ✅ | edge_tts → freellmapi → sapi_tts; ElevenLabs blocked under free_only |
| Subtitle sync + VN diacritics | ✅ | phrase cues + words.json; safe MarginV/L/R |
| Audio quality gates | ✅ | silence, clipping, missing voice, loudness path, duration, sub sync |
| Dashboard `/audio` | ✅ | providers, FreeLLM discovery, voice plan preview |
| Tests | ✅ | **200/200** + server `tsc` 0 |
| Preserve BE/FE/DB | ✅ | No DB wipe |

## FreeLLM audio capability (actual discovery)

- Endpoint used: `POST /v1/audio/speech` (OpenAI-compatible) — **live success** on samples (`provider=freellmapi`, voice `alloy`).
- Ready model list includes audio/omni-tagged ids (e.g. `ellm-qwen2-audio`, `*-omni*`, `*-musica`) — surfaced on `/api/audio/status` as discovery hints; **chat models are not fabricated as TTS**.
- edge-tts preferred first; this environment’s CLI rejected `--write-subtitles` on first try → automatic retry without VTT + FreeLLM fallback (still free). Adapter now retries without subtitle flag.

## Sample videos (inspected)

| Category | Job | Audio | Visual | Success |
|----------|-----|-------|--------|---------|
| tech_explainer | `job-free-1796521772546` | **100** | 84 | true |
| educational_facts | `job-free-1796521937675` | **100** | 81 | true |
| product_showcase | `job-free-1796522002719` | **100** | 84 | true |

Paths: `server/outputs/free/<jobId>/final.mp4`  
JSON: `server/outputs/free/m14-audio-report.json`  
Per-job: `audio_report.json`, `audio_plan.json`, `words.json`, `subs.srt`

## Architecture (new)

```
server/src/audio/
  types.ts · voicePlanner.ts · pronunciation.ts · wordTimestamps.ts
  musicLibrary.ts · audioMixEngine.ts · audioScore.ts · audioEngine.ts · audio.test.ts
```

Wired into `freeLivePipeline` before visuals; QA requires **visualPassed ∧ audioPassed**.

## Rules followed

- $0 / free_only · no paid silent fallback · no fabricate provider success  
- No push · no publish · no deploy  
- DB preserved · security commits retained  

## Residual

- Prefer edge-tts VTT when CLI supports `--write-subtitles` (retry path OK)  
- FreeLLM speech voice `alloy` is English-leaning; for Vietnamese production prefer edge `vi-VN-*` when edge-tts succeeds  
- ElevenLabs remains catalog-visible but **blocked** under free_only  
