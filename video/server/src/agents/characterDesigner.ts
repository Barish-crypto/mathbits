import { BaseAgent } from "./base.js";
import { AgentContext, CharacterProfile } from "./types.js";
import { extractJson, freeAgentChat } from "./freeLlmAssist.js";

export interface CharacterDesignerInput {
  userId: string;
  mode: string;
  topic: string;
  language?: string;
  /** When true (faceless free path), return a lightweight brand kit instead of on-camera talent. */
  facelessBrandKit?: boolean;
}

export interface CharacterDesignerOutput {
  characters: CharacterProfile[];
  brandKit?: {
    palette: string[];
    tone: string;
    onScreenStyle: string;
  };
}

export class CharacterDesignerAgent extends BaseAgent<
  CharacterDesignerInput,
  CharacterDesignerOutput
> {
  name = "CharacterDesignerAgent";
  version = "1.3.0";
  timeoutMs = 60000;
  maxRetries = 2;

  protected async executeInternal(
    input: CharacterDesignerInput,
    ctx: AgentContext
  ): Promise<CharacterDesignerOutput> {
    const vi = (input.language || "vi").toLowerCase().startsWith("vi");
    const faceless =
      input.facelessBrandKit === true ||
      (input.mode || "").toLowerCase().includes("faceless");

    if (faceless) {
      const live = await freeAgentChat(
        vi
          ? `Thiết kế brand kit faceless (không người thật) cho topic "${input.topic}".
JSON: {"name":"Brand","description":"1 câu","palette":["#hex","#hex","#hex"],"tone":"...","onScreenStyle":"typography/icon style","outfit":"n/a"}`
          : `Design a faceless brand kit (no on-camera talent) for "${input.topic}".
JSON: {"name":"Brand","description":"one line","palette":["#hex","#hex","#hex"],"tone":"...","onScreenStyle":"typography/icon style","outfit":"n/a"}`,
        { label: "CharacterDesignerAgent", requireJson: true }
      );
      if (live) {
        const parsed = extractJson<{
          name?: string;
          description?: string;
          palette?: string[];
          tone?: string;
          onScreenStyle?: string;
          outfit?: string;
        }>(live.content);
        if (parsed?.name || parsed?.description) {
          ctx.logger("info", "CharacterDesignerAgent faceless brand kit via FreeLLM", {
            provider: live.provider,
          });
          return {
            characters: [
              {
                name: String(parsed.name || "Faceless Brand").slice(0, 80),
                description: String(
                  parsed.description || `Faceless visual system for ${input.topic}`
                ).slice(0, 240),
                visualReferenceUrl: undefined,
                voiceId: "default-voice",
                outfit: parsed.outfit || "n/a-faceless",
              },
            ],
            brandKit: {
              palette:
                Array.isArray(parsed.palette) && parsed.palette.length
                  ? parsed.palette.map(String).slice(0, 5)
                  : ["#0F172A", "#38BDF8", "#F8FAFC"],
              tone: String(parsed.tone || (vi ? "rõ ràng, năng động" : "clear, energetic")),
              onScreenStyle: String(
                parsed.onScreenStyle ||
                  (vi ? "chữ lớn, icon đơn giản" : "bold type, simple icons")
              ),
            },
          };
        }
      }
      return this.facelessFallback(input, vi);
    }

    const live = await freeAgentChat(
      vi
        ? `Thiết kế 1 presenter nhất quán cho video về "${input.topic}".
JSON: {"name":"...","description":"ngoại hình + tính cách","outfit":"...","voiceId":"warm-vi"}`
        : `Design 1 consistent presenter for a video about "${input.topic}".
JSON: {"name":"...","description":"look + personality","outfit":"...","voiceId":"warm-en"}`,
      { label: "CharacterDesignerAgent", requireJson: true }
    );
    if (live) {
      const parsed = extractJson<{
        name?: string;
        description?: string;
        outfit?: string;
        voiceId?: string;
      }>(live.content);
      if (parsed?.name && parsed?.description) {
        ctx.logger("info", "CharacterDesignerAgent used free LLM", { provider: live.provider });
        return {
          characters: [
            {
              name: String(parsed.name).slice(0, 80),
              description: String(parsed.description).slice(0, 280),
              outfit: String(parsed.outfit || "casual").slice(0, 80),
              voiceId: String(parsed.voiceId || "default-voice"),
            },
          ],
        };
      }
    }

    return {
      characters: [
        {
          name: vi ? "Người dẫn mặc định" : "Default Presenter",
          description: vi
            ? `Presenter nhất quán cho chủ đề ${input.topic}`
            : `A consistent presenter for ${input.topic}`,
          voiceId: "default-voice",
          outfit: "casual",
        },
      ],
    };
  }

  private facelessFallback(
    input: CharacterDesignerInput,
    vi: boolean
  ): CharacterDesignerOutput {
    return {
      characters: [
        {
          name: vi ? "Thương hiệu Faceless" : "Faceless Brand",
          description: vi
            ? `Hệ hình ảnh không mặt người cho ${input.topic}`
            : `No on-camera talent visual system for ${input.topic}`,
          voiceId: "default-voice",
          outfit: "n/a-faceless",
        },
      ],
      brandKit: {
        palette: ["#0F172A", "#38BDF8", "#F8FAFC"],
        tone: vi ? "rõ ràng, năng động" : "clear, energetic",
        onScreenStyle: vi ? "chữ lớn, icon đơn giản" : "bold type, simple icons",
      },
    };
  }
}
