---
name: review-video
description: Review a produced final.mp4 from the video AI app (C:/Project/video), write improvement proposals, fix the root causes with tests, re-produce through the real backend and commit. Use when the user attaches outputs/free/<job>/final.mp4 files and asks what to add, remove or fix.
disable-model-invocation: true
---

# Review a produced video

Scope: only `C:/Project/video`. Never edit, commit or unstash `trade/`. No push, deploy or paid APIs. Never print API keys. Never call 2D zoom/pan "3D". Do not weaken tests.

Scripts live in `.cursor/skills/review-video/scripts/` (run from `C:/Project/video/server`):

| Script | Use |
|--------|-----|
| `job-summary.ps1 -Job <id>` | Topic, script vs spoken words, SRT, shot concepts, duration trace, QA findings |
| `contact-sheet.ps1 -Job <id> [-Times 4.5,15.4]` | `contact.png` grid + full-res frames + last frame |
| `restart-backend.ps1` | Kill port 3000, restart with local env + key files, wait for /health |
| `produce.ps1 -Topic "<vi topic>" [-Duration 15]` | Real async free-produce via API; prints jobId or the blocking reason |

## Workflow

```
- [ ] 1. Evidence: job-summary + contact-sheet for every attached job
- [ ] 2. Look at full-res frames (Read the PNGs), not only the grid
- [ ] 3. Write proposals to the user (Vietnamese, numbered, one line each)
- [ ] 4. Root-cause each issue in code; fix; add/update a regression test
- [ ] 5. tsc + targeted tests, then full `npm test`
- [ ] 6. restart-backend, produce, inspect the new job the same way
- [ ] 7. Update KNOWN_LIMITATIONS.md for what remains; commit (video/ only)
```

### 1–2. What to check

- **Speech vs timeline**: `voiceDurationSec` in `duration_trace.json` vs `ffprobeDurationSec`. Voice longer than the render means clipped words.
- **Spoken text**: compare `manifest.script` with `words.json`. Fragments ("Đặt laptop trên bề.") or a script collapsed to the hook point at the trim/boost in `pipeline/durationIntegrity.ts` or sentence splitting in `pipeline/subtitleTiming.ts`.
- **Hook**: grammar of templates (`content/hookEngine.ts`) and whether shot-1 shows the topic (`visualConcept.key` / `literal`).
- **Concept repetition**: count new photos per concept; shots with `continuityReferences` are deliberate reframes.
- **Subtitles**: max 2 lines in the burned frame, not just in the SRT (libass re-wraps).
- **Frame artefacts**: hard horizontal bands, black corners (check the source asset before blaming the camera), frozen tail, exposure jumps.
- **QA findings** in `cinematic_qa.json`: `ending:dead_tail`, `drift:*`, `alignment:*`. Read the evidence values; near-threshold values hint at the cause.

Downscaled grids hide band edges and caption wrapping. Confirm every visual claim on a full-res frame.

### 3. Proposal format

```
**Đề xuất:**
1. <issue>: <evidence> → <fix>
```

Then implement without waiting, unless a fix needs a product decision.

### 4. Fix rules

- Fix the cause, not the symptom (e.g. punctuation-less LLM body, not the subtitle text).
- Each fix gets a regression test named after the job id (`REGRESSION job-free-…`).
- If an existing test encodes the buggy behaviour, rewrite it to the new rule with stronger assertions and say so.
- Reproduce before/after with a throwaway `data/tmp_*.ts` script; delete it afterwards.

### 5. Tests

```powershell
npx tsc --noEmit -p tsconfig.json
npx tsx --test src/<area>/<file>.test.ts
npm test   # full suite; report pass/fail/skipped counts
```

PowerShell drops `node:test` summaries through `Select-String "^# pass"`; filter with `"^. (pass|fail|tests|skipped)"`.

### 6. Re-produce gotchas

- **Topic redirect**: free-produce swaps a topic too close to a prior production. Reword the topic for before/after comparisons; check `manifest.topic`.
- **Vietnamese argv**: `npx.cmd` re-encodes argv; `produce.ps1` passes the topic via `M301_TOPIC`.
- **Daily quota** (HTTP 409 "Daily target reached"): stop and tell the user; do not raise the quota yourself.
- The backend must be restarted after code changes, or the produce runs old code.
- Note provider fallbacks seen in `manifest.providersUsed` (e.g. TTS not Edge HoaiMy).

### 7. Commit

Stage only the files you changed under `video/` (never `trade/`, never runtime MP4/PNG output). Use `git commit -F <tempfile>`, since here-strings fail in PowerShell. Delete the temp file. Do not push.

## Report

Lead with the outcome (commit hash, test counts, live job id and QA result). Then the fixes, one bullet each with before → after evidence. Then what remains or is blocked. Embed the new contact sheet.
