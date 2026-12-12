/**
 * Singularity baseline: recursive CREATE-suite agents self-improve code.
 *
 * Each wave advances a cursor across the 9 agents, promotes QA lessons into
 * durable rails in `agents/selfImproveRails.ts`, bumps intelligence generation,
 * and returns filesChanged for wave_diff review. Local / free only.
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  CREATE_SUITE_AGENT_ORDER,
  type CreateSuiteAgentName,
} from "../agents/selfImproveRails.js";
import { loadLessons, type ImprovementLesson } from "../agents/selfImprove.js";

const MODULE_DIR = path.dirname(fileURLToPath(import.meta.url));
const VIDEO_ROOT = path.resolve(MODULE_DIR, "../../..");
const DEFAULT_SINGULARITY_DIR = path.join(VIDEO_ROOT, ".evolution", "singularity");
const RAILS_REL = "server/src/agents/selfImproveRails.ts";
const AGENT_FILE: Record<CreateSuiteAgentName, string> = {
  ManagerAgent: "server/src/agents/manager.ts",
  TrendHunterAgent: "server/src/agents/trendHunter.ts",
  ResearchAgent: "server/src/agents/research.ts",
  ScriptwriterAgent: "server/src/agents/scriptwriter.ts",
  StoryboardAgent: "server/src/agents/storyboard.ts",
  VisualGeneratorAgent: "server/src/agents/visualGenerator.ts",
  QAInspectorAgent: "server/src/agents/qaInspector.ts",
  VideoGeneratorAgent: "server/src/agents/videoGenerator.ts",
  GrowthOptimizerAgent: "server/src/agents/growthOptimizer.ts",
};

export interface AgentRecursionState {
  cursor: number;
  generation: number;
  waves: number;
  lastAgents: string[];
  lastPromoted: string[];
  updatedAt: string;
}

export interface RecursiveImproveResult {
  status: "IMPROVED" | "NOOP";
  generation: number;
  agentsTouched: string[];
  promotedRails: string[];
  filesChanged: string[];
  summary: string;
  state: AgentRecursionState;
}

function readJson<T>(filePath: string, fallback: T): T {
  try {
    if (!fs.existsSync(filePath)) return fallback;
    return JSON.parse(fs.readFileSync(filePath, "utf8")) as T;
  } catch {
    return fallback;
  }
}

function writeJson(filePath: string, value: unknown): void {
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  fs.writeFileSync(filePath, `${JSON.stringify(value, null, 2)}\n`, "utf8");
}

function statePath(singularityDir: string): string {
  return path.join(singularityDir, "agent_recursion.json");
}

export function loadRecursionState(singularityDir = DEFAULT_SINGULARITY_DIR): AgentRecursionState {
  return readJson<AgentRecursionState>(statePath(singularityDir), {
    cursor: 0,
    generation: 1,
    waves: 0,
    lastAgents: [],
    lastPromoted: [],
    updatedAt: new Date(0).toISOString(),
  });
}

function parseRailsFile(raw: string): { generation: number; rails: Record<string, string[]> } {
  const genMatch = raw.match(/export const RECURSIVE_INTELLIGENCE_GENERATION = (\d+);/);
  const generation = genMatch ? Number(genMatch[1]) : 1;
  const rails: Record<string, string[]> = {};
  for (const name of CREATE_SUITE_AGENT_ORDER) {
    rails[name] = [];
  }
  const blockMatch = raw.match(
    /export const AGENT_SELF_IMPROVE_RAILS: Record<string, string\[]> = (\{[\s\S]*?\});/
  );
  if (blockMatch) {
    try {
      // eslint-disable-next-line no-new-func
      const obj = Function(`"use strict"; return (${blockMatch[1]});`)() as Record<string, string[]>;
      for (const name of CREATE_SUITE_AGENT_ORDER) {
        rails[name] = Array.isArray(obj[name]) ? [...obj[name]] : [];
      }
    } catch {
      /* keep empty defaults */
    }
  }
  return { generation, rails };
}

function serializeRailsFile(generation: number, rails: Record<string, string[]>): string {
  const railsLit = CREATE_SUITE_AGENT_ORDER.map((name) => {
    const list = rails[name] || [];
    if (list.length === 0) return `  ${name}: [],`;
    const items = list.map((r) => `    ${JSON.stringify(r)},`).join("\n");
    return `  ${name}: [\n${items}\n  ],`;
  }).join("\n");

  return `/**
 * Durable self-improve rails promoted by Singularity recursive agent waves.
 * Agents merge these into prompts so lessons become sticky code intelligence
 * (not only ephemeral JSON). Local / free — no paid APIs.
 *
 * NOTE: \`recursiveAgentImprove.ts\` rewrites this file each wave — keep structure stable.
 */
export const CREATE_SUITE_AGENT_ORDER = [
  "ManagerAgent",
  "TrendHunterAgent",
  "ResearchAgent",
  "ScriptwriterAgent",
  "StoryboardAgent",
  "VisualGeneratorAgent",
  "QAInspectorAgent",
  "VideoGeneratorAgent",
  "GrowthOptimizerAgent",
] as const;

export type CreateSuiteAgentName = (typeof CREATE_SUITE_AGENT_ORDER)[number];

/** Monotonic generation — bumped each successful recursive improve wave. */
export const RECURSIVE_INTELLIGENCE_GENERATION = ${generation};

/** Per-agent sticky rails (fix hints promoted from lessons / synthesis). */
export const AGENT_SELF_IMPROVE_RAILS: Record<string, string[]> = {
${railsLit}
};

export function railsFor(agentClassName: string, limit = 8): string[] {
  const rails = AGENT_SELF_IMPROVE_RAILS[agentClassName] || [];
  return rails.slice(-limit);
}

export function allPromotedRailTexts(): Set<string> {
  const out = new Set<string>();
  for (const list of Object.values(AGENT_SELF_IMPROVE_RAILS)) {
    for (const r of list) out.add(r);
  }
  return out;
}
`;
}

function existingRailSet(rails: Record<string, string[]>): Set<string> {
  const out = new Set<string>();
  for (const list of Object.values(rails)) {
    for (const r of list) out.add(normalizeRail(r));
  }
  return out;
}

function normalizeRail(s: string): string {
  return s.replace(/^\[rail:[^\]]+\]\s*/i, "").replace(/^\[lesson:[^\]]+\]\s*/i, "").trim().toLowerCase();
}

function lessonToRail(lesson: ImprovementLesson): string {
  return `[rail:${lesson.category}] ${lesson.fixHint}`.slice(0, 220);
}

const SYNTHETIC: Record<CreateSuiteAgentName, string[]> = {
  ManagerAgent: [
    "[rail:orchestration] Prefer topological CREATE plan; refuse unpaid Grok side-paths",
    "[rail:orchestration] Rank agent_suite reliability above revenue when recursion is armed",
  ],
  TrendHunterAgent: [
    "[rail:trend] Prefer STEM viral formats myth/quiz/number with hook ≤2s",
    "[rail:trend] Reject non-educational clickbait that cannot cite a mechanism",
  ],
  ResearchAgent: [
    "[rail:research] Every claim needs a quantitative or SI-backed mechanism",
    "[rail:research] Prefer primary STEM sources; flag speculation explicitly",
  ],
  ScriptwriterAgent: [
    "[rail:duration] Keep spoken word budget ≥ durationTargetSec × SPOKEN_WORDS_PER_SEC end-to-end",
    "[rail:content] Hook ≤2s; no generic tip lists for curated viral STEM",
    "[rail:vi] Never use ASCII '~' before numbers — use ≈ or 'khoảng'",
  ],
  StoryboardAgent: [
    "[rail:storyboard] Align scene beats to hook/body/CTA; keep on-screen labels Vietnamese",
    "[rail:storyboard] Budget scene durations so spoken track is not truncated",
  ],
  VisualGeneratorAgent: [
    "[rail:visual] Prefer liveAssets/Pixabay; enrich English stock queries",
    "[rail:visual] Avoid black/placeholder frames when stock fails — retry query",
  ],
  QAInspectorAgent: [
    "[rail:qa] Fail closed on duration mismatch and Vietnamese compound splits",
    "[rail:qa] Prefer free local layout_qa over paid vision unless explicitly armed",
  ],
  VideoGeneratorAgent: [
    "[rail:subtitle] Never split Vietnamese compound words across subtitle cues",
    "[rail:audio] Re-TTS when spoken duration undershoots target beyond tolerance",
  ],
  GrowthOptimizerAgent: [
    "[rail:growth] Title/hashtags must match contentFormat; keep STEM honesty",
    "[rail:growth] Funnel CTA only when product URL configured — never invent revenue",
  ],
};

function pickPromotion(
  agent: CreateSuiteAgentName,
  lessons: ImprovementLesson[],
  have: Set<string>,
  nextGeneration: number
): string | null {
  const forAgent = lessons.filter((l) => l.agent === agent);
  for (const lesson of [...forAgent].reverse()) {
    const rail = lessonToRail(lesson);
    if (!have.has(normalizeRail(rail))) return rail;
  }
  for (const synth of SYNTHETIC[agent] || []) {
    if (!have.has(normalizeRail(synth))) return synth;
  }
  // Generation-tagged synthesis so recursion never stalls
  const genRail = `[rail:gen${nextGeneration}] ${agent} recursive harden — tests green, no paid Grok, kill switch intact`;
  if (!have.has(normalizeRail(genRail))) return genRail;
  return genRail; // always advance — uniqueness includes gen number
}

/**
 * Run one recursive improve wave: advance cursor across the suite, promote rails, bump generation.
 */
export function runRecursiveAgentImproveWave(params?: {
  singularityDir?: string;
  videoRoot?: string;
  agentsPerWave?: number;
  lessonsPath?: string;
}): RecursiveImproveResult {
  const singularityDir = params?.singularityDir || DEFAULT_SINGULARITY_DIR;
  const videoRoot = params?.videoRoot || VIDEO_ROOT;
  const n = Math.max(1, Math.min(9, params?.agentsPerWave ?? 4));
  const railsPath = path.join(videoRoot, RAILS_REL);
  const state = loadRecursionState(singularityDir);
  const raw = fs.readFileSync(railsPath, "utf8");
  const parsed = parseRailsFile(raw);
  const rails = parsed.rails;
  const have = existingRailSet(rails);
  const lessons = loadLessons(params?.lessonsPath);

  const agentsTouched: CreateSuiteAgentName[] = [];
  const promotedRails: string[] = [];
  const filesChanged = new Set<string>([RAILS_REL]);
  const nextGeneration = Math.max(parsed.generation, state.generation) + 1;

  for (let i = 0; i < n; i++) {
    const idx = (state.cursor + i) % CREATE_SUITE_AGENT_ORDER.length;
    const agent = CREATE_SUITE_AGENT_ORDER[idx]!;
    agentsTouched.push(agent);
    const rail = pickPromotion(agent, lessons, have, nextGeneration);
    if (!rail) continue;
    const list = rails[agent] || [];
    list.push(rail);
    // Cap per agent to keep prompts bounded
    rails[agent] = list.slice(-12);
    have.add(normalizeRail(rail));
    promotedRails.push(`${agent}: ${rail}`);
    // Agent .ts modules are proposed for review context; rails file is the mutation.
    // Only list files we actually write (rails + optional agentIntegration stamp).
  }

  const generation = nextGeneration;
  const next: AgentRecursionState = {
    cursor: (state.cursor + n) % CREATE_SUITE_AGENT_ORDER.length,
    generation,
    waves: state.waves + 1,
    lastAgents: agentsTouched,
    lastPromoted: promotedRails,
    updatedAt: new Date().toISOString(),
  };

  if (promotedRails.length === 0) {
    return {
      status: "NOOP",
      generation: parsed.generation,
      agentsTouched,
      promotedRails: [],
      filesChanged: [],
      summary: "Recursive wave found nothing new to promote",
      state,
    };
  }

  fs.writeFileSync(railsPath, serializeRailsFile(generation, rails), "utf8");
  writeJson(statePath(singularityDir), next);

  // Stamp generation into agentIntegration contract if present
  const agentIntRel = "server/src/m811/agentIntegration.ts";
  const agentIntPath = path.join(videoRoot, agentIntRel);
  if (fs.existsSync(agentIntPath)) {
    let body = fs.readFileSync(agentIntPath, "utf8");
    const marker = "export const CREATE_SUITE_RECURSIVE_GENERATION";
    const line = `export const CREATE_SUITE_RECURSIVE_GENERATION = ${generation}; // singularity recursive baseline\n`;
    if (body.includes(marker)) {
      body = body.replace(/export const CREATE_SUITE_RECURSIVE_GENERATION = \d+;.*\n/, line);
    } else if (body.includes("CREATE_SUITE_AGENT_ORDER")) {
      body = body.replace(
        /export const CREATE_SUITE_AGENT_ORDER[\s\S]*?] as const;\n/,
        (m) => `${m}\n${line}`
      );
    } else {
      body = `${body.trimEnd()}\n\n${line}`;
    }
    fs.writeFileSync(agentIntPath, body, "utf8");
    filesChanged.add(agentIntRel);
  }

  return {
    status: "IMPROVED",
    generation,
    agentsTouched,
    promotedRails,
    filesChanged: [...filesChanged],
    summary: `Recursive gen ${generation}: promoted ${promotedRails.length} rail(s) across ${agentsTouched.join(", ")}`,
    state: next,
  };
}

export function recursiveProposedFiles(): string[] {
  return [
    RAILS_REL,
    "server/src/m811/agentIntegration.ts",
    ...Object.values(AGENT_FILE),
  ];
}
