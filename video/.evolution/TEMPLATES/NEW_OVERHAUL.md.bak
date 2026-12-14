# Campaign Template — Full System Overhaul

## 1. Pre-Flight Audit (Mandatory First Step)
- Read `.evolution/SYSTEM_MASTER_CONTEXT.md`, `ARCHITECTURE_REGISTRY.json`, `ROOT_CAUSE_KNOWLEDGE.md`, and `.overhaul/current_state.json`.
- Inspect actual Git branch, HEAD, working-tree diff, and target files on disk (actual code overrides memory).
- Record fresh regression baseline before any edit.

## 2. Scope & Exclusions
- **Scope:** Existing M1–M8.11 modules inside `C:/Project/video/`.
- **Exclusions:** Never touch `trade/`, never create M9 or a duplicate pipeline, never deploy/publish/push/spend money.

## 3. Acceptance Criteria
- Measurable improvement over captured baseline across targeted benchmark.
- Zero weakened tests or lowered quality gates.
- Independent QA (Skill 17) + bounded Debugger (Skill 16, max 3 cycles/defect) verified.

## 4. Safe File Ownership & Checkpointing
- Declare owned files in `.overhaul/file_ownership.json`.
- Write atomic checkpoints after every verified work unit via `UniversalEvolutionManager.checkpointCampaign()`.

## 5. Regression, Independent QA & Permanent Memory Update
- Run targeted + dependent tests from Change Impact Analysis + `tsc --noEmit`.
- Inspect real media artifacts (FFprobe + frames) if rendering/visual layers changed.
- Write immutable campaign report under `.evolution/campaigns/<campaignId>/report.md` and append learnings to `.evolution/`.
