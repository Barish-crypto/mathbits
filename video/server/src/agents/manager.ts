import { BaseAgent } from "./base.js";
import { AgentContext } from "./types.js";
import { extractJson, freeAgentChat } from "./freeLlmAssist.js";
import { AGENT_CATALOG } from "./agentRegistry.js";
import { normalizeRequestedDurationSec } from "../pipeline/durationIntegrity.js";
import { findCuratedStemSpec, type CuratedContentFormat } from "../m87/curatedStemRegistry.js";

export interface ManagerInput {
  jobId: string;
  userId: string;
  topic: string;
  mode: string;
  language: string;
  /** Target duration — informs plan notes / scene budget. */
  durationTargetSec?: number;
  /** Viral STEM formats lock to a fixed 3-beat board. */
  contentFormat?: CuratedContentFormat;
  /** CONTENT_VISUAL_FORCE sticky craft from Singularity rails. */
  craftHint?: string;
}

export interface ManagerOutput {
  workflowId: string;
  plan: string[];
  rationale?: string;
  durationTargetSec?: number;
  sceneBudget?: number;
}

/** Validate that a candidate stage list preserves every AGENT_CATALOG dependency order. */
export function isValidTopologicalPlan(candidateStages: string[]): boolean {
  const stageById = new Map(AGENT_CATALOG.map((a) => [a.id, a.stage]));
  const indexByStage = new Map<string, number>();
  for (let i = 0; i < candidateStages.length; i++) {
    const s = candidateStages[i];
    if (indexByStage.has(s)) return false; // duplicate stage
    indexByStage.set(s, i);
  }
  for (const entry of AGENT_CATALOG) {
    const idx = indexByStage.get(entry.stage);
    if (idx === undefined) return false; // missing required stage
    for (const depId of entry.dependsOn) {
      const depStage = stageById.get(depId);
      if (!depStage) continue;
      const depIdx = indexByStage.get(depStage);
      if (depIdx === undefined || depIdx >= idx) return false; // dependency violation
    }
  }
  return true;
}

const VIRAL_SCENE_FORMATS: ReadonlySet<CuratedContentFormat> = new Set([
  "myth_vs_fact",
  "quiz_reveal",
  "surprising_number",
]);

export function isViralContentFormat(format?: CuratedContentFormat): boolean {
  return Boolean(format && VIRAL_SCENE_FORMATS.has(format));
}

/** Prefer explicit contentFormat; else infer from curated STEM topic registry. */
export function resolveEffectiveContentFormat(
  topic: string | undefined,
  contentFormat?: CuratedContentFormat
): CuratedContentFormat | undefined {
  return (contentFormat ??
    (topic ? findCuratedStemSpec(topic)?.contentFormat : undefined)) as
    | CuratedContentFormat
    | undefined;
}

/** Prefer ~18s TikTok STEM shorts for viral formats when caller left default/long targets. */
export function resolveViralDurationTargetSec(
  durationTargetSec: number,
  contentFormat?: CuratedContentFormat,
  topic?: string
): number {
  const format = resolveEffectiveContentFormat(topic, contentFormat);
  const dur = normalizeRequestedDurationSec(durationTargetSec);
  if (!isViralContentFormat(format)) return dur;
  // Keep explicit short targets; clamp long/default (≥25s) down to 18s viral beat.
  if (dur >= 25) return 18;
  return dur;
}

/** Compute an optimal scene count budget for the requested video duration. */
export function computeSceneBudget(
  durationTargetSec: number,
  contentFormat?: CuratedContentFormat,
  topic?: string
): number {
  const format = resolveEffectiveContentFormat(topic, contentFormat);
  if (isViralContentFormat(format)) return 3;
  if (durationTargetSec <= 20) return 3;
  if (durationTargetSec <= 35) return 4;
  if (durationTargetSec <= 50) return 5;
  return Math.min(8, Math.max(5, Math.round(durationTargetSec / 9)));
}

/** Format-specific 3-beat note injected into Manager FreeLLM planning prompts. */
export function buildViralManagerBeatNote(
  contentFormat: CuratedContentFormat | undefined,
  durationTargetSec: number,
  vi: boolean,
  topic?: string
): string {
  const format = resolveEffectiveContentFormat(topic, contentFormat);
  if (!isViralContentFormat(format)) return "";
  const beats =
    format === "quiz_reveal"
      ? vi
        ? "thử thách A-vs-B → đáp án + định luật → quy luật đời thường"
        : "A-vs-B bet → reveal + law → everyday rule"
      : format === "surprising_number"
        ? vi
          ? "con số sốc → công thức/cơ chế → hệ quả đời thường"
          : "shocking number → formula/mechanism → everyday payoff"
        : vi
          ? "lật lầm tưởng → chứng minh + công thức → hệ quả đời thường"
          : "myth bust → proof + formula → everyday payoff";
  return vi
    ? ` Format ${format}: đúng 3 cảnh (${beats}), ~${durationTargetSec}s.`
    : ` Format ${format}: exactly 3 scenes (${beats}), ~${durationTargetSec}s.`;
}

export class ManagerAgent extends BaseAgent<ManagerInput, ManagerOutput> {
  name = "ManagerAgent";
  version = "1.5.1";
  timeoutMs = 90000;
  maxRetries = 2;

  protected async executeInternal(input: ManagerInput, ctx: AgentContext): Promise<ManagerOutput> {
    const rawDuration =
      typeof input.durationTargetSec === "number" && Number.isFinite(input.durationTargetSec)
        ? input.durationTargetSec
        : 30;
    const format = resolveEffectiveContentFormat(input.topic, input.contentFormat);
    const durationTargetSec = resolveViralDurationTargetSec(rawDuration, format);
    const sceneBudget = computeSceneBudget(durationTargetSec, format);
    const canonicalPlan = AGENT_CATALOG.map((a) => a.stage);
    let plan = [...canonicalPlan];
    const formatTag = isViralContentFormat(format)
      ? ` · format=${format} · 3-beat viral`
      : "";
    let rationale = `Free $0 plan for ${durationTargetSec}s (${sceneBudget} scenes) · mode=${input.mode}${formatTag}`;

    const vi = (input.language || "").toLowerCase().startsWith("vi");
    const viralBeatNote = buildViralManagerBeatNote(format, durationTargetSec, vi);
    const craftBit = input.craftHint?.trim()
      ? vi
        ? ` Rail: ${input.craftHint.trim().slice(0, 220)}`
        : ` Rail: ${input.craftHint.trim().slice(0, 220)}`
      : "";
    const prompt = vi
      ? `Lập kế hoạch pipeline video TikTok faceless về "${input.topic}" (~${durationTargetSec}s, ${sceneBudget} cảnh).${viralBeatNote}${craftBit}
Trả JSON: {"rationale":"1-2 câu","plan":[${canonicalPlan.map((p) => `"${p}"`).join(",")}]}
Giữ đúng các stage đã cho và đúng thứ tự phụ thuộc.`
      : `Plan a faceless TikTok pipeline for "${input.topic}" (~${durationTargetSec}s, ${sceneBudget} scenes).${viralBeatNote}${craftBit}
JSON: {"rationale":"1-2 sentences","plan":[${canonicalPlan.map((p) => `"${p}"`).join(",")}]}
Keep all required stages in valid dependency order.`;

    const live = await freeAgentChat(prompt, { label: "ManagerAgent", requireJson: true });
    if (live) {
      const parsed = extractJson<{ rationale?: string; plan?: string[] }>(live.content);
      if (Array.isArray(parsed?.plan) && isValidTopologicalPlan(parsed.plan.map(String))) {
        plan = parsed.plan.map(String);
      }
      if (parsed?.rationale) {
        rationale = String(parsed.rationale).slice(0, 280);
        ctx.logger("info", "ManagerAgent used free LLM", { provider: live.provider });
      }
    }

    return {
      workflowId: ctx.workflowId,
      plan,
      rationale,
      durationTargetSec,
      sceneBudget,
    };
  }
}
