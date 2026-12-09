# M4.3 Test Report (Post-Implementation vs Baseline)

Date: 2026-12-09

## 1. Comparison Against Pre-M4.3 Baseline

| Package | Baseline Tests | Post-M4.3 Tests | Delta | Failures | Skipped | `tsc --noEmit` |
|---|---|---|---|---|---|---|
| `C:/Project/.cursor/universal-education-ai` | 135 / 135 | **135 / 135** | 0 (preserved) | **0** | 0 | **0 errors** |
| `C:/Project/video/server` (full `npm test`) | 1292 / 1293 (1 skip) | **1307 / 1308** (1 skip) | **+15 pass** | **0** | 1 (pre-existing live stock key) | **0 errors** |
| `C:/Project/video/dashboard` (`npm test`) | 141 / 141 | **141 / 141** | 0 (preserved) | **0** | 0 | **0 errors** |

## 2. Focused M4.3 Test Coverage (`video/server/src/m43/m43.test.ts` — 12/12 PASS)
1. Topic normalization (Unicode NFC + whitespace collapse).
2. Domain detection via M4.2 single registry (Mathematics, Physics, Biology).
3. Unsupported domain behavior (`engineering`, `geography`, `economics`, arbitrary macroeconomic topic → structured `UNSUPPORTED`, zero fake visuals).
4. Persistent SQLite job store + real SHA256 digest + monotonic artifact versioning (`v1` preserved when `v2` written) + tampering detection.
5. Full 16-stage execution in `parallel_safe` mode respecting topological `M43_STAGE_DEPENDENCIES`, persisting real M3 `knowledge-store.json`, and tracing every claim `SOURCE → TIMELINE`.
6. Bounded stage retry (simulated transient failure on `storyboard` succeeds on attempt 2).
7. Error recovery & checkpoint resume (unrecoverable `video_rendering` failure marks downstream `SKIPPED`; subsequent resume skips valid SHA256 upstream stages without regenerating `script` v1).
8. Cooperative cancellation (marks remaining stages and job `CANCELLED`).
9. Authoritative timeline consistency (contiguous scenes, bound domain states) & subtitle boundary enforcement (mutating cue past duration fails validator; valid SRT + bottom-aligned ASS).
10. Scientific honesty (`mapM3ClaimStatusToM43("SUPPORTED", false) === "UNVERIFIED"`) and QC aggregation (`overallVerdict === "NOT_VERIFIED"` whenever human checks are unverified).
11. HTTP API routing (`/api/m43/domains`, `/api/m43/jobs` 400/201/200/cancel through `ApiRouter`).

## 3. Regressions Found & Fixed During Verification
- Caught a real regression in `dailyQuotaScheduler.pickTopic(index?)` via the full server suite (`freePipeline.test.ts:90`): fixed to honor explicit numeric index arguments while preserving hands-off topic deduplication when `index === undefined`.
- Caught a real Windows FFmpeg Fontconfig failure in `brandWatermarkFilter()` during live render testing: fixed by resolving an explicit system `fontfile` (`arial.ttf` / `segoeui.ttf` / `DejaVuSans.ttf`), which also eliminated fallback warnings in `shotRenderer.test.ts`.
