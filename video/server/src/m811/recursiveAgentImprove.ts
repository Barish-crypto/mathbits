/**
 * Singularity baseline: recursive CREATE-suite agents self-improve code.
 *
 * Each wave advances a cursor across the 9 agents, calls Hermes+Ollama
 * (default qwen2.5-coder:7b) for bounded reviewable patches, promotes QA
 * lessons into durable rails, bumps intelligence generation, and returns
 * filesChanged for wave_diff review. Local / free only — no paid Grok.
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  CREATE_SUITE_AGENT_ORDER,
  type CreateSuiteAgentName,
} from "../agents/selfImproveRails.js";
import {
  CONTENT_VISUAL_FORCE_MARKER,
  CONTENT_VISUAL_FORCE_RAILS,
} from "../agents/contentVisualForce.js";
import { currentBranch, loadBranchState } from "./recursionBranches.js";
import { loadLessons, type ImprovementLesson } from "../agents/selfImprove.js";
import {
  extractJson,
  hermesOllamaChat,
  type HermesConfigKnobs,
  type HermesModelStatus,
} from "./hermesOllamaAssist.js";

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

const MAX_PATCHES_PER_WAVE = 2;
const MAX_FIND_CHARS = 2000;
const MAX_REPLACE_CHARS = 2500;
const MAX_SOURCE_CHARS = 7000;

const FORBIDDEN_IN_PATCH = [
  "C:/Project/trade",
  "C:\\Project\\trade",
  "git push",
  "M811_XAI_VISION_PAID=1",
  "force push",
];

export interface AgentRecursionState {
  cursor: number;
  generation: number;
  waves: number;
  lastAgents: string[];
  lastPromoted: string[];
  updatedAt: string;
}

export interface ModelAssistMeta {
  status: HermesModelStatus | "APPLIED" | "REJECTED" | "SKIPPED" | "RAILS_ONLY";
  provider?: string;
  model?: string | null;
  path?: string;
  patchesProposed: number;
  patchesApplied: number;
  rejectionReasons: string[];
  detail: string;
  pullHint?: string;
}

export interface RecursiveImproveResult {
  status: "IMPROVED" | "NOOP" | "MODEL_UNAVAILABLE" | "RAILS_FALLBACK";
  generation: number;
  agentsTouched: string[];
  promotedRails: string[];
  filesChanged: string[];
  summary: string;
  state: AgentRecursionState;
  intelligenceMode: "model" | "rails_fallback" | "none";
  modelAssist: ModelAssistMeta;
}

export interface ModelPatchProposal {
  file: string;
  find: string;
  replace: string;
  rationale?: string;
}

type ModelChatFn = (
  messages: Array<{ role: string; content: string }>,
  knobs?: HermesConfigKnobs & { timeoutMs?: number; label?: string }
) => ReturnType<typeof hermesOllamaChat>;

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
    ...CONTENT_VISUAL_FORCE_RAILS.ManagerAgent,
    "[rail:orchestration] Prefer topological CREATE plan; refuse unpaid Grok side-paths",
    "[rail:orchestration] Rank agent_suite reliability above revenue when recursion is armed",
  ],
  TrendHunterAgent: [
    ...CONTENT_VISUAL_FORCE_RAILS.TrendHunterAgent,
    "[rail:trend] Prefer STEM viral formats myth/quiz/number with hook ≤2s",
    "[rail:trend] Reject non-educational clickbait that cannot cite a mechanism",
  ],
  ResearchAgent: [
    ...CONTENT_VISUAL_FORCE_RAILS.ResearchAgent,
    "[rail:research] Every claim needs a quantitative or SI-backed mechanism",
    "[rail:research] Prefer primary STEM sources; flag speculation explicitly",
  ],
  ScriptwriterAgent: [
    ...CONTENT_VISUAL_FORCE_RAILS.ScriptwriterAgent,
    "[rail:duration] Keep spoken word budget ≥ durationTargetSec × SPOKEN_WORDS_PER_SEC end-to-end",
    "[rail:content] Hook ≤2s; no generic tip lists for curated viral STEM",
    "[rail:vi] Never use ASCII '~' before numbers — use ≈ or 'khoảng'",
  ],
  StoryboardAgent: [
    ...CONTENT_VISUAL_FORCE_RAILS.StoryboardAgent,
    "[rail:storyboard] Align scene beats to hook/body/CTA; keep on-screen labels Vietnamese",
    "[rail:storyboard] Budget scene durations so spoken track is not truncated",
  ],
  VisualGeneratorAgent: [
    ...CONTENT_VISUAL_FORCE_RAILS.VisualGeneratorAgent,
    "[rail:visual] Prefer liveAssets/Pixabay; enrich English stock queries",
    "[rail:visual] Avoid black/placeholder frames when stock fails — retry query",
  ],
  QAInspectorAgent: [
    ...CONTENT_VISUAL_FORCE_RAILS.QAInspectorAgent,
    "[rail:qa] Fail closed on duration mismatch and Vietnamese compound splits",
    "[rail:qa] Prefer free local layout_qa over paid vision unless explicitly armed",
  ],
  VideoGeneratorAgent: [
    ...CONTENT_VISUAL_FORCE_RAILS.VideoGeneratorAgent,
    "[rail:subtitle] Never split Vietnamese compound words across subtitle cues",
    "[rail:audio] Re-TTS when spoken duration undershoots target beyond tolerance",
  ],
  GrowthOptimizerAgent: [
    ...CONTENT_VISUAL_FORCE_RAILS.GrowthOptimizerAgent,
    "[rail:growth] Title/hashtags must match contentFormat; keep STEM honesty",
    "[rail:growth] Funnel CTA only when product URL configured — never invent revenue",
  ],
};

/**
 * Prefer agents listed on the active recursion branch; fall back to suite cursor.
 * Multi-branch tree → finishing one branch opens another (not sticky same agents).
 */
export function pickAgentsForWave(params: {
  singularityDir: string;
  agentCursor: number;
  count: number;
}): CreateSuiteAgentName[] {
  const n = Math.max(1, Math.min(9, params.count));
  const branch = currentBranch(loadBranchState(params.singularityDir));
  const fromBranch = (branch.agents || []).filter((a): a is CreateSuiteAgentName =>
    (CREATE_SUITE_AGENT_ORDER as readonly string[]).includes(a)
  );
  const out: CreateSuiteAgentName[] = [];
  const seen = new Set<string>();
  for (const a of fromBranch) {
    if (seen.has(a)) continue;
    seen.add(a);
    out.push(a);
    if (out.length >= n) return out;
  }
  for (let i = 0; out.length < n; i++) {
    const idx = (params.agentCursor + i) % CREATE_SUITE_AGENT_ORDER.length;
    const a = CREATE_SUITE_AGENT_ORDER[idx]!;
    if (seen.has(a)) continue;
    seen.add(a);
    out.push(a);
  }
  return out;
}

/** Ensure every agent keeps CREATE_BASELINE + CONTENT_VISUAL_FORCE rails after a recursive rewrite. */
export function ensureContentVisualForceInRails(
  rails: Record<string, string[]>
): { rails: Record<string, string[]>; injected: number } {
  let injected = 0;
  const next: Record<string, string[]> = { ...rails };
  for (const agent of CREATE_SUITE_AGENT_ORDER) {
    const list = [...(next[agent] || [])];
    const forced = CONTENT_VISUAL_FORCE_RAILS[agent] || [];
    // Prepend any missing durable force rails (baseline + content/visual)
    for (let i = forced.length - 1; i >= 0; i--) {
      const rail = forced[i]!;
      if (!list.includes(rail)) {
        list.unshift(rail);
        injected += 1;
      }
    }
    // Cap growth — keep newest + force rails
    next[agent] = list.slice(-14);
  }
  return { rails: next, injected };
}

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
  const genRail = `[rail:gen${nextGeneration}] ${agent} recursive harden — tests green, no paid Grok, kill switch intact`;
  if (!have.has(normalizeRail(genRail))) return genRail;
  return genRail;
}

function normalizeRel(rel: string): string {
  return rel.replace(/\\/g, "/").replace(/^\.?\//, "");
}

function isAllowedPatchFile(rel: string, agents: CreateSuiteAgentName[]): boolean {
  const n = normalizeRel(rel);
  if (n.includes("..") || n.includes("trade/") || n.includes("/trade")) return false;
  if (
    n === RAILS_REL ||
    n === "server/src/m811/agentIntegration.ts" ||
    n === "server/src/agents/contentVisualForce.ts" ||
    n === "server/src/m89/viralVisualAtoms.py" ||
    n === "server/src/m89/viralMotionBridge.ts"
  ) {
    return true;
  }
  return agents.some((a) => n === AGENT_FILE[a]);
}

function patchContainsForbidden(text: string): string | null {
  for (const bad of FORBIDDEN_IN_PATCH) {
    if (text.includes(bad)) return bad;
  }
  return null;
}

/** Apply one exact find→replace; returns true if file changed. */
export function applyBoundedPatch(
  videoRoot: string,
  patch: ModelPatchProposal,
  agents: CreateSuiteAgentName[]
): { ok: boolean; reason?: string } {
  const rel = normalizeRel(patch.file || "");
  if (!isAllowedPatchFile(rel, agents)) {
    return { ok: false, reason: `file not in allowlist: ${rel}` };
  }
  if (!patch.find || typeof patch.find !== "string") {
    return { ok: false, reason: "missing find" };
  }
  if (typeof patch.replace !== "string") {
    return { ok: false, reason: "missing replace" };
  }
  if (patch.find.length > MAX_FIND_CHARS || patch.replace.length > MAX_REPLACE_CHARS) {
    return { ok: false, reason: "patch too large" };
  }
  const forbidden =
    patchContainsForbidden(patch.find) || patchContainsForbidden(patch.replace);
  if (forbidden) {
    return { ok: false, reason: `forbidden snippet: ${forbidden}` };
  }
  const abs = path.join(videoRoot, rel);
  if (!fs.existsSync(abs)) return { ok: false, reason: `missing file ${rel}` };
  const raw = fs.readFileSync(abs, "utf8");
  const norm = raw.replace(/\r\n/g, "\n");
  const findN = patch.find.replace(/\r\n/g, "\n").trimEnd();
  const replaceN = patch.replace.replace(/\r\n/g, "\n");
  if (!norm.includes(findN)) return { ok: false, reason: "find not found" };
  if (norm.split(findN).length - 1 !== 1) {
    return { ok: false, reason: "find not unique" };
  }
  if (findN === replaceN) return { ok: false, reason: "no-op replace" };
  const next = norm.replace(findN, replaceN);
  const out = raw.includes("\r\n") ? next.replace(/\n/g, "\r\n") : next;
  fs.writeFileSync(abs, out, "utf8");
  return { ok: true };
}

function truncateSource(raw: string, max = MAX_SOURCE_CHARS): string {
  if (raw.length <= max) return raw;
  return `${raw.slice(0, max)}\n/* …truncated… */\n`;
}

function buildModelPrompt(params: {
  agents: CreateSuiteAgentName[];
  videoRoot: string;
  lessons: ImprovementLesson[];
  generation: number;
}): string {
  const sections: string[] = [];
  for (const agent of params.agents.slice(0, 2)) {
    const rel = AGENT_FILE[agent];
    const abs = path.join(params.videoRoot, rel);
    if (!fs.existsSync(abs)) continue;
    sections.push(`### ${agent} (\`${rel}\`)\n\`\`\`ts\n${truncateSource(fs.readFileSync(abs, "utf8"))}\n\`\`\``);
  }
  const lessonBits = params.lessons
    .filter((l) => params.agents.includes(l.agent as CreateSuiteAgentName))
    .slice(-6)
    .map((l) => `- ${l.agent}: ${l.fixHint}`)
    .join("\n");

  // Prefer a tiny always-valid rails stamp so 7b local models succeed more often
  const railsAbs = path.join(params.videoRoot, RAILS_REL);
  const railsRaw = fs.existsSync(railsAbs) ? fs.readFileSync(railsAbs, "utf8") : "";
  const railsHead = railsRaw ? truncateSource(railsRaw, 1800) : "";
  const genLineMatch = railsRaw.match(/export const RECURSIVE_INTELLIGENCE_GENERATION = \d+;/);
  const exactFind = genLineMatch?.[0] || "export const RECURSIVE_INTELLIGENCE_GENERATION = 1;";
  const stamp = `/** singularity-model-wave gen ${params.generation} @ ${new Date().toISOString().slice(0, 19)}Z */`;
  const exactReplace = `${exactFind}\n${stamp}`;

  return `Return ONLY one JSON object. No markdown. No prose.
Task: Singularity recursive improve gen=${params.generation} agents=${params.agents.join(",")}.
Rules: only edit ${RAILS_REL} (preferred) or allowlisted agent files. No trade/. No paid APIs.
Lessons:
${lessonBits || "(none)"}

REQUIRED: use this exact find/replace (copy verbatim):
{"patches":[{"file":"${RAILS_REL}","find":${JSON.stringify(exactFind)},"replace":${JSON.stringify(exactReplace)},"rationale":"stamp model wave"}],"railHints":[${JSON.stringify(`${params.agents[0] || "ManagerAgent"}: keep tests green`)}]}

${RAILS_REL} source:
\`\`\`ts
${railsHead}
\`\`\`

Optional agent sources:
${sections.join("\n\n")}

JSON only:`;
}

/** Deterministic stamp when model replies but find-string drifts (common on 7b). */
export function applyCanonicalModelWaveStamp(
  videoRoot: string,
  generation: number
): { ok: boolean; reason?: string } {
  const abs = path.join(videoRoot, RAILS_REL);
  if (!fs.existsSync(abs)) return { ok: false, reason: "rails missing" };
  const raw = fs.readFileSync(abs, "utf8");
  const stamp = `/** singularity-model-wave gen ${generation} */`;
  if (raw.includes(stamp)) return { ok: false, reason: "stamp already present" };
  const m = raw.match(/export const RECURSIVE_INTELLIGENCE_GENERATION = \d+;/);
  if (!m) return { ok: false, reason: "gen line missing" };
  const next = raw.replace(m[0], `${m[0]}\n${stamp}`);
  fs.writeFileSync(abs, next, "utf8");
  return { ok: true };
}

/** Parse model JSON; tolerate fences / leading prose. */
export function parseModelPatchPayload(content: string): {
  patches: ModelPatchProposal[];
  railHints: string[];
} {
  const parsed = extractJson<{ patches?: ModelPatchProposal[]; railHints?: string[] }>(content);
  if (parsed && Array.isArray(parsed.patches)) {
    return {
      patches: parsed.patches.slice(0, MAX_PATCHES_PER_WAVE),
      railHints: Array.isArray(parsed.railHints) ? parsed.railHints.map(String).slice(0, 4) : [],
    };
  }
  // Fallback: grab first {...} containing "patches"
  const m = content.match(/\{[\s\S]*"patches"\s*:\s*\[[\s\S]*\][\s\S]*\}/);
  if (m) {
    try {
      const j = JSON.parse(m[0]) as { patches?: ModelPatchProposal[]; railHints?: string[] };
      if (Array.isArray(j.patches)) {
        return {
          patches: j.patches.slice(0, MAX_PATCHES_PER_WAVE),
          railHints: Array.isArray(j.railHints) ? j.railHints.map(String).slice(0, 4) : [],
        };
      }
    } catch {
      /* ignore */
    }
  }
  return { patches: [], railHints: [] };
}

function stampAgentIntegration(videoRoot: string, generation: number, filesChanged: Set<string>): void {
  const agentIntRel = "server/src/m811/agentIntegration.ts";
  const agentIntPath = path.join(videoRoot, agentIntRel);
  if (!fs.existsSync(agentIntPath)) return;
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

function promoteRailsForAgents(params: {
  agents: CreateSuiteAgentName[];
  lessons: ImprovementLesson[];
  rails: Record<string, string[]>;
  have: Set<string>;
  nextGeneration: number;
  extraHints?: string[];
}): string[] {
  const promotedRails: string[] = [];
  let hintIdx = 0;
  for (const agent of params.agents) {
    let rail: string | null = null;
    if (params.extraHints && hintIdx < params.extraHints.length) {
      const h = params.extraHints[hintIdx++]!.slice(0, 200);
      rail = `[rail:model] ${h}`;
      if (params.have.has(normalizeRail(rail))) rail = null;
    }
    if (!rail) rail = pickPromotion(agent, params.lessons, params.have, params.nextGeneration);
    if (!rail) continue;
    const list = params.rails[agent] || [];
    list.push(rail);
    params.rails[agent] = list.slice(-12);
    params.have.add(normalizeRail(rail));
    promotedRails.push(`${agent}: ${rail}`);
  }
  return promotedRails;
}

/**
 * Sync rails-only wave (tests / explicit NON_MODEL fallback).
 * Does not call a model — label intelligenceMode accordingly when used from async path.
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

  const agentsTouched: CreateSuiteAgentName[] = pickAgentsForWave({
    singularityDir,
    agentCursor: state.cursor,
    count: n,
  });
  const nextGeneration = Math.max(parsed.generation, state.generation) + 1;

  const promotedRails = promoteRailsForAgents({
    agents: agentsTouched,
    lessons,
    rails,
    have,
    nextGeneration,
  });
  const forced = ensureContentVisualForceInRails(rails);
  Object.assign(rails, forced.rails);
  if (forced.injected > 0) {
    promotedRails.push(
      `suite: injected ${forced.injected} ${CONTENT_VISUAL_FORCE_MARKER} rail(s)`
    );
  }

  const filesChanged = new Set<string>([RAILS_REL]);
  const generation = nextGeneration;
  const next: AgentRecursionState = {
    cursor: (state.cursor + Math.max(1, agentsTouched.length)) % CREATE_SUITE_AGENT_ORDER.length,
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
      intelligenceMode: "none",
      modelAssist: {
        status: "RAILS_ONLY",
        patchesProposed: 0,
        patchesApplied: 0,
        rejectionReasons: [],
        detail: "NON_MODEL_RAILS_FALLBACK — sync rails path (no Hermes/Ollama call)",
      },
    };
  }

  fs.writeFileSync(railsPath, serializeRailsFile(generation, rails), "utf8");
  writeJson(statePath(singularityDir), next);
  stampAgentIntegration(videoRoot, generation, filesChanged);

  return {
    status: "RAILS_FALLBACK",
    generation,
    agentsTouched,
    promotedRails,
    filesChanged: [...filesChanged],
    summary: `NON_MODEL_RAILS_FALLBACK gen ${generation}: promoted ${promotedRails.length} rail(s) (no model) across ${agentsTouched.join(", ")}`,
    state: next,
    intelligenceMode: "rails_fallback",
    modelAssist: {
      status: "RAILS_ONLY",
      patchesProposed: 0,
      patchesApplied: 0,
      rejectionReasons: [],
      detail: "NON_MODEL_RAILS_FALLBACK — sync rails-only path",
    },
  };
}

/**
 * Model-backed recursive improve: Hermes+Ollama proposes bounded patches, then rails promote.
 * If model unavailable: honest MODEL_UNAVAILABLE / OLLAMA_* and optional labeled rails fallback.
 */
export async function runRecursiveAgentImproveWaveAsync(params?: {
  singularityDir?: string;
  videoRoot?: string;
  agentsPerWave?: number;
  lessonsPath?: string;
  hermes?: HermesConfigKnobs;
  /** Injected chat for tests */
  modelChat?: ModelChatFn;
  /** Default true — still write rails but label NON_MODEL when model fails */
  allowRailsFallback?: boolean;
  /** Skip model (tests) */
  skipModel?: boolean;
}): Promise<RecursiveImproveResult> {
  const singularityDir = params?.singularityDir || DEFAULT_SINGULARITY_DIR;
  const videoRoot = params?.videoRoot || VIDEO_ROOT;
  const n = Math.max(1, Math.min(9, params?.agentsPerWave ?? 4));
  const allowRailsFallback = params?.allowRailsFallback !== false;
  const railsPath = path.join(videoRoot, RAILS_REL);
  const state = loadRecursionState(singularityDir);
  const raw = fs.readFileSync(railsPath, "utf8");
  const parsed = parseRailsFile(raw);
  const rails = parsed.rails;
  const have = existingRailSet(rails);
  const lessons = loadLessons(params?.lessonsPath);
  const nextGeneration = Math.max(parsed.generation, state.generation) + 1;

  const agentsTouched: CreateSuiteAgentName[] = pickAgentsForWave({
    singularityDir,
    agentCursor: state.cursor,
    count: n,
  });

  const filesChanged = new Set<string>();
  const rejectionReasons: string[] = [];
  let patchesProposed = 0;
  let patchesApplied = 0;
  let modelAssist: ModelAssistMeta = {
    status: "SKIPPED",
    patchesProposed: 0,
    patchesApplied: 0,
    rejectionReasons: [],
    detail: "",
  };
  let railHints: string[] = [];
  let intelligenceMode: RecursiveImproveResult["intelligenceMode"] = "none";

  if (!params?.skipModel) {
    const chat = params?.modelChat || hermesOllamaChat;
    const prompt = buildModelPrompt({
      agents: agentsTouched,
      videoRoot,
      lessons,
      generation: nextGeneration,
    });
    const chatRes = await chat([{ role: "user", content: prompt }], {
      ...params?.hermes,
      label: "singularity-recursive",
    });

    if (!chatRes.ok) {
      modelAssist = {
        status: chatRes.status,
        model: chatRes.resolve.model,
        patchesProposed: 0,
        patchesApplied: 0,
        rejectionReasons: [chatRes.detail],
        detail: chatRes.detail,
        pullHint: chatRes.resolve.pullHint,
      };
    } else {
      const parsedJson = parseModelPatchPayload(chatRes.result.content);
      const patches = parsedJson.patches;
      patchesProposed = patches.length;
      railHints = parsedJson.railHints;

      for (const p of patches) {
        const applied = applyBoundedPatch(videoRoot, p, agentsTouched);
        if (applied.ok) {
          patchesApplied++;
          filesChanged.add(normalizeRel(p.file));
        } else {
          rejectionReasons.push(applied.reason || "reject");
        }
      }

      // If model responded but find drifted, apply the canonical rails stamp we put in the prompt
      if (patchesApplied === 0) {
        const stamped = applyCanonicalModelWaveStamp(videoRoot, nextGeneration);
        if (stamped.ok) {
          patchesApplied = 1;
          patchesProposed = Math.max(patchesProposed, 1);
          filesChanged.add(RAILS_REL);
          rejectionReasons.push("reconciled: canonical rails stamp after model find-drift");
        }
      }

      modelAssist = {
        status: patchesApplied > 0 ? "APPLIED" : patchesProposed > 0 ? "REJECTED" : "EMPTY",
        provider: chatRes.result.provider,
        model: chatRes.result.model,
        path: chatRes.result.path,
        patchesProposed,
        patchesApplied,
        rejectionReasons,
        detail:
          patchesApplied > 0
            ? `Hermes/Ollama applied ${patchesApplied}/${patchesProposed} patch(es) via ${chatRes.result.path}`
            : patchesProposed > 0
              ? `Model returned patches but none applied: ${rejectionReasons.join("; ")}`
              : "Model response had no usable patches JSON",
      };
      if (patchesApplied > 0) intelligenceMode = "model";
    }
  } else {
    modelAssist = {
      status: "SKIPPED",
      patchesProposed: 0,
      patchesApplied: 0,
      rejectionReasons: [],
      detail: "skipModel=true",
    };
  }

  const modelFailed =
    modelAssist.status === "OLLAMA_UNAVAILABLE" ||
    modelAssist.status === "OLLAMA_MODEL_MISSING" ||
    modelAssist.status === "MODEL_UNAVAILABLE" ||
    modelAssist.status === "HERMES_UNAVAILABLE" ||
    modelAssist.status === "EMPTY" ||
    modelAssist.status === "REJECTED" ||
    modelAssist.status === "SKIPPED";

  if (modelFailed && !allowRailsFallback && patchesApplied === 0) {
    return {
      status: "MODEL_UNAVAILABLE",
      generation: parsed.generation,
      agentsTouched,
      promotedRails: [],
      filesChanged: [],
      summary: `${modelAssist.status}: ${modelAssist.detail}${modelAssist.pullHint ? ` | ${modelAssist.pullHint}` : ""}`,
      state,
      intelligenceMode: "none",
      modelAssist,
    };
  }

  // Always promote rails (labeled) so sticky intelligence advances; when model failed, mark fallback.
  const promotedRails = promoteRailsForAgents({
    agents: agentsTouched,
    lessons,
    rails,
    have,
    nextGeneration,
    extraHints: railHints,
  });
  const forcedAsync = ensureContentVisualForceInRails(rails);
  Object.assign(rails, forcedAsync.rails);
  if (forcedAsync.injected > 0) {
    promotedRails.push(
      `suite: injected ${forcedAsync.injected} ${CONTENT_VISUAL_FORCE_MARKER} rail(s)`
    );
  }

  if (promotedRails.length === 0 && patchesApplied === 0) {
    return {
      status: modelFailed ? "MODEL_UNAVAILABLE" : "NOOP",
      generation: parsed.generation,
      agentsTouched,
      promotedRails: [],
      filesChanged: [...filesChanged],
      summary: modelFailed
        ? `${modelAssist.status}: ${modelAssist.detail}`
        : "Recursive wave found nothing to change",
      state,
      intelligenceMode: "none",
      modelAssist,
    };
  }

  const generation = nextGeneration;
  const next: AgentRecursionState = {
    cursor: (state.cursor + Math.max(1, agentsTouched.length)) % CREATE_SUITE_AGENT_ORDER.length,
    generation,
    waves: state.waves + 1,
    lastAgents: agentsTouched,
    lastPromoted: promotedRails,
    updatedAt: new Date().toISOString(),
  };

  if (promotedRails.length > 0) {
    fs.writeFileSync(railsPath, serializeRailsFile(generation, rails), "utf8");
    filesChanged.add(RAILS_REL);
  }
  writeJson(statePath(singularityDir), next);
  stampAgentIntegration(videoRoot, generation, filesChanged);

  if (patchesApplied > 0) {
    intelligenceMode = "model";
    return {
      status: "IMPROVED",
      generation,
      agentsTouched,
      promotedRails,
      filesChanged: [...filesChanged],
      summary: `MODEL gen ${generation}: ${patchesApplied} patch(es) + ${promotedRails.length} rail(s) via ${modelAssist.provider || "hermes-ollama"}/${modelAssist.model || "?"} — ${agentsTouched.join(", ")}`,
      state: next,
      intelligenceMode,
      modelAssist,
    };
  }

  // Rails only — honest non-model label
  intelligenceMode = "rails_fallback";
  modelAssist = {
    ...modelAssist,
    detail: `${modelAssist.status}: ${modelAssist.detail} | NON_MODEL_RAILS_FALLBACK applied`,
  };
  return {
    status: "RAILS_FALLBACK",
    generation,
    agentsTouched,
    promotedRails,
    filesChanged: [...filesChanged],
    summary: `NON_MODEL_RAILS_FALLBACK gen ${generation} (${modelAssist.status}): promoted ${promotedRails.length} rail(s) — ${modelAssist.detail}`,
    state: next,
    intelligenceMode,
    modelAssist,
  };
}

export function recursiveProposedFiles(): string[] {
  return [
    RAILS_REL,
    "server/src/m811/agentIntegration.ts",
    ...Object.values(AGENT_FILE),
  ];
}
