# M4.2 Architecture Report

**Date:** 2026-12-09  
**Principle:** Additive parallel module — do **not** rewrite `algorithmViz.ts` or free-produce.

## Pipeline

```
Topic → detectDomain() → DomainPlugin
  → validateInput → buildModel → generateStates
  → buildVisualization → buildTimeline
  → validateScientificConsistency
  → renderDomainClipMp4 (PNG seq / lavfi)
  → M4.1 compose (edge-tts · ASS · encodeProfiles · m41QualityGate)
  → final.mp4
```

## Module layout

| Path | Role |
|------|------|
| `video/server/src/domains/types.ts` | Plugin contract, states, frames, capability enum |
| `video/server/src/domains/registry.ts` | Registry, detect, capability matrix, `runDomainPipeline` |
| `video/server/src/domains/primitives/coords.ts` | Cartesian mapping |
| `video/server/src/domains/plugins/*.ts` | Per-domain producers |
| `video/server/src/domains/render/domainLavfi.ts` | Lavfi primitives |
| `video/server/src/domains/render/domainClip.ts` | Silent educational MP4 |
| `video/server/scripts/m42-live-experiments.mts` | Live A/B/C producer |

## Separation from AlgorithmViz

- CS algorithm boards remain on `AlgorithmVizKind` / `renderAlgorithmClipMp4`.
- `algorithms` plugin **delegates** to existing engines (IMPLEMENTED).
- Natural-science topics route via `detectDomain` **before** algo steal where ordered.

## Skill integration (honest)

- Contracts of the canonical 15 Skills unchanged.
- Live produce used **sequential host scripts** + free edge-tts — not fabricated Cursor Task receipts.
- M3 `KnowledgeService` exists in UEAI but is **not** wired into MathBits render (documented gap).

## State-driven rule

One `DomainTimeline` drives scene frames, equation highlight, and (via proportional / phrase cues) subtitle timing for live jobs. No second conflicting science timeline.
