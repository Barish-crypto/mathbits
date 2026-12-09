# M4.5 Variant Comparison Engine Report

**Date:** 2026-12-09
**Source:** `C:/Project/video/server/src/m45/comparisonEngine.ts`
**Status:** IMPLEMENTED

## Configurable Scoring Weights (`DEFAULT_M45_COMPARISON_WEIGHTS`)

| Dimension | Default Weight | Hard Blocker? |
|-----------|----------------|---------------|
| `scientific_accuracy` | `0.30` | **YES (Disqualifies variant → score 0)** |
| `educational_clarity` | `0.20` | Yes on critical error |
| `visual_quality` | `0.16` | Yes on critical error |
| `narrative_quality` | `0.12` | No |
| `audiovisual_sync` | `0.10` | Yes on critical error |
| `technical_quality` | `0.08` | **YES (Disqualifies variant → score 0)** |
| `efficiency` | `0.04` | No |

## Non-Compensable Accuracy Rule

- Any variant with a scientific or technical hard blocker gets `disqualifiedByHardBlocker: true` and `weightedScore: 0`.
- When two passing variants score within `0.75` points, the tie-breaker explicitly prefers higher `scientific_accuracy` so a cinematic variant can never beat a more accurate scientific variant.

## Live Experiment Comparisons

| Experiment | Variant 1 | Variant 2 | Recommended |
|------------|-----------|-----------|-------------|
| Exp A (Math) | `var-1-scientific` (`91.24/100`, `5.70 MB`) | `var-2-cinematic` (`91.24/100`, `6.18 MB`) | `var-1-scientific` |
| Exp B (Physics) | `var-1-scientific` (`92.72/100`, `13.49 MB`, QC PASS) | `var-2-documentary` (`92.72/100`, `13.13 MB`, QC PASS) | `var-1-scientific` |
| Exp C (Biology) | `var-1-scientific` (`93.20/100`, `4.05 MB`, QC PASS) | `var-2-conceptual` (`93.20/100`, `4.07 MB`, QC PASS) | `var-1-scientific` |
