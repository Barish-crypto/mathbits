/**
 * Story architect — hook → context → main → example → insight → conclusion → CTA.
 * Beats scale with target duration (M15.4: 15–120s, not hard-capped at 30).
 */
import type { ScriptVariant, StoryBeat } from "./types.js";
import {
  FREE_DURATION_MAX_SEC,
  FREE_DURATION_MIN_SEC,
  normalizeRequestedDurationSec,
  wordBudgetForDurationSec,
} from "../pipeline/durationIntegrity.js";
import { splitSpokenSentences } from "../pipeline/subtitleTiming.js";
import { midSentenceTopic } from "./researchSanitize.js";

const ALGO_TOPIC_RE =
  /bubble\s*sort|quick\s*sort|merge\s*sort|binary\s*search|linear\s*search|big\s*o|hash\s*map|linked\s*list|stack|queue|bfs|dfs|recursion|thuật toán|thuat toan|sắp xếp|sap xep|độ phức tạp|algorithm|sorting|o\(n/i;

const GRAPH_TOPIC_RE = /\bbfs\b|\bdfs\b|đồ thị|do thi|\bgraph\b|traversal|duyệt/i;

function isAlgorithmTopic(topic: string): boolean {
  return ALGO_TOPIC_RE.test(topic || "");
}

function isGraphTopic(topic: string): boolean {
  return GRAPH_TOPIC_RE.test(topic || "");
}

export function buildStoryBeats(opts: {
  hook: string;
  script: ScriptVariant;
  topic: string;
  language: string;
  durationTargetSec?: number;
}): StoryBeat[] {
  const vi = opts.language.toLowerCase().startsWith("vi");
  const algo = isAlgorithmTopic(opts.topic);
  const graph = isGraphTopic(opts.topic);
  const dur = normalizeRequestedDurationSec(
    opts.durationTargetSec ?? 22,
    22
  );
  const body = opts.script.body;
  const sentences = splitSpokenSentences(body);
  const topicInSentence = midSentenceTopic(opts.topic);

  const main = sentences[0] || body.slice(0, 120);
  const example =
    sentences[1] ||
    (graph
      ? vi
        ? `Ví dụ nhỏ: duyệt cây A–E — BFS theo lớp bằng hàng đợi FIFO, DFS đi sâu bằng ngăn xếp LIFO.`
        : `Tiny example: traverse tree A–E — BFS layer-by-layer with a FIFO queue, DFS deep-first with a LIFO stack.`
      : algo
        ? vi
          ? `Ví dụ nhỏ: chạy ${topicInSentence} trên mảng vài phần tử và nhìn từng bước.`
          : `Tiny example: run ${opts.topic} on a few-element array and watch each step.`
        : vi
          ? `Ví dụ: áp dụng 1 bước nhỏ liên quan đến ${topicInSentence} ngay hôm nay.`
          : `Example: apply one small ${opts.topic} step today.`);
  const insight =
    sentences[2] ||
    (graph
      ? vi
        ? `Điểm nhớ: cùng O(V+E) — khác cấu trúc frontier: queue vs stack.`
        : `Remember: both are O(V+E) — the frontier structure differs: queue vs stack.`
      : algo
        ? vi
          ? `Điểm nhớ: Big O và cách chạy từng bước quan trọng hơn mẹ tip chung chung.`
          : `Remember: Big O and the step trace matter more than generic tips.`
        : vi
          ? `Điểm bất ngờ: tiến bộ đến từ nhịp lặp ngắn, không phải làm hết một lúc.`
          : `Insight: progress comes from short loops, not doing everything at once.`);
  const extra =
    sentences.slice(3).join(" ") ||
    (graph
      ? vi
        ? `Thêm một nhịp: nhìn thứ tự thăm — BFS A B C D E, DFS A B D E C.`
        : `One more beat: watch visit order — BFS A B C D E, DFS A B D E C.`
      : algo
        ? vi
          ? `Thêm một nhịp: so sánh độ phức tạp hoặc một bước swap/compare trên ví dụ nhỏ.`
          : `One more beat: compare complexity or one swap/compare on a tiny example.`
        : vi
          ? `Thêm một nhịp: ghi lại kết quả sau khi thử ${opts.topic}, rồi chỉnh nhẹ ngày hôm sau.`
          : `One more beat: note the result after trying ${opts.topic}, then tweak tomorrow.`);

  const weights =
    dur <= 18
      ? { hook: 3, context: 2, main: 5, example: 3, insight: 2, conclusion: 2, cta: 2 }
      : dur <= 45
        ? { hook: 3, context: 3, main: 6, example: 4, insight: 3, conclusion: 3, cta: 2 }
        : { hook: 3, context: 4, main: 8, example: 6, insight: 5, conclusion: 4, cta: 3 };
  const sum = Object.values(weights).reduce((a, b) => a + b, 0);

  const beats: StoryBeat[] = [
    {
      role: "hook",
      text: opts.hook,
      targetSec: (weights.hook / sum) * dur,
    },
    {
      role: "context",
      text: expandBeatText(
        algo
          ? vi
            ? `Ngữ cảnh nhanh: ${opts.topic} hay ra phỏng vấn và clip ngắn cần một hình dung rõ.`
            : `Quick context: ${opts.topic} shows up in interviews — shorts need one clear picture.`
          : vi
            ? `Ngữ cảnh nhanh: vì sao ${opts.topic} đang quan trọng với bạn.`
            : `Quick context: why ${opts.topic} matters for you right now.`,
        (weights.context / sum) * dur,
        vi,
        opts.topic,
        algo
      ),
      targetSec: (weights.context / sum) * dur,
    },
    {
      role: "main",
      text: expandBeatText(main, (weights.main / sum) * dur, vi, opts.topic, algo),
      targetSec: (weights.main / sum) * dur,
    },
    {
      role: "example",
      text: expandBeatText(example, (weights.example / sum) * dur, vi, opts.topic, algo),
      targetSec: (weights.example / sum) * dur,
    },
    {
      role: "insight",
      text: expandBeatText(
        dur >= 45 ? `${insight} ${extra}` : insight,
        (weights.insight / sum) * dur,
        vi,
        opts.topic,
        algo
      ),
      targetSec: (weights.insight / sum) * dur,
    },
    {
      role: "conclusion",
      text: expandBeatText(
        algo
          ? vi
            ? `Tóm lại: nhớ 1 ý thuật toán — độ phức tạp hoặc một bước chạy — rồi follow series.`
            : `Bottom line: keep one algorithm idea — complexity or one trace step — then follow the series.`
          : vi
            ? `Tóm lại: giữ 1 hành động rõ, đo kết quả, rồi mới mở rộng.`
            : `Bottom line: keep one clear action, measure, then expand.`,
        (weights.conclusion / sum) * dur,
        vi,
        opts.topic,
        algo
      ),
      targetSec: (weights.conclusion / sum) * dur,
    },
    { role: "cta", text: opts.script.cta, targetSec: (weights.cta / sum) * dur },
  ];

  return beats.map((b) => {
    const raw = b.targetSec;
    const sec = typeof raw === "number" && Number.isFinite(raw) && raw > 0 ? raw : 0;
    return {
      ...b,
      targetSec: Math.round(sec * 100) / 100,
    };
  });
}

/** Expand a beat with speakable detail so TTS can approach targetSec (no blank filler). */
function expandBeatText(
  base: string,
  targetSec: number,
  vi: boolean,
  topic: string,
  algo = false
): string {
  const sec = Number.isFinite(targetSec) && targetSec > 0 ? targetSec : FREE_DURATION_MIN_SEC;
  const needWords = Math.max(8, Math.round(sec * 2.4));
  let text = (base || "").replace(/\s+/g, " ").trim();
  const count = () => text.split(/\s+/).filter(Boolean).length;
  const fillers = algo
    ? vi
      ? [
          `Nhìn từng bước compare hoặc swap trên ví dụ nhỏ của ${topic}.`,
          `Nhớ Big O: tốc độ tăng thế nào khi n lớn hơn.`,
          `Một hình dung rõ còn hơn nhồi năm mẹo chung.`,
          `Giữ đúng tên thuật toán trong câu — đừng lệch sang tip đời sống.`,
        ]
      : [
          `Watch each compare or swap on a tiny ${topic} example.`,
          `Remember Big O: how cost grows as n grows.`,
          `One clear mental model beats five generic tips.`,
          `Keep the algorithm name in the line — no lifestyle drift.`,
        ]
    : vi
      ? [
          `Làm chậm lại một nhịp và chú ý cảm giác khi áp dụng ${topic}.`,
          `Nếu bị lệch, rút gọn bước đó thay vì bỏ cuộc.`,
          `Giữ kỷ luật nhẹ: cùng một khung giờ, cùng một thước đo đơn giản.`,
          `Sau mỗi lần thử, hỏi bản thân điều gì dễ hơn hôm qua.`,
        ]
      : [
          `Slow down one beat and notice how ${topic} feels in practice.`,
          `If it drifts, shorten the step instead of quitting.`,
          `Keep a light discipline: same window, same simple measure.`,
          `After each try, ask what felt easier than yesterday.`,
        ];
  let i = 0;
  while (count() < needWords && i < fillers.length * 3) {
    text = `${text} ${fillers[i % fillers.length]}`.replace(/\s+/g, " ").trim();
    i += 1;
  }
  return text;
}

/** Flatten beats into speakable script (hook already selected). */
export function storyToSpokenScript(beats: StoryBeat[], durationTargetSec?: number): string {
  const beatSum = beats.reduce((a, b) => {
    const t = b.targetSec;
    return a + (typeof t === "number" && Number.isFinite(t) && t > 0 ? t : 0);
  }, 0);
  const dur =
    durationTargetSec != null
      ? normalizeRequestedDurationSec(durationTargetSec)
      : Math.round(beatSum > 0 ? beatSum : FREE_DURATION_MIN_SEC);
  // Short clips: classic TikTok subset. Longer: include context + conclusion for coverage.
  const prefer =
    dur <= 30
      ? new Set(["hook", "main", "example", "insight", "cta"])
      : new Set(["hook", "context", "main", "example", "insight", "conclusion", "cta"]);
  const parts = beats.filter((b) => prefer.has(b.role)).map((b) => b.text.trim());
  let spoken = parts.join(" ").replace(/\s+/g, " ").trim();
  const budget = wordBudgetForDurationSec(dur);
  const wc = spoken.split(/\s+/).filter(Boolean).length;
  if (wc < budget * 0.85 && beats.length) {
    // Append unused beat text once if still short (still speakable, not silence)
    for (const b of beats) {
      if (!prefer.has(b.role) && b.text) spoken = `${spoken} ${b.text}`.replace(/\s+/g, " ").trim();
    }
  }
  return spoken;
}

export { FREE_DURATION_MIN_SEC, FREE_DURATION_MAX_SEC };
