/**
 * Hook engine — multiple openings, first 1–3s focus, anti-misleading.
 */
import type { HookCandidate, ScriptVariant } from "./types.js";
import { midSentenceTopic, shortTopicLabel, upperFirst } from "./researchSanitize.js";

function escapeReg(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function misleadingRisk(text: string): number {
  const t = text.toLowerCase();
  let risk = 0;
  if (/you won't believe|shocking|doctors hate|100%|guaranteed|secret they/i.test(t)) risk += 50;
  if (/must watch|gone wrong|exposed/i.test(t)) risk += 25;
  if (/\d{2,}%|\d+x more/i.test(t) && !/example|sample|illustrat/i.test(t)) risk += 20;
  return Math.min(100, risk);
}

function strength(text: string, topic: string): number {
  let s = 35;
  if (text.length >= 18 && text.length <= 85) s += 15;
  if (/\?|!|…/.test(text)) s += 10;
  if (/\d+/.test(text)) s += 8;
  const topicTokens = topic
    .split(/\s+/)
    .map((w) => w.trim())
    .filter(Boolean)
    .slice(0, 2)
    .map(escapeReg);
  if (topicTokens.length && new RegExp(topicTokens.join("|"), "i").test(text)) s += 12;
  if (/if you|stop|wait|bạn|nếu|dừng|suýt/i.test(text)) s += 10;
  s -= Math.floor(misleadingRisk(text) / 5);
  return Math.max(0, Math.min(100, s));
}

export function generateHooks(opts: {
  topic: string;
  script: ScriptVariant;
  language: string;
  extra?: string[];
}): HookCandidate[] {
  const vi = opts.language.toLowerCase().startsWith("vi");
  const topic = shortTopicLabel(opts.topic, 6);
  // Templates keep the topic as a whole phrase (label or object) — slotting a
  // truncated noun into "dùng X sai chỗ nào" produced "dùng Cách giữ laptop không sai…".
  const label = upperFirst(shortTopicLabel(opts.topic, 10));
  const object = midSentenceTopic(shortTopicLabel(opts.topic, 10));
  const base = opts.script.hook;
  const alts = vi
    ? [
        base,
        `${label}: ba giây nữa bạn sẽ nhìn khác đi.`,
        `${label}: đừng làm theo cách cũ nếu bạn muốn kết quả khác.`,
        `Câu hỏi nhanh: bạn có đang làm sai ${object}?`,
        ...(opts.extra || []),
      ]
    : [
        base,
        `${label}: in three seconds you'll see it differently.`,
        `${label}: don't do it the old way if you want a different result.`,
        `Quick question: are you getting ${object} wrong?`,
        ...(opts.extra || []),
      ];

  const uniq = [...new Set(alts.map((t) => t.trim()).filter(Boolean))];
  return uniq.map((text) => {
    const risk = misleadingRisk(text);
    const relevant = topicSimilarityLoose(text, topic) || topicSimilarityLoose(text, opts.script.body);
    return {
      text,
      style: opts.script.style,
      strengthScore: strength(text, topic),
      misleadingRisk: risk,
      relevant,
      rationale: relevant
        ? risk > 30
          ? "Relevant but elevated misleading-risk wording — prefer lower-risk hook."
          : "Relevant to topic/body; scored for attention without claiming virality."
        : "Weak topic relevance — may feel like clickbait relative to content.",
    };
  }).sort((a, b) => {
    const sa = a.strengthScore - a.misleadingRisk * 0.4 + (a.relevant ? 10 : -20);
    const sb = b.strengthScore - b.misleadingRisk * 0.4 + (b.relevant ? 10 : -20);
    return sb - sa;
  });
}

function topicSimilarityLoose(a: string, b: string): boolean {
  const ta = a.toLowerCase().split(/\s+/).filter((w) => w.length > 3);
  const tb = new Set(b.toLowerCase().split(/\s+/).filter((w) => w.length > 3));
  let hit = 0;
  for (const w of ta) if (tb.has(w)) hit++;
  return hit >= 1 || a.toLowerCase().includes(b.toLowerCase().slice(0, 12));
}

export function selectBestHook(hooks: HookCandidate[]): HookCandidate {
  const safe = hooks.filter((h) => h.relevant && h.misleadingRisk < 40);
  return (safe[0] || hooks[0])!;
}
