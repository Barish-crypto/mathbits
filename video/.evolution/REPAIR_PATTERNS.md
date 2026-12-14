# Verified Repair Patterns

> **Governance Rule:** NEVER blindly apply an old repair pattern. Always re-inspect current code and verify with tests.

### RP-WORD-BOUNDARY-GUARDS (`VERIFIED_FACT`)
- **Pattern:** Replace bare substring domain regexes with strict `\b...\b` word boundaries plus explicit homograph negative guards (`isDatabaseTerm`, `isSolarOrBatteryCell`, `isMolecularOrbital`).
- **Validated Files:** `server/src/m85/unitsAndValidation.ts`
- **Reuse Rule:** Add a regression test asserting both the true positive and the homograph negative case.

### RP-CATALOG-WIDE-GUARDRAIL (`VERIFIED_FACT`)
- **Pattern:** When fixing a visual/font/badge defect found on one video, audit ALL 66 catalog entries & 36 renderer archetypes and lock a catalog-wide automated test (including Pillow `.notdef` glyph verification).
- **Validated Files:** `server/src/m89/viralConceptRouting.test.ts`, `server/src/m89/viralMotionRenderer.py`
- **Reuse Rule:** Run full M8.9 guardrail suite + inspect real rendered frames before accepting.

### RP-EVOLUTION-PREFLIGHT (campaign `camp_20261211_routine_ma_11ac73`, `VERIFIED_FACT`)
- **Pattern:** Always run UniversalEvolutionManager.runPreFlightAudit() + analyzeChangeImpact() before modifying shared M1-M8.11 modules
- **Validated Files:** `server/src/evolution/evolutionManager.ts`
- **Reuse Rule:** Verify disk existence and import graph dynamically on every campaign. *(Must re-inspect current code before re-applying.)*

### RP-EVOLUTION-PREFLIGHT (campaign `camp_20261211_routine_ma_2a01ff`, `VERIFIED_FACT`)
- **Pattern:** Always run UniversalEvolutionManager.runPreFlightAudit() + analyzeChangeImpact() before modifying shared M1-M8.11 modules
- **Validated Files:** `server/src/evolution/evolutionManager.ts`
- **Reuse Rule:** Verify disk existence and import graph dynamically on every campaign. *(Must re-inspect current code before re-applying.)*
