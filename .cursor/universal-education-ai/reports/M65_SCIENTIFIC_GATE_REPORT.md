# M6.5 Scientific Review Gate Report

**Version:** M6.5  
**Date:** 2026-12-09  
**Source:** `video/server/src/m65/scientificGate.ts` (`evaluateScientificGate`)

## 1. Verdict Space & Blocking Rules

Supported verdicts (`M65VerificationStatus`):
`VERIFIED`, `PARTIALLY_VERIFIED`, `DISPUTED`, `UNVERIFIED`, `CONTRADICTED`, `NOT_APPLICABLE`, `NOT_VERIFIED`.

Non-negotiable enforcement rules:
1. **No average score masking:** Gate evaluation is strictly rule-based and fail-closed on critical findings; no aggregate average score can override a critical scientific contradiction.
2. **Critical contradicted claims block production:** Any `critical: true` claim with `CONTRADICTED`, or any critical contradiction finding, forces `gate_decision: "BLOCKED"` and `verdict: "CONTRADICTED"`.
3. **Unsupported critical claims require research:** Any `critical: true` claim lacking evidence or marked `UNVERIFIED` / `NOT_VERIFIED` forces `gate_decision: "BLOCKED"` (`REQUIRE_RESEARCH` blocker).
4. **Analogies & model assumptions must be visible:** Unlabeled analogies or undisclosed schematic scales emit `required_labels` and `PASS_WITH_LABELS` (or `BLOCKED` if configured strict).
5. **Mathematical derivations & visual validation errors block production:** Any visual validation with `verdict: "CONTRADICTED"` or critical script/scene/temporal errors adds a hard blocker.
6. **Human approval honesty:** `human_review_status` is permanently `"NOT_VERIFIED"` unless an explicit external human sign-off is provided.

## 2. Verification

- **Negative unit test (`m65.test.ts`):** Critical contradicted photosynthesis claim produces `gate_decision: "BLOCKED"`, `verdict: "CONTRADICTED"`, `human_review_status: "NOT_VERIFIED"`.
- **Live Experiments A, B, C:** All 3 pass with `gate_decision: "PASS"`, `verdict: "VERIFIED"`, `critical_blockers: []`, `human_review_status: "NOT_VERIFIED"`.
