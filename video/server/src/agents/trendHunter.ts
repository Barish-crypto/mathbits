import { BaseAgent } from "./base.js";
import { AgentContext, TrendItem } from "./types.js";
import { extractJson, freeAgentChat } from "./freeLlmAssist.js";
import { findCuratedStemSpec, type CuratedContentFormat } from "../m87/curatedStemRegistry.js";
import { isViralContentFormat } from "./manager.js";

export interface TrendHunterInput {
  topic: string;
  language: string;
  /** Prefer myth/quiz/number TikTok angles (or auto when curated viral topic). */
  preferViralFormats?: boolean;
  contentFormat?: CuratedContentFormat;
  /** CONTENT_VISUAL_FORCE sticky craft from Singularity rails. */
  craftHint?: string;
}

export interface TrendHunterOutput {
  trends: TrendItem[];
}

/** Deterministic viral STEM angles from curated registry (top of TrendHunter ranking). */
export function buildViralTrendAngles(
  topic: string,
  language: string,
  contentFormat?: CuratedContentFormat
): TrendItem[] {
  const curated = findCuratedStemSpec(topic);
  const format: CuratedContentFormat =
    contentFormat ?? curated?.contentFormat ?? "myth_vs_fact";
  if (!isViralContentFormat(format) && !curated) return [];
  const effective: CuratedContentFormat = isViralContentFormat(format)
    ? format!
    : (curated?.contentFormat as CuratedContentFormat) || "myth_vs_fact";
  if (!isViralContentFormat(effective)) return [];
  const vi = (language || "").toLowerCase().startsWith("vi");
  const seed = topic.trim();
  const hook = curated?.hookNarration?.trim();
  const domain = classifyTopicDomain(seed);
  if (effective === "quiz_reveal") {
    return [
      {
        topic: hook || (vi ? `Quiz 2 giây: ${seed}` : `2s quiz: ${seed}`),
        source: "viral_curated_bank",
        confidence: 0.94,
        metadata: { language, domain, hookStyle: "quiz", contentFormat: effective },
      },
      {
        topic: vi ? `Đáp án bất ngờ sau ${seed} — bạn đoán sai?` : `Surprising reveal on ${seed} — wrong guess?`,
        source: "viral_angle_bank",
        confidence: 0.88,
        metadata: { language, domain, hookStyle: "quiz", contentFormat: effective },
      },
      {
        topic: vi ? `Cơ chế + công thức sau quiz ${seed}` : `Mechanism + formula after the ${seed} quiz`,
        source: "viral_angle_bank",
        confidence: 0.82,
        metadata: { language, domain, hookStyle: "visual_intuition", contentFormat: effective },
      },
    ];
  }
  if (effective === "surprising_number") {
    return [
      {
        topic: hook || (vi ? `Con số sốc về ${seed}` : `Shocking number about ${seed}`),
        source: "viral_curated_bank",
        confidence: 0.93,
        metadata: { language, domain, hookStyle: "number", contentFormat: effective },
      },
      {
        topic: vi
          ? `Công thức tạo ra con số sốc: ${seed}`
          : `The equation behind the shock number: ${seed}`,
        source: "viral_angle_bank",
        confidence: 0.86,
        metadata: { language, domain, hookStyle: "number", contentFormat: effective },
      },
      {
        topic: vi ? `${seed} → hệ quả đời thường trong 18s` : `${seed} → everyday payoff in 18s`,
        source: "viral_angle_bank",
        confidence: 0.8,
        metadata: { language, domain, hookStyle: "visual_intuition", contentFormat: effective },
      },
    ];
  }
  // myth_vs_fact default
  return [
    {
      topic: hook || (vi ? `Lầm tưởng về ${seed}? SAI!` : `Myth about ${seed}? FALSE!`),
      source: curated ? "viral_curated_bank" : "viral_angle_bank",
      confidence: 0.95,
      metadata: { language, domain, hookStyle: "myth", contentFormat: "myth_vs_fact" },
    },
    {
      topic: vi ? `Sự thật định lượng đằng sau ${seed}` : `The quantitative truth behind ${seed}`,
      source: "viral_angle_bank",
      confidence: 0.89,
      metadata: { language, domain, hookStyle: "myth", contentFormat: "myth_vs_fact" },
    },
    {
      topic: vi ? `${seed}: công thức + ví dụ đời thường` : `${seed}: formula + everyday example`,
      source: "viral_angle_bank",
      confidence: 0.84,
      metadata: { language, domain, hookStyle: "visual_intuition", contentFormat: "myth_vs_fact" },
    },
  ];
}

type TopicDomain = "algorithm_cs" | "mathematics" | "physics_astro" | "biology" | "chemistry" | "general";

export function classifyTopicDomain(topic: string): TopicDomain {
  const t = topic.toLowerCase();
  if (/\b(sort|search|graph|tree|heap|hash|dp|dynamic programming|algorithm|thuật toán|binary|dijkstra|bfs|dfs|pathfinding|astar|trie|backtracking|greedy|neural|transformer|attention|ai|machine learning|rl|recursion|complexity)\b|(?:\ba\*)(?:\s|$)/i.test(t)) {
    return "algorithm_cs";
  }
  if (/\b(math|toán|calculus|integral|derivative|matrix|vector|fourier|fibonacci|prime|geometry|pythagor|probability|bayes|eigen|fractal|equation|đạo hàm|tích phân|ma trận)\b/.test(t)) {
    return "mathematics";
  }
  if (/\b(physics|vật lý|quantum|relativity|gravity|orbit|black hole|pendulum|wave|optics|thermodynamic|entropy|electromagnet|photon|astronomy|planet|solar|hố đen|lượng tử|quỹ đạo|lightning|sét|equator|xích đạo|ice\s*float|băng\s*nổi|speed\s*of\s*sound|tốc độ âm|heat\s*loss|mất\s*nhiệt|convection|đối\s*lưu|thermal\s*conductivity|dẫn\s*nhiệt|kim\s*loại|metal|wood|gỗ)\b/.test(t)) {
    return "physics_astro";
  }
  if (/\b(biology|sinh học|dna|rna|cell|neuron|evolution|mitosis|enzyme|protein|genetics|immune|ecosystem|tế bào|di truyền|chameleon|tắc\s*kè|nerve|myelin|axon|blood|vein|máu|tĩnh\s*mạch|blink|chớp\s*mắt|bat|bats|dơi|echolocation|siêu\s*âm|sneeze|hắt\s*xì|aerosol|brainstem)\b/.test(t)) {
    return "biology";
  }
  if (/\b(chemistry|hóa học|atom|molecule|bond|reaction|acid|periodic|orbital|catalyst|ph|ion|nguyên tử|phân tử|phản ứng|salt|muối|boiling.?point|điểm\s*sôi|molality|colligative)\b/.test(t)) {
    return "chemistry";
  }
  return "general";
}

function normalizeAndRankTrends(items: TrendItem[], fallbackTopic: string, language: string): TrendItem[] {
  const seen = new Set<string>();
  const out: TrendItem[] = [];
  for (const item of items) {
    const cleanTopic = String(item.topic || "").replace(/\s+/g, " ").trim();
    if (!cleanTopic) continue;
    const key = cleanTopic.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    const conf =
      typeof item.confidence === "number" && Number.isFinite(item.confidence)
        ? Math.max(0.05, Math.min(1, Number(item.confidence.toFixed(3))))
        : 0.7;
    out.push({
      topic: cleanTopic,
      source: item.source || "local_angle_bank",
      confidence: conf,
      metadata: { language, ...(item.metadata || {}) },
    });
  }
  if (out.length === 0) {
    out.push({
      topic: fallbackTopic,
      source: "seed_topic",
      confidence: 0.7,
      metadata: { language, hookStyle: "curiosity" },
    });
  }
  return out.sort((a, b) => b.confidence - a.confidence).slice(0, 5);
}

export class TrendHunterAgent extends BaseAgent<TrendHunterInput, TrendHunterOutput> {
  name = "TrendHunterAgent";
  version = "1.4.1";
  timeoutMs = 60000;
  maxRetries = 3;

  protected async executeInternal(input: TrendHunterInput, ctx: AgentContext): Promise<TrendHunterOutput> {
    const vi = (input.language || "").toLowerCase().startsWith("vi");
    const domain = classifyTopicDomain(input.topic);
    const curated = findCuratedStemSpec(input.topic);
    const contentFormat = input.contentFormat ?? curated?.contentFormat;
    const preferViral =
      input.preferViralFormats === true ||
      isViralContentFormat(contentFormat) ||
      process.env.M811_PREFER_VIRAL === "1";
    const viralSeed = preferViral
      ? buildViralTrendAngles(input.topic, input.language, contentFormat)
      : [];

    const viralPromptNote = preferViral
      ? vi
        ? ` Ưu tiên góc myth_vs_fact / quiz_reveal / surprising_number (hook ≤2s, 3 beat).`
        : ` Prefer myth_vs_fact / quiz_reveal / surprising_number angles (≤2s hook, 3-beat).`
      : "";
    const craftBit = input.craftHint?.trim()
      ? ` Rail: ${input.craftHint.trim().slice(0, 220)}`
      : "";
    const prompt = vi
      ? `Đề xuất 3 góc content TikTok faceless liên quan: "${input.topic}" (lĩnh vực: ${domain}).${viralPromptNote}${craftBit}
JSON thuần: {"trends":[{"topic":"góc ngắn","source":"freellm","confidence":0.0,"metadata":{"hookStyle":"curiosity|list|myth|quiz|number|visual_intuition","contentFormat":"myth_vs_fact|quiz_reveal|surprising_number|explainer","whyNow":"..."}}]}
confidence 0.6-0.9. topic phải cụ thể, chính xác về mặt khoa học/kỹ thuật.`
      : `Suggest 3 faceless TikTok content angles for: "${input.topic}" (domain: ${domain}).${viralPromptNote}${craftBit}
Pure JSON: {"trends":[{"topic":"short angle","source":"freellm","confidence":0.0,"metadata":{"hookStyle":"curiosity|list|myth|quiz|number|visual_intuition","contentFormat":"myth_vs_fact|quiz_reveal|surprising_number|explainer","whyNow":"..."}}]}
confidence 0.6-0.9. Make angles specific and technically accurate.`;

    const live = await freeAgentChat(prompt, { label: "TrendHunterAgent", requireJson: true });
    if (live) {
      const parsed = extractJson<{ trends?: TrendItem[] }>(live.content);
      if (Array.isArray(parsed?.trends) && parsed.trends.length > 0) {
        ctx.logger("info", "TrendHunterAgent used free LLM", {
          provider: live.provider,
          domain,
          preferViral,
        });
        return {
          trends: normalizeAndRankTrends(
            [
              ...viralSeed,
              ...parsed.trends.map((t) => ({
                topic: String(t.topic || input.topic).trim(),
                source: t.source || "freellmapi",
                confidence: t.confidence,
                metadata: {
                  domain,
                  contentFormat,
                  ...(t.metadata || {}),
                },
              })),
            ],
            input.topic.trim(),
            input.language
          ),
        };
      }
    }

    const seed = input.topic.trim();
    const alreadySpecific = seed.length >= 48 || /\d+|mẹo|tip|how|why|giải thích|vs /i.test(seed);
    const domainAngles = this.buildDomainAngles(seed, domain, vi, alreadySpecific);
    return {
      trends: normalizeAndRankTrends([...viralSeed, ...domainAngles], seed, input.language),
    };
  }

  private buildDomainAngles(
    seed: string,
    domain: TopicDomain,
    vi: boolean,
    alreadySpecific: boolean
  ): TrendItem[] {
    if (domain === "algorithm_cs") {
      return [
        {
          topic: vi ? `Trực quan hóa từng bước ${seed} trong 30 giây` : `Visualizing ${seed} step-by-step in 30 seconds`,
          source: "domain_angle_bank",
          confidence: 0.84,
          metadata: { domain, hookStyle: "visual_intuition" },
        },
        {
          topic: vi ? `Tại sao ${seed} nhanh hơn cách làm thông thường?` : `Why ${seed} beats the naive approach`,
          source: "domain_angle_bank",
          confidence: 0.78,
          metadata: { domain, hookStyle: "curiosity" },
        },
        {
          topic: vi ? `Hiểu nhầm phổ biến về độ phức tạp của ${seed}` : `Common misconception about ${seed} complexity`,
          source: "domain_angle_bank",
          confidence: 0.73,
          metadata: { domain, hookStyle: "myth" },
        },
      ];
    }

    if (domain === "mathematics" || domain === "physics_astro" || domain === "biology" || domain === "chemistry") {
      return [
        {
          topic: vi ? `Bản chất trực quan của ${seed} trong 30 giây` : `The visual intuition behind ${seed} in 30s`,
          source: "domain_angle_bank",
          confidence: 0.83,
          metadata: { domain, hookStyle: "visual_intuition" },
        },
        {
          topic: vi ? `Điều bất ngờ ẩn sau cơ chế ${seed}` : `The surprising mechanism behind ${seed}`,
          source: "domain_angle_bank",
          confidence: 0.77,
          metadata: { domain, hookStyle: "curiosity" },
        },
        {
          topic: vi ? `Hiểu nhầm thường gặp về ${seed}` : `Common misconception about ${seed}`,
          source: "domain_angle_bank",
          confidence: 0.72,
          metadata: { domain, hookStyle: "myth" },
        },
      ];
    }

    return [
      {
        topic: alreadySpecific ? seed : vi ? `3 điểm cốt lõi về ${seed}` : `3 key insights on ${seed}`,
        source: alreadySpecific ? "seed_topic" : "local_angle_bank",
        confidence: 0.76,
        metadata: { domain, hookStyle: "list" },
      },
      {
        topic: vi ? `Hiểu nhầm phổ biến về ${seed}` : `Common misconceptions about ${seed}`,
        source: "local_angle_bank",
        confidence: 0.71,
        metadata: { domain, hookStyle: "myth" },
      },
      {
        topic: seed,
        source: "seed_topic",
        confidence: 0.68,
        metadata: { domain, hookStyle: "curiosity" },
      },
    ];
  }
}
