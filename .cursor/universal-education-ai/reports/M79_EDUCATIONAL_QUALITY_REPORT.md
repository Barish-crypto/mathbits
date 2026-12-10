# M7.9 Educational Quality Report

**Rubric Version:** `m79-edu-rubric-1.0.0`  
**Schema Version:** `m7.9.v1`

---

## 10 Independent Quality Dimensions Enforced

1. **Scientific & Factual Accuracy (`HARD GATE`):** Verifies claims, evidence links, equations, SI units, analogy boundaries, domain terminology ambiguity (e.g., Shannon vs thermodynamic entropy), and essential caveats. Any `CONTRADICTED` claim, invalid equation, or literal misleading analogy forces `BLOCKED`.
2. **Learning Objective Coverage:** Anti-keyword-stuffing traceability matrix linking every objective to explanation segments, claims, scenes, visuals, simulations, timestamps, and findings.
3. **Explanation Clarity:** Checks definitions, prerequisite depth, repetition, and completeness.
4. **Audience Alignment:** Validates complexity against target audience without penalizing advanced technical explanations for university/STEM audiences.
5. **Narrative Quality:** Reuses M7.7 central question resolution, coherence, and closing summary checks.
6. **Visual Educational Quality:** Detects visual-vs-narration contradictions and unreadable labels without rewarding animation complexity.
7. **Simulation Quality:** Checks solver validity, SI units, and explanation consistency; honestly marks `PARTIAL` because full M7.6 orchestration is `PARTIAL`.
8. **Audio & Narration Quality:** Reuses M7.8 real FFprobe/EBU R128 measurements (`LUFS`, `truePeakDbtp`, clipping, silence) and WPM pacing limits.
9. **Subtitle & Accessibility Quality:** Checks reading rate (`<= 28 chars/s`), minimum display duration (`>= 0.7s`), and audio description availability.
10. **Technical Delivery Quality:** Real FFprobe verification of MP4 container integrity, codecs, dimensions, FPS, audio stream presence, duration, and SHA256. Missing MP4s remain `NOT_VERIFIED` (never `PASS`).

**Non-Negotiable Honesty:** `learnerComprehensionClaimed = false` and `humanReview.humanApprovalFabricated = false` on every report.
