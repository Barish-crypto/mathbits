# M5 — Autonomous Research Report (Phase B)

**Source:** `C:/Project/video/server/src/m5/researchEngine.ts`, `C:/Project/video/server/src/m5/types.ts`

## 1. Implemented Capabilities
- `runAutonomousResearch(topic)`:
  - Decomposes arbitrary educational topics into `topicDecomposition`, `subtopics`, `researchQuestions`, `importantConcepts`, `requiredEvidence`, `potentialMisconceptions`, `knownUncertainties`, `domainDependencies`, and `completionCriteria`.
  - Queries local deterministic M4.2 DomainPlugin models & scientific invariants with explicit `consulted: true` provenance (`M5SourceRecord`).
  - Extracts structured `M5ResearchClaim` items with `claimId`, `claimText`, `sourceReferences`, `evidenceType`, `verificationStatus` (`VERIFIED | PARTIALLY_VERIFIED | DISPUTED | UNVERIFIED | CONTRADICTED | NOT_APPLICABLE`), `epistemicLabel`, `evidenceStrength`, `relatedConcepts`, `contradictoryClaimIds`, `limitations`, and `lastVerifiedAt`.
- `detectClaimContradictions(claims)`: detects polarity/negation conflicts between related claims.
- `appendResearchRevision(pkg, reason, additionalClaims)`: appends immutable research version history (`revisions[]`) without erasing earlier versions.

## 2. Strict Scientific Honesty Rules Enforced
- Unsupported topics (e.g. `"Explain speculative quantum consciousness teleportation"`) produce `sources: []` and `verificationStatus: "UNVERIFIED"` — verified by unit test in `src/m5/m5.test.ts`.
- Never invents URLs, DOIs, or citations; never elevates missing evidence to `VERIFIED`.

## 3. Live Experiment Evidence
| Experiment | Domain / Concept | Consulted Sources | Claims Extracted | Verified / Partial | Contradictions |
|------------|------------------|-------------------|------------------|--------------------|----------------|
| Exp A (`m5-1796821681622-5101b6`) | `mathematics/derivative_tangent` | Local M4.2 model + invariants | 3 | 3 | 0 |
| Exp B (`m5-1796821845846-c0fe4e`) | `physics/energy_conservation` | Local M4.2 model + invariants | 3 | 3 | 0 |
| Exp C (`m5-1796821937900-ebb941`) | `biology/photosynthesis` | Local M4.2 model + stoichiometry | 3 | 3 | 0 |

## 4. Known Limitations
- Local-only knowledge grounding: arbitrary topics outside the M4.2 plugin registry and M3 local store remain `UNVERIFIED` rather than querying paid web APIs (`UNSUPPORTED` for live external academic API fetching).
