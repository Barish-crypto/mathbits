# M4.2 Test Report

## Commands

```text
cd C:\Project\video\server
npx tsx --test src/domains/domains.test.ts
npx tsx --test src/rendering/m411.regression.test.ts src/rendering/m41Subtitles.test.ts src/rendering/encodeProfiles.test.ts src/rendering/m41QualityGate.test.ts
npm test
npx tsc --noEmit -p tsconfig.json
```

## Focused M4.2

`src/domains/domains.test.ts` — **13/13 PASS**  
Coverage: registry, detection, math/physics/bio/chem/astro/CS models, primitives, lavfi emit, timeline sync.

## M4.1.1 regression (preserved)

encodeProfiles + m41QualityGate + m411.regression + m41Subtitles — **all PASS** (assertions not weakened).

## Full suite

| Metric | M4.1.1 baseline | M4.2 |
|--------|-----------------|------|
| tests | 1261 | **1274** |
| pass | 1260 | **1273** |
| fail | 0 | **0** |
| skipped | 1 | **1** |

Delta = +13 M4.2 domain tests. Log: `video/server/outputs/m42/full_suite_m42.log`

## TypeScript (separate)

`tsc --noEmit` exit 2. **No remaining errors under `src/domains/`.**

### Pre-existing (unchanged; not fixed in M4.2)

- `src/content/content.test.ts` — ScriptVariant.label (×2)  
- `src/direction/shotRenderer.test.ts` — incomplete ShotSpec picks (×4)  
- `src/workflows/freeLivePipeline.ts` — getDb / skipCharacter  
- `src/workflows/freePipeline.test.ts` — agent name union (×2)
