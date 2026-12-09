# M7.3 Known Limitations & Honest Capability Boundaries

1. **No External CAS / Theorem Prover / Quantum Chemistry Packages Installed**
   - Local audit confirmed Python `3.13.14` has `numpy` only (`sympy`, `scipy`, `pint`, `rdkit`, `astropy`, `statsmodels`, Lean/Z3 are NOT installed).
   - M7.3 uses pure deterministic TypeScript engines (`server/src/m73/*`) with zero paid APIs and zero heavy external dependencies.
   - Arbitrary symbolic integration, multivariable PDEs, Gröbner bases, formal proof-assistant verification, and DFT/HF quantum chemistry are NOT implemented; out-of-scope claims honestly return `NOT_FORMALLY_VERIFIED`, `INSUFFICIENT_EVIDENCE`, or `UNSUPPORTED_DOMAIN`.
2. **Prose-Only Claims Require Structured Input or Linked Evidence**
   - Natural-language claims without `structured_input` (equations, reactions, units, sample data) or linked M7.2/M6.5 evidence cannot be formally proved by text heuristics and are downgraded to `INSUFFICIENT_EVIDENCE` or `NOT_FORMALLY_VERIFIED`.
3. **Statistical Exact Distribution CDFs**
   - `validateStatisticalClaim` computes exact sample mean, unbiased standard deviation, standard error, and one-sample `t`-statistic, and rejects probability-axiom violations (`p < 0` or `p > 1`), but does NOT compute Student-t/F/chi-squared CDF p-values and NEVER fabricates p-values or confidence intervals.
4. **Domain Coverage Depth**
   - Deep deterministic solvers are implemented for Mathematics (AST/Chain Rule/Fourier/Matrices/Series), Physics (7-base SI units, Projectile Motion, Faraday Induction), Chemistry (Atom & Charge Balancing, VSEPR/Lewis model hierarchy + H2O), Biology (Photosynthesis mechanism + epistemic context guards), Statistics (Inference & sample stats), Computer Science (Merge Sort invariants & complexity), and M4.2 Simulation state checks.
   - Earth Science, Economics, Neuroscience, Engineering, and Interdisciplinary claims without specialized deterministic solvers are explicitly handled as evidence-gated or `UNSUPPORTED_DOMAIN` rather than fabricated as verified.
5. **Pre-existing Unrelated TypeScript Errors Outside M7.3**
   - `server/src/m610/m610.test.ts` and `server/src/m71/m71.test.ts` contain pre-existing test-file type errors from prior milestones (all runtime tests pass `90/90`). All `server/src/m73/*` and `server/src/m69/*` files have **0 TypeScript errors**.
