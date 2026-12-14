# 05 — Root Cause Report

## Critical & High-Severity Root Causes Identified & Resolved

1. **RC-S0 (Critical — Tautological Cryptographic Verification):**
   - `server/src/m88/validators.ts:618-624` checked `reported === expected || reported === singleExpected || reported.length === 64`. Any 64-hex string passed SHA-256 verification.
   - **Fix:** Removed `|| reported.length === 64`, validated against canonical `evaluateBitcoinPow` double/single SHA-256, and emitted `critical` `CORRUPTED_ALGORITHM_OUTPUT` on mismatch.

2. **RC-01 (High — Cross-Topic Contamination on Unseen Topics):**
   - `server/src/m811/topicAndResearch.ts` domain switches fell through to hardcoded single-topic fact banks (Bitcoin PoW, DNA, Projectile, Carbon, Kepler, Calculus) with `passed: true`.
   - `server/src/m810/skillRouter.ts` used `sci.modelId || "..."` (always truthy `"phys_projectile_motion"`) and defaulted unknown topics to `["alg_gradient_descent"]`.
   - `server/src/content/nicheFacts.ts` matched bare `"fact"`, `"brain"`, `"khoa học"`, `"code"`, `"agent"`, hijacking STEM topics.
   - **Fix:** Guarded all domain fallthroughs with explicit keyword checks + honest `addUnmatchedTopicFallback()`, replaced `sci.modelId || ...` with `sci.matched ? sci.modelId : ...`, removed `alg_gradient_descent` default, and narrowed `nicheFacts.ts` regexes.

3. **RC-02 (High — Broken `VideoInspector` FFmpeg Filtergraph & False-Pass QA):**
   - `server/src/rendering/videoInspector.ts:76` passed audio filter `volumedetect` inside `-vf`.
   - `server/src/m811/visualFrameQa.ts:487-512` returned `"PASSED"` when all 3 frame metrics were `null`.
   - `server/src/m43/qualityGates.ts:375-380` used a tautological regex matching the ASS `Format:` header.
   - **Fix:** Removed `,volumedetect` from `-vf`, returned `"SKIPPED"` on all-null frame grabs, and fixed the ASS style regex.

4. **RC-03 (High — Visual & 3D Correctness Bugs):**
   - `domains/plugins/computerScience.ts` fell through `neural_learning` to `neural_forward`, emitting `NaN` captions/equations.
   - `virtualProduction/renderTrue3d.ts:121` had cyclically permuted barycentric Z-interpolation.
   - `m83/renderer.ts:169-178` double-applied parent transforms.
   - `layers/simulationEngine/sims.ts:228` `simulateLinearSearch` never reached `"found"`.
   - `domains/render/domainClip.ts:85` starved the final frame to 1/12 s.
   - **Fix:** All 5 fixed in Layer B Group C.

5. **RC-04 (High — Leftover Debug Telemetry & Evolution Manager Crash):**
   - 10 hardcoded `fetch('http://127.0.0.1:7321/ingest/...')` calls existed across `server/src/`.
   - `evolution/evolutionManager.ts:1013` did not downgrade `VERIFIED_WITH_WARNINGS` without passing evidence, causing a `TypeError` on `bestEv!`.
   - **Fix:** All 10 debug fetches purged (verified 0 remaining via Grep); `evolutionManager.ts` fixed.
