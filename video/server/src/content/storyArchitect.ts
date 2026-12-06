/**
 * Story architect — hook → context → main → example → insight → conclusion → CTA.
 * Beats scale with target duration.
 */
import type { ScriptVariant, StoryBeat } from "./types.js";

export function buildStoryBeats(opts: {
  hook: string;
  script: ScriptVariant;
  topic: string;
  language: string;
  durationTargetSec?: number;
}): StoryBeat[] {
  const vi = opts.language.toLowerCase().startsWith("vi");
  const dur = Math.min(30, Math.max(15, opts.durationTargetSec || 22));
  const body = opts.script.body;
  const sentences = body
    .split(/(?<=[.!?…])\s+/)
    .map((s) => s.trim())
    .filter(Boolean);

  const main = sentences[0] || body.slice(0, 120);
  const example =
    sentences[1] ||
    (vi
      ? `Ví dụ: áp dụng 1 bước nhỏ liên quan ${opts.topic} ngay hôm nay.`
      : `Example: apply one small ${opts.topic} step today.`);
  const insight =
    sentences[2] ||
    (vi
      ? `Điểm bất ngờ: tiến bộ đến từ nhịp lặp ngắn, không phải làm hết một lúc.`
      : `Insight: progress comes from short loops, not doing everything at once.`);

  const weights =
    dur <= 18
      ? { hook: 3, context: 2, main: 5, example: 3, insight: 2, conclusion: 2, cta: 2 }
      : { hook: 3, context: 3, main: 6, example: 4, insight: 3, conclusion: 3, cta: 2 };
  const sum = Object.values(weights).reduce((a, b) => a + b, 0);

  const beats: StoryBeat[] = [
    {
      role: "hook",
      text: opts.hook,
      targetSec: (weights.hook / sum) * dur,
    },
    {
      role: "context",
      text: vi
        ? `Ngữ cảnh nhanh: vì sao ${opts.topic} đang quan trọng với bạn.`
        : `Quick context: why ${opts.topic} matters for you right now.`,
      targetSec: (weights.context / sum) * dur,
    },
    { role: "main", text: main, targetSec: (weights.main / sum) * dur },
    { role: "example", text: example, targetSec: (weights.example / sum) * dur },
    { role: "insight", text: insight, targetSec: (weights.insight / sum) * dur },
    {
      role: "conclusion",
      text: vi
        ? `Tóm lại: giữ 1 hành động rõ, đo kết quả, rồi mới mở rộng.`
        : `Bottom line: keep one clear action, measure, then expand.`,
      targetSec: (weights.conclusion / sum) * dur,
    },
    { role: "cta", text: opts.script.cta, targetSec: (weights.cta / sum) * dur },
  ];

  return beats.map((b) => ({
    ...b,
    targetSec: Math.round((b.targetSec || 0) * 100) / 100,
  }));
}

/** Flatten beats into speakable script (hook already selected). */
export function storyToSpokenScript(beats: StoryBeat[]): string {
  // Prefer hook + main + example + insight + cta for TikTok length
  const prefer = new Set(["hook", "main", "example", "insight", "cta"]);
  const parts = beats.filter((b) => prefer.has(b.role)).map((b) => b.text.trim());
  return parts.join(" ").replace(/\s+/g, " ").trim();
}
