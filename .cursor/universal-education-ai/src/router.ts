import { getSkillById, loadRegistry } from "./registry.js";
import type {
  EducationDomain,
  ExecutionMode,
  RoutePlan,
  RouteRequest,
  SkillsRegistryFile,
} from "./types.js";
import { resolveExecutionMode } from "./execution.js";

function fold(s: string): string {
  return s
    .toLowerCase()
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .replace(/đ/g, "d");
}

export function inferDomain(text: string, explicit?: string): EducationDomain {
  if (explicit) {
    const e = fold(explicit);
    const known: EducationDomain[] = [
      "algorithm",
      "mathematics",
      "physics",
      "ai",
      "3d",
      "video",
      "interactive",
      "research",
      "platform",
      "cross-domain",
    ];
    for (const k of known) if (e === k || e.includes(k)) return k;
  }
  const t = fold(text);
  const hits: EducationDomain[] = [];
  if (/sort|search|bfs|dfs|algorithm|bubble|quick\s*sort/.test(t)) hits.push("algorithm");
  if (/gradient|derivative|integral|equation|matrix|fractal|calculus|math/.test(t)) hits.push("mathematics");
  if (/gravity|orbit|black\s*hole|physics|relativity|collision|newton/.test(t)) hits.push("physics");
  if (/neural|transformer|llm|ai\b|backprop|attention/.test(t)) hits.push("ai");
  if (/\b3d\b|true_3d|cinematic|flythrough/.test(t)) hits.push("3d");
  if (/video|mp4|tiktok|render|60\s*s|60\s*giay/.test(t)) hits.push("video");
  if (/interactive|lab|quiz|sandbox/.test(t)) hits.push("interactive");
  if (/research|paper|reference|nguyen cuu/.test(t)) hits.push("research");
  if (/platform|taxonomy|cms|architecture|lms/.test(t)) hits.push("platform");
  if (hits.length >= 2) return "cross-domain";
  return hits[0] || "unknown";
}

/** Score skills by activation_conditions + keyword heuristics. */
export function scoreSkills(request: string, reg: SkillsRegistryFile): Map<string, number> {
  const t = fold(request);
  const scores = new Map<string, number>();

  for (const s of reg.skills) {
    let score = 0;
    for (const cond of s.activation_conditions) {
      const c = fold(cond);
      if (c && t.includes(c)) score += 3;
      for (const tok of c.split(/\s+/).filter((x) => x.length > 3)) {
        if (t.includes(tok)) score += 1;
      }
    }
    scores.set(s.skill_id, score);
  }

  const boost = (id: string, n: number) => scores.set(id, (scores.get(id) || 0) + n);

  if (/sort|quick\s*sort|bubble|merge\s*sort|binary\s*search|bfs|dfs|algorithm\s*anim/.test(t)) {
    boost("03", 5);
    boost("01", 2);
  }
  if (/gradient\s*descent|derivative|integral|equation|matrix|fractal|calculus/.test(t)) {
    boost("04", 6);
  }
  if (/gravity|orbit|black\s*hole|ho den|relativity|collision|newton|event\s*horizon/.test(t)) {
    boost("05", 6);
  }
  if (/neural|transformer|llm|backprop|attention|diffusion|reinforcement/.test(t)) {
    boost("06", 6);
  }
  if (/\b3d\b|true_3d|procedural_3d|cinematic|flythrough/.test(t)) {
    boost("07", 5);
  }
  if (/script|narrat|hook|kich ban|voice-?over|loi binh/.test(t)) {
    boost("08", 4);
  }
  if (/storyboard|shot\s*list|scene-by-scene|phan canh/.test(t)) {
    boost("09", 4);
  }
  if (/render|ffmpeg|mp4|encode|thumbnail/.test(t)) {
    boost("10", 4);
  }
  if (/tts|subtitle|sfx|vietnamese narration|am thanh|voice mode/.test(t)) {
    boost("11", 4);
  }
  if (/fact-?check|verif|scientific accuracy|kiem chung|unsupported/.test(t)) {
    boost("12", 5);
  }
  if (/interactive|lab|quiz|sandbox|learning by doing|mo phong tuong tac/.test(t)) {
    boost("13", 5);
  }
  if (/platform|architecture|taxonomy|knowledge graph|cms|lms|\bapi\b design/.test(t)) {
    boost("14", 5);
  }
  if (/orchestrat|coordinate|full lesson|end-to-end|master workflow|bai hoc (tich hop|toan dien)/.test(t)) {
    boost("15", 4);
  }
  if (/\bdebug\b|\bbug\b|fix\s+bug|root\s*cause|stack\s*trace|exception|regression|deadlock|race\s*condition|memory\s*leak|crash|ffmpeg\s+error|health\s*audit|failure|sua\s*loi|tim\s*bug/.test(t)) {
    boost("16", 7);
  }
  if (/\bqa\b|quality\s+assurance|acceptance\s+test|release\s+readiness|end-to-end\s+test|media\s+qa|verify\s+fix|independent\s+verif|kiem\s*thu|xac\s*minh/.test(t)) {
    boost("17", 7);
  }
  if (/research|paper|history|nguyen cuu|references/.test(t)) {
    boost("02", 4);
  }
  if (/video|60\s*s|60\s*giay|short|tiktok/.test(t)) {
    boost("10", 2);
    boost("01", 2);
  }

  return scores;
}

export function topoSort(ids: string[], reg: SkillsRegistryFile): string[] {
  const set = new Set(ids);
  const sorted: string[] = [];
  const temp = new Set<string>();
  const perm = new Set<string>();

  const visit = (id: string) => {
    if (perm.has(id)) return;
    if (temp.has(id)) return;
    temp.add(id);
    const sk = getSkillById(reg, id);
    for (const dep of sk?.dependencies || []) {
      if (set.has(dep)) visit(dep);
    }
    temp.delete(id);
    perm.add(id);
    sorted.push(id);
  };

  const ordered = [...ids].sort((a, b) => a.localeCompare(b));
  for (const id of ordered) visit(id);
  return sorted;
}

export function buildWaves(executionOrder: string[], reg: SkillsRegistryFile): string[][] {
  const remaining = new Set(executionOrder);
  const done = new Set<string>();
  const waves: string[][] = [];

  while (remaining.size > 0) {
    const wave: string[] = [];
    for (const id of executionOrder) {
      if (!remaining.has(id)) continue;
      const sk = getSkillById(reg, id);
      const unmet = (sk?.dependencies || []).filter((d) => executionOrder.includes(d) && !done.has(d));
      if (unmet.length === 0) wave.push(id);
    }
    if (wave.length === 0) {
      waves.push([...remaining]);
      break;
    }
    wave.sort((a, b) => a.localeCompare(b));
    waves.push(wave);
    for (const id of wave) {
      remaining.delete(id);
      done.add(id);
    }
  }
  return waves;
}

export interface RouteOptions {
  forceOrchestrator?: boolean;
  minScore?: number;
  sciencePipeline?: boolean;
  executionMode?: ExecutionMode;
  hostSupportsParallelSubagents?: boolean;
  preferParallel?: boolean;
  domain?: string;
  desired_output?: string | string[];
}

function collectDependencies(ids: string[], reg: SkillsRegistryFile): Record<string, string[]> {
  const out: Record<string, string[]> = {};
  for (const id of ids) {
    const sk = getSkillById(reg, id);
    out[id] = (sk?.dependencies || []).filter((d) => ids.includes(d));
  }
  return out;
}

function applyPipelines(
  t: string,
  selected: Set<string>,
  rationale: string[],
  opts: RouteOptions
): void {
  const scienceHeavy =
    opts.sciencePipeline !== false &&
    (/black\s*hole|gravity|gradient|neural|relativity|physics|astronomy|algorithm|equation|verify|fact/.test(t) ||
      selected.has("04") ||
      selected.has("05") ||
      selected.has("06") ||
      selected.has("03"));

  if (scienceHeavy) {
    selected.add("02");
    selected.add("12");
    rationale.push("science pipeline → 02,12");
  }

  const wantsVideo = /video|mp4|render|60\s*s|60\s*giay|short|tiktok|animation/.test(t);
  if (wantsVideo) {
    selected.add("08");
    selected.add("09");
    selected.add("10");
    rationale.push("video pipeline → 08,09,10");
    if (/narrat|tts|voice|vietnamese|am thanh|loi binh/.test(t)) {
      selected.add("11");
      rationale.push("narration → 11");
    }
  }

  if (/\b3d\b|true_3d|procedural/.test(t)) {
    selected.add("07");
    rationale.push("3d → 07");
  }

  if (/interactive|lab|quiz|sandbox|mo phong tuong tac/.test(t)) {
    selected.add("13");
    rationale.push("interactive → 13");
  }

  if (/platform|architecture|taxonomy|cms/.test(t)) {
    selected.add("14");
    rationale.push("platform → 14");
  }

  if (
    /\bdebug\b|\bbug\b|fix\s+bug|root\s*cause|stack\s*trace|exception|regression|deadlock|race\s*condition|memory\s*leak|crash|ffmpeg\s+error|health\s*audit|failure|sua\s*loi|tim\s*bug/.test(t) ||
    fold(opts.domain || "") === "debugging"
  ) {
    selected.add("16");
    rationale.push("debug/failure → 16 universal-debugger");
  }

  if (
    /\bqa\b|quality\s+assurance|acceptance\s+test|release\s+readiness|end-to-end\s+test|media\s+qa|verify\s+fix|independent\s+verif|kiem\s*thu|xac\s*minh/.test(t) ||
    fold(opts.domain || "") === "qa"
  ) {
    selected.add("17");
    rationale.push("qa/verification → 17 universal-qa-engineer");
  }

  const multi =
    selected.size >= 3 ||
    /full lesson|comprehensive|coordinate|orchestrat|bai hoc|end-to-end|tich hop/.test(t);
  if (multi || opts.forceOrchestrator) {
    selected.add("15");
    rationale.push("multi-skill → 15 orchestrator");
  }

  if (/gradient\s*descent/.test(t) && /\b3d\b/.test(t) && /video/.test(t)) {
    for (const id of ["02", "12", "04", "08", "09", "03", "07", "11", "10", "15"]) {
      selected.add(id);
    }
    rationale.push("GD+3D+video canonical set");
  }

  // Desired output hints
  const desired = Array.isArray(opts.desired_output)
    ? opts.desired_output.join(" ")
    : opts.desired_output || "";
  const d = fold(desired);
  if (/interactive|quiz|lab/.test(d)) {
    selected.add("13");
    rationale.push("desired_output → 13");
  }
  if (/video|mp4/.test(d)) {
    selected.add("10");
    selected.add("08");
    selected.add("09");
    rationale.push("desired_output → video pipeline");
  }
  if (/3d/.test(d)) {
    selected.add("07");
    rationale.push("desired_output → 07");
  }
}

/**
 * Route an actual execution failure to Skill 16 (universal-debugger) plus any
 * relevant domain/production specialist without fabricating host agent execution.
 */
export function routeFailureToDebugger(
  failure: {
    component: string;
    error: string;
    severity?: "P0" | "P1" | "P2" | "P3" | "P4";
    stage?: string;
  },
  reg: SkillsRegistryFile = loadRegistry()
): RoutePlan {
  const objective = `Debug ${failure.severity ?? "P1"} failure in ${failure.component}${
    failure.stage ? ` (stage: ${failure.stage})` : ""
  }: ${failure.error}`;
  const plan = routeRequest(objective, reg, { domain: "debugging" });
  if (!plan.selected_skills.includes("16")) {
    plan.selected_skills.unshift("16");
    plan.execution_order = topoSort(plan.selected_skills, reg);
    plan.parallel_groups = buildWaves(plan.execution_order, reg);
    plan.rationale.push("failure-fallback → 16 universal-debugger");
  }
  return plan;
}

/**
 * Route post-fix verification from Skill 16 (universal-debugger) to Skill 17
 * (universal-qa-engineer) for independent re-testing and regression confirmation.
 */
export function routePostFixVerificationToQA(
  fixContext: {
    issueId: string;
    affectedModule: string;
    summary: string;
  },
  reg: SkillsRegistryFile = loadRegistry()
): RoutePlan {
  const objective = `Independent QA verification for ${fixContext.issueId} in ${fixContext.affectedModule}: verify fix and regression prevention (${fixContext.summary})`;
  const plan = routeRequest(objective, reg, { domain: "qa" });
  if (!plan.selected_skills.includes("17")) {
    plan.selected_skills.unshift("17");
    plan.execution_order = topoSort(plan.selected_skills, reg);
    plan.parallel_groups = buildWaves(plan.execution_order, reg);
    plan.rationale.push("post-fix-verification → 17 universal-qa-engineer");
  }
  return plan;
}

/**
 * Structured entry: objective + domain + desired_output + constraints.
 */
export function routeObjective(
  req: RouteRequest,
  reg: SkillsRegistryFile = loadRegistry()
): RoutePlan {
  return routeRequest(req.objective, reg, {
    minScore: req.minScore,
    sciencePipeline: req.sciencePipeline,
    forceOrchestrator: req.forceOrchestrator,
    executionMode: req.constraints?.executionMode,
    hostSupportsParallelSubagents: req.constraints?.hostSupportsParallelSubagents,
    preferParallel: req.constraints?.executionMode === "parallel_subagents",
    domain: req.domain,
    desired_output: req.desired_output,
  });
}

/**
 * Select skills for a natural-language educational task.
 * Unknown/ambiguous → needs_clarification + fallback_skill 15 or 02.
 */
export function routeRequest(
  request: string,
  reg: SkillsRegistryFile = loadRegistry(),
  opts: RouteOptions = {}
): RoutePlan {
  const scores = scoreSkills(request, reg);
  const minScore = opts.minScore ?? 3;
  const t = fold(request);
  const rationale: string[] = [];
  const selected = new Set<string>();
  const clarification_questions: string[] = [];

  const domain = inferDomain(request, opts.domain);
  rationale.push(`domain=${domain}`);

  for (const [id, score] of scores) {
    if (score >= minScore) {
      selected.add(id);
      rationale.push(`${id} score=${score}`);
    }
  }

  applyPipelines(t, selected, rationale, opts);

  // Domain explicit boosts
  if (opts.domain === "physics" || domain === "physics") {
    selected.add("05");
    rationale.push("domain physics → 05");
  }
  if (opts.domain === "mathematics" || domain === "mathematics") {
    selected.add("04");
    rationale.push("domain mathematics → 04");
  }
  if (opts.domain === "ai" || domain === "ai") {
    selected.add("06");
    rationale.push("domain ai → 06");
  }
  if (opts.domain === "algorithm" || domain === "algorithm") {
    selected.add("03");
    rationale.push("domain algorithm → 03");
  }

  let needs_clarification = false;
  let fallback_skill: string | null = null;

  if (!request.trim()) {
    needs_clarification = true;
    clarification_questions.push("Missing objective: what topic should we teach?");
    fallback_skill = "15";
  } else if (selected.size === 0 || domain === "unknown") {
    needs_clarification = true;
    clarification_questions.push(
      "Ambiguous or unknown task — specify domain (algorithm/math/physics/AI) and desired output (video/interactive/research)."
    );
    fallback_skill = "15";
    selected.add("15");
    rationale.push("fallback → 15 orchestrator for clarification");
  }

  const missing_skills: string[] = [];
  for (const id of selected) {
    if (!getSkillById(reg, id)) missing_skills.push(id);
  }

  const ids = [...selected].filter((id) => getSkillById(reg, id));
  const execution_order = topoSort(ids, reg);
  const waves = buildWaves(execution_order, reg);
  const dependencies = collectDependencies(ids, reg);

  const draftPlan: RoutePlan = {
    objective: request.trim(),
    domain,
    selected_skills: ids.sort((a, b) => a.localeCompare(b)),
    execution_order,
    dependencies,
    rationale,
    execution_mode: "sequential",
    waves,
    missing_skills,
    needs_clarification,
    clarification_questions,
    fallback_skill,
    orchestrator: ids.includes("15") ? "15" : "",
  };

  draftPlan.execution_mode = resolveExecutionMode(draftPlan, {
    preferParallel: opts.preferParallel || opts.executionMode === "parallel_subagents",
    hostSupportsParallelSubagents: opts.hostSupportsParallelSubagents === true,
  });

  if (
    opts.executionMode === "parallel_subagents" &&
    draftPlan.execution_mode === "sequential"
  ) {
    rationale.push("parallel requested but host/waves not eligible → sequential fallback");
  }

  return draftPlan;
}
