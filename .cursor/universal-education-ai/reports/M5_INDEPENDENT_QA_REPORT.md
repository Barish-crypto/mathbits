# M5 — Independent Quality Intelligence Report (Phase K)

**Source:** `C:/Project/video/server/src/m5/independentQa.ts`

## 1. Six Independent Audit Dimensions
`runIndependentQualityAudit(run, opts)` refuses to blindly trust pipeline self-reports:
1. **Scientific** *(hard blocker)* — verifies consulted sources, verified claims > 0, 0 contradictions, 0 blocking knowledge gaps.
2. **Educational** — verifies explanation steps > 0, epistemic labeling, misconceptions addressed, `preservesScientificMeaning: true`.
3. **Visual** — audits visual method, hard blockers, and surfaces FFmpeg freeze warnings (`PASS_WITH_WARNINGS`).
4. **Audio** — verifies AAC codec + 48,000 Hz sample rate on rendered output.
5. **Technical** *(hard blocker)* — independently re-reads the MP4 file on disk, recomputes its **SHA256**, and checks `1080×1920@30fps` and duration `45–65s`.
6. **Autonomy** *(hard blocker)* — checks 0 self-approval violations and blocks forged `realHostSubagent: true` receipts in `local_deterministic` mode.

## 2. Verdicts & `NOT_VERIFIED` Honesty
- Verdicts: `PASS | PASS_WITH_WARNINGS | FAILED | NOT_VERIFIED`.
- Critical blockers (`hasHardBlocker === true`) ALWAYS force `FAILED` — never masked by averaging.
- Human-only evaluations (pedagogical learning gain, Vietnamese voice prosody, visual aesthetics, external peer review) ALWAYS remain `humanReviewStatus: "NOT_VERIFIED"`.

## 3. Live Experiment Independent QA Results
| Experiment | Scientific | Educational | Visual | Audio | Technical (Disk SHA256) | Autonomy | Automated Verdict | Human Review |
|------------|------------|-------------|--------|-------|-------------------------|----------|-------------------|--------------|
| Exp A (Math) | PASS | PASS | PASS_WITH_WARNINGS | PASS | PASS | PASS | **PASS_WITH_WARNINGS** | **NOT_VERIFIED** |
| Exp B (Physics) | PASS | PASS | PASS | PASS | PASS | PASS | **PASS** | **NOT_VERIFIED** |
| Exp C (Biology) | PASS | PASS | PASS | PASS | PASS | PASS | **PASS** | **NOT_VERIFIED** |
