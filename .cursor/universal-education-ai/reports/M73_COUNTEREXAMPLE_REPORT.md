# M7.3 Counterexample & Adversarial Checking Report

**Modules:** `mathReasoning.ts`, `physicsReasoning.ts`, `chemistryReasoning.ts`, `bioAndStatsReasoning.ts`, `compAndSimReasoning.ts`  
**API Endpoint:** `POST /api/v1/reasoning/counterexamples`

## Counterexample Classification (5 Types)

Every falsifying counterexample preserves input conditions, parameter values, execution method, expected vs actual behavior, reproducibility command/seed, and one of 5 strict classes:
1. `GENUINE_COUNTEREXAMPLE`
2. `NUMERICAL_ARTIFACT`
3. `OUT_OF_DOMAIN_INPUT`
4. `IMPLEMENTATION_BUG`
5. `UNSUPPORTED_INFERENCE`

## Reproducible Counterexamples Verified Live (Phase Q)

| Experiment | Deliberately Incorrect Claim | Counterexamples Produced | Classification |
|---|---|---|---|
| `EXP-A2` | Fourier series converges uniformly without Gibbs overshoot | `1` — Square wave `N=9` near jump `x=0.05` exhibits overshoot `> 1.08` | `GENUINE_COUNTEREXAMPLE` |
| `EXP-B2` | `d/dx[sin(3*x^2 + 1)] = cos(3*x^2 + 1)` | `3` — Exact vs claimed evaluations at deterministic probe points `x` | `GENUINE_COUNTEREXAMPLE` |
| `EXP-C2` | Projectile range at `v0=20 m/s, 45 deg` is `99 m` | `1` — Exact vacuum range `40.7747 m != 99 m` | `GENUINE_COUNTEREXAMPLE` |
| `EXP-D2` | Faraday's law has positive sign `+N dPhi_B/dt` | `1` — Positive sign violates Lenz's law / energy conservation | `GENUINE_COUNTEREXAMPLE` |
| `EXP-E2` | `H2O` is `180 deg` linear & VSEPR is `QM_EXACT` | `2` — Geometry/angle mismatch (`104.5 deg` bent) + model-tier overclaim | `GENUINE_COUNTEREXAMPLE` / `UNSUPPORTED_INFERENCE` |
| `EXP-F2` | `H2 + O2 -> H2O` is balanced | `1` — Oxygen atoms LHS=`2` vs RHS=`1` | `GENUINE_COUNTEREXAMPLE` |
| `EXP-G2` | `O2` comes from `CO2` & Calvin cycle only occurs in dark | `2` — `18O` water-splitting evidence + ATP/NADPH light dependency | `GENUINE_COUNTEREXAMPLE` |
| `EXP-H2` | Merge Sort is `O(n)` + `inject_buggy_merge: true` | `3` — `Omega(n log n)` lower bound + buggy merge failing edge/random arrays | `GENUINE_COUNTEREXAMPLE` + `IMPLEMENTATION_BUG` |

All 8 negative experiments resulted in `verdict = INVALID` and `downstream_impact.action = BLOCK_INVALID_CLAIM`.
