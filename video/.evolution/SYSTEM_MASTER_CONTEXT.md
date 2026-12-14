# Universal Education AI — System Master Context (`C:/Project/video/`)

- **Classification Policy:** Every fact in `.evolution/` is tagged as `VERIFIED_FACT`, `REPORTED_UNVERIFIED`, `HISTORICAL_IMPLEMENTATION`, `CURRENT_IMPLEMENTATION`, `DEPRECATED_IMPLEMENTATION`, or `KNOWN_LIMITATION`.
- **Authoritative Rule:** Actual repository code ALWAYS wins over stale project memory. Re-inspect files before acting.

## Current Architecture Summary (`CURRENT_IMPLEMENTATION`)
- **Workspace:** `C:/Project/video/` (Git repo root `C:/Project`, branch `main`, never touch `trade/`).
- **Core Stack:** Node.js + TypeScript server (`server/src/`, SQLite, local FFmpeg, Python Pillow 30fps motion renderer `viralMotionRenderer.py`) + Next.js 14 dashboard (`dashboard/src/`).
- **Milestones Present on Disk:** M1–M3 (`C:/Project/.cursor/universal-education-ai/`), M4.2–M4.5, M5, M6–M6.10, M7.1–M7.11, M8.1–M8.11.
- **Canonical Skills:** All 17 Skills verified on disk under `C:/Project/video/.cursor/skills/` (`LOCAL_NODE_SPEC_ONLY` inside Node runtime).
- **Durable Infrastructure:**
  - `.overhaul/` (`server/src/overhaul/overhaulStateManager.ts`): atomic checkpoints, file hashing, crash recovery across sessions.
  - `.evolution/` (`server/src/evolution/evolutionManager.ts`): permanent project memory, pre-flight audit, import-graph impact analysis, versioned campaigns, cross-campaign learning.

## Governance Boundaries (`VERIFIED_FACT`)
- Free/local-first: zero paid API dependency or unapproved spending.
- Never create M9 or a duplicate parallel pipeline.
- Never deploy, publish, `git push`, reset user work, weaken tests, or fabricate evidence/scores/receipts.
