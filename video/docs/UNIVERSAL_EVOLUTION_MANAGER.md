# Universal Evolution Manager — Architecture & Usage Guide

**Location:** `C:/Project/video/server/src/evolution/`  
**Durable Memory:** `C:/Project/video/.evolution/`  
**Checkpoint & Recovery Store (Reused):** `C:/Project/video/.overhaul/` (`server/src/overhaul/overhaulStateManager.ts`)

---

## 1. Purpose & Design Constraints

The **Universal Evolution Manager** is permanent engineering infrastructure for all future maintenance, debugging, optimization, security hardening, refactoring, feature enhancement, regression investigation, interrupted-work recovery, and full-system overhauls of **Universal Education AI (`M1–M8.11`)**.

- **Does NOT replace M1–M8.11** and **does NOT create M9** or any parallel video pipeline.
- **Reuses `.overhaul/`** directly by composing `DurableOverhaulStateManager` — zero duplicated checkpoint/recovery logic.
- **Actual code always wins:** Pre-flight audit scans real directories, skills, and Git state on disk and automatically reconciles memory-vs-code conflicts.
- **Honest verdicts only:** Refuses `FULLY_VERIFIED` without recorded passing test evidence (`exitCode === 0 && failed === 0 && passed > 0`).
- **Governance enforced in code:** `assertGovernanceSafeAction()` blocks `git push`, `git reset --hard`, deploy/publish, arbitrary `eval`/`new Function`, and paid spend.

---

## 2. Architecture Overview

```
User Request (plain English)
   │
   ▼
UniversalEvolutionManager (server/src/evolution/evolutionManager.ts)
   ├─ 1. classifyCampaignRequest() ──► 10 Campaign Types ──► 4 Templates (.evolution/TEMPLATES/)
   ├─ 2. runPreFlightAudit()       ──► Reads .evolution/ + .overhaul/ + scans real disk & Git
   │                                   Detects & resolves memory-vs-code conflicts (ACTUAL_CODE_WINS)
   ├─ 3. analyzeChangeImpact()     ──► Static import-graph scan across server/src/
   │                                   Maps dependent services, workflows, APIs, Skills, tests, DB risk
   ├─ 4. Lifecycle & Bounded QA    ──► PRE_FLIGHT -> BASELINE -> ROOT_CAUSE -> PLAN -> IMPLEMENT
   │                                   -> TEST -> INDEPENDENT_QA -> DEBUGGER (max 3/defect) -> QA_RETEST
   │                                   -> REGRESSION -> ACCEPTANCE -> KNOWLEDGE_UPDATE
   ├─ 5. Durable Checkpointing     ──► Delegates to DurableOverhaulStateManager (.overhaul/)
   │                                   Cross-session resumeFromCheckpoint() + self-contained prompt
   └─ 6. Immutable History         ──► .evolution/campaigns/<campaignId>/{campaign.json, report.md}
                                       Appends learnings to .evolution/ permanent memory files
```

---

## 3. Permanent Memory Layout (`C:/Project/video/.evolution/`)

| File | Role |
|---|---|
| `SYSTEM_MASTER_CONTEXT.md` | High-level verified architecture, stack, and governance boundaries |
| `ARCHITECTURE_REGISTRY.json` | Live-scanned M1–M8.11 + infra module inventory with file/test counts |
| `CAPABILITY_REGISTRY.json` | Honest capability statuses (`IMPLEMENTED`, `PARTIAL`, `UNSUPPORTED`) |
| `SKILL_REGISTRY.json` | Verified disk presence of all 17 canonical Skills (`LOCAL_NODE_SPEC_ONLY`) |
| `MILESTONE_HISTORY.md` | M1–M8.11 progression & recent verified commits |
| `OVERHAUL_HISTORY.md` | Append-only campaign ledger linking to immutable campaign reports |
| `INCIDENT_HISTORY.md` | Verified incidents linked to root causes and regression tests |
| `CHANGE_DECISIONS.md` | Architectural Decision Records (ADRs) |
| `BENCHMARK_REGISTRY.json` | Empirical probe & benchmark metrics (never assumed current without re-run) |
| `REGRESSION_BASELINE.json` | Recorded test suite counts, Git HEAD, and open defect list |
| `KNOWN_LIMITATIONS.md` | Explicit verified limitations & scope boundaries |
| `ROOT_CAUSE_KNOWLEDGE.md` | Verified root causes (`RC-*`) with mandatory re-validation before reuse |
| `REPAIR_PATTERNS.md` | Verified repair patterns (`RP-*`) with reuse verification rules |
| `LESSONS_LEARNED.md` | Cross-campaign engineering lessons |
| `TEMPLATES/*.md` | `NEW_OVERHAUL.md`, `MAINTENANCE.md`, `FEATURE_UPGRADE.md`, `RECOVERY.md` |
| `campaigns/<id>/` | Immutable `campaign.json` + `report.md` per campaign (never overwritten) |

Every fact is explicitly tagged as one of: `VERIFIED_FACT`, `REPORTED_UNVERIFIED`, `HISTORICAL_IMPLEMENTATION`, `CURRENT_IMPLEMENTATION`, `DEPRECATED_IMPLEMENTATION`, or `KNOWN_LIMITATION`.

---

## 4. CLI & Programmatic Usage

Run from `C:/Project/video/server`:

```powershell
# 1. Initialize or refresh permanent project memory & templates
npx tsx src/evolution/evolutionCli.ts init

# 2. Run automatic Pre-Flight Audit for any plain-English request
npx tsx src/evolution/evolutionCli.ts preflight "Start a full system overhaul focused on topic understanding and educational quality"

# 3. Run static import-graph Change Impact Analysis on target files
npx tsx src/evolution/evolutionCli.ts impact server/src/m85/unitsAndValidation.ts

# 4. Inspect & resume an interrupted campaign from .overhaul/
npx tsx src/evolution/evolutionCli.ts resume

# 5. Run the acceptance test suite (6 independent campaigns A-F + governance + .overhaul/ recovery)
npx tsx --test src/evolution/evolutionManager.test.ts src/overhaul/overhaulStateManager.test.ts
```

### Simple User Workflow Prompts
Users can issue natural prompts in any new Cursor session:
- *"Start a full system overhaul focused on topic understanding and educational quality."* → routes to `FULL_SYSTEM_OVERHAUL` (`TEMPLATES/NEW_OVERHAUL.md`)
- *"Perform routine maintenance and fix all verified critical issues."* → routes to `ROUTINE_MAINTENANCE` (`TEMPLATES/MAINTENANCE.md`)
- *"Optimize the video rendering pipeline without changing the user experience."* → routes to `PERFORMANCE_OPTIMIZATION` (`TEMPLATES/MAINTENANCE.md`)
- *"Resume the interrupted campaign from the latest valid checkpoint."* → routes to `RECOVERY` (`TEMPLATES/RECOVERY.md`)
