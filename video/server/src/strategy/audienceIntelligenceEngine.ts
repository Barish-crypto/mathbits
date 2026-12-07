/**
 * AudienceIntelligenceEngine — niche/audience heuristics (reuse topicIntelligence).
 * Owned functionally by ResearchAgent. No fabricated demographics/% reach.
 */
import { generateTopicIdeas } from "../content/topicIntelligence.js";
import type { AudienceProfile, EvidenceStatus, ResearchDepth } from "./types.js";

export class AudienceIntelligenceEngine {
  profile(input: {
    topic: string;
    language?: string;
    category?: string;
    depth?: ResearchDepth;
  }): AudienceProfile {
    const language = (input.language || "en").trim() || "en";
    const vi = language.toLowerCase().startsWith("vi");
    const ideas = generateTopicIdeas({
      seedTopic: input.topic,
      language,
      category: input.category,
    });
    const best = ideas[0];
    const niche = best?.niche || "general";
    const audience = best?.audience || (vi ? "Người xem short-form" : "Short-form viewers");
    const interests = best?.interests?.length
      ? best.interests
      : vi
        ? ["mẹo ngắn", "học nhanh"]
        : ["quick tips", "fast learning"];

    const pains =
      input.depth === "DEEP"
        ? vi
          ? ["thiếu thời gian", "ngại thuật ngữ", "muốn 1 ý dùng ngay"]
          : ["low time", "jargon fatigue", "want one usable idea"]
        : vi
          ? ["muốn 1 ý dùng ngay"]
          : ["want one usable idea"];

    const status: EvidenceStatus =
      best?.audience && best?.niche ? "PARTIALLY_VERIFIED" : "HYPOTHESIS";

    return {
      niche,
      audience,
      interests: interests.slice(0, input.depth === "QUICK" ? 2 : 4),
      pains,
      language,
      status,
      sources: ["topic_intelligence_heuristics"],
    };
  }
}
