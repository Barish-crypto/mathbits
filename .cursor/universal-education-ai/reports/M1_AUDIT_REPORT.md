# M1 Audit Report — Universal Education AI Skill Integration

Date: 2026-12-09 (Asia/Saigon)  
Mode: Autonomous audit (before implementation)

## Existing capabilities

| Area | Finding |
|------|---------|
| Skill storage | Project skills at `C:/Project/.cursor/skills/<name>/SKILL.md` (+ optional `reference.md`) |
| Canonical 15 | All 15 folders present with `SKILL.md` |
| Extra skill | `review-video` (scripts + produce helpers) — not in the 15, useful for Gate 6 |
| Frontmatter | YAML `name`, `description`; all 15 set `disable-model-invocation: true` |
| Invocation | Manual attach / explicit skill name / agent reads `SKILL.md` — **no** `Skill.execute()` API |
| Orchestrator | `supreme-ai-orchestrator` Master Workflow v1.0 (phases, gates, task schema in prose) |
| Subagents | Cursor `Task` tool: `generalPurpose`, `explore`, … — multiple Tasks in one turn = true parallel **agents** |
| MCP | TinyFish (search/fetch), Rime TTS, browser, cursor-app-control — not a skill registry |
| MathBits app | `video/server` free-produce, research, sims, FFmpeg — domain runtime, not skill runner |
| Agents folder | `.cursor/agents/bugbot-wave*` only — not education specialists |
| Tests | No prior automated routing/registry tests for these skills |

## Missing capabilities (pre-M1)

- Machine-readable **skill registry** (id, schemas, deps, activation)
- Deterministic **router** from natural-language task → skill set + order
- **Output contract** types shared across orchestrated tasks
- Explicit **execution mode** flag (`sequential` vs `parallel_subagents`) with honest platform limits
- Automated tests for routing / missing skills / contract shape

## Integration limitations

1. **Skills are prompts, not services** — “calling” a skill = load instructions into an agent context; no RPC.
2. **`disable-model-invocation: true`** — skills do not auto-attach from ambient context; orchestrator (or user) must name/read them.
3. **No guaranteed multi-skill parallel runtime** for markdown skills; parallel only via multiple `Task` subagents if the host allows, each given one skill’s instructions.
4. **Cannot invent platform Skill Marketplace APIs** — registry lives in-repo as JSON + TypeScript.
5. **MCP ≠ Skill** — TinyFish/Rime assist specialists; they are not entries 01–15.
6. **Do not assume** Cursor always runs N experts concurrently; default plan is **sequential artifact handoff**.

## Recommended architecture (M1)

```text
.cursor/universal-education-ai/
  data/skills.registry.json     # source of truth for 15 skills
  src/registry.ts               # load + filesystem validation
  src/router.ts                 # task → selected_skills + execution_order
  src/execution.ts              # sequential plan; optional parallel waves metadata
  src/contract.ts               # Output Contract builders
  src/*.test.ts                 # ≥10 scenario tests
  reports/                      # audit + M1 completion
```

Orchestrator skill **references** this package; skills themselves are **not** overwritten.

## Platform parallel verdict

| Mode | Supported? | When |
|------|------------|------|
| `sequential` | **Yes (default)** | Always — pass artifacts between steps |
| `parallel_subagents` | **Optional** | Host supports multiple `Task` calls in one turn; independent READY tasks only |
| Native skill-parallel API | **No** | Do not simulate |

## Skill inventory check (filesystem)

| ID | Folder | SKILL.md |
|----|--------|----------|
| 01–15 | all listed names | present |
| — | `review-video` | present (helper) |
