import { BaseAgent } from "./base.js";
import { AgentContext, Script } from "./types.js";
import { extractJson, freeAgentChat, splitHookBodyCta } from "./freeLlmAssist.js";
import { getPromptHintsForAgents } from "../prompts/promptIntelligence.js";
import {
  PRODUCTION_PROMPT_VERSION,
  renderProductionPrompt,
} from "../prompts/productionPrompts.js";
import { gateScriptOutput } from "../prompts/promptQualityGates.js";
import { estimateSpokenSec, spokenWordBudget } from "./agentHelpers.js";
import { normalizeRequestedDurationSec } from "../pipeline/durationIntegrity.js";
import { fitListPromise } from "../content/listCoverage.js";
import { findCuratedStemSpec, type CuratedContentFormat } from "../m87/curatedStemRegistry.js";
import {
  buildNarrationSegments,
  isPadSentence,
  splitNarrationSentences,
  type NarrationClaimInput,
  type NarrationMetrics,
  type NarrationSegment,
} from "../m811/narrationScript.js";

export type { NarrationClaimInput, NarrationMetrics, NarrationSegment };

export interface ScriptwriterInput {
  topic: string;
  research: string;
  language: string;
  mode: string;
  /** Target spoken length (seconds); scales prompt word budget (M15.4). */
    durationTargetSec?: number;
    /** Optional experimental spoken word-budget multiplier/default. */
    spokenWordBudgetMultiplier?: number;
    spokenWordBudgetMultiplierDefault?: number;
  /** Optional viral/content format — biases deterministic fallback away from generic tip scripts. */
  contentFormat?: CuratedContentFormat;
  /** Optional Prompt Intelligence hints (M15.2); auto-fetched when absent. */
  promptHints?: { scriptHint?: string; hookHint?: string };
  /** Prior QA self-improve patches (local lessons) for the next script. */
  lessonPatches?: string[];
  /**
   * TopicBrief.claims[] (issue #5): có claims thì Scriptwriter xuất
   * narrationSegments thật từ claim, không LLM prose, không pad.
   * Thiếu chữ -> throw SCRIPT_TOO_SHORT.
   */
  claims?: NarrationClaimInput[];
  /** Số cảnh để chia narrationSegments (mặc định suy từ thời lượng). */
  sceneCount?: number;
  /** Câu khung hook/payoff đã gắn claimId verified. */
  framedSentences?: Array<{ text: string; claimIds: string[]; position: "open" | "close" }>;
}

/** FreeLLM craft note so live scripts keep the curated viral beat. */
export function buildViralScriptFormatHint(
  topic: string,
  contentFormat?: CuratedContentFormat
): string {
  const format = contentFormat ?? findCuratedStemSpec(topic)?.contentFormat;
  if (format === "myth_vs_fact") {
    return `\nViral STEM myth_vs_fact: hook ≤2s must bust the myth (SAI!/FALSE!); body = formula+SI; CTA = everyday payoff. No generic tips.`;
  }
  if (format === "quiz_reveal") {
    return `\nViral STEM quiz_reveal: hook ≤2s is an A-vs-B bet with ?; body reveals answer + law; CTA = general rule. No generic tips.`;
  }
  if (format === "surprising_number") {
    return `\nViral STEM surprising_number: hook ≤2s leads with the shocking magnitude; body = governing formula; CTA = human-scale payoff. No generic tips.`;
  }
  return "";
}

/**
 * Đã bỏ pad (issue #5): cấm đệm meta-instruction/self-help generic để
 * đủ chữ. Hàm giữ tên cho tương thích caller cũ nhưng chỉ trả research
 * thật (nếu có); thiếu chữ thì SCRIPT_TOO_SHORT ở đường claims, hoặc
 * gateFailReasons ở đường legacy — không bịa câu đệm.
 */
export function resolveScriptPadBits(topic: string | undefined, vi: boolean, research: string): string[] {
  void topic;
  void vi;
  const clean = (research || "").replace(/\s+/g, " ").trim();
  return clean ? [clean.slice(0, 600)] : [];
}

/** Loại câu pad khỏi script LLM/legacy trước khi dùng làm lời thoại. */
export function stripPadSentences(text: string): string {
  return splitNarrationSentences(text)
    .filter((s) => !isPadSentence(s))
    .join(" ")
    .replace(/\s+/g, " ")
    .trim();
}

/** Deterministic viral STEM fallback: curated hook + scene scripts (never generic self-help tips). */
export function buildCuratedViralScriptFallback(
  topic: string,
  language: string,
  research: string,
  dur: number
): Script | null {
  const curated = findCuratedStemSpec(topic);
  if (!curated) return null;
  const format = curated.contentFormat ?? "explainer";
  if (format !== "myth_vs_fact" && format !== "quiz_reveal" && format !== "surprising_number") {
    return null;
  }
  const vi = (language || "").toLowerCase().startsWith("vi");
  const hook = (curated.hookNarration || curated.viralHookLines?.[0] || topic).trim();
  const sceneBodies = curated.scenes.map((s) => s.script.trim()).filter(Boolean);
  const formula = curated.keyFormula ? curated.keyFormula.replace(/^KEY:\s*/i, "").trim() : "";
  // Prefer curated 3-beat scripts/formula before optional research filler.
  let body = [...sceneBodies, formula, research.slice(0, 160)]
    .filter(Boolean)
    .join(" ")
    .replace(/\s+/g, " ")
    .trim();
  const cta = vi
    ? format === "quiz_reveal"
      ? "Bình luận đáp án bạn đoán lúc đầu — follow để thử thách STEM tiếp!"
      : format === "surprising_number"
        ? "Save con số sốc này — follow để thêm STEM shocking number!"
        : "Save nếu bạn từng tin lầm tưởng này — follow để lật thêm sự thật STEM!"
    : format === "quiz_reveal"
      ? "Comment your first guess — follow for the next STEM quiz!"
      : format === "surprising_number"
        ? "Save this shocking number — follow for more STEM magnitude drops!"
        : "Save if this myth got you — follow for more STEM fact checks!";
  void dur; // Không pad meta để đủ chữ (issue #5); thiếu thì gate SCRIPT_TOO_SHORT ở tầng trên.
  return {
    hook,
    body: body.trim(),
    cta,
    variants: curated.viralHookLines ? [...curated.viralHookLines] : [hook],
    language,
  };
}

export interface ScriptwriterOutput {
  script: Script;
  promptVersion?: string;
  gateFailReasons?: string[];
  /** Lời thoại thật theo cảnh từ TopicBrief.claims (issue #5). */
  narrationSegments?: NarrationSegment[];
  narrationMetrics?: NarrationMetrics;
}

export class ScriptwriterAgent extends BaseAgent<ScriptwriterInput, ScriptwriterOutput> {
  name = "ScriptwriterAgent";
  version = "1.4.1";
  timeoutMs = 90000;
  maxRetries = 3;

  protected async executeInternal(input: ScriptwriterInput, ctx: AgentContext): Promise<ScriptwriterOutput> {
    const vi = (input.language || "").toLowerCase().startsWith("vi");
    const durForClaims = normalizeRequestedDurationSec(
      typeof input.durationTargetSec === "number" && Number.isFinite(input.durationTargetSec)
        ? input.durationTargetSec
        : 30
    );
    if (input.claims && input.claims.length > 0) {
      // Đường chính issue #5: narration thật từ claims, deterministic,
      // mọi câu map claimId, 0 pad; thiếu chữ throw SCRIPT_TOO_SHORT.
      const sceneCount =
        input.sceneCount && Number.isInteger(input.sceneCount)
          ? input.sceneCount
          : Math.max(3, Math.min(18, Math.round(durForClaims / 6)));
      const { segments, metrics } = buildNarrationSegments({
        claims: input.claims,
        durationTargetSec: durForClaims,
        sceneCount,
        language: input.language,
        framedSentences: input.framedSentences,
      });
      const texts = segments.map((s) => s.text).filter(Boolean);
      ctx.logger("info", "ScriptwriterAgent narrationSegments from claims", {
        segments: segments.length,
        mappedRatio: metrics.mappedRatio,
        padSentenceCount: metrics.padSentenceCount,
        estSec: metrics.estSec,
        targetSec: metrics.targetSec,
      });
      return {
        script: {
          hook: texts[0] || input.topic,
          body: texts.slice(1, -1).join(" ") || texts[1] || "",
          cta: texts.length > 1 ? texts[texts.length - 1]! : "",
          variants: [texts[0] || input.topic],
          language: input.language,
        },
        narrationSegments: segments,
        narrationMetrics: metrics,
        gateFailReasons: [],
      };
    }
    const research = (input.research || "").slice(0, 4000);
    const viralFormatHint = buildViralScriptFormatHint(input.topic, input.contentFormat);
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
    const lessonBit = (input.lessonPatches || [])
      .map((p) => String(p || "").trim())
      .filter(Boolean)
      .slice(0, 6)
      .join(" | ");
    const craft =
      viralFormatHint +
      (hints?.scriptHint ? `\nCraft guidance (sanitized): ${hints.scriptHint.slice(0, 360)}` : "") +
      (lessonBit ? `\nPrior QA lessons (apply): ${lessonBit.slice(0, 500)}` : "");
    const hookCraft = hints?.hookHint ? `\nHook guidance: ${hints.hookHint.slice(0, 200)}` : "";
    const dur = normalizeRequestedDurationSec(
      typeof input.durationTargetSec === "number" && Number.isFinite(input.durationTargetSec)
        ? input.durationTargetSec
        : 30
    );
    // Align with durationIntegrity.wordBudgetForDurationSec (SPOKEN_WORDS_PER_SEC = 2.45 wps, min 40 words)
    const words = spokenWordBudget(dur);
    const rendered = renderProductionPrompt(
      "scriptwriter",
      {
        words,
        dur,
        topic: input.topic,
        research: research || (vi ? "(không có)" : "(none)"),
        craft,
        hookCraft,
        bodyWords: Math.max(30, words - 25),
      },
      { language: input.language }
    );
    const prompt = rendered.text;

    const live = await freeAgentChat(prompt, { label: "ScriptwriterAgent", requireJson: true });
    if (live) {
      const parsed = extractJson<{
        hook?: string;
        body?: string;
        cta?: string;
        variants?: string[];
        script?: string;
      }>(live.content);
      if (parsed?.hook && parsed?.body) {
        const script = this.padIfShort(
          this.fitListCoverage(
            {
              hook: stripPadSentences(parsed.hook),
              body: stripPadSentences(parsed.body),
              cta: (parsed.cta || (vi ? "Follow để xem tiếp!" : "Follow for more!")).trim(),
              variants:
                Array.isArray(parsed.variants) && parsed.variants.length
                  ? parsed.variants.map(String)
                  : [`${parsed.hook}`, vi ? `Bạn đã thử ${input.topic}?` : `Tried ${input.topic}?`],
              language: input.language,
            },
            dur,
            vi
          ),
          dur,
          vi,
          research,
          input.topic
        );
        const gates = gateScriptOutput({
          hook: script.hook,
          body: script.body,
          cta: script.cta,
          durationTargetSec: dur,
        });
        // Soft gates: reject only hard fabrication / broken hook — otherwise keep + pad
        const hard = gates.failReasons.filter((r) =>
          /no_fake_stats|broken_hook|list_coverage/.test(r)
        );
        if (hard.length) {
          ctx.logger("warn", "ScriptwriterAgent FreeLLM failed quality gates — fallback", {
            hard,
            promptVersion: rendered.version,
          });
        } else {
          ctx.logger("info", "ScriptwriterAgent used free LLM", {
            provider: live.provider,
            estSpokenSec: estimateSpokenSec(`${script.hook} ${script.body} ${script.cta}`),
            targetSec: dur,
            promptVersion: rendered.version,
            gateFailReasons: gates.failReasons,
          });
          return {
            script,
            promptVersion: rendered.version,
            gateFailReasons: gates.failReasons,
          };
        }
      }
      // Model returned prose — split heuristically
      if (live.content.trim().length > 40) {
        const parts = splitHookBodyCta(stripPadSentences(live.content.replace(/\n+/g, " ").trim()));
        const script = this.padIfShort(
          this.fitListCoverage(
            {
              ...parts,
              cta: parts.cta || (vi ? "Follow để xem tiếp!" : "Follow for more!"),
              variants: [parts.hook],
              language: input.language,
            },
            dur,
            vi
          ),
          dur,
          vi,
          research,
          input.topic
        );
        return { script, promptVersion: rendered.version };
      }
    }

    return {
      script: this.fitListCoverage(this.fallback(input, vi, research, dur), dur, vi),
      promptVersion: PRODUCTION_PROMPT_VERSION,
    };
  }

  /**
   * Hook/title promises "N bước/mẹo/tips" → body must carry Bước 1..N markers within the word
   * budget (or the promised N is lowered). Applied before padding so filler only trails the steps.
   */
  private fitListCoverage(script: Script, dur: number, vi: boolean): Script {
    const fit = fitListPromise({
      hook: script.hook,
      body: script.body,
      cta: script.cta,
      language: vi ? "vi" : script.language || "en",
      durationSec: dur,
    });
    if (!fit.changed) return script;
    return { ...script, hook: fit.hook, body: fit.body, cta: fit.cta };
  }

  /**
   * Không pad nữa (issue #5): chỉ loại câu pad khỏi script. Thiếu chữ
   * ở đường legacy được báo qua gateFailReasons SCRIPT_TOO_SHORT bởi
   * quality gates, không đệm self-help/meta.
   */
  private padIfShort(
    script: Script,
    dur: number,
    vi: boolean,
    research: string,
    topic?: string
  ): Script {
    void dur;
    void vi;
    void research;
    void topic;
    return {
      ...script,
      hook: stripPadSentences(script.hook) || script.hook,
      body: stripPadSentences(script.body),
      cta: stripPadSentences(script.cta) || script.cta,
    };
  }

  private fallback(input: ScriptwriterInput, vi: boolean, research: string, dur: number): Script {
    const curatedViral = buildCuratedViralScriptFallback(input.topic, input.language, research, dur);
    if (curatedViral) return curatedViral;
    void dur;
    // Legacy không claims: chỉ dùng research thật, không pad self-help.
    // Thiếu chữ thì script ngắn + gate SCRIPT_TOO_SHORT ở tầng trên.
    const body = stripPadSentences(research.slice(0, 1200));
    if (vi) {
      return {
        hook: `${input.topic}.`,
        body,
        cta: "Theo dõi để xem tiếp.",
        variants: [input.topic],
        language: input.language,
      };
    }
    return {
      hook: `${input.topic}.`,
      body,
      cta: "Follow for more.",
      variants: [input.topic],
      language: input.language,
    };
  }
}
