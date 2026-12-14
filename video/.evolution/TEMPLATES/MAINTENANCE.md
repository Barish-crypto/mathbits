# Campaign Template — Routine Maintenance / Bug Fix / Optimization / Security

## 1. Pre-Flight Audit & Change Impact Analysis
- Inspect actual code, Git state, and prior incidents in `.evolution/INCIDENT_HISTORY.md`.
- Run `UniversalEvolutionManager.analyzeChangeImpact(targetFiles)` to identify dependent services, APIs, Skills, and tests to rerun.

## 2. Minimal Shared Root-Cause Repair
- Reproduce the defect or bottleneck with measurable baseline evidence.
- Fix the shared root cause (not a symptom patch); preserve backward compatibility and pre-existing user edits.

## 3. Checkpointing & Bounded QA-Debug-Retest
- Checkpoint via `.overhaul/` after implementation.
- Execute dependent regression tests + Independent QA (Skill 17); cap Debugger repair loops at 3 cycles per defect.

## 4. Final Report & Knowledge Update
- Save immutable report under `.evolution/campaigns/<campaignId>/report.md`.
- Record new root causes, verified repair patterns, and updated baseline in `.evolution/`.
