/**
 * ContentStrategyEngine — thesis + pillars from opportunities/audience.
 */
import type {
  AudienceProfile,
  ContentOpportunity,
  ContentStrategyPlan,
  ResearchDepth,
} from "./types.js";

export class ContentStrategyEngine {
  plan(input: {
    seedTopic: string;
    language?: string;
    depth?: ResearchDepth;
    audience: AudienceProfile;
    opportunities: ContentOpportunity[];
  }): ContentStrategyPlan {
    const vi = (input.language || "en").toLowerCase().startsWith("vi");
    const depth = input.depth || "STANDARD";
    const top = input.opportunities.slice(0, 3).map((o) => o.title);

    const thesis = vi
      ? `Làm short-form faceless về "${input.seedTopic}" cho ${input.audience.audience}: ưu tiên 1 insight dùng được, không bịa engagement.`
      : `Produce faceless short-form on "${input.seedTopic}" for ${input.audience.audience}: one usable insight, no fabricated engagement.`;

    const pillars =
      top.length > 0
        ? top
        : vi
          ? [`Góc beginner về ${input.seedTopic}`, `Myth-bust ${input.seedTopic}`]
          : [`Beginner angle on ${input.seedTopic}`, `Myth-bust ${input.seedTopic}`];

    const cadenceNote =
      depth === "QUICK"
        ? vi
          ? "QUICK: 1 ý chính, bỏ competitor scan sâu."
          : "QUICK: one primary idea; skip deep competitor scan."
        : depth === "DEEP"
          ? vi
            ? "DEEP: nhiều pillar + memory chống trùng; vẫn $0 / không scrape."
            : "DEEP: multi-pillar + memory anti-dupe; still $0 / no scrape."
          : vi
            ? "STANDARD: 2–3 pillar từ editorial score + gap giả thuyết."
            : "STANDARD: 2–3 pillars from editorial scores + gap hypotheses.";

    const riskNotes = [
      vi
        ? "Không có dữ liệu view/trend sống — mọi 'cơ hội' là editorial."
        : "No live view/trend data — all 'opportunities' are editorial.",
      vi
        ? "Competitor signals không VERIFIED trừ khi có corpus đo được."
        : "Competitor signals are not VERIFIED without a measured corpus.",
      "engagementMetrics always null",
    ];

    return {
      thesis,
      pillars,
      cadenceNote,
      riskNotes,
      depth,
      status: "HYPOTHESIS",
    };
  }
}
