# Supreme Orchestrator — Settings improve (2026-12-09)

**Intent:** cải thiện Settings (MathBits dashboard Free / Epidemic music).  
**Skills:** supreme-ai-orchestrator → educational-platform-architect (settings contracts) + dashboard i18n.  
**real_vs_mock:** real unit tests; no paid APIs.

## Delivered

1. **Epidemic music card** — status via `epidemicMusicUiFromProvider` (ready / missing / env-disabled); key file path; docs link; LQ honesty; refresh; lavfi fallback copy.
2. **i18n** — image order, key missing, music chain steps, Epidemic strings; dates use `localeTag(lang)`.
3. **Tab label** — Free MathBits (clearer than generic providers).
4. **keySetupHelp** — Epidemic key is file-based, not the encrypted paste form.

## Tests

`epidemicMusicUi.test.ts`, `uiLocale.test.ts`, `dashboardSmoke.test.ts` — 52 pass.

## Paths

- `video/dashboard/src/app/settings/page.tsx`
- `video/dashboard/src/lib/epidemicMusicUi.ts`
- `video/dashboard/src/lib/uiLocale.ts`

## Declutter follow-up (bỏ được thì bỏ)

Removed MathBits-dead Settings surface:

- Tabs **Providers (DB)** + **Budgets** (free path ignores budget rows; Free board already lists live providers)
- **TTS circuit** alert (`music_only`)
- **Gemini trial** key option (`free_only`)
- **Publisher dry-run** UI (no TikTok publish; helper/API kept)

Tabs left: Free MathBits · Brand · System.
