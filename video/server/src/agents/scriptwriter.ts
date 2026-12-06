import { BaseAgent } from "./base.js";
import { AgentContext, Script } from "./types.js";
import { extractJson, freeAgentChat, splitHookBodyCta } from "./freeLlmAssist.js";
import { getPromptHintsForAgents } from "../prompts/promptIntelligence.js";

export interface ScriptwriterInput {
  topic: string;
  research: string;
  language: string;
  mode: string;
  /** Target spoken length (seconds); scales prompt word budget (M15.4). */
  durationTargetSec?: number;
  /** Optional Prompt Intelligence hints (M15.2); auto-fetched when absent. */
  promptHints?: { scriptHint?: string; hookHint?: string };
}

export interface ScriptwriterOutput {
  script: Script;
}

export class ScriptwriterAgent extends BaseAgent<ScriptwriterInput, ScriptwriterOutput> {
  name = "ScriptwriterAgent";
  version = "1.1.0";
  timeoutMs = 90000;
  maxRetries = 3;

  protected async executeInternal(input: ScriptwriterInput, ctx: AgentContext): Promise<ScriptwriterOutput> {
    const vi = (input.language || "").toLowerCase().startsWith("vi");
    const research = (input.research || "").slice(0, 600);
    let hints = input.promptHints;
    if (!hints?.scriptHint) {
      try {
        const h = await getPromptHintsForAgents({
          topic: input.topic,
          language: input.language,
          role: "script",
        });
        hints = { scriptHint: h.scriptHint, hookHint: h.hookHint };
        ctx.logger("info", "ScriptwriterAgent Prompt Intelligence hints", {
          hasScriptHint: Boolean(h.scriptHint),
        });
      } catch {
        /* local fallback only */
      }
    }
    const craft = hints?.scriptHint ? `\nCraft guidance (sanitized): ${hints.scriptHint.slice(0, 360)}` : "";
    const hookCraft = hints?.hookHint ? `\nHook guidance: ${hints.hookHint.slice(0, 200)}` : "";
    const dur =
      typeof input.durationTargetSec === "number" && Number.isFinite(input.durationTargetSec)
        ? Math.min(120, Math.max(15, Math.round(input.durationTargetSec)))
        : 30;
    const words = Math.max(55, Math.round(dur * 2.6));
    const prompt = vi
      ? `Viết kịch bản voiceover TikTok faceless (~${words} từ, đọc khoảng ${dur} giây) về: ${input.topic}.
Nghiên cứu gợi ý: ${research || "(không có)"}${craft}${hookCraft}
Trả về JSON thuần:
{"hook":"1 câu mở gây chú ý","body":"các ý cụ thể đủ dài để đọc ~${dur}s, dễ nói","cta":"1 câu follow/save","variants":["biến thể hook ngắn 1","biến thể hook ngắn 2"]}
Chỉ lời thoại nói được — không emoji thừa, không tiêu đề.`
      : `Write a faceless TikTok voiceover (~${words} words, about ${dur}s spoken) about: ${input.topic}.
Research hints: ${research || "(none)"}${craft}${hookCraft}
Return pure JSON:
{"hook":"1 attention opener","body":"concrete tips long enough to speak ~${dur}s","cta":"1 follow/save line","variants":["alt hook 1","alt hook 2"]}
Spoken lines only — no titles.`;

    const live = await freeAgentChat(prompt, { label: "ScriptwriterAgent" });
    if (live) {
      const parsed = extractJson<{
        hook?: string;
        body?: string;
        cta?: string;
        variants?: string[];
        script?: string;
      }>(live.content);
      if (parsed?.hook && parsed?.body) {
        ctx.logger("info", "ScriptwriterAgent used free LLM", { provider: live.provider });
        return {
          script: {
            hook: parsed.hook.trim(),
            body: parsed.body.trim(),
            cta: (parsed.cta || (vi ? "Follow để xem tiếp!" : "Follow for more!")).trim(),
            variants:
              Array.isArray(parsed.variants) && parsed.variants.length
                ? parsed.variants.map(String)
                : [`${parsed.hook}`, vi ? `Bạn đã thử ${input.topic}?` : `Tried ${input.topic}?`],
            language: input.language,
          },
        };
      }
      // Model returned prose — split heuristically
      if (live.content.trim().length > 40) {
        const parts = splitHookBodyCta(live.content.replace(/\n+/g, " ").trim());
        return {
          script: {
            ...parts,
            cta: parts.cta || (vi ? "Follow để xem tiếp!" : "Follow for more!"),
            variants: [parts.hook],
            language: input.language,
          },
        };
      }
    }

    return { script: this.fallback(input, vi, research) };
  }

  private fallback(input: ScriptwriterInput, vi: boolean, research: string): Script {
    if (vi) {
      return {
        hook: `Dừng lại 10 giây nếu bạn đang vướng ${input.topic}.`,
        body: research
          ? `${research.slice(0, 180)} Làm 1 bước nhỏ hôm nay là đủ.`
          : `Với ${input.topic}: chọn 1 việc nhỏ, làm đúng 5 phút, rồi ghi lại kết quả.`,
        cta: "Save clip này và follow để nhận mẹo tiếp theo!",
        variants: [`Bạn hay trì hoãn ${input.topic}?`, `3 giây nữa đổi cách làm ${input.topic}.`],
        language: input.language,
      };
    }
    return {
      hook: `Stop scrolling if ${input.topic} keeps failing you.`,
      body: research
        ? `${research.slice(0, 180)} One small step today is enough.`
        : `For ${input.topic}: pick one tiny action, do it for 5 minutes, then note the result.`,
      cta: "Save this and follow for the next tip!",
      variants: [`Stuck on ${input.topic}?`, `Change how you handle ${input.topic} in 3 seconds.`],
      language: input.language,
    };
  }
}
