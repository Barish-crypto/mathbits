import { BaseAgent } from "./base.js";
import { AgentContext, TrendItem } from "./types.js";
import { extractJson, freeAgentChat } from "./freeLlmAssist.js";
import { findCuratedStemSpec, type CuratedContentFormat } from "../m87/curatedStemRegistry.js";
import { isViralContentFormat } from "./manager.js";
import {
  classifyEconomicsDomain,
  rankTrendCandidates,
  scoreTrendCandidate,
  type RankedTrendCandidate,
  type TrendCandidateInput,
} from "../m811/trendResearchGate.js";

export interface TrendHunterInput {
  topic: string;
  language: string;
  /** Issue #4: candidate pool TRƯỚC selection; có pool thì xếp hạng pool, không chờ topic đã chọn. */
  candidatePool?: TrendCandidateInput[];
  producedTopics?: Array<{ topic: string; normalizedTopic?: string; domain?: string }>;
  /** Prefer myth/quiz/number TikTok angles (or auto when curated viral topic). */
  preferViralFormats?: boolean;
  contentFormat?: CuratedContentFormat;
  /** CONTENT_VISUAL_FORCE sticky craft from Singularity rails. */
  craftHint?: string;
}

export interface TrendHunterOutput {
  trends: TrendItem[];
  /** Ranked candidates trước selection (issue #4), kèm scoreBreakdown + source. */
  rankedCandidates: RankedTrendCandidate[];
}

/** Gán điểm xếp hạng tính từ đặc trưng candidate; confidence cũ = score, không hằng số. */
function withComputedScore(items: Array<Omit<TrendItem, "confidence"> & { confidence?: number }>): TrendItem[] {
  return items.map((item) => {
    const breakdown = scoreTrendCandidate({
      topic: item.topic,
      hook: item.topic,
      source: item.source,
      domain: typeof item.metadata?.domain === "string" ? item.metadata.domain : undefined,
      evidenceUrl: typeof item.metadata?.evidenceUrl === "string" ? item.metadata.evidenceUrl : undefined,
    });
    return { ...item, confidence: breakdown.total, metadata: { ...item.metadata, scoreBreakdown: breakdown } };
  });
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
    return withComputedScore([
      {
        topic: hook || (vi ? `Quiz 2 giây: ${seed}` : `2s quiz: ${seed}`),
        source: "viral_curated_bank",
        metadata: { language, domain, hookStyle: "quiz", contentFormat: effective },
      },
      {
        topic: vi ? `Đáp án bất ngờ sau ${seed} — bạn đoán sai?` : `Surprising reveal on ${seed} — wrong guess?`,
        source: "viral_angle_bank",
        metadata: { language, domain, hookStyle: "quiz", contentFormat: effective },
      },
      {
        topic: vi ? `Cơ chế + công thức sau quiz ${seed}` : `Mechanism + formula after the ${seed} quiz`,
        source: "viral_angle_bank",
        metadata: { language, domain, hookStyle: "visual_intuition", contentFormat: effective },
      },
    ]);
  }
  if (effective === "surprising_number") {
    return withComputedScore([
      {
        topic: hook || (vi ? `Con số sốc về ${seed}` : `Shocking number about ${seed}`),
        source: "viral_curated_bank",
        metadata: { language, domain, hookStyle: "number", contentFormat: effective },
      },
      {
        topic: vi
          ? `Công thức tạo ra con số sốc: ${seed}`
          : `The equation behind the shock number: ${seed}`,
        source: "viral_angle_bank",
        metadata: { language, domain, hookStyle: "number", contentFormat: effective },
      },
      {
        topic: vi ? `${seed} → hệ quả đời thường trong 90s` : `${seed} → everyday payoff in 90s`,
        source: "viral_angle_bank",
        metadata: { language, domain, hookStyle: "visual_intuition", contentFormat: effective },
      },
    ]);
  }
  // myth_vs_fact default
  return withComputedScore([
    {
      topic: hook || (vi ? `Lầm tưởng về ${seed}? SAI!` : `Myth about ${seed}? FALSE!`),
      source: curated ? "viral_curated_bank" : "viral_angle_bank",
      metadata: { language, domain, hookStyle: "myth", contentFormat: "myth_vs_fact" },
    },
    {
      topic: vi ? `Sự thật định lượng đằng sau ${seed}` : `The quantitative truth behind ${seed}`,
      source: "viral_angle_bank",
      metadata: { language, domain, hookStyle: "myth", contentFormat: "myth_vs_fact" },
    },
    {
      topic: vi ? `${seed}: công thức + ví dụ đời thường` : `${seed}: formula + everyday example`,
      source: "viral_angle_bank",
      metadata: { language, domain, hookStyle: "visual_intuition", contentFormat: "myth_vs_fact" },
    },
  ]);
}

type TopicDomain = "algorithm_cs" | "mathematics" | "physics_astro" | "biology" | "chemistry" | "economics" | "general";

export function classifyTopicDomain(topic: string): TopicDomain {
  // Economics/finance trước (COFER/IMF/dự trữ ngoại hối không rơi general — issue #4).
  if (classifyEconomicsDomain(topic)) return "economics";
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
    // Bỏ confidence hằng số/LLM tự khai: điểm tính lại từ đặc trưng candidate.
    const breakdown = scoreTrendCandidate({
      topic: cleanTopic,
      hook: cleanTopic,
      source: item.source || "local_angle_bank",
      domain: typeof item.metadata?.domain === "string" ? item.metadata.domain : undefined,
      evidenceUrl: typeof item.metadata?.evidenceUrl === "string" ? item.metadata.evidenceUrl : undefined,
    });
    out.push({
      topic: cleanTopic,
      source: item.source || "local_angle_bank",
      confidence: breakdown.total,
      metadata: { language, ...(item.metadata || {}), scoreBreakdown: breakdown },
    });
  }
  if (out.length === 0) {
    out.push(...withComputedScore([{
      topic: fallbackTopic,
      source: "seed_topic",
      metadata: { language, hookStyle: "curiosity" },
    }]));
  }
  return out.sort((a, b) => b.confidence - a.confidence).slice(0, 5);
}

export class TrendHunterAgent extends BaseAgent<TrendHunterInput, TrendHunterOutput> {
  name = "TrendHunterAgent";
  version = "1.4.1";
  timeoutMs = 60000;
  maxRetries = 3;

  protected async executeInternal(input: TrendHunterInput, ctx: AgentContext): Promise<TrendHunterOutput> {
    // Issue #4: pool trước selection → rankedCandidates là nguồn sự thật cho
    // selection; không gọi LLM bịa trend, source/evidence ghi đúng thực tế.
    if (input.candidatePool && input.candidatePool.length > 0) {
      const rankedCandidates = rankTrendCandidates({
        candidatePool: input.candidatePool,
        producedTopics: input.producedTopics ?? [],
        language: input.language,
      });
      ctx.logger("info", "TrendHunterAgent ranked candidate pool pre-selection", {
        candidates: rankedCandidates.length,
        top: rankedCandidates[0]?.topic,
      });
      return {
        rankedCandidates,
        trends: rankedCandidates.slice(0, 5).map((c) => ({
          topic: c.angle,
          source: c.source,
          confidence: c.score,
          metadata: {
            language: input.language,
            domain: c.domain,
            hook: c.hook,
            evidenceUrl: c.evidenceUrl ?? null,
            scoreBreakdown: c.scoreBreakdown,
          },
        })),
      };
    }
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
JSON thuần: {"trends":[{"topic":"góc ngắn","source":"freellm","metadata":{"hookStyle":"curiosity|list|myth|quiz|number|visual_intuition","contentFormat":"myth_vs_fact|quiz_reveal|surprising_number|explainer","whyNow":"..."}}]}
topic phải cụ thể, chính xác về mặt khoa học/kỹ thuật.`
      : `Suggest 3 faceless TikTok content angles for: "${input.topic}" (domain: ${domain}).${viralPromptNote}${craftBit}
Pure JSON: {"trends":[{"topic":"short angle","source":"freellm","metadata":{"hookStyle":"curiosity|list|myth|quiz|number|visual_intuition","contentFormat":"myth_vs_fact|quiz_reveal|surprising_number|explainer","whyNow":"..."}}]}
Make angles specific and technically accurate.`;

    const live = await freeAgentChat(prompt, { label: "TrendHunterAgent", requireJson: true });
    if (live) {
      const parsed = extractJson<{ trends?: TrendItem[] }>(live.content);
      if (Array.isArray(parsed?.trends) && parsed.trends.length > 0) {
        ctx.logger("info", "TrendHunterAgent used free LLM", {
          provider: live.provider,
          domain,
          preferViral,
        });
        const trends = normalizeAndRankTrends(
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
          );
        return { trends, rankedCandidates: rankTrendCandidates({
          candidatePool: trends.map((t) => ({ topic: input.topic, angle: t.topic, hook: t.topic, source: t.source, domain })),
          producedTopics: input.producedTopics ?? [], language: input.language }) };
      }
    }

    const seed = input.topic.trim();
    const alreadySpecific = seed.length >= 48 || /\d+|mẹo|tip|how|why|giải thích|vs /i.test(seed);
    const domainAngles = this.buildDomainAngles(seed, domain, vi, alreadySpecific);
    const trends = normalizeAndRankTrends([...viralSeed, ...domainAngles], seed, input.language);
    return { trends, rankedCandidates: rankTrendCandidates({
      candidatePool: trends.map((t) => ({ topic: seed, angle: t.topic, hook: t.topic, source: t.source, domain })),
      producedTopics: input.producedTopics ?? [], language: input.language }) };
  }

  private buildDomainAngles(
    seed: string,
    domain: TopicDomain,
    vi: boolean,
    alreadySpecific: boolean
  ): TrendItem[] {
    if (domain === "algorithm_cs") {
      return withComputedScore([
        {
          topic: vi ? `Trực quan hóa từng bước ${seed} trong 30 giây` : `Visualizing ${seed} step-by-step in 30 seconds`,
          source: "domain_angle_bank",
          metadata: { domain, hookStyle: "visual_intuition" },
        },
        {
          topic: vi ? `Tại sao ${seed} nhanh hơn cách làm thông thường?` : `Why ${seed} beats the naive approach`,
          source: "domain_angle_bank",
          metadata: { domain, hookStyle: "curiosity" },
        },
        {
          topic: vi ? `Hiểu nhầm phổ biến về độ phức tạp của ${seed}` : `Common misconception about ${seed} complexity`,
          source: "domain_angle_bank",
          metadata: { domain, hookStyle: "myth" },
        },
      ]);
    }

    if (domain === "mathematics" || domain === "physics_astro" || domain === "biology" || domain === "chemistry" || domain === "economics") {
      return withComputedScore([
        {
          topic: vi ? `Bản chất trực quan của ${seed} trong 30 giây` : `The visual intuition behind ${seed} in 30s`,
          source: "domain_angle_bank",
          metadata: { domain, hookStyle: "visual_intuition" },
        },
        {
          topic: vi ? `Điều bất ngờ ẩn sau cơ chế ${seed}` : `The surprising mechanism behind ${seed}`,
          source: "domain_angle_bank",
          metadata: { domain, hookStyle: "curiosity" },
        },
        {
          topic: vi ? `Hiểu nhầm thường gặp về ${seed}` : `Common misconception about ${seed}`,
          source: "domain_angle_bank",
          metadata: { domain, hookStyle: "myth" },
        },
      ]);
    }

    return withComputedScore([
      {
        topic: alreadySpecific ? seed : vi ? `3 điểm cốt lõi về ${seed}` : `3 key insights on ${seed}`,
        source: alreadySpecific ? "seed_topic" : "local_angle_bank",
        metadata: { domain, hookStyle: "list" },
      },
      {
        topic: vi ? `Hiểu nhầm phổ biến về ${seed}` : `Common misconceptions about ${seed}`,
        source: "local_angle_bank",
        metadata: { domain, hookStyle: "myth" },
      },
      {
        topic: seed,
        source: "seed_topic",
        metadata: { domain, hookStyle: "curiosity" },
      },
    ]);
  }
}
