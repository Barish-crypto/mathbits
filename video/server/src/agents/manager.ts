import { BaseAgent } from "./base.js";
import { AgentContext } from "./types.js";
import { extractJson, freeAgentChat } from "./freeLlmAssist.js";
import { AGENT_CATALOG } from "./agentRegistry.js";
import { normalizeRequestedDurationSec } from "../pipeline/durationIntegrity.js";
import type { CuratedContentFormat } from "../m87/curatedStemRegistry.js";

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

/** Prefer ~18s TikTok STEM shorts for viral formats when caller left default/long targets. */
export function resolveViralDurationTargetSec(
  durationTargetSec: number,
  contentFormat?: CuratedContentFormat
): number {
  const dur = normalizeRequestedDurationSec(durationTargetSec);
  if (!isViralContentFormat(contentFormat)) return dur;
  // Keep explicit short targets; clamp long/default (≥25s) down to 18s viral beat.
  if (dur >= 25) return 18;
  return dur;
}

/** Compute an optimal scene count budget for the requested video duration. */
export function computeSceneBudget(
  durationTargetSec: number,
  contentFormat?: CuratedContentFormat
): number {
  if (isViralContentFormat(contentFormat)) return 3;
  if (durationTargetSec <= 20) return 3;
  if (durationTargetSec <= 35) return 4;
  if (durationTargetSec <= 50) return 5;
  return Math.min(8, Math.max(5, Math.round(durationTargetSec / 9)));
}

/** Format-specific 3-beat note injected into Manager FreeLLM planning prompts. */
export function buildViralManagerBeatNote(
  contentFormat: CuratedContentFormat | undefined,
  durationTargetSec: number,
  vi: boolean
): string {
  if (!isViralContentFormat(contentFormat)) return "";
  const beats =
    contentFormat === "quiz_reveal"
      ? vi
        ? "thử thách A-vs-B → đáp án + định luật → quy luật đời thường"
        : "A-vs-B bet → reveal + law → everyday rule"
      : contentFormat === "surprising_number"
        ? vi
          ? "con số sốc → công thức/cơ chế → hệ quả đời thường"
          : "shocking number → formula/mechanism → everyday payoff"
        : vi
          ? "lật lầm tưởng → chứng minh + công thức → hệ quả đời thường"
          : "myth bust → proof + formula → everyday payoff";
  return vi
    ? ` Format ${contentFormat}: đúng 3 cảnh (${beats}), ~${durationTargetSec}s.`
    : ` Format ${contentFormat}: exactly 3 scenes (${beats}), ~${durationTargetSec}s.`;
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
    const durationTargetSec = resolveViralDurationTargetSec(rawDuration, input.contentFormat);
    const sceneBudget = computeSceneBudget(durationTargetSec, input.contentFormat);
    const canonicalPlan = AGENT_CATALOG.map((a) => a.stage);
    let plan = [...canonicalPlan];
    const formatTag = isViralContentFormat(input.contentFormat)
      ? ` · format=${input.contentFormat} · 3-beat viral`
      : "";
    let rationale = `Free $0 plan for ${durationTargetSec}s (${sceneBudget} scenes) · mode=${input.mode}${formatTag}`;

    const vi = (input.language || "").toLowerCase().startsWith("vi");
    const viralBeatNote = buildViralManagerBeatNote(input.contentFormat, durationTargetSec, vi);
    const prompt = vi
      ? `Lập kế hoạch pipeline video TikTok faceless về "${input.topic}" (~${durationTargetSec}s, ${sceneBudget} cảnh).${viralBeatNote}
Trả JSON: {"rationale":"1-2 câu","plan":[${canonicalPlan.map((p) => `"${p}"`).join(",")}]}
Giữ đúng các stage đã cho và đúng thứ tự phụ thuộc.`
      : `Plan a faceless TikTok pipeline for "${input.topic}" (~${durationTargetSec}s, ${sceneBudget} scenes).${viralBeatNote}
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
