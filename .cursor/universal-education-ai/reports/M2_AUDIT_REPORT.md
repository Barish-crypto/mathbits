# M2 Audit Report — Autonomous Multi-Agent Orchestration

Date: 2026-12-09  
Depends on: M1 complete (32 tests, registry OK)

## Existing (reuse)

| Asset | Status |
|-------|--------|
| `data/skills.registry.json` | 15 skills + helper |
| `src/registry.ts` / `router.ts` / `execution.ts` / `contract.ts` | Stable M1 APIs |
| Skills on disk | All `SKILL.md` present |
| Cursor `Task` tool | Available to **conversation agents**, not importable from Node |

## Gaps for M2

1. No live SKILL.md loader that injects full instructions into task payloads  
2. No task graph / decomposer beyond M1 waves  
3. No artifact store with provenance  
4. No supervisor / quality gates as executable modules  
5. No bounded recovery  
6. No honest host adapter boundary for Cursor Task  

## Host capability truth

| Capability | In Node package | In Cursor chat agent |
|------------|-----------------|----------------------|
| Read SKILL.md | Yes | Yes |
| Sequential plan + validate | Yes | Yes |
| Launch Cursor Task API from `tsx` | **No** | N/A |
| Multi-Task parallel | **Only if host injects dispatcher** | Yes (multiple Task tool calls) |

M2 will implement adapters: `sequential` always; `cursor-task` prepares payloads and accepts an optional `hostDispatch` hook. Without the hook, status remains `NEEDS_REVIEW` / prepared — never “fake completed agent run.”

## Decision

Extend package under `src/orchestrator/`, `src/adapters/`, `src/validation/`, `tests/`. Do not rebuild M1.
