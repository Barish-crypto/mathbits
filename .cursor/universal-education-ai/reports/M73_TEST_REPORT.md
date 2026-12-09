# M7.3 Verification & Regression Test Report

**Date:** 2026-12-10  
**M7.3 Test File:** `C:/Project/video/server/src/m73/m73.test.ts`

## Verified Test Runs

1. **M7.3 Dedicated Suite (`npx tsx --test src/m73/m73.test.ts`)**
   - **9 / 9 PASS (0 fail)** in `330 ms`:
     - Math AST parser, Chain Rule symbolic differentiation, dropped chain-factor rejection
     - Denominator domain restriction preservation (`(x^2-1)/(x-1)` vs `x+1` -> `CONDITIONALLY_VALID`), Fourier orthogonality + Gibbs counterexample
     - Matrix multiplication & harmonic series divergence rejection
     - SI dimensional analysis (`N == kg*m/s^2` vs `F = m*v` rejection), Projectile Motion energy/M4.2 parity & wrong range rejection, Faraday Lenz sign rejection
     - Chemical reaction atom + charge conservation (`2 H2 + O2 -> 2 H2O`, `6 CO2 + 6 H2O -> C6H12O6 + 6 O2`, unbalanced & charge-imbalanced rejections) + `H2O` VSEPR vs `QM_EXACT` overclaim rejection
     - Biology photosynthesis `O2`-from-`CO2` & dark-only Calvin rejections + Statistics correlation!=causation & `p=1.45` rejections
     - Computer Science Merge Sort invariants, `O(n)` complexity rejection, `injectBuggyMerge` bug detection, M4.2 simulation validator & visual-plausibility disclaimer
     - Analogy-as-literal-mechanism rejection vs labeled analogy qualification
     - M6.2 DAG `dag_valid: true`, M6.4 artifact persistence, M6.5 source->evidence->claim provenance, M6.8 telemetry, M6.9 `401` unauthenticated, `403` viewer write blocked, `403` cross-user isolation, `Idempotency-Key` replay, and `400` prompt-injection block.
2. **Full Backend Regression (`m73`, `m72`, `m71`, `m610`, `m69`, `m671`, `m65`, `m64`, `domains`)**
   - **90 / 90 PASS (0 fail)** in `10.38 s`.
3. **TypeScript Static Check (`npx tsc --noEmit` in `server/`)**
   - **0 TypeScript errors** across all `src/m73/*` and `src/m69/*` files.
4. **Dashboard Test Suite & Production Build (`dashboard/`)**
   - `npm test`: **161 / 161 PASS (0 fail)** including M7.3 `/reasoning` smoke test.
   - `npm run build` (`next build` 14.2.0): **exit 0** (`206/206` routes built cleanly).
5. **Live Backend Experiments (`npx tsx scripts/m73-live-experiments.mts`)**
   - **16 / 16 PASS (0 fail)** against live `http://127.0.0.1:3000`.
