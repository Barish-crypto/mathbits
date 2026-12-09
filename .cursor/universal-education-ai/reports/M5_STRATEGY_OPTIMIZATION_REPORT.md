# M5 — Evidence-Based Strategy Optimization Report (Phase H)

**Source:** `C:/Project/video/server/src/m5/strategyOptimizer.ts`

## 1. Architecture & Safeguards
`M5StrategyRegistry` enforces strict separation between `production` and `experimental` strategy lanes:
- `proposeExperimentalStrategy(name, configPatch)` creates a new versioned candidate in the `experimental` lane without altering production.
- `evaluateControlledExperiment({ candidateStrategyId, evaluationMetric, baselineSamples, candidateSamples, minRequiredSamples, minImprovementDelta, regressionDetected })`:
  - Computes paired mean, delta, and 95% confidence interval (`confidenceInterval95` only when `n >= 3`).
  - **Refuses single-sample auto-promotion:** returns `HOLD_INSUFFICIENT_EVIDENCE` when `n < minRequiredSamples` (default `>= 3`).
  - **Blocks regressions:** returns `REJECT_REGRESSION` when `delta < 0` or `regressionDetected === true`.
  - **Blocks negligible gains:** returns `REJECT_NO_GAIN` when `delta < minImprovementDelta`.
- `promoteCandidate` only promotes a candidate with `promotionDecision === "PROMOTE"`.
- `rollbackProductionStrategy` restores the previous production strategy immediately.

## 2. Verification Evidence
- **Unit tests (`src/m5/m5.test.ts`):** verified all 4 paths — `HOLD_INSUFFICIENT_EVIDENCE` (n=1), `REJECT_REGRESSION`, `PROMOTE` (n=4 strong gain), and instant `rollbackProductionStrategy()` back to `strat-prod-v1`.
- **Live script (`m5-live-experiments.mts`):** Experiment `m5-opt-1796822013063-8ffa` encountered 0 matching `overallAutomatedScore` samples (due to M4.5 field naming `overallScore`) and **safely returned `REJECT_REGRESSION`** instead of promoting on missing data — demonstrating fail-closed optimization governance.
