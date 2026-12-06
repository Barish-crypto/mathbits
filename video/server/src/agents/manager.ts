import { BaseAgent } from "./base.js";
import { AgentContext } from "./types.js";
import { extractJson, freeAgentChat } from "./freeLlmAssist.js";
import { AGENT_CATALOG } from "./agentRegistry.js";
import { normalizeRequestedDurationSec } from "../pipeline/durationIntegrity.js";

export interface ManagerInput {
  jobId: string;
  userId: string;
  topic: string;
  mode: string;
  language: string;
  /** Target duration — informs plan notes / scene budget. */
  durationTargetSec?: number;
  /** Soft skip hints from free-path policy. */
  skipCharacter?: boolean;
  skipPublish?: boolean;
}

export interface ManagerOutput {
  workflowId: string;
  plan: string[];
  rationale?: string;
  durationTargetSec?: number;
  skipStages?: string[];
}

export class ManagerAgent extends BaseAgent<ManagerInput, ManagerOutput> {
  name = "ManagerAgent";
  version = "1.3.0";
  timeoutMs = 90000;
  maxRetries = 2;

  protected async executeInternal(input: ManagerInput, ctx: AgentContext): Promise<ManagerOutput> {
    const durationTargetSec = normalizeRequestedDurationSec(
      typeof input.durationTargetSec === "number" && Number.isFinite(input.durationTargetSec)
        ? input.durationTargetSec
        : 30
    );
    const basePlan = AGENT_CATALOG.map((a) => a.stage);
    const skipStages: string[] = [];
    const faceless = (input.mode || "").toLowerCase().includes("faceless") || input.skipCharacter === true;
    if (faceless) skipStages.push("character_design");
    if (input.skipPublish !== false) skipStages.push("publishing");

    const plan = basePlan.filter((s) => !skipStages.includes(s));
    let rationale = `Free $0 plan for ${durationTargetSec}s · mode=${input.mode} · skips=${skipStages.join(",") || "none"}`;

    const vi = (input.language || "").toLowerCase().startsWith("vi");
    const prompt = vi
      ? `Lập kế hoạch pipeline video TikTok faceless về "${input.topic}" (~${durationTargetSec}s).
Trả JSON: {"rationale":"1-2 câu","plan":[${plan.map((p) => `"${p}"`).join(",")}]}
Giữ đúng các stage đã cho; có thể thêm ghi chú ngắn trong rationale.`
      : `Plan a faceless TikTok pipeline for "${input.topic}" (~${durationTargetSec}s).
JSON: {"rationale":"1-2 sentences","plan":[${plan.map((p) => `"${p}"`).join(",")}]}
Keep the given stages; rationale may note duration/skips.`;

    const live = await freeAgentChat(prompt, { label: "ManagerAgent", requireJson: true });
    if (live) {
      const parsed = extractJson<{ rationale?: string; plan?: string[] }>(live.content);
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
      skipStages,
    };
  }
}
