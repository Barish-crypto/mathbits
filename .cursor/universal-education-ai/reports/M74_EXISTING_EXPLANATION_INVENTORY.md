# M7.4 Existing Explanation Inventory

| Existing Module | What Exists Today | What Is Missing for M7.4 |
|---|---|---|
| `server/src/m71/analysisEngines.ts` | 9-factor topic complexity, basic representation recommendation, skill routing | No 8-profile audience model, no 10-factor concept-level difficulty analyzer, no progressive 8-level builder |
| `server/src/m45/narrativeEngine.ts` | 8 narrative structures for director scenes | No 12-strategy adaptive explanation selector, no audience-depth preservation invariant, no analogy failure-boundary engine |
| `server/src/m43/orchestrator.ts` | End-to-end script/scene/audio/FFmpeg MP4 render + `ffprobe` QC | Does not yet receive structured `ExplanationPlan` guidance (audience, misconceptions, analogy limits, equation depth, pacing) |
| `server/src/m73/reasoningEngine.ts` | Deterministic math/physics/chemistry/bio/stats/CS validators + M4 impact policy | Does not yet generate multi-level explanations, concrete examples, cognitive-load pacing plans, or bounded explanation refinement loops |
| `server/src/m671/types.ts` & `service.ts` | `CreateVideoRequest` with `complexity: beginner/intermediate/advanced` | Does not accept optional `explanation_config` (audience level, depth, style, math depth, examples, analogies, visuals, pacing, misconceptions) or attach `explanation_plan` preview |
| `dashboard/src/components/CreateUnifiedStudio.tsx` | M7.1 topic preview panel + unified Create form | No M7.4 Adaptive Explanation Controls (auto/custom) or concise Explanation Preview card before production |
