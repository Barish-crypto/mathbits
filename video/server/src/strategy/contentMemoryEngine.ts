/**
 * ContentMemoryEngine — recall prior strategy packages; Jaccard similarity.
 */
import { topicSimilarity } from "../content/topicIntelligence.js";
import { loadRecentPackages } from "./store.js";
import type { ContentMemorySnapshot, StrategyPackage } from "./types.js";

export class ContentMemoryEngine {
  recall(input: {
    topic: string;
    excludePackageId?: string;
    packages?: StrategyPackage[];
    limit?: number;
  }): ContentMemorySnapshot {
    const prior =
      input.packages ||
      loadRecentPackages(80).filter((p) => p.id !== input.excludePackageId);
    const similar = prior
      .map((p) => ({
        packageId: p.id,
        topic: p.seedTopic,
        similarity: topicSimilarity(input.topic, p.seedTopic),
        createdAt: p.createdAt,
      }))
      .filter((h) => h.similarity >= 0.25)
      .sort((a, b) => b.similarity - a.similarity)
      .slice(0, input.limit ?? 5);

    return {
      priorCount: prior.length,
      similar,
      status: prior.length ? "PARTIALLY_VERIFIED" : "INSUFFICIENT_EVIDENCE",
      note: prior.length
        ? "Similarity is token Jaccard vs prior strategy packages — not platform analytics."
        : "No prior strategy packages on disk yet.",
    };
  }
}
