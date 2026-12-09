# M7.1 — Gap Analysis (Phase A)

| Gap ID | Capability Needed for M7.1 | Current State Before M7.1 | M7.1 Implementation |
|---|---|---|---|
| **G-01** | Structured `TopicUnderstanding` contract (16 topic types, original input preservation, ambiguity, unresolved questions) | Missing; M4.3 had only basic normalization | `m71/types.ts` + `m71/understandingEngine.ts` |
| **G-02** | Intent & scope detection (5 levels, 6 scope problems, clarification requirement, alternate interpretations) | Missing | `analyzeIntentAndScope()` in `m71/understandingEngine.ts` |
| **G-03** | Universal multi-domain classification (17 disciplines + interdisciplinary + cross-domain relations) | M4.2 returns 1 single domain out of 10 | `m71/domainIntelligence.ts` wrapping M4.2 live matrix |
| **G-04** | Concept decomposition (12 relationship types, canonical alias resolution, examples/non-examples) | Partial flat concepts in M5 | `m71/conceptAndPrereq.ts` |
| **G-05** | Prerequisite knowledge graph (cycle detection, required vs optional, depth, formal derivation) | Missing | `buildPrerequisiteGraph()` with DFS cycle check |
| **G-06** | Transparent 9-factor complexity & abstraction analyzer (measured vs structural vs model vs unknown) | Missing | `analyzeComplexity()` in `m71/analysisEngines.ts` |
| **G-07** | Misconception & knowledge-gap engine distinguishing genuine gaps from unresearched info | M5 has basic gap checks only | `analyzeMisconceptionsAndGaps()` in `m71/analysisEngines.ts` |
| **G-08** | Honest visual representation recommender tied to real M4.2 & M4.4 capabilities | Missing | `recommendRepresentations()` querying live M4.2/M4.4 matrix |
| **G-09** | Canonical Skill registry integration with honest 6-stage lifecycle (no fake receipts) | M1 registry exists but not wired to Topic Understanding | `resolveCanonicalSkillLifecycle()` reading `skills.registry.json` |
| **G-10** | Typed `/api/v1/understanding/*` API + M6.4/M6.5 persistence + Create UI panel | Missing | `m69/router.ts` + `CreateUnifiedStudio.tsx` |
