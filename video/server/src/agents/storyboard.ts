import { BaseAgent } from "./base.js";
import { AgentContext, Storyboard, SceneSpec } from "./types.js";
import { extractJson, freeAgentChat } from "./freeLlmAssist.js";
import { getPromptHintsForAgents } from "../prompts/promptIntelligence.js";

export interface StoryboardInput {
  script: string;
  durationTarget: number;
  topic?: string;
  language?: string;
  sceneCount?: number;
  /** Optional Prompt Intelligence visual hint (M15.2). */
  promptHints?: { visualHint?: string };
}

export interface StoryboardOutput {
  storyboard: Storyboard;
}

export class StoryboardAgent extends BaseAgent<StoryboardInput, StoryboardOutput> {
  name = "StoryboardAgent";
  version = "1.1.0";
  timeoutMs = 60000;
  maxRetries = 2;

  protected async executeInternal(input: StoryboardInput, ctx: AgentContext): Promise<StoryboardOutput> {
    const sceneCount = Math.min(
      Math.max(input.sceneCount || Math.max(3, Math.ceil(input.durationTarget / 8)), 2),
      6
    );
    const vi = (input.language || "vi").toLowerCase().startsWith("vi");
    let visualHint = input.promptHints?.visualHint;
    if (!visualHint && input.topic) {
      try {
        const h = await getPromptHintsForAgents({
          topic: input.topic,
          language: input.language,
          role: "visual",
        });
        visualHint = h.visualHint;
      } catch {
        /* ignore */
      }
    }
    const craft = visualHint ? `\nVisual craft (sanitized): ${visualHint.slice(0, 280)}` : "";
    const prompt = vi
      ? `Chia kịch bản thành ${sceneCount} cảnh storyboard TikTok dọc 1080x1920.
Topic: ${input.topic || "(từ script)"}
Script: ${input.script.slice(0, 700)}${craft}
JSON thuần:
{"scenes":[{"sceneNumber":1,"description":"1 câu","shotType":"close-up|medium|wide","durationSec":5,"visualPrompt":"mô tả hình ảnh cụ thể, sáng, có chủ thể rõ, không chữ trên ảnh, không màn hình đen","audioCue":"đoạn thoại cảnh"}],"totalDurationSec":${input.durationTarget}}
visualPrompt phải cụ thể (đối tượng + bối cảnh + ánh sáng).`
      : `Split into ${sceneCount} vertical TikTok storyboard scenes (1080x1920).
Topic: ${input.topic || "(from script)"}
Script: ${input.script.slice(0, 700)}${craft}
Pure JSON:
{"scenes":[{"sceneNumber":1,"description":"one line","shotType":"close-up|medium|wide","durationSec":5,"visualPrompt":"concrete bright image, clear subject, no on-image text, no black frame","audioCue":"spoken bit"}],"totalDurationSec":${input.durationTarget}}
visualPrompt must be specific (subject + setting + light).`;

    const live = await freeAgentChat(prompt, { label: "StoryboardAgent" });
    if (live) {
      const parsed = extractJson<{ scenes?: SceneSpec[]; totalDurationSec?: number }>(live.content);
      if (Array.isArray(parsed?.scenes) && parsed!.scenes!.length > 0) {
        ctx.logger("info", "StoryboardAgent used free LLM", { provider: live.provider });
        const scenes = parsed!.scenes!.slice(0, sceneCount).map((s, i) => ({
          sceneNumber: s.sceneNumber || i + 1,
          description: String(s.description || `Scene ${i + 1}`),
          shotType: String(s.shotType || "medium"),
          durationSec: typeof s.durationSec === "number" ? s.durationSec : input.durationTarget / sceneCount,
          visualPrompt: String(
            s.visualPrompt ||
              `bright vertical photo, clear subject for: ${(s.description || input.script).slice(0, 80)}`
          ),
          audioCue: String(s.audioCue || s.description || ""),
        }));
        while (scenes.length < sceneCount) {
          scenes.push(this.templateScene(scenes.length + 1, input, sceneCount));
        }
        return {
          storyboard: {
            scenes,
            totalDurationSec: parsed!.totalDurationSec || input.durationTarget,
          },
        };
      }
    }

    return { storyboard: this.fallback(input, sceneCount) };
  }

  private templateScene(n: number, input: StoryboardInput, total: number): SceneSpec {
    const role = n <= 1 ? "hook" : n >= total ? "cta" : "visual";
    const bit = input.script.slice(0, 120);
    return {
      sceneNumber: n,
      description: `${role} beat`,
      shotType: role === "hook" ? "close-up" : role === "cta" ? "medium" : "wide",
      durationSec: Math.max(3, input.durationTarget / total),
      visualPrompt: [
        "bright vertical TikTok still",
        "vivid daylight, high contrast, no black frame",
        `role ${role}`,
        `about: ${(input.topic || bit).slice(0, 100)}`,
        "single clear subject centered, photoreal, no text overlay",
      ].join(", "),
      audioCue: bit,
    };
  }

  private fallback(input: StoryboardInput, sceneCount: number): StoryboardOutput["storyboard"] {
    const sentences = input.script
      .replace(/\s+/g, " ")
      .split(/(?<=[.!?…])\s+/)
      .map((s) => s.trim())
      .filter(Boolean);
    const scenes: SceneSpec[] = [];
    for (let i = 0; i < sceneCount; i++) {
      const text = sentences[i] || sentences[sentences.length - 1] || input.script;
      const base = this.templateScene(i + 1, { ...input, script: text }, sceneCount);
      scenes.push({ ...base, description: text.slice(0, 120), audioCue: text });
    }
    return { scenes, totalDurationSec: input.durationTarget };
  }
}
