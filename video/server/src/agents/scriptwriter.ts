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

/** Word-budget pads: STEM hygiene for curated viral topics; generic tips only for explainers. */
export function resolveScriptPadBits(topic: string | undefined, vi: boolean, research: string): string[] {
  const curated = topic ? findCuratedStemSpec(topic) : null;
  const viral =
    curated?.contentFormat === "myth_vs_fact" ||
    curated?.contentFormat === "quiz_reveal" ||
    curated?.contentFormat === "surprising_number";
  if (viral) {
    return vi
      ? [
          research.slice(0, 220),
          `Giữ đơn vị SI rõ ràng, không dùng dấu '~' trước số (dùng ≈ hoặc 'khoảng').`,
          `Nhắc lại công thức cốt lõi một lần ở nhịp giữa để người xem kịp ghi nhớ.`,
          `Kết bằng một hệ quả đời thường ngắn, tránh danh sách mẹo chung chung.`,
        ]
      : [
          research.slice(0, 220),
          `Keep SI units explicit and avoid ASCII '~' before numbers (use ≈).`,
          `Restate the governing formula once mid-script so viewers can retain it.`,
          `End with one everyday payoff — never generic productivity tips.`,
        ];
  }
  return vi
    ? [
        research.slice(0, 220),
        `Tiếp theo, áp dụng ngay một bước nhỏ liên quan chủ đề này trong năm phút.`,
        `Ghi lại kết quả, so sánh với cách cũ, rồi lặp lại ngày mai để tạo đà.`,
        `Tránh làm quá nhiều việc cùng lúc — một thói quen rõ ràng thắng danh sách dài.`,
      ]
    : [
        research.slice(0, 220),
        `Next, apply one small step on this topic for five focused minutes.`,
        `Write down the result, compare with your old approach, then repeat tomorrow.`,
        `Avoid doing everything at once — one clear habit beats a long checklist.`,
      ];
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
  const need = spokenWordBudget(dur);
  const pads = vi
    ? [
        `Giữ đơn vị SI rõ ràng, không dùng dấu '~' trước số (dùng ≈ hoặc 'khoảng').`,
        `Nhắc lại công thức cốt lõi một lần ở nhịp giữa để người xem kịp ghi nhớ.`,
        `Kết bằng một hệ quả đời thường ngắn, tránh danh sách mẹo chung chung.`,
      ]
    : [
        `Keep SI units explicit and avoid ASCII '~' before numbers (use ≈).`,
        `Restate the governing formula once mid-script so viewers can retain it.`,
        `End with one everyday payoff — never generic productivity tips.`,
      ];
  let i = 0;
  const countWords = (s: string) => s.trim().split(/\s+/).filter(Boolean).length;
  while (countWords(`${hook} ${body} ${cta}`) < need && i < 24) {
    body += ` ${pads[i % pads.length]}`;
    i++;
  }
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
}

export class ScriptwriterAgent extends BaseAgent<ScriptwriterInput, ScriptwriterOutput> {
  name = "ScriptwriterAgent";
  version = "1.4.1";
  timeoutMs = 90000;
  maxRetries = 3;

  protected async executeInternal(input: ScriptwriterInput, ctx: AgentContext): Promise<ScriptwriterOutput> {
    const vi = (input.language || "").toLowerCase().startsWith("vi");
    const research = (input.research || "").slice(0, 600);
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
              hook: parsed.hook.trim(),
              body: parsed.body.trim(),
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
        const parts = splitHookBodyCta(live.content.replace(/\n+/g, " ").trim());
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

  /** Expand body with research/filler beats when LLM undershoots word budget. */
  private padIfShort(
    script: Script,
    dur: number,
    vi: boolean,
    research: string,
    topic?: string
  ): Script {
    const joined = `${script.hook} ${script.body} ${script.cta}`;
    const need = spokenWordBudget(dur);
    const have = joined.trim().split(/\s+/).filter(Boolean).length;
    if (have >= need * 0.85) return script;
    const extraBits = resolveScriptPadBits(topic, vi, research);
    let body = script.body;
    for (const bit of extraBits) {
      if (!bit.trim()) continue;
      if (body.split(/\s+/).length >= need - 15) break;
      body = `${body} ${bit.trim()}`.replace(/\s+/g, " ").trim();
    }
    return { ...script, body };
  }

  private fallback(input: ScriptwriterInput, vi: boolean, research: string, dur: number): Script {
    const curatedViral = buildCuratedViralScriptFallback(input.topic, input.language, research, dur);
    if (curatedViral) return curatedViral;

    const need = spokenWordBudget(dur);
    const topic = input.topic;
    const countWords = (s: string) => s.trim().split(/\s+/).filter(Boolean).length;
    if (vi) {
      const hook = `Dừng lại vài giây nếu bạn đang vướng ${topic}.`;
      const cta = "Save clip này và follow để nhận mẹo tiếp theo!";
      let body = research
        ? `${research.slice(0, 280)} `
        : `Với ${topic}: chọn 1 việc nhỏ, làm đúng 5 phút, rồi ghi lại kết quả. `;
      const pads = [
        `Chia nhỏ mục tiêu thành bước rõ ràng, dễ làm trong một phiên ngắn.`,
        `Loại bỏ xao nhãng trước khi bắt đầu — điện thoại im lặng, tab thừa đóng hết.`,
        `Sau khi xong, tự hỏi: bước nào hiệu quả nhất để lặp lại ngày mai?`,
        `Nhớ: tiến bộ đều đặn quan trọng hơn cố gắng một lần rồi bỏ cuộc.`,
        `Thử đo thời gian thực tế bạn dành cho ${topic} trong một ngày bình thường.`,
        `Giữ môi trường sẵn sàng: dụng cụ để sẵn, không phải tìm lúc bắt đầu.`,
        `Nếu lệch kế hoạch, quay lại bước nhỏ nhất thay vì bỏ cả chuỗi thói quen.`,
        `Cuối tuần, ôn lại ba điểm đã làm tốt và một điểm cần chỉnh.`,
      ];
      let i = 0;
      while (countWords(`${hook} ${body} ${cta}`) < need && i < 40) {
        body += ` ${pads[i % pads.length]}`;
        i++;
      }
      return {
        hook,
        body: body.trim(),
        cta,
        variants: [`Bạn hay trì hoãn ${topic}?`, `Đổi cách làm ${topic} chỉ trong vài phút.`],
        language: input.language,
      };
    }
    const hook = `Stop scrolling if ${topic} keeps failing you.`;
    const cta = "Save this and follow for the next tip!";
    let body = research
      ? `${research.slice(0, 280)} `
      : `For ${topic}: pick one tiny action, do it for 5 minutes, then note the result. `;
    const pads = [
      `Break the goal into one clear step you can finish in a short session.`,
      `Remove distractions first — silence the phone, close extra tabs.`,
      `After you finish, ask which step worked best so you can repeat tomorrow.`,
      `Steady progress beats one intense attempt you never continue.`,
      `Track how much real time you spend on ${topic} on a normal day.`,
      `Prepare the environment: tools ready so you do not hunt for them later.`,
      `If you slip, return to the smallest step instead of quitting the habit.`,
      `Once a week, review three wins and one adjustment for ${topic}.`,
    ];
    let i = 0;
    while (countWords(`${hook} ${body} ${cta}`) < need && i < 40) {
      body += ` ${pads[i % pads.length]}`;
      i++;
    }
    return {
      hook,
      body: body.trim(),
      cta,
      variants: [`Stuck on ${topic}?`, `Change how you handle ${topic} in minutes.`],
      language: input.language,
    };
  }
}
