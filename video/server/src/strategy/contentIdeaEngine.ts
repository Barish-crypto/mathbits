/**
 * ContentIdeaEngine — concrete ideas for briefs / script stage.
 * Owned functionally by ScriptwriterAgent (+ TrendHunter seeds).
 */
import { createHash } from "node:crypto";
import type {
  AudienceProfile,
  ContentIdea,
  ContentOpportunity,
  ContentStrategyPlan,
  ResearchDepth,
} from "./types.js";

function idFor(s: string): string {
  return createHash("sha1").update(s).digest("hex").slice(0, 10);
}

export class ContentIdeaEngine {
  generate(input: {
    seedTopic: string;
    language?: string;
    depth?: ResearchDepth;
    audience: AudienceProfile;
    strategy: ContentStrategyPlan;
    opportunities: ContentOpportunity[];
  }): ContentIdea[] {
    const vi = (input.language || "en").toLowerCase().startsWith("vi");
    const depth = input.depth || "STANDARD";
    const take = depth === "QUICK" ? 1 : depth === "DEEP" ? 4 : 2;
    const opps = input.opportunities.slice(0, take);

    const ideas: ContentIdea[] = opps.map((o, i) => {
      const title = o.title;
      const hook = vi
        ? `Bạn vẫn làm ${input.seedTopic} theo thói quen cũ?`
        : `Still approaching ${input.seedTopic} the old way?`;
      const outline = vi
        ? ["Hook cụ thể", "1 insight", "1 ví dụ", "CTA rõ"]
        : ["Concrete hook", "One insight", "One example", "Clear CTA"];
      return {
        id: idFor(`idea:${o.id}:${i}`),
        title,
        hook,
        outline,
        audience: input.audience.audience,
        goal: vi ? "Truyền 1 insight + 1 hành động" : "Deliver one insight + one action",
        tone:
          input.audience.niche === "education"
            ? vi
              ? "rõ ràng, đáng tin"
              : "clear, trustworthy"
            : vi
              ? "thân thiện, cụ thể"
              : "friendly, specific",
        opportunityId: o.id,
        status: o.status,
        sources: ["content_idea_engine", ...o.sources],
      };
    });

    if (!ideas.length) {
      ideas.push({
        id: idFor(`idea:fallback:${input.seedTopic}`),
        title: vi
          ? `1 mẹo thực dụng về ${input.seedTopic}`
          : `One practical tip on ${input.seedTopic}`,
        hook: vi
          ? `Bỏ qua ồn ào — đây là 1 mẹo về ${input.seedTopic}.`
          : `Skip the noise — one tip on ${input.seedTopic}.`,
        outline: vi
          ? ["Hook", "Mẹo", "Ví dụ", "CTA"]
          : ["Hook", "Tip", "Example", "CTA"],
        audience: input.audience.audience,
        goal: vi ? "Truyền 1 insight + 1 hành động" : "Deliver one insight + one action",
        tone: vi ? "thân thiện, cụ thể" : "friendly, specific",
        status: "HYPOTHESIS",
        sources: ["content_idea_engine", "fallback"],
      });
    }

    return ideas;
  }
}
