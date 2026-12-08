# Educational Scriptwriter — reference

## Platform timing (guides)

| Format | Duration | Hook window | Notes |
|--------|----------|-------------|-------|
| TikTok / Shorts | 15–60s | 0–3s | One objective; hard cut takeaways |
| MathBits free | 20–25s (typ. 22) | visual beat 0–2s | Default `music_only` — no TTS |
| Mid-form | 2–8 min | per-module | Checkpoint questions |
| Long lesson | 8–20 min | cold open + act outs | Series bridges |

Spoken pace: draft VO, then read aloud; trim until comfortable without rush.

## Scene sheet template

```markdown
### Scene N — [Beat name] (t = a–b s)
- **Objective:** …
- **VO:** …
- **On-screen:** …
- **Anim:** … (layout/highlights/camera; 2D vs true_3d honest)
- **Example data:** …
```

## Hook checklist

- [ ] Topic recognizable in first line  
- [ ] Curiosity or concrete problem (not fearmongering)  
- [ ] Length ~18–85 chars for short hooks when possible  
- [ ] No fake guarantees / “shocking” / unsourced %  
- [ ] Works in target language (VI/EN) without calques  

MathBits: `generateHooks` / `selectBestHook` in `hookEngine.ts`.

## Binary Search — beginner 60s spine

| t (s) | Beat | VO intent | Anim |
|------|------|-----------|------|
| 0–3 | Hook | “Sorted list — find a number without checking every box” | Full cells; target HUD |
| 3–10 | Setup | Phone-book / high-low metaphor; show sorted array | Highlight sorted order |
| 10–40 | Demo | Mid compare; discard half; repeat | lo/mid/hi markers (engine) |
| 40–50 | Name + rule | “That’s Binary Search — needs sorted data” | Dim discarded; focus path |
| 50–58 | Takeaway | Why log₂ steps matter (lightly) | Optional step counter |
| 58–60 | CTA | “Try the next search puzzle / follow for structures” | End card |

Align demo numbers with `BINARY_SEARCH_DEMO_*` when producing in MathBits.

## Level adaptation

| Level | Language | Example style |
|-------|----------|---------------|
| beginner | everyday words | physical metaphor first |
| intermediate | standard terms | formula after demo |
| advanced | precise jargon OK | edge cases + complexity |
| research | cite variants | open questions, tradeoffs |

## Thought experiment pattern

1. Setup world + constraints  
2. Ask what must happen  
3. Reveal consequence  
4. Map to formal concept  
5. Flag where real world differs  

## Quiz / comprehension

- 1–3 questions per short; more per long module.  
- Prefer application (“what’s mid if …”) over trivia.  
- Provide correct answer + one-line why in an answer key appendix (not always on-screen).

## Series bible (connected videos)

Track per series:

- Through-line character or recurring board chrome  
- Continuity of notation (same variable names)  
- “Previously” one-liner + “Next” teaser  
- Difficulty ladder document  
- Glossary of introduced terms  

## CTA guidance

Suitable: follow for next structure, save for revision, comment a guess, watch part 2.  
Avoid: fake urgency, unrelated promo, multi-ask spam.

## Handoff map

| Script field | Consumer |
|--------------|----------|
| Objectives / level | all domain skills |
| Anim directions | animator / 3d-motion-designer |
| VO + t ranges | TTS / subtitle pipeline (off music_only) |
| On-screen | board captions / SRT |
| Hook | `hookEngine` / Create topic framing |
| Full package | `algorithm-video-creator` produce |
