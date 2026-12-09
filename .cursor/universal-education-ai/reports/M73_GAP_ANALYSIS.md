# M7.3 Reasoning Gap Analysis (Phase A)

- **Date:** 2026-12-10
- **Baseline:** M7.2 (`77267b2`)

| # | Gap Identified in Pre-M7.3 System | Risk to Educational Video Production | M7.3 Resolution |
|---|---|---|---|
| 1 | No symbolic expression parsing or exact differentiation checking | Wrong derivatives or dropped chain-rule factors could enter math scripts undetected. | `mathReasoning.ts`: AST parser + exact symbolic `d/dx` + domain-restriction & numerical spot checks. |
| 2 | No automated SI dimensional analysis or unit checking | Dimensionally inconsistent equations (e.g., `F = m v`, wrong Faraday flux units) pass text checks. | `physicsReasoning.ts`: 7-base SI vector algebra + unit normalization + conservation checks. |
| 3 | `chemistryPlugin` marks `balanced_reaction: UNSUPPORTED` | Unbalanced chemical equations or charge-violating reactions cannot be automatically rejected. | `chemistryReasoning.ts`: exact atom & charge conservation + Lewis/VSEPR hierarchy checks. |
| 4 | Biological & statistical claims lack structured context/fallacy checks | Correlation presented as causation; single-species lab findings generalized universally; missing p-value/CI fabrication risk. | `bioAndStatsReasoning.ts`: context/species/bias/confounding/causal-chain guards. |
| 5 | Algorithm animations not cross-checked against formal invariants & edge cases | Visually plausible sort/search frames could hide off-by-one or invariant violations. | `compAndSimReasoning.ts`: invariant checks, edge cases, randomized property tests, M4.2/M4.4 simulation validation. |
| 6 | Assumptions silently dropped when simplifying for videos | Omitting vacuum/ideal-gas/Dirichlet/small-angle assumptions makes explanations misleading. | `assumptionsAndCounterexamples.ts`: 9-type assumption tracker + missing-assumption detector + bounded counterexample search. |
| 7 | Binary pass/fail gate without epistemic nuance | Either blocks valid disclosed-uncertainty science or leaks unverified hypotheses as established fact. | `reasoningEngine.ts`: 8 structured verdicts + graduated M4 downstream production policy (`ALLOW_AS_FACT` vs `ALLOW_WITH_QUALIFIER` vs `BLOCK_INVALID_CLAIM`). |
