/**
 * ContentOpportunityEngine — opportunities from scored trends + competitor gaps.
 */
import { createHash } from "node:crypto";
import type {
  CompetitorSignal,
  ContentOpportunity,
  ResearchDepth,
  ScoredTrend,
} from "./types.js";

function idFor(s: string): string {
  return createHash("sha1").update(s).digest("hex").slice(0, 10);
}

export class ContentOpportunityEngine {
  build(input: {
    seedTopic: string;
    language?: string;
    depth?: ResearchDepth;
    scored: ScoredTrend[];
    competitors: CompetitorSignal[];
  }): ContentOpportunity[] {
    const vi = (input.language || "en").toLowerCase().startsWith("vi");
    const depth = input.depth || "STANDARD";
    const ranked = [...input.scored].sort((a, b) => b.overall - a.overall);
    const top = ranked.slice(0, depth === "QUICK" ? 1 : depth === "DEEP" ? 4 : 2);

    const opps: ContentOpportunity[] = top.map((s, i) => ({
      id: idFor(`opp:${s.trendId}`),
      title: s.topic,
      description: vi
        ? `Cơ hội editorial (score ${s.overall}/100) — không phải dự báo view.`
        : `Editorial opportunity (score ${s.overall}/100) — not a view forecast.`,
      priority: Math.max(1, 10 - i),
      relatedTrendIds: [s.trendId],
      status: s.status,
      sources: ["trend_scoring", "local_strategy"],
    }));

    for (const c of input.competitors) {
      if (c.status === "UNAVAILABLE") continue;
      if (depth === "QUICK") break;
      opps.push({
        id: idFor(`gap:${c.id}`),
        title: c.angle,
        description: c.gap,
        priority: c.status === "HYPOTHESIS" ? 5 : 4,
        relatedTrendIds: [],
        status: c.status,
        sources: c.sources,
      });
    }

    return opps.slice(0, depth === "DEEP" ? 6 : 4);
  }
}
