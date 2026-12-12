/**
 * Singularity multi-branch recursion tree.
 *
 * Finishing (or NOOPing enough times on) one branch advances the cursor to the
 * next — waves must fan out across content / visual / QA / growth / revenue,
 * not stick forever on the same agent_suite patch.
 *
 * State: `.evolution/singularity/recursion_branches.json`
 * Hard rails unchanged; softBrakes=false OK.
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const MODULE_DIR = path.dirname(fileURLToPath(import.meta.url));
const VIDEO_ROOT = path.resolve(MODULE_DIR, "../../..");
const DEFAULT_SINGULARITY_DIR = path.join(VIDEO_ROOT, ".evolution", "singularity");

/**
 * Target ids mirrored from singularityEngine (avoid circular import).
 * Keep in sync with SingularityTargetId.
 */
export type BranchTargetId =
  | "revenue_mode_1_plus_3"
  | "viral_visual_atoms_engage"
  | "tiktok_publish_reliability"
  | "viral_formats_myth_quiz_number"
  | "free_local_qa_layout"
  | "agent_suite_reliability"
  | "skill_15_docs_registry"
  | "cost_control_grok_off";

/** Canonical branch ids — order = default tree walk. */
export const RECURSION_BRANCH_IDS = [
  "content_hook_vi",
  "visual_atoms_motion",
  "m811_complexity_uplift",
  "storyboard_clarity",
  "qa_layout",
  "growth_packaging",
  "viral_format_balance",
  "agent_suite_spine",
  "tiktok_publish",
  "revenue_plumbing",
  "skill_docs",
] as const;

export type RecursionBranchId = (typeof RECURSION_BRANCH_IDS)[number];

export interface RecursionBranchDef {
  id: RecursionBranchId;
  /** Primary Singularity target this branch hardens. */
  target: BranchTargetId;
  /** Optional secondary targets boosted with the branch. */
  secondaryTargets?: BranchTargetId[];
  /** CREATE agents emphasized when agent_suite is in the wave. */
  agents?: string[];
  /** Human-readable purpose (VI/EN mix OK). */
  purpose: string;
}

/** Branch tree — content+visual included but not the only leaf. */
export const RECURSION_BRANCHES: RecursionBranchDef[] = [
  {
    id: "content_hook_vi",
    target: "viral_formats_myth_quiz_number",
    secondaryTargets: ["agent_suite_reliability"],
    agents: ["ScriptwriterAgent", "TrendHunterAgent", "ResearchAgent"],
    purpose: "Hook ≤2s VI + concept cards (myth/quiz/number)",
  },
  {
    id: "visual_atoms_motion",
    target: "viral_visual_atoms_engage",
    secondaryTargets: ["agent_suite_reliability"],
    agents: ["VisualGeneratorAgent", "VideoGeneratorAgent", "StoryboardAgent"],
    purpose: "Viral Visual Atoms assemble/cascade/orbit + concept_map energy",
  },
  {
    id: "m811_complexity_uplift",
    target: "agent_suite_reliability",
    secondaryTargets: ["viral_visual_atoms_engage", "viral_formats_myth_quiz_number"],
    agents: [
      "ManagerAgent",
      "ScriptwriterAgent",
      "StoryboardAgent",
      "VisualGeneratorAgent",
      "QAInspectorAgent",
      "VideoGeneratorAgent",
    ],
    purpose:
      "Raise M8.11 complexity toward CREATE baseline: full accurate video + vivid anti-bot viz/animation (typed contracts/gates)",
  },
  {
    id: "storyboard_clarity",
    target: "agent_suite_reliability",
    secondaryTargets: ["viral_formats_myth_quiz_number"],
    agents: ["StoryboardAgent", "ManagerAgent", "ScriptwriterAgent"],
    purpose: "3-beat board clarity + scene duration honesty",
  },
  {
    id: "qa_layout",
    target: "free_local_qa_layout",
    secondaryTargets: ["agent_suite_reliability"],
    agents: ["QAInspectorAgent", "VideoGeneratorAgent"],
    purpose: "Free local layout_qa / truncation gates",
  },
  {
    id: "growth_packaging",
    target: "agent_suite_reliability",
    secondaryTargets: ["revenue_mode_1_plus_3"],
    agents: ["GrowthOptimizerAgent", "ManagerAgent"],
    purpose: "Title/hashtag packaging matches contentFormat",
  },
  {
    id: "viral_format_balance",
    target: "viral_formats_myth_quiz_number",
    secondaryTargets: ["viral_visual_atoms_engage"],
    agents: ["TrendHunterAgent", "ScriptwriterAgent", "QAInspectorAgent"],
    purpose: "Balance myth/quiz/number pool + hook audits",
  },
  {
    id: "agent_suite_spine",
    target: "agent_suite_reliability",
    secondaryTargets: ["viral_visual_atoms_engage"],
    agents: [
      "ManagerAgent",
      "TrendHunterAgent",
      "ResearchAgent",
      "ScriptwriterAgent",
      "StoryboardAgent",
      "VisualGeneratorAgent",
      "QAInspectorAgent",
      "VideoGeneratorAgent",
      "GrowthOptimizerAgent",
    ],
    purpose: "Full 9-agent recursive harden (CONTENT_VISUAL_FORCE)",
  },
  {
    id: "tiktok_publish",
    target: "tiktok_publish_reliability",
    purpose: "OAuth refresh / cover / caption honesty (no invent views)",
  },
  {
    id: "revenue_plumbing",
    target: "revenue_mode_1_plus_3",
    purpose: "Funnel/SaaS plumbing honesty — never invent $",
  },
  {
    id: "skill_docs",
    target: "skill_15_docs_registry",
    purpose: "Skill 15 / singularity contract docs",
  },
];

export interface RecursionBranchState {
  /** Index into RECURSION_BRANCH_IDS / RECURSION_BRANCHES. */
  branchCursor: number;
  /** Consecutive NOOP/already-present outcomes on the current branch. */
  consecutiveNoops: number;
  /** Waves completed on current branch before advance. */
  wavesOnBranch: number;
  /** Last branch id that advanced away. */
  lastAdvancedFrom?: RecursionBranchId;
  /** History of recent branch visits (newest last). */
  recentBranches: RecursionBranchId[];
  /** Total branch advances. */
  advances: number;
  updatedAt: string;
  honestLabel: string;
}

/** Advance after this many NOOPs on the same branch (prevents sticky loops). */
export const BRANCH_NOOP_ADVANCE_THRESHOLD = 2;

/** Soft max waves on one branch even if still "improving" gen-only churn. */
export const BRANCH_MAX_WAVES_BEFORE_ROTATE = 3;

const DEFAULT_STATE: RecursionBranchState = {
  branchCursor: 0,
  consecutiveNoops: 0,
  wavesOnBranch: 0,
  recentBranches: [],
  advances: 0,
  updatedAt: new Date(0).toISOString(),
  honestLabel:
    "Multi-branch Singularity recursion — finishing one branch opens the next (not sticky single-target)",
};

function branchesPath(singularityDir: string): string {
  return path.join(singularityDir, "recursion_branches.json");
}

function readJson<T>(filePath: string, fallback: T): T {
  try {
    if (!fs.existsSync(filePath)) return fallback;
    return { ...fallback, ...JSON.parse(fs.readFileSync(filePath, "utf8")) } as T;
  } catch {
    return fallback;
  }
}

function writeJson(filePath: string, value: unknown): void {
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  fs.writeFileSync(filePath, `${JSON.stringify(value, null, 2)}\n`, "utf8");
}

export function loadBranchState(
  singularityDir = DEFAULT_SINGULARITY_DIR
): RecursionBranchState {
  const raw = readJson<RecursionBranchState>(branchesPath(singularityDir), DEFAULT_STATE);
  const n = RECURSION_BRANCHES.length;
  const cursor = ((raw.branchCursor % n) + n) % n;
  return {
    ...DEFAULT_STATE,
    ...raw,
    branchCursor: cursor,
    consecutiveNoops: Math.max(0, Number(raw.consecutiveNoops) || 0),
    wavesOnBranch: Math.max(0, Number(raw.wavesOnBranch) || 0),
    recentBranches: Array.isArray(raw.recentBranches)
      ? raw.recentBranches.filter((id): id is RecursionBranchId =>
          RECURSION_BRANCH_IDS.includes(id as RecursionBranchId)
        )
      : [],
    advances: Math.max(0, Number(raw.advances) || 0),
  };
}

export function saveBranchState(
  state: RecursionBranchState,
  singularityDir = DEFAULT_SINGULARITY_DIR
): void {
  writeJson(branchesPath(singularityDir), {
    ...state,
    updatedAt: new Date().toISOString(),
  });
}

export function currentBranch(
  state?: RecursionBranchState,
  singularityDir = DEFAULT_SINGULARITY_DIR
): RecursionBranchDef {
  const st = state || loadBranchState(singularityDir);
  return RECURSION_BRANCHES[st.branchCursor % RECURSION_BRANCHES.length]!;
}

/** Rotate priorityTargets so current branch target leads, then secondaries, then the rest. */
export function rotatePriorityTargets(
  base: BranchTargetId[],
  branch: RecursionBranchDef
): BranchTargetId[] {
  const lead: BranchTargetId[] = [branch.target, ...(branch.secondaryTargets || [])];
  const seen = new Set<BranchTargetId>();
  const out: BranchTargetId[] = [];
  for (const t of [...lead, ...base]) {
    if (seen.has(t)) continue;
    seen.add(t);
    out.push(t);
  }
  return out;
}

export interface BranchWaveOutcome {
  /** Wave applied real file changes or meaningful promote. */
  improved: boolean;
  /** Explicit NOOP / already-present / idle. */
  noop: boolean;
  /** Optional note for review. */
  detail?: string;
}

export interface BranchAdvanceResult {
  advanced: boolean;
  previous: RecursionBranchDef;
  next: RecursionBranchDef;
  state: RecursionBranchState;
  reason: string;
}

/**
 * Record wave outcome for the current branch; advance cursor when:
 * - improved (success → next branch), OR
 * - consecutiveNoops ≥ BRANCH_NOOP_ADVANCE_THRESHOLD, OR
 * - wavesOnBranch ≥ BRANCH_MAX_WAVES_BEFORE_ROTATE (anti-churn).
 */
export function recordBranchWaveOutcome(
  outcome: BranchWaveOutcome,
  singularityDir = DEFAULT_SINGULARITY_DIR
): BranchAdvanceResult {
  const state = loadBranchState(singularityDir);
  const previous = currentBranch(state);
  let consecutiveNoops = state.consecutiveNoops;
  let wavesOnBranch = state.wavesOnBranch + 1;
  let advanced = false;
  let reason = "stay";

  if (outcome.improved) {
    advanced = true;
    reason = `improved → advance from ${previous.id}`;
    consecutiveNoops = 0;
  } else if (outcome.noop) {
    consecutiveNoops += 1;
    if (consecutiveNoops >= BRANCH_NOOP_ADVANCE_THRESHOLD) {
      advanced = true;
      reason = `noop×${consecutiveNoops} ≥ ${BRANCH_NOOP_ADVANCE_THRESHOLD} → advance from ${previous.id}`;
      consecutiveNoops = 0;
    } else {
      reason = `noop ${consecutiveNoops}/${BRANCH_NOOP_ADVANCE_THRESHOLD} on ${previous.id}`;
    }
  } else if (wavesOnBranch >= BRANCH_MAX_WAVES_BEFORE_ROTATE) {
    advanced = true;
    reason = `max waves ${wavesOnBranch} on ${previous.id} → rotate`;
    consecutiveNoops = 0;
  }

  let branchCursor = state.branchCursor;
  let advances = state.advances;
  let lastAdvancedFrom = state.lastAdvancedFrom;
  const recentBranches = [...state.recentBranches];

  if (advanced) {
    branchCursor = (state.branchCursor + 1) % RECURSION_BRANCHES.length;
    advances += 1;
    lastAdvancedFrom = previous.id;
    recentBranches.push(previous.id);
    if (recentBranches.length > 24) recentBranches.splice(0, recentBranches.length - 24);
    wavesOnBranch = 0;
  }

  const nextState: RecursionBranchState = {
    ...state,
    branchCursor,
    consecutiveNoops,
    wavesOnBranch,
    lastAdvancedFrom,
    recentBranches,
    advances,
    updatedAt: new Date().toISOString(),
  };
  saveBranchState(nextState, singularityDir);
  const next = currentBranch(nextState);

  return { advanced, previous, next, state: nextState, reason };
}

/** Score boost so planNextWave prefers the active branch target. */
export function branchEvidenceBoost(branch: RecursionBranchDef): {
  target: BranchTargetId;
  score: number;
  detail: string;
} {
  return {
    target: branch.target,
    score: 62,
    detail: `Branch cursor → ${branch.id}: ${branch.purpose}`,
  };
}

export function listBranchTree(): Array<{ id: RecursionBranchId; target: BranchTargetId; purpose: string }> {
  return RECURSION_BRANCHES.map((b) => ({
    id: b.id,
    target: b.target,
    purpose: b.purpose,
  }));
}
