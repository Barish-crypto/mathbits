# M8.8 — Quality Scoring & Critical Release Gate Methodology

## 1. Configurable Category Weights

Default weights (configurable via `validationContext.customWeights`, normalized automatically by `normalizeM88Weights()` to sum to `1.0`):

| Category | Default Weight |
|---|---:|
| `semantic_correctness` | 20% |
| `scientific_and_algorithm_correctness` | 20% |
| `visual_semantic_consistency` | 15% |
| `simulation_and_interaction` | 15% |
| `audio_and_narration` | 10% |
| `subtitle_and_timeline` | 10% |
| `accessibility_and_usability` | 5% |
| `performance_and_stability` | 5% |

## 2. Explicit Separation of Quality Score vs. Evidence Coverage

M8.8 strictly separates **quality score** (`0–100`) from **evidence coverage** (`0.0–1.0`):

1. Each validator outputs its own `score` (derived from `passedChecks / (passedChecks + failedChecks)` minus severity penalties) and its own `evidenceCoverage` (`0.0–1.0`).
2. If a category has `evidenceCoverage === 0`, its status is `NOT_TESTED` and its score is forced to `0` (never awarded a passing or perfect score).
3. If a category has partial evidence (`0 < evidenceCoverage < 1.0`, e.g., `audio_and_narration` when no materialized MP3 waveform is present so acoustic LUFS is listed in `untestedChecks`), its category score is **capped at `<= 95`**. Untested features can never earn `100/100`.
4. `weightedScore` is the weight-averaged category score; `overallEvidenceCoverage` is reported alongside it as an independent first-class metric.

## 3. Non-Overridable Critical Release Gates

`computeM88QualityScoreAndGates()` enforces hard release gates that **cannot be overridden by a high aggregate weighted score** (`overridePermitted: false`):

- Any `critical` issue (wrong topic/domain, Bitcoin↔Neural substitution, SHA-256 called encryption, corrupted algorithm output, invalid physical equation, unrelated visual object, missing essential concept) forces:
  - `releaseGate.decision = "BLOCKED"`
  - `overallStatus = "BLOCKED"`
  - `POST /api/v1/quality/create-validated` returns HTTP `422` (never `201`).
- Any internal validator crash (`FAILED_INTERNAL`) or `error`-severity failure forces `releaseGate.decision = "BLOCKED"` and `overallStatus = "FAIL"`.
- Only experiences with zero critical/error issues and zero internal validator failures receive `releaseGate.decision = "APPROVED"` (`PASS` or `PASS_WITH_WARNINGS`).
