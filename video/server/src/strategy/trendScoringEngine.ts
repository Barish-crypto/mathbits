/**
 * TrendScoringEngine — editorial fit scoring only.
 * predictedViews / predictedEngagement always null.
 */
import { topicSimilarity } from "../content/topicIntelligence.js";
import type { ContentMemoryHit, DiscoveredTrend, ScoredTrend } from "./types.js";

function specificityScore(angle: string): number {
  const t = angle.trim();
  let s = 50;
  if (t.length >= 28) s += 15;
  if (t.length >= 48) s += 10;
  if (/\d+|list|mẹo|tip|how|why|vs /i.test(t)) s += 15;
  if (t.length < 12) s -= 20;
  return Math.max(0, Math.min(100, s));
}

export class TrendScoringEngine {
  score(input: {
    trends: DiscoveredTrend[];
    seedTopic: string;
    memoryHits?: ContentMemoryHit[];
  }): ScoredTrend[] {
    const seed = input.seedTopic || "";
    const memory = input.memoryHits || [];

    return input.trends.map((t) => {
      const specificity = specificityScore(t.angle);
      const relevance = Math.round(topicSimilarity(t.angle, seed) * 100) || 40;
      const editorialFit = Math.round(specificity * 0.55 + relevance * 0.45);

      let maxSim = 0;
      for (const m of memory) {
        maxSim = Math.max(maxSim, topicSimilarity(t.angle, m.topic));
      }
      const noveltyVsMemory = Math.round((1 - maxSim) * 100);
      const overall = Math.round(editorialFit * 0.7 + noveltyVsMemory * 0.3);

      const rationale = [
        `specificity=${specificity}`,
        `relevance_to_seed=${relevance}`,
        `novelty_vs_memory=${noveltyVsMemory}`,
        `provenance=${t.status}`,
        "predictedViews=null (never fabricated)",
      ];

      return {
        trendId: t.id,
        topic: t.angle,
        editorialFit,
        specificity,
        noveltyVsMemory,
        overall,
        status: t.status === "VERIFIED" ? "PARTIALLY_VERIFIED" : t.status,
        rationale,
        predictedViews: null,
        predictedEngagement: null,
      };
    });
  }
}
