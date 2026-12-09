# M7.3 Statistical Reasoning Report

**Module:** `C:/Project/video/server/src/m73/bioAndStatsReasoning.ts` (`validateStatisticalClaim`)

## Implemented Capabilities

1. **Inference & Epistemic Fallacy Detection**
   - Rejects **correlation-as-causation** claims lacking randomized controlled design or formal causal identification (`claims_causation_from_correlation: true` or textual detection -> `INVALID`, `BLOCK_INVALID_CLAIM`).
   - Rejects **visual statistical significance** ("looks significant from the chart/plot").
   - Enforces probability axioms: rejects out-of-range p-values (`p < 0` or `p > 1`, verified in `m73.test.ts` test #6: `p = 1.45 -> INVALID`).
2. **Sampling, Bias, Confounding & Multiple-Comparisons Audit**
   - Flags convenience/non-random sampling bias, small sample sizes (`n < 30` without normality justification), omitted confounding control, and uncorrected multiple hypothesis testing (`multipleComparisonsCount > 1` with Bonferroni threshold `alpha / m` reminder).
3. **Deterministic Sample Statistics (`sampleValues`)**
   - Computes exact sample size `n`, sample mean, unbiased sample standard deviation (`n - 1` denominator), standard error (`s / sqrt(n)`), and one-sample `t`-statistic against `populationMeanNull`.
   - **Never fabricates p-values or confidence intervals** when exact Student-t CDF tables or raw data are unavailable.

## Limitations

- Exact regularized incomplete beta CDF (Student-t / F / chi-squared exact p-values) and causal DAG do-calculus solvers are not yet implemented; computed t-statistics are reported transparently without inventing p-values.
