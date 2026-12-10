# M7.7 Capability Matrix

| Component | Source Path | Status | Evidence |
|---|---|---|---|
| `NarrativePlan` (`m7.7.v1`) Contract | `server/src/m77/types.ts` | `COMPLETE` | `m77.test.ts` #1 + `tsc --noEmit` 0 errors |
| 15 Universal Story Structures + Selector | `server/src/m77/structuresStylesPersonas.ts` | `COMPLETE` | `m77.test.ts` #1, #3 |
| 10 Hook Types + Truthful Hook Validator | `server/src/m77/structuresStylesPersonas.ts` | `COMPLETE` | `m77.test.ts` #5a, #5g |
| 12 Storytelling Styles & 6 Optional Personas | `server/src/m77/structuresStylesPersonas.ts` | `COMPLETE` | `m77.test.ts` #1, #3 |
| 10-Rule Factual Integrity Validator (11 Epistemic Types) | `server/src/m77/factualIntegrityAndEvaluation.ts` | `COMPLETE` | `m77.test.ts` #5, #6 (15/15 adversarial blocked) |
| 16-Dimension Narrative Evaluator (Hard Gates) | `server/src/m77/factualIntegrityAndEvaluation.ts` | `COMPLETE` | `m77.test.ts` #1, #6 |
| Adaptive Script & Backward-Compatible M4.3 Script/Storyboard | `server/src/m77/scriptTimelineIntegration.ts` | `COMPLETE` | `m77.test.ts` #1 |
| Multi-Duration Adaptation (`30s`..`long_form`) | `server/src/m77/scriptTimelineIntegration.ts` | `COMPLETE` | `m77.test.ts` #2 |
| Authoritative Timeline Pacing & Repetition Diagnostics | `server/src/m77/scriptTimelineIntegration.ts` | `COMPLETE` | `m77.test.ts` #6d, #6e |
| Variant Generation & Evidence-Backed Comparison | `server/src/m77/narrativeEngine.ts` | `COMPLETE` | `m77.test.ts` #3 + 17 live variants |
| M7.1 / M7.4 / M7.5 Integration & Real MP4 Delegation | `server/src/m77/narrativeEngine.ts` | `COMPLETE` | 4 real MP4s with FFprobe & SHA256 |
| M7.6 Simulation Engine Integration | `server/src/m76/numericalMethods.ts` | **`PARTIAL`** | Reuses real RK4 & Verlet solvers; full `m76/simulationEngine.ts` not yet built |
| M6.2 / M6.4 / M6.5 / M6.9 API v1 & Create UI | `server/src/m69/router.ts`, `dashboard/src/components/CreateUnifiedStudio.tsx` | `COMPLETE` | `m77.test.ts` #7, `dashboardSmoke.test.ts` (164/164), `next build` exit 0 |
| Host-Mediated Multi-Agent Receipts | `narrativeEngine.ts` (`hostMediatedAgentReceipts: []`) | `PARTIAL` | Runs locally in Node; never fabricates Cursor Task receipts |
