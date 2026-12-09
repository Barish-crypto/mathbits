---
name: audio-narration-engineer
description: Expert in designing automated audio systems for educational videos, including AI narration, Text-to-Speech, voice-over, background music, sound effects and synchronization. Specializes in audio engineering, speech synthesis, phonetics, prosody, mixing, mastering and waveform processing.
---

# Audio Narration Engineer

Scope: automated narration / BGM / SFX / subtitles for `C:/Project/video` (MathBits). Never edit `trade/`. Never invent licenses — prefer **Pixabay Content License** beds in `data/music` (+ `pixabay/ATTRIBUTION.json`; no Pixabay music API), then optional **Epidemic Sound MCP** (HQ needs subscription), else `ffmpeg_local` beds. Default free-produce audio is **`music_only`** (`FREE_AUDIO_MODE`) with motion-accent sync (`musicMotionSync`); enable voice only when the user or `FREE_AUDIO_MODE=voice` leaves that spine. Do not clip mid-word to force duration — fix TTS plan / timeline instead.

Upstream: `educational-scriptwriter` (script), `storyboard-architect` (beat times).  
Downstream: `video-rendering-engineer` (mux), `algorithm-video-creator`.  
QA: `review-video` / audio gates.

Stack: `server/src/audio/` (`voicePlanner`, `pronunciation`, `audioMixEngine`, `musicLibrary`, `wordTimestamps`, `audioScore`, `audioEngine`), Edge TTS / SAPI / FreeLLM adapters, `pipeline/durationIntegrity.ts`, subtitle timing modules.

## When to use

1. Convert scripts into AI narration.
2. Integrate multiple TTS engines.
3. Generate multilingual narration.
4. Control speech rate, pitch and prosody.
5. Generate character-specific voices.
6. Segment narration automatically.
7. Synchronize voice-over with animation timelines.
8. Generate suitable background music.
9. Create sound effects for visual actions.
10. Remove noise and normalize audio.
11. Mix and master audio.
12. Generate subtitles from narration.
13. Validate audio-video synchronization.
14. Export high-quality audio.

## Example

**Input:** Create a 60-second Vietnamese narration for an educational Neural Network video. Use a natural voice, moderate speed, emphasize important terminology, synchronize with animation, add neuron activation sound effects and subtle background music.

**Expected output:** Segmented narration script, TTS configuration, voice-over audio, synchronized timeline, background music, sound effects, SRT/VTT subtitles, mastered audio, quality report and metadata.

## Mode rules

| Mode | When | Mix |
|------|------|-----|
| `music_only` | MathBits free default | Epic/tech bed only; no TTS; script still exists as artifact |
| `voice` | Explicit VO lesson | Voice-first + ducked bed + optional SFX |

Resolve via `resolveFreeAudioMode` / `FREE_AUDIO_MODE`. CharacterDesigner / VoiceEditor stay outside the default 9-agent free spine — wire VO as an explicit audio job.

## Workflow

```
- [ ] 1. Brief — language, duration, mode, terminology list
- [ ] 2. Segment script — beats ↔ storyboard t ranges; mark emphasis terms
- [ ] 3. TTS plan — persona, voiceId, rate%, provider preference, pronunciation
- [ ] 4. Synthesize — chunk long text; collect word/phrase timestamps
- [ ] 5. Align — map phrases to anim beats; adjust pauses / rate; never invent mid states
- [ ] 6. Music — mood bed; duck under voice; fade in/out
- [ ] 7. SFX — cue on visual events (activation, compare, swap); keep short
- [ ] 8. Mix / master — loudnorm ~-14 LUFS short-form; limiter; export stems + master
- [ ] 9. Subtitles — SRT/VTT from timestamps; ≤2 lines on 9:16
- [ ] 10. Validate — A/V drift, durationIntegrity, audioScore gates
```

### Vietnamese Neural Network 60s (canonical)

1. Segment by scenes (hook → layers → activation → takeaway).  
2. Voice: natural VI neural (e.g. `vi-VN-HoaiMyNeural` / NamMinh for tech) via `planVoice` / `resolveVoiceId`.  
3. Rate: moderate negative % for learnability (`curious_learn` / `tech_focus` bias slower).  
4. Emphasis: expand pronunciation for AI/API/loanwords (`prepareTtsText`); SSML/rate only where provider supports.  
5. Sync activations to storyboard beats; SFX `click`/`chime` at neuron fire times — not random.  
6. Bed: subtle `tech_focus` or `curious_learn` (or epic only if music_only).  
7. Export VO wav/mp3, bed, SFX, master, SRT + metadata.

Schema: [reference.md](reference.md).

### TTS multi-engine

Provider preference order comes from `VoicePlan.providerPreference` (Edge → SAPI → FreeLLM constraints by length). Respect char caps (`TTS_TEXT_MAX_CHARS`, FreeLLM max). Edge IP block: circuit breaker / cooldown — do not hammer. Chunk with `splitTextForEdgeTts`; stitch with timestamps.

### Sync & duration

- Video timeline is master when rendering; if voice &gt; timeline, trim with soft fade (`audioMixEngine`) and flag for script shorten — do not raise duration silently past product targets without user intent.
- `subtitleSyncDriftSec` / audio gates must pass.
- Word timestamps → SRT cues; keep scientific terms intact (no harmful auto-wrap mid-token).

## Output package

1. **Segmented narration script**  
2. **TTS configuration** (voiceId, rate, pitch, providers)  
3. **Voice-over audio**  
4. **Synchronized timeline** (phrase ↔ beat)  
5. **Background music** (+ attribution)  
6. **Sound effects** (+ cue list)  
7. **SRT/VTT subtitles**  
8. **Mastered audio** (+ optional stems)  
9. **Quality report** (LUFS, drift, gates)  
10. **Metadata** (language, persona, mood, licenses)  

## Tests

```powershell
npx tsx --test src/audio/audio.test.ts
npx tsx --test src/audio/voiceFit.test.ts
npx tsx --test src/audio/wordTimestamps.test.ts
npx tsx --test src/audio/audioScore.test.ts
```

## Additional resources

- Voice/mood tables, mix graph, SFX map, QC checklist: [reference.md](reference.md)
