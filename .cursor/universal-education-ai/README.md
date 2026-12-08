# Universal Education AI — M1 Skill Integration + M2 Orchestration

**Architecture (M1 + M2):**

```
USER → supreme-ai-orchestrator → runOrchestrator()
        ↓
┌ M1: Registry │ Router │ Execution plan │ Contract ┐
└──────────────────────────────────────────────────┘
        ↓
┌ M2: Decompose │ Load SKILL.md │ Dispatch │ Artifacts │ Recover │ Supervisor ┐
└────────────────────────────────────────────────────────────────────────────┘
```

Package root: `C:/Project/.cursor/universal-education-ai/`  
Skills (unchanged): `C:/Project/.cursor/skills/<name>/SKILL.md`

## What this package does

### M1 — Skill Integration Core

| Module | File | Role |
|--------|------|------|
| Skill Registry | `data/skills.registry.json` + `src/registry.ts` | 15 skills + metadata; validate files/deps |
| Task Router | `src/router.ts` | Choose skills + order from objective |
| Execution Engine | `src/execution.ts` | Sequential default; optional parallel waves |
| Output Contract | `src/contract.ts` + `src/types.ts` | Standardized TaskResult / SkillResult |

### M2 — Autonomous Multi-Agent Orchestration

| Module | Path | Role |
|--------|------|------|
| Orchestrator | `src/orchestrator/orchestrator.ts` | End-to-end `runOrchestrator` |
| Skill Loader | `src/orchestrator/skill-loader.ts` | Live SKILL.md + reference.md |
| Decomposer | `src/orchestrator/task-decomposer.ts` | Task graph + roles |
| Dispatcher | `src/orchestrator/agent-dispatcher.ts` | Waves + adapters |
| Artifacts | `src/orchestrator/artifact-manager.ts` | Provenance handoff |
| Supervisor | `src/orchestrator/supervisor.ts` | Six quality gates |
| Recovery | `src/orchestrator/recovery-manager.ts` | Bounded retry / fallback |
| Adapters | `src/adapters/*` | Sequential always; Cursor Task honest boundary |

It does **not** replace Skill markdown and does **not** call `Skill.execute()` (API does not exist).  
It does **not** invent a Node Cursor Task API — parallel requires host-injected `hostDispatch`.

## Registry

Each of the 15 entries includes:

`skill_id`, `name`, `skill_file`, `description`, `responsibilities`, `activation_conditions`, `dependencies`, `input_schema`, `output_schema`, `quality_requirements`, `folder`

Optional helper (not in the 15): `review-video` under `helper_skills`.

```powershell
npm run audit-fs   # validates JSON + SKILL.md on disk
```

`validateRegistry()` returns structured errors: `DUPLICATE_ID`, `MISSING_SKILL_FILE`, `INVALID_DEPENDENCY`, `CIRCULAR_DEPENDENCY`, …

## Routing

```ts
import { routeObjective, routeRequest } from "./src/index.js";

routeObjective({
  objective: "Gradient Descent 3D educational video",
  domain: "mathematics",
  desired_output: ["video", "3d"],
  constraints: { freeToolsOnly: true },
});
```

Output: `selected_skills`, `execution_order`, `dependencies`, `rationale`, `execution_mode`, `waves`, `needs_clarification`, …

Supports domains: algorithm, mathematics, physics, AI, 3D, video, interactive, research, platform, cross-domain.  
Unknown/ambiguous → clarification questions + fallback skill `15`.

**Does not invoke all 15 for every task.**

## Execution

- **Default:** `sequential` — one skill step at a time; pass `artifact_references`.
- **`parallel_subagents`:** only when `hostSupportsParallelSubagents: true` **and** a wave has width > 1.
- Planner **never fabricates** that subagents ran.

## Output contract (`TaskResult`)

Required fields include:  
`task_id`, `objective`, `domain`, `constraints`, `selected_skills`, `execution_order`, `execution_mode`, `status`, `input`, `output`, `evidence`, `validation_status`, `errors`, `artifact_references`, `unresolved_issues`, `next_action`, `skill_results`

Enums are explicit (`TASK_STATUSES`, `VALIDATION_STATUSES`, `EXECUTION_MODES`, `EDUCATION_DOMAINS`). No unvalidated `any`.

## Adding a Skill (process)

1. Create `../skills/<name>/SKILL.md` (do not delete others).  
2. Add entry to `data/skills.registry.json` with all required fields.  
3. Run `npm run audit-fs` and `npm test`.  
4. Extend router activation heuristics if needed.

## Tests

```powershell
cd C:\Project\.cursor\universal-education-ai
npm install
npm test
npm run typecheck
```

Coverage includes M1 routing scenarios plus M2: skill loading, decomposition, sequential/prepared adapters, artifact handoff, recovery, supervisor gates, mock-vs-real honesty.

```ts
import { runOrchestrator } from "./src/index.js";

const { report } = await runOrchestrator({
  objective: "Black hole educational video",
  domain: "physics",
  sciencePipeline: true,
});
// report.real_vs_mock.real_host_dispatches === 0 unless hostDispatch injected
```

## Limitations

1. Skills use `disable-model-invocation: true` — must be named/read explicitly.  
2. No native Skill RPC — orchestration loads instructions into agents.  
3. Parallel requires Cursor multi-`Task` confirmation + optional `hostDispatch`.  
4. MathBits free-produce defaults stay separate; M4 educational renders call `video/server` via an additive producer (does not rewrite Create UX).  
5. Scientific accuracy requires evidence artifacts — assigning skill 12 is not enough.  
6. Default sequential runner proves load/handoff (`skill_ack`); specialist content needs host agents or injected runners.  
7. A render stage submission is never COMPLETED without a validated MP4 + QC.

## M2.1 — Real Execution Bridge

```ts
import { createExecutionBridge, runOrchestrator } from "./src/index.js";

const bridge = createExecutionBridge({
  // hostExecutor: trustedHost, // real_injected only when provided
  defaultModePreference: ["manual_host", "sequential"],
});

await runOrchestrator(request, { executionBridge: bridge });
```

- Modes: `real_native` (unavailable in Node), `real_injected`, `manual_host`, `sequential`, `prepared_only`, `mock`.
- Receipts required for any `real_*` claim.
- See `reports/M2_1_AUDIT_REPORT.md` and `reports/M2_1_IMPLEMENTATION_REPORT.md`.

## M2.2 — Host-Native Multi-Agent Execution

Host-mediated protocol (`src/host/`): chat Cursor `Task` launches specialists; Node plans/loads Skills/ingests/supervises.

```ts
import { buildMergeSortLivePlan, HostMultiAgentSession } from "./src/index.js";
```

Live Merge Sort A∥B→C verified — see `reports/M2_2_LIVE_EXECUTION_REPORT.md`.  
Node still cannot call Task directly; do not claim Node-native Task API.

## M3 — Universal Knowledge Engine

`src/knowledge/` — ontology (20+ extensible domains), graph, sources, evidence, claims/verification, versioning, cross-domain reasoning, `KnowledgeService`.

```ts
import { KnowledgeService } from "./src/index.js";
const ks = KnowledgeService.inMemory("orchestrator");
```

Local JSON: `data/knowledge/`. Live Merge Sort package: `reports/M3_LIVE_EXPERIMENT_REPORT.md`.

## M4 — Universal Video Production Engine

`src/video/` — VideoJob orchestrator, concept/research/script/storyboard, quality gates.  
Media encode delegates to `C:/Project/video/server` (real merge_sort engine + educational 16:9 VN producer).

Reports: `reports/M4_AUDIT_REPORT.md`, `M4_LIVE_VIDEO_REPORT.md`, `M4_QUALITY_REPORT.md`.

## M4 stop line

No M5, LMS features, deploy, publish, or git push without approval.
