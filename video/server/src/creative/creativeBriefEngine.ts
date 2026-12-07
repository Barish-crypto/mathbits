/**
 * CreativeBriefEngine — normalize topic/genre/audience into an executable brief.
 * Owned functionally by TrendHunterAgent + ResearchAgent (via Manager orchestration).
 */
import type { CreativeBrief, CreativeGenre } from "./types.js";
import { normalizeRequestedDurationSec } from "../pipeline/durationIntegrity.js";

const GENRE_KEYWORDS: Array<{ genre: CreativeGenre; re: RegExp }> = [
  { genre: "educational", re: /\b(learn|tip|howto|how to|giáo dục|mẹo|học|explain|tutorial|lesson)\b/i },
  { genre: "futuristic", re: /\b(ai|robot|future|cyber|space|futur|công nghệ|sci-?fi|neon)\b/i },
  { genre: "nature", re: /\b(nature|forest|ocean|wildlife|earth|thiên nhiên|rừng|biển|plant|garden)\b/i },
  { genre: "product", re: /\b(product|unbox|review|gadget|showcase|sản phẩm|demo|gear)\b/i },
];

export function inferGenre(topic: string, hint?: string): CreativeGenre {
  const blob = `${topic} ${hint || ""}`;
  for (const row of GENRE_KEYWORDS) {
    if (row.re.test(blob)) return row.genre;
  }
  return "general";
}

export class CreativeBriefEngine {
  build(input: {
    topic: string;
    language?: string;
    durationTargetSec?: number;
    genreHint?: string;
    audience?: string;
    goal?: string;
    tone?: string;
    brandHints?: string[];
  }): CreativeBrief {
    const topic = (input.topic || "").trim() || "untitled topic";
    const language = (input.language || "en").trim() || "en";
    const vi = language.toLowerCase().startsWith("vi");
    const genre = inferGenre(topic, input.genreHint);
    const durationTargetSec = normalizeRequestedDurationSec(input.durationTargetSec ?? 22, 22);

    const tone =
      input.tone?.trim() ||
      (genre === "educational"
        ? vi
          ? "rõ ràng, đáng tin, không clickbait"
          : "clear, trustworthy, no clickbait"
        : genre === "futuristic"
          ? vi
            ? "hiện đại, tò mò, cụ thể"
            : "modern, curious, concrete"
          : genre === "nature"
            ? vi
              ? "êm, quan sát, chân thực"
              : "calm, observational, authentic"
            : genre === "product"
              ? vi
                ? "sạch, demo hữu ích, không thổi phồng"
                : "clean, useful demo, no hype"
              : vi
                ? "thân thiện, cụ thể"
                : "friendly, specific");

    return {
      topic,
      genre,
      language,
      durationTargetSec,
      audience:
        input.audience?.trim() ||
        (vi ? "người xem short-form muốn 1 ý dùng được" : "short-form viewers wanting one usable idea"),
      goal:
        input.goal?.trim() ||
        (vi ? "truyền 1 insight + 1 hành động rõ" : "deliver one insight + one clear action"),
      tone,
      constraints: [
        "$0 local-first",
        "no fabricated stats or engagement metrics",
        "executable by free-produce and/or virtual-studio engines only",
        `duration≈${durationTargetSec}s`,
      ],
      mustAvoid: [
        "fake view/like predictions",
        "unsupported camera moves claimed as rendered",
        "paid API dependency",
        "TikTok auto-publish",
      ],
      brandHints: input.brandHints,
    };
  }
}
