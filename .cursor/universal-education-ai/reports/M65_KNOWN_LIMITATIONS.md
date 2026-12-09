# M6.5 Known Limitations

**Version:** M6.5  
**Date:** 2026-12-09

1. **Human Scientific Review Remains External (`NOT_VERIFIED`):** Automated verification checks structural provenance, deterministic domain-plugin math/physics consistency, and contradiction rules, but never fabricates human domain-expert approval. `human_review_status` stays `"NOT_VERIFIED"` until a qualified human reviewer records an explicit sign-off.
2. **External Web/DOI Source Fetching Offline by Design:** M6.5 operates without paid APIs or automatic external web scraping. Local repository documents, verified M3 knowledge packages, and explicit textbook/resource references are recorded honestly with `null` metadata wherever fields are unknown; automated external citation crawling is not performed.
3. **Rule-Based Contradiction & Script Analysis:** `analyzeScriptSegments` and `detectKnowledgeContradictions` use deterministic lexical, mathematical, unit, and graph-relation rules rather than an external LLM judge, keeping validation reproducible and free of paid API dependencies, but nuanced semantic paraphrases without explicit claim links still require human review.
4. **Domain Plugin Coverage Depth:** M4.2/M4.4 real visual model validation covers implemented domains (`mathematics`, `physics`, `biology`, `chemistry`, `astronomy`, `computer_science`, `ai_ml`); unimplemented domains (`geography`, `economics`, `engineering`) remain explicitly marked partial/unimplemented and do not claim `VERIFIED` visual states.
5. **Pre-existing Skipped Test in `video/server`:** `1` pre-existing skipped test from prior milestones remains unchanged (`1,378` total / `1,377` pass / `0` fail / `1` skip).
6. **M6.5 Scope Boundary:** Per directive, implementation stops cleanly at M6.5. No M6.6+ features, no deployment, no publishing, and no `git push` were performed.
