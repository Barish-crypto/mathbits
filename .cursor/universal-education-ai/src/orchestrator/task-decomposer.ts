import type { RoutePlan, RouteRequest, SkillsRegistryFile } from "../types.js";
import { getSkillById } from "../registry.js";
import type { AgentRole, OrchestratorTask, TaskGraph } from "./types.js";

const ROLE_BY_SKILL: Record<string, AgentRole> = {
  "01": "production",
  "02": "research",
  "03": "simulation",
  "04": "simulation",
  "05": "simulation",
  "06": "simulation",
  "07": "simulation",
  "08": "design",
  "09": "design",
  "10": "production",
  "11": "production",
  "12": "qa",
  "13": "production",
  "14": "production",
  "15": "orchestrator",
  "16": "qa",
  "17": "qa",
};

export function roleForSkillId(skillId: string): AgentRole {
  const prefix = skillId.split("-")[0];
  if (ROLE_BY_SKILL[prefix]) return ROLE_BY_SKILL[prefix];
  const byName: Record<string, AgentRole> = {
    "algorithm-video-creator": "production",
    "algorithm-researcher": "research",
    "algorithm-animator": "simulation",
    "mathematics-visualizer": "simulation",
    "physics-simulator": "simulation",
    "ai-visualization-engineer": "simulation",
    "3d-motion-designer": "simulation",
    "educational-scriptwriter": "design",
    "storyboard-architect": "design",
    "video-rendering-engineer": "production",
    "audio-narration-engineer": "production",
    "scientific-accuracy-fact-checker": "qa",
    "interactive-learning-experience-designer": "production",
    "educational-platform-architect": "production",
    "supreme-ai-orchestrator": "orchestrator",
    "universal-debugger": "qa",
    "universal-qa-engineer": "qa",
  };
  return byName[skillId] || "production";
}

function complexityForSkill(skillId: string): "low" | "medium" | "high" {
  if (skillId.startsWith("12") || skillId.includes("fact-checker")) return "medium";
  if (skillId.startsWith("10") || skillId.startsWith("07") || skillId.includes("3d")) return "high";
  if (skillId.startsWith("02") || skillId.includes("researcher")) return "medium";
  return "medium";
}

function defaultAcceptance(skillId: string, objective: string): string[] {
  const base = [
    `Addresses objective: ${objective.slice(0, 120)}`,
    "Produces at least one validated artifact reference",
    "Lists evidence for claims made",
    "Does not invent unsupported facts",
  ];
  if (skillId.startsWith("12") || skillId.includes("fact-checker")) {
    base.push("Includes claim-by-claim verification with sources or UNVERIFIED markers");
  }
  if (skillId.startsWith("10") || skillId.includes("video-rendering")) {
    base.push("References concrete media path or encoding job id when claiming video output");
  }
  if (skillId.startsWith("16") || skillId.includes("universal-debugger")) {
    base.push("Produces structured DEBUG REPORT with runtime evidence, root cause confidence, regression test, and honest final status");
  }
  if (skillId.startsWith("17") || skillId.includes("universal-qa-engineer")) {
    base.push("Produces schema-validated UNIVERSAL QA REPORT with independent evidence and honest final verdict");
  }
  return base;
}

function expectedOutputsFor(skillId: string): string[] {
  const map: Record<string, string[]> = {
    "02": ["research_report"],
    "12": ["scientific_evidence", "qa_report"],
    "08": ["script"],
    "09": ["storyboard"],
    "03": ["animation_spec"],
    "04": ["mathematical_model", "simulation_spec"],
    "05": ["simulation_spec"],
    "06": ["simulation_spec", "animation_spec"],
    "07": ["scene_3d_spec"],
    "11": ["audio_spec"],
    "10": ["video"],
    "13": ["interactive_module"],
    "14": ["other"],
    "01": ["video", "other"],
  };
  const prefix = skillId.split("-")[0];
  return map[prefix] || map[skillId] || ["other"];
}

/**
 * Build a dependency-aware task graph from M1 routing.
 * Avoids unrelated skills; requires measurable acceptance criteria.
 */
export function decomposeTasks(
  request: RouteRequest,
  plan: RoutePlan,
  reg: SkillsRegistryFile
): TaskGraph {
  if (plan.needs_clarification) {
    return {
      root_objective: request.objective,
      domain: plan.domain,
      tasks: [],
      edges: [],
      clarification_needed: true,
      clarification_questions: plan.clarification_questions.slice(),
    };
  }

  const order = plan.execution_order.filter((id) => id !== "15" && !id.includes("supreme-ai-orchestrator"));
  const selected = order.length ? order : plan.selected_skills.filter((id) => !id.startsWith("15"));

  const depMap = plan.dependencies || {};
  const tasks: OrchestratorTask[] = [];
  const edges: Array<{ from: string; to: string }> = [];
  const idBySkill = new Map<string, string>();

  selected.forEach((skillId, index) => {
    const sk = getSkillById(reg, skillId);
    const canonical = sk?.skill_id || skillId;
    const task_id = `task-${String(index + 1).padStart(2, "0")}-${canonical}`;
    idBySkill.set(canonical, task_id);
    idBySkill.set(skillId, task_id);

    const rawDeps = (depMap[canonical] || depMap[skillId] || sk?.dependencies || []).filter(
      (d) => selected.includes(d) || selected.some((s) => s === d || s.startsWith(d) || d.startsWith(s.split("-")[0]))
    );

    // Normalize deps to selected skill ids present in this plan
    const depsSkills = rawDeps
      .map((d) => {
        const hit = selected.find((s) => s === d || s.startsWith(d) || getSkillById(reg, s)?.skill_id === d);
        return hit || null;
      })
      .filter((x): x is string => Boolean(x));

    tasks.push({
      task_id,
      parent_task_id: null,
      objective: `${request.objective} — ${sk?.name || skillId}`,
      assigned_skill: canonical,
      assigned_agent_role: roleForSkillId(canonical),
      input_artifacts: [],
      expected_outputs: expectedOutputsFor(canonical),
      dependencies: [], // filled after all ids known
      priority: index + 1,
      estimated_complexity: complexityForSkill(canonical),
      acceptance_criteria: defaultAcceptance(canonical, request.objective),
      status: "PENDING",
      retries: 0,
    });

    // stash for second pass
    (tasks[tasks.length - 1] as OrchestratorTask & { _depsSkills?: string[] })._depsSkills = depsSkills;
  });

  // Wave-based deps: skills in later waves depend on previous wave skills if no explicit dep
  const waveIndex = new Map<string, number>();
  plan.waves.forEach((wave, wi) => {
    for (const sid of wave) waveIndex.set(sid, wi);
  });

  for (const t of tasks) {
    const extra = (t as OrchestratorTask & { _depsSkills?: string[] })._depsSkills || [];
    const depTaskIds = new Set<string>();
    for (const ds of extra) {
      const tid = idBySkill.get(ds);
      if (tid && tid !== t.task_id) depTaskIds.add(tid);
    }

    const myWave = waveIndex.get(t.assigned_skill) ?? 0;
    if (depTaskIds.size === 0 && myWave > 0) {
      // Depend on all tasks from previous wave that are in this graph
      for (const prev of tasks) {
        const pw = waveIndex.get(prev.assigned_skill) ?? 0;
        if (pw === myWave - 1) depTaskIds.add(prev.task_id);
      }
    }

    t.dependencies = [...depTaskIds];
    for (const from of t.dependencies) {
      edges.push({ from, to: t.task_id });
    }
    delete (t as OrchestratorTask & { _depsSkills?: string[] })._depsSkills;
  }

  // Mark READY vs PENDING
  for (const t of tasks) {
    t.status = t.dependencies.length === 0 ? "READY" : "PENDING";
  }

  return {
    root_objective: request.objective,
    domain: plan.domain,
    tasks,
    edges,
    clarification_needed: false,
    clarification_questions: [],
  };
}

/** Detect cycles in task graph edges. */
export function detectTaskCycles(graph: TaskGraph): string[] {
  const adj = new Map<string, string[]>();
  for (const t of graph.tasks) adj.set(t.task_id, []);
  for (const e of graph.edges) {
    adj.get(e.from)?.push(e.to);
  }
  const cycles: string[] = [];
  const visiting = new Set<string>();
  const stack: string[] = [];

  const dfs = (id: string): boolean => {
    if (visiting.has(id)) {
      cycles.push([...stack, id].join("→"));
      return true;
    }
    visiting.add(id);
    stack.push(id);
    for (const n of adj.get(id) || []) {
      if (dfs(n)) return true;
    }
    stack.pop();
    visiting.delete(id);
    return false;
  };

  for (const t of graph.tasks) dfs(t.task_id);
  return cycles;
}
