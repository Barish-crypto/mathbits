# Root-Cause Knowledge Base

> Re-validate every historical root cause against current code before applying any fix.

### RC-SUBSTRING-REGEX — Unbounded Regex Substring Collisions (`VERIFIED_FACT`)
- **Component:** `server/src/m85/unitsAndValidation.ts`, `server/src/m810/skillRouter.ts`, `server/src/m87/templatesAndPlanner.ts`
- **Root Cause:** Bare substring regexes (`/base/`, `/cell/`, `/orbit/`, `/solar/`) matched inside unrelated compound terms (`Database`, `solar cells`, `Molecular Orbitals`).
- **Linked Incident:** INC-20261211-03

### RC-M71-DISCONNECT — M8.10/M8.11 Bypass Existing M7.1–M7.4 Intelligence (`VERIFIED_FACT`)
- **Component:** `server/src/m810/skillRouter.ts`, `server/src/m811/topicAndResearch.ts`
- **Root Cause:** Unseen topics fall through hardcoded regex chains to `general_science` + `alg_gradient_descent` + hardcoded `0.85` confidence + default domain facts (DNA/Carbon/Projectile).
- **Linked Incident:** INC-20261211-03

### RC-M88-SCORE-INFLATION — Hardcoded 5-Topic Semantic Validator Produces 97.3 False Approvals (`VERIFIED_FACT`)
- **Component:** `server/src/m88/validators.ts`, `server/src/m88/scoringAndGates.ts`
- **Root Cause:** `val_semantic_quality` only checks 5 hardcoded topics; all other topics score 100/100 on semantic quality even when facts/scenes drifted to another domain.
- **Linked Incident:** INC-20261211-03
