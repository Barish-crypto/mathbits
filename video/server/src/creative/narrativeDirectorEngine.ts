/**
 * NarrativeDirectorEngine — wraps storyArchitect into a cinematic narrative plan.
 * Owned by ScriptwriterAgent.
 */
import { buildStoryBeats } from "../content/storyArchitect.js";
import { wordBudgetForDurationSec } from "../pipeline/durationIntegrity.js";
import type { ScriptVariant } from "../content/types.js";
import type { CreativeBrief, CreativeConcept, NarrativePlan, NarrativeBeat } from "./types.js";

const ROLE_EMOTION: Record<string, string> = {
  hook: "curiosity",
  context: "orientation",
  main: "clarity",
  example: "recognition",
  insight: "surprise",
  conclusion: "resolve",
  cta: "motivation",
};

export class NarrativeDirectorEngine {
  build(brief: CreativeBrief, concept: CreativeConcept, scriptOverride?: string): NarrativePlan {
    const vi = brief.language.toLowerCase().startsWith("vi");
    const body =
      scriptOverride?.trim() ||
      [
        concept.uniqueHook,
        vi
          ? `Ngữ cảnh: vì sao ${brief.topic} đáng 20 giây của bạn.`
          : `Context: why ${brief.topic} is worth twenty seconds.`,
        vi
          ? `Mẹo cốt lõi: chọn 1 hành động nhỏ, đo kết quả, rồi mới mở rộng.`
          : `Core tip: pick one small action, measure, then expand.`,
        vi
          ? `Ví dụ: làm đúng 1 bước liên quan ${brief.topic} hôm nay trong 2 phút.`
          : `Example: do one ${brief.topic} step today in two minutes.`,
      ].join(" ");

    const cta = vi
      ? `Thử 1 bước về ${brief.topic} hôm nay, rồi ghi lại kết quả.`
      : `Try one ${brief.topic} step today, then note the result.`;
    const fullText = `${concept.uniqueHook} ${body} ${cta}`.replace(/\s+/g, " ").trim();
    const variant: ScriptVariant = {
      style: brief.genre === "educational" ? "educational" : "curiosity",
      label: "m21-narrative",
      hook: concept.uniqueHook,
      body,
      cta,
      fullText,
      wordCount: fullText.split(/\s+/).filter(Boolean).length,
    };

    const storyBeats = buildStoryBeats({
      hook: concept.uniqueHook,
      script: variant,
      topic: brief.topic,
      language: brief.language,
      durationTargetSec: brief.durationTargetSec,
    });

    const beats: NarrativeBeat[] = storyBeats.map((b) => ({
      role: b.role,
      text: b.text,
      targetSec: typeof b.targetSec === "number" && Number.isFinite(b.targetSec) ? b.targetSec : 3,
      emotion: ROLE_EMOTION[b.role] || "neutral",
      visualIntent:
        b.role === "hook"
          ? concept.visualThesis.split("→")[0]?.trim() || "hook CU"
          : b.role === "cta"
            ? "clean CTA card"
            : "supporting visual beat",
    }));

    return {
      beats,
      spokenScript: beats.map((b) => b.text).join(" "),
      structure: "hook→context→main→example→insight→conclusion→cta",
      wordBudget: wordBudgetForDurationSec(brief.durationTargetSec),
    };
  }
}
