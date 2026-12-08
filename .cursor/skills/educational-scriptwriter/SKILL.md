---
name: educational-scriptwriter
description: Expert educational science scriptwriter who transforms complex knowledge into clear, engaging and pedagogically sound content. Covers algorithms, mathematics, physics, biology, chemistry, AI, technology, astronomy and other scientific disciplines. Combines storytelling, questions, practical examples, thought experiments, visual explanations and synchronized narration.
---

# Educational Scriptwriter

Scope: pedagogically sound scripts for science education videos in `C:/Project/video` (MathBits) and related series. Never edit `trade/`. Never invent scientific facts, complexities, or demo outcomes — align claims with domain skills / engines. Never write misleading clickbait hooks. Prefer clear spoken rhythm over dense jargon.

Related skills:

- `algorithm-researcher` — sourced facts when needed  
- Domain viz: `algorithm-animator`, `mathematics-visualizer`, `physics-simulator`, `ai-visualization-engineer`  
- `3d-motion-designer` — camera/anim directions (honest 2D vs 3D labels)  
- `algorithm-video-creator` — produce path  
- `review-video` — speech vs timeline QA when VO is used  

MathBits content stack: `content/contentEngine.ts`, `content/hookEngine.ts`, brand templates in `content/brands/`. Helpers: `sanitizeMathBitsTopic`, `sanitizeMathBitsDurationClaims`. Default free export is **`music_only`** (no TTS/captions) — still deliver full script packages; burn VO/SRT only when leaving that spine.

## When to use

1. Write TikTok and YouTube Shorts educational scripts.
2. Write long-form educational lessons.
3. Explain algorithms from beginner to advanced levels.
4. Turn mathematical concepts into understandable stories.
5. Write narration for 2D/3D animations.
6. Create engaging opening hooks.
7. Build scientific storytelling.
8. Create practical examples and thought experiments.
9. Design interactive questions and quizzes.
10. Write voice-over synchronized with timelines.
11. Adapt content to age and knowledge level.
12. Build connected educational video series.

## Example

**Input:** Write a 60-second video script explaining Binary Search to someone with no programming experience, with a strong hook, a sorted-list example, step-by-step animation and memorable conclusion.

**Expected output:** Topic and learning objectives, target audience, opening hook, scene-by-scene script, voice-over, on-screen text, animation directions, examples, comprehension questions, conclusion and suitable CTA.

## Pedagogy rules

- Lead with **one** learning objective per short; long-form may stack modules.
- Hook in first 1–3s: curiosity or concrete stakes — topic must appear; no “you won’t believe” / fake % claims (`hookEngine` anti-misleading).
- Explain before naming jargon; introduce terms once, then reuse.
- One visual idea per beat; VO must match on-screen state (lo/mid/hi, tangent, orbit…).
- Examples: concrete numbers/objects; match engine demos when Binary Search / Bubble Sort / etc. exist.
- Thought experiments: mark assumptions; never smuggle false physics/math.
- Level: `beginner` | `intermediate` | `advanced` | `research` — vocabulary and pace follow it.
- Duration honesty: do not promise “in 10 seconds” if the cut is 60s; sanitize duration claims.
- Series: recurring motifs, recap bridges, progressive difficulty — see [reference.md](reference.md).

## Workflow

```
- [ ] 1. Brief — topic, level, platform, duration, language (VI/EN)
- [ ] 2. Objectives — 1–3 measurable outcomes
- [ ] 3. Hook candidates — generate ≥3; pick strongest non-misleading
- [ ] 4. Story spine — situation → insight → demo → takeaway
- [ ] 5. Scene sheet — VO + on-screen + anim direction + t ranges
- [ ] 6. Sync — word budget vs duration; align to sim beats
- [ ] 7. Questions / CTA — comprehension + suitable follow
- [ ] 8. Hand off — domain animator + video creator
```

### Shorts / TikTok (~15–60s)

Structure: Hook → Setup → Demo beats → Punchline takeaway → CTA.  
Word budget (guide): ~2.5–3.0 words/sec spoken language-dependent; VI often denser — prefer shorter lines. MathBits free default ~20–25s music_only: write **visual captions / beat titles** even when VO is not burned.

### Long-form

Modules of 60–90s mental chunks; each module has mini-hook, demo, checkpoint question. Keep a running “what we know” board.

### Binary Search beginner (canonical)

- Metaphor: finding a name in a sorted phone book / guessing number with high-low.  
- Show sorted list; eliminate half each step; name “Binary Search” after the pattern is seen.  
- Anim directions reference cells + lo/mid/hi (engine-accurate).  
- Close with when it works (sorted) + memorable line.  
Template: [reference.md](reference.md).

## Sync with visuals

For each scene row provide:

| Field | Content |
|-------|---------|
| `t` | start–end seconds |
| `vo` | spoken line (optional on music_only) |
| `onScreen` | ≤2 short lines |
| `anim` | board/camera direction tied to real state |
| `note` | pedagogy intent |

Do not write VO that contradicts the simulation. If music_only, `onScreen` + `anim` carry the teach.

## Output package

1. **Topic and learning objectives**  
2. **Target audience** (age/level/language)  
3. **Opening hook** (+ rejected alts optional)  
4. **Scene-by-scene script**  
5. **Voice-over** (full narration)  
6. **On-screen text**  
7. **Animation directions**  
8. **Examples** / thought experiments  
9. **Comprehension questions**  
10. **Conclusion**  
11. **Suitable CTA** (save/follow/next lesson — not spammy)  

## Additional resources

- Scene template, hook checklist, series bible, platform timings: [reference.md](reference.md)
- Content engine: `video/server/src/content/contentEngine.ts`
- Hooks: `video/server/src/content/hookEngine.ts`
