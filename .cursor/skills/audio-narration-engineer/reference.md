# Audio Narration Engineer — reference

## Implementation map

| Piece | Path |
|-------|------|
| Types / plans | `video/server/src/audio/types.ts` |
| Voice plan | `video/server/src/audio/voicePlanner.ts` |
| Pronunciation | `video/server/src/audio/pronunciation.ts` |
| Mix / duck / loudnorm | `video/server/src/audio/audioMixEngine.ts` |
| Music / SFX lavfi + files | `video/server/src/audio/musicLibrary.ts` |
| Word/phrase times | `video/server/src/audio/wordTimestamps.ts` |
| Quality gates | `video/server/src/audio/audioScore.ts` |
| Orchestration | `video/server/src/audio/audioEngine.ts` |
| Edge TTS adapter | `video/server/src/providers/adapters/edgeTtsAdapter.ts` |
| Duration vs picture | `video/server/src/pipeline/durationIntegrity.ts` |

## Free audio mode

```text
FREE_AUDIO_MODE unset → music_only
FREE_AUDIO_MODE=voice|tts|voiceover → voice
```

`musicLeadVolume()` for music_only; voice mixes keep beds ~0.07 with ducking.

## Personas → default voices

| Persona | VI | EN |
|---------|----|----|
| warm_female | `vi-VN-HoaiMyNeural` (`EDGE_TTS_VOICE_VI`) | `en-US-JennyNeural` |
| clear_male | `vi-VN-NamMinhNeural` (`EDGE_TTS_VOICE_VI_MALE`) | `en-US-GuyNeural` |
| neutral | warm_female defaults | Jenny |

Override via env. Tech mood → clear_male; learn/curious → warmer + slower rate.

## Mood → rate bias (Edge %)

| Mood | Typical ratePercent |
|------|---------------------|
| energetic_hook | -4 |
| product_bright | -8 |
| calm_facts | -8 |
| tech_focus | -10 |
| curious_learn | -12 |

`formatEdgeRate` must keep signed tokens (`-4%`, `+0%`).

## Music beds

| Mood | Style notes |
|------|-------------|
| epic_trend | Default MathBits music_only energy bed / seeded mp3 |
| tech_focus | Low sine stack; quiet under VO |
| curious_learn / calm_facts | Soft pads + fades |
| product_bright / energetic_hook | Brighter pulse |

Attribution: `ffmpeg_local` project-owned unless using seeded file with recorded license. Commercial-safe only.

## SFX plan

```json
{ "atSec": 12.4, "kind": "click", "durationSec": 0.25 }
```

Kinds: `whoosh` | `click` | `chime` | `none`. Clamp duration ~0.12–1.2s. Cue to visual events (neuron on, compare, swap, goal reach).

## Mix graph (voice mode)

```text
voice → format
music → volume → (sidechain duck from voice)
     → amix → loudnorm(I≈-14, TP≈-1.5) → alimiter → afade in/out → [aout]
```

`voiceMusicTailSec`: bed may extend ≤1s past short voice toward timeline — not a substitute for failed TTS length.

## Subtitle export

1. Prefer `WordTimestamp` / `PhraseTimestamp` from TTS result.  
2. Group into cues ≤2 lines; break on phrase ends.  
3. Emit `.srt` and/or `.vtt`.  
4. Burn-in optional (renderer); side-car preferred for QA iteration.  
5. Drift: `subtitleSyncDriftSec` within audioScore thresholds.

## Vietnamese NN 60s package sketch

```yaml
language: vi
mode: voice
timelineSec: 60
persona: warm_female  # or clear_male if tech_focus
voiceId: vi-VN-HoaiMyNeural
ratePercent: -10
emphasis: [nơ-ron, tầng ẩn, lan truyền thẳng, gradient]
segments:
  - { t: [0, 5], id: hook }
  - { t: [5, 20], id: architecture }
  - { t: [20, 45], id: forward_activation }
  - { t: [45, 55], id: takeaway }
  - { t: [55, 60], id: cta }
sfx:
  - { atSec: 22.0, kind: click }   # first layer fire
  - { atSec: 28.5, kind: click }
  - { atSec: 35.0, kind: chime }   # output
music: { mood: tech_focus, duckUnderVoice: true }
master: { targetLufs: -14, limiter: true }
```

## QC checklist

- [ ] Mode matches product intent (music_only vs voice)  
- [ ] Spoken words ≈ script (no collapsed hook-only body)  
- [ ] No mid-word cutoff vs ffprobe duration  
- [ ] Bed ducked; voice intelligible  
- [ ] SFX aligned to anim events  
- [ ] SRT readable on 9:16  
- [ ] Attribution / license metadata present  
- [ ] audioScore / durationIntegrity pass  

## Provider failure notes

- Edge IP block / circuit open → cooldown; try SAPI or recorded fallback; report provider used in metadata.  
- FreeLLM TTS length limits → prefer SAPI/Edge chunking for 60–90s.  
- Never print API keys.
