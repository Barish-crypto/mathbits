/**
 * Multi-script generation — curiosity / storytelling / educational.
 * Deterministic templates + optional FreeLLM enrichment via caller.
 */
import type { ScriptStyle, ScriptVariant } from "./types.js";
import { researchForScripts, shortTopicLabel } from "./researchSanitize.js";
import { nicheSpokenFacts } from "./nicheFacts.js";

function wc(s: string): number {
  return (s || "").trim().split(/\s+/).filter(Boolean).length;
}

function joinScript(hook: string, body: string, cta: string): string {
  return [hook, body, cta].map((x) => x.trim()).filter(Boolean).join(" ");
}

export function buildThreeScripts(opts: {
  topic: string;
  language: string;
  researchSummary?: string;
  claims?: string[];
}): ScriptVariant[] {
  const vi = opts.language.toLowerCase().startsWith("vi");
  const topic = opts.topic.trim();
  const label = shortTopicLabel(topic, 7);
  const bank = nicheSpokenFacts(topic, opts.language);
  const research = researchForScripts({
    summary: opts.researchSummary,
    claims: (opts.claims && opts.claims.length ? opts.claims : bank).slice(0, 3),
    topic: label,
    language: opts.language,
  }).slice(0, 240);
  const tipA = bank[0] || research;
  const tipB = bank[1] || research;

  const curiosity: ScriptVariant = vi
    ? {
        style: "curiosity",
        label: "A · Tò mò",
        hook: `Nếu bạn nghĩ mình hiểu ${label} — hãy dừng lại 3 giây.`,
        body: `${tipA} ${tipB}`,
        cta: `Save clip này và follow để xem phần tiếp theo về ${label}.`,
        fullText: "",
        wordCount: 0,
      }
    : {
        style: "curiosity",
        label: "A · Curiosity",
        hook: `If you think you already get ${label}, pause for 3 seconds.`,
        body: `${tipA} ${tipB}`,
        cta: `Save this and follow for the next piece on ${label}.`,
        fullText: "",
        wordCount: 0,
      };

  const story: ScriptVariant = vi
    ? {
        style: "storytelling",
        label: "B · Kể chuyện",
        hook: `Tuần trước mình suýt bỏ cuộc vì ${label}.`,
        body: `Mình đổi cách: ${tipA} Sau vài lần thử ngắn, ${tipB}`,
        cta: `Nếu bạn cũng đang kẹt, follow để đi tiếp cùng nhau.`,
        fullText: "",
        wordCount: 0,
      }
    : {
        style: "storytelling",
        label: "B · Story",
        hook: `Last week I almost quit because of ${label}.`,
        body: `I changed approach: ${tipA} After a few short tries, ${tipB}`,
        cta: `If you're stuck too, follow and we'll keep going.`,
        fullText: "",
        wordCount: 0,
      };

  const educational: ScriptVariant = vi
    ? {
        style: "educational",
        label: "C · Giáo dục",
        hook: `${label}: 2 ý cần nhớ ngay.`,
        body: `Một: ${tipA} Hai: ${tipB}`,
        cta: `Follow để nhận thêm giải thích ngắn, dễ nhớ.`,
        fullText: "",
        wordCount: 0,
      }
    : {
        style: "educational",
        label: "C · Educational",
        hook: `${label}: two ideas to remember now.`,
        body: `One: ${tipA} Two: ${tipB}`,
        cta: `Follow for more short, memorable explainers.`,
        fullText: "",
        wordCount: 0,
      };

  return [curiosity, story, educational].map((s) => {
    const fullText = joinScript(s.hook, s.body, s.cta);
    return { ...s, fullText, wordCount: wc(fullText) };
  });
}

/** Prefer educational for fact niches, curiosity for tech, story for product — explainable heuristic. */
export function selectStrongestScript(
  scripts: ScriptVariant[],
  opts?: { niche?: string; preferStyle?: ScriptStyle }
): ScriptVariant {
  if (opts?.preferStyle) {
    const hit = scripts.find((s) => s.style === opts.preferStyle);
    if (hit) return hit;
  }
  const niche = (opts?.niche || "").toLowerCase();
  let preferred: ScriptStyle = "curiosity";
  if (/educat|fact|science|sleep/.test(niche)) preferred = "educational";
  else if (/product|tool|showcase|workflow/.test(niche)) preferred = "storytelling";
  else if (/tech|code|wasm|dev/.test(niche)) preferred = "curiosity";

  const ranked = [...scripts].sort((a, b) => {
    const score = (s: ScriptVariant) => {
      let n = 40;
      if (s.style === preferred) n += 20;
      if (s.wordCount >= 45 && s.wordCount <= 110) n += 15;
      if (s.hook.length >= 20 && s.hook.length <= 90) n += 10;
      if (!/click here|you won't believe|shocking/i.test(s.hook)) n += 5;
      return n;
    };
    return score(b) - score(a);
  });
  return ranked[0]!;
}
