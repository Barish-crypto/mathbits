/**
 * Topic intelligence — niche angles, audience, duplicate detection, ranking.
 * Never fabricates trend statistics or view counts.
 */
import { createHash } from "node:crypto";
import type { TopicIdea } from "./types.js";

function norm(s: string): string {
  return (s || "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .replace(/[^\p{L}\p{N}\s]/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function tokenSet(s: string): Set<string> {
  return new Set(norm(s).split(" ").filter((w) => w.length >= 3));
}

/** Jaccard similarity on tokens — duplicate if high overlap. */
export function topicSimilarity(a: string, b: string): number {
  const A = tokenSet(a);
  const B = tokenSet(b);
  if (!A.size || !B.size) return 0;
  let inter = 0;
  for (const t of A) if (B.has(t)) inter++;
  return inter / (A.size + B.size - inter);
}

function hashId(title: string): string {
  return createHash("sha1").update(norm(title)).digest("hex").slice(0, 10);
}

function detectNiche(topic: string, category?: string): string {
  const blob = `${category || ""} ${topic}`.toLowerCase();
  if (/tech|code|wasm|api|javascript|typescript|dev|software|ai coding/.test(blob)) return "technology";
  if (/sleep|science|fact|learn|education|health|brain/.test(blob)) return "education";
  if (/product|tool|showcase|cursor|workflow|app|saas/.test(blob)) return "product_tools";
  if (/money|finance|invest/.test(blob)) return "finance_lite";
  return "general";
}

function audienceFor(niche: string, language: string): { audience: string; interests: string[] } {
  const vi = language.startsWith("vi");
  switch (niche) {
    case "technology":
      return {
        audience: vi ? "Dev/học việc quan tâm hiệu năng & tool" : "Developers & tech-curious learners",
        interests: vi
          ? ["hiệu năng", "tooling", "best practice", "so sánh kỹ thuật"]
          : ["performance", "tooling", "best practices", "tech comparisons"],
      };
    case "education":
      return {
        audience: vi ? "Người thích kiến thức ngắn, dễ nhớ" : "Curious learners who like short facts",
        interests: vi
          ? ["khoa học đời thường", "thói quen", "giải thích đơn giản"]
          : ["everyday science", "habits", "plain explanations"],
      };
    case "product_tools":
      return {
        audience: vi ? "Maker/creator muốn tăng năng suất" : "Makers & creators chasing productivity",
        interests: vi
          ? ["workflow", "tiết kiệm thời gian", "demo thực tế"]
          : ["workflows", "time-saving", "practical demos"],
      };
    default:
      return {
        audience: vi ? "Người xem short-form tiếng Việt/Anh" : "General short-form viewers",
        interests: vi ? ["mẹo ngắn", "câu chuyện", "học nhanh"] : ["quick tips", "stories", "fast learning"],
      };
  }
}

/** Local angle bank — no fake trend % or view stats. */
function angleBank(seed: string, niche: string, language: string): string[] {
  const vi = language.startsWith("vi");
  if (vi) {
    return [
      `3 điều ít ai nói về ${seed}`,
      `${seed}: sai lầm phổ biến cần tránh`,
      `Giải thích ${seed} trong 20 giây`,
      `${seed} cho người mới bắt đầu`,
      `Khi nào ${seed} thực sự đáng dùng`,
    ];
  }
  return [
    `3 underrated truths about ${seed}`,
    `${seed}: the common mistake to avoid`,
    `Explain ${seed} in 20 seconds`,
    `${seed} for absolute beginners`,
    `When ${seed} is actually worth it`,
  ];
}

function heuristicScores(title: string, niche: string, seed: string): {
  relevanceScore: number;
  potentialScore: number;
  rationale: string;
} {
  const sim = topicSimilarity(title, seed);
  const specific = /\d+|vs|when|why|how|3 |sai|mẹo|tip|mistake|beginner|worth/i.test(title) ? 12 : 0;
  const nicheBoost = niche !== "general" ? 8 : 0;
  const relevanceScore = Math.min(100, Math.round(40 + sim * 45 + specific + nicheBoost));
  // "Potential" is editorial heuristic only — NOT predicted views
  const potentialScore = Math.min(
    100,
    Math.round(35 + specific * 1.5 + (title.length > 24 && title.length < 72 ? 15 : 5) + nicheBoost)
  );
  return {
    relevanceScore,
    potentialScore,
    rationale:
      "Heuristic relevance/specificity only — not a trend percentage or predicted view count.",
  };
}

export interface TopicIntelInput {
  seedTopic: string;
  language?: string;
  category?: string;
  niche?: string;
  extraIdeas?: string[];
  historyTitles?: string[];
}

export function generateTopicIdeas(input: TopicIntelInput): TopicIdea[] {
  const language = (input.language || "vi").toLowerCase();
  const seed = (input.seedTopic || "untitled").trim();
  const niche = input.niche || detectNiche(seed, input.category);
  const { audience, interests } = audienceFor(niche, language);
  const raw = [
    seed,
    ...angleBank(seed, niche, language),
    ...(input.extraIdeas || []).map((t) => t.trim()).filter(Boolean),
  ];

  const ideas: TopicIdea[] = [];
  for (const title of raw) {
    const scores = heuristicScores(title, niche, seed);
    ideas.push({
      id: hashId(title),
      title,
      niche,
      audience,
      interests,
      language,
      relevanceScore: scores.relevanceScore,
      potentialScore: scores.potentialScore,
      rankScore: Math.round(scores.relevanceScore * 0.55 + scores.potentialScore * 0.45),
      isDuplicate: false,
      rationale: scores.rationale,
      source: title === seed ? "seed" : "angle_bank",
    });
  }

  // Deduplicate against self + history
  const history = input.historyTitles || [];
  for (let i = 0; i < ideas.length; i++) {
    for (let j = 0; j < i; j++) {
      if (topicSimilarity(ideas[i].title, ideas[j].title) >= 0.72) {
        ideas[i].isDuplicate = true;
        ideas[i].duplicateOf = ideas[j].id;
        ideas[i].rankScore = Math.max(0, ideas[i].rankScore - 25);
      }
    }
    for (const h of history) {
      if (topicSimilarity(ideas[i].title, h) >= 0.8) {
        ideas[i].isDuplicate = true;
        ideas[i].duplicateOf = hashId(h);
        ideas[i].rankScore = Math.max(0, ideas[i].rankScore - 30);
      }
    }
  }

  return ideas.sort((a, b) => b.rankScore - a.rankScore);
}

export function selectBestTopic(ideas: TopicIdea[]): TopicIdea {
  const nonDup = ideas.filter((t) => !t.isDuplicate);
  const pool = nonDup.length ? nonDup : ideas;
  // Prefer the seed when it is already specific enough — avoid decorative / drifted angles.
  const seed = pool.find((t) => t.source === "seed");
  if (!seed) return pool[0]!;
  if (
    seed.title.length >= 28 ||
    /\d+|mẹo|tip|how|why|giải thích|như thế nào/i.test(seed.title)
  ) {
    return seed;
  }
  const top = pool[0]!;
  // Short seeds: only allow a higher-ranked angle when it still overlaps the seed.
  if (top !== seed && topicSimilarity(top.title, seed.title) < 0.35) {
    return seed;
  }
  return top;
}
