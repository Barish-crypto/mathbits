import { BaseAgent } from "./base.js";
import { AgentContext, Metadata } from "./types.js";
import { extractJson, freeAgentChat } from "./freeLlmAssist.js";

export interface GrowthOptimizerInput {
  topic: string;
  script: string;
  platform: string;
  language?: string;
  /** M17.1 Prompt Intelligence growth/metadata craft hint. */
  promptHints?: { growthHint?: string };
}

export interface GrowthOptimizerOutput {
  metadata: Metadata;
}

export class GrowthOptimizerAgent extends BaseAgent<GrowthOptimizerInput, GrowthOptimizerOutput> {
  name = "GrowthOptimizerAgent";
  version = "1.2.0";
  timeoutMs = 60000;
  maxRetries = 2;

  protected async executeInternal(
    input: GrowthOptimizerInput,
    ctx: AgentContext
  ): Promise<GrowthOptimizerOutput> {
    const vi = (input.language || "vi").toLowerCase().startsWith("vi");
    const craft = input.promptHints?.growthHint
      ? `\nCraft guidance (sanitized): ${input.promptHints.growthHint.slice(0, 360)}`
      : "";
    const prompt = vi
      ? `Metadata đăng ${input.platform} cho video về "${input.topic}".
Script: ${input.script.slice(0, 400)}${craft}
JSON thuần:
{"metadata":{"title":"≤70 ký tự, hấp dẫn","description":"1-2 câu","hashtags":["#tag1","#tag2","#tag3","#tag4","#tag5"],"thumbnailConcept":"mô tả thumbnail sáng, 1 chủ thể"}}
Hashtag mix: niche + broad. Không spam.`
      : `Write ${input.platform} metadata for a video about "${input.topic}".
Script: ${input.script.slice(0, 400)}${craft}
Pure JSON:
{"metadata":{"title":"≤70 chars, punchy","description":"1-2 sentences","hashtags":["#tag1","#tag2","#tag3","#tag4","#tag5"],"thumbnailConcept":"bright thumbnail, one subject"}}
Mix niche + broad tags. No spam.`;

    const live = await freeAgentChat(prompt, { label: "GrowthOptimizerAgent", requireJson: true });
    if (live) {
      const parsed = extractJson<{ metadata?: Metadata } | Metadata>(live.content);
      const meta =
        parsed && "metadata" in (parsed as object)
          ? (parsed as { metadata: Metadata }).metadata
          : (parsed as Metadata | null);
      if (meta?.title && meta?.description) {
        ctx.logger("info", "GrowthOptimizerAgent used free LLM", { provider: live.provider });
        return {
          metadata: {
            title: String(meta.title).slice(0, 90),
            description: String(meta.description).slice(0, 300),
            hashtags: Array.isArray(meta.hashtags)
              ? meta.hashtags.map(String).slice(0, 8)
              : this.defaultTags(input.topic, vi),
            thumbnailConcept:
              String(meta.thumbnailConcept || "").trim() ||
              (vi ? `Ảnh sáng, chủ thể rõ về ${input.topic}` : `Bright clear subject for ${input.topic}`),
          },
        };
      }
    }

    const slug = input.topic.replace(/\s+/g, "");
    return {
      metadata: {
        title: vi
          ? `${input.topic} — mẹo nhanh bạn nên thử`
          : `${input.topic} — quick tip worth saving`,
        description: vi
          ? `Clip ngắn về ${input.topic}. ${input.script.slice(0, 100)}`
          : `Short take on ${input.topic}. ${input.script.slice(0, 100)}`,
        hashtags: this.defaultTags(input.topic, vi),
        thumbnailConcept: vi
          ? `Thumbnail sáng, chữ lớn 3 từ về ${input.topic}`
          : `Bright thumbnail, 3-word punch about ${input.topic}`,
      },
    };
  }

  private defaultTags(topic: string, vi: boolean): string[] {
    const slug = topic.replace(/\s+/g, "").slice(0, 24) || "tips";
    return vi
      ? [`#${slug}`, "#meohay", "#shorts", "#tiktokvietnam", "#hocnhanh"]
      : [`#${slug}`, "#tips", "#shorts", "#fyp", "#learnontiktok"];
  }
}
