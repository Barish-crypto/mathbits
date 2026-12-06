import { BaseAgent } from "./base.js";
import { AgentContext, Storyboard, SceneSpec } from "./types.js";
import { extractJson, freeAgentChat } from "./freeLlmAssist.js";
import { getPromptHintsForAgents } from "../prompts/promptIntelligence.js";
import {
  enrichVisualPromptForStock,
  normalizeSceneDurations,
  stockSearchQueryFromPrompt,
} from "./agentHelpers.js";
import { normalizeRequestedDurationSec } from "../pipeline/durationIntegrity.js";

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
  version = "1.2.0";
  timeoutMs = 60000;
  maxRetries = 2;

  protected async executeInternal(input: StoryboardInput, ctx: AgentContext): Promise<StoryboardOutput> {
    const durationTarget = normalizeRequestedDurationSec(input.durationTarget);
    const sceneCount = Math.min(
      Math.max(input.sceneCount || Math.max(3, Math.ceil(durationTarget / 8)), 2),
      8
    );
    const perScene = Math.round((durationTarget / sceneCount) * 10) / 10;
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
    const sampleQuery = stockSearchQueryFromPrompt({
      visualPrompt: input.script.slice(0, 120),
      topic: input.topic,
      language: input.language,
      sceneNumber: 1,
      role: "hook",
    });
    const prompt = vi
      ? `Chia kịch bản thành ${sceneCount} cảnh storyboard TikTok dọc 1080x1920.
Topic: ${input.topic || "(từ script)"}
Script: ${input.script.slice(0, 700)}${craft}
Tổng thời lượng BẮT BUỘC = ${durationTarget}s (mỗi cảnh ~${perScene}s; cộng durationSec = ${durationTarget}).
JSON thuần:
{"scenes":[{"sceneNumber":1,"description":"1 câu","shotType":"close-up|medium|wide","durationSec":${perScene},"visualPrompt":"mô tả hình ảnh cụ thể + cụm tiếng Anh stock-search (vd: ${sampleQuery}), sáng, chủ thể rõ, không chữ trên ảnh, không màn hình đen","audioCue":"đoạn thoại cảnh"}],"totalDurationSec":${durationTarget}}
visualPrompt phải cụ thể (đối tượng + bối cảnh + ánh sáng) và có cụm Anh để tìm Pixabay.`
      : `Split into ${sceneCount} vertical TikTok storyboard scenes (1080x1920).
Topic: ${input.topic || "(from script)"}
Script: ${input.script.slice(0, 700)}${craft}
REQUIRED total duration = ${durationTarget}s (≈${perScene}s each; sum of durationSec must equal ${durationTarget}).
Pure JSON:
{"scenes":[{"sceneNumber":1,"description":"one line","shotType":"close-up|medium|wide","durationSec":${perScene},"visualPrompt":"concrete bright image + English stock keywords (e.g. ${sampleQuery}), clear subject, no on-image text, no black frame","audioCue":"spoken bit"}],"totalDurationSec":${durationTarget}}
visualPrompt must be specific (subject + setting + light) and Pixabay-searchable.`;

    const live = await freeAgentChat(prompt, { label: "StoryboardAgent", requireJson: true });
    if (live) {
      const parsed = extractJson<{ scenes?: SceneSpec[]; totalDurationSec?: number }>(live.content);
      if (Array.isArray(parsed?.scenes) && parsed!.scenes!.length > 0) {
        ctx.logger("info", "StoryboardAgent used free LLM", { provider: live.provider });
        let scenes = parsed!.scenes!.slice(0, sceneCount).map((s, i) => {
          const rawPrompt = String(
            s.visualPrompt ||
              `bright vertical photo, clear subject for: ${(s.description || input.script).slice(0, 80)}`
          );
          return {
            sceneNumber: s.sceneNumber || i + 1,
            description: String(s.description || `Scene ${i + 1}`),
            shotType: String(s.shotType || "medium"),
            durationSec:
              typeof s.durationSec === "number" && s.durationSec > 0
                ? s.durationSec
                : durationTarget / sceneCount,
            visualPrompt: enrichVisualPromptForStock(rawPrompt, {
              topic: input.topic,
              language: input.language,
              sceneNumber: i + 1,
            }),
            audioCue: String(s.audioCue || s.description || ""),
          };
        });
        while (scenes.length < sceneCount) {
          scenes.push(this.templateScene(scenes.length + 1, { ...input, durationTarget }, sceneCount));
        }
        scenes = normalizeSceneDurations(scenes, durationTarget);
        return {
          storyboard: {
            scenes,
            totalDurationSec: durationTarget,
          },
        };
      }
    }

    return { storyboard: this.fallback({ ...input, durationTarget }, sceneCount) };
  }

  private templateScene(n: number, input: StoryboardInput, total: number): SceneSpec {
    const role = n <= 1 ? "hook" : n >= total ? "cta" : "visual";
    const bit = input.script.slice(0, 120);
    const raw = [
      "bright vertical TikTok still",
      "vivid daylight, high contrast, no black frame",
      `role ${role}`,
      `about: ${(input.topic || bit).slice(0, 100)}`,
      "single clear subject centered, photoreal, no text overlay",
    ].join(", ");
    return {
      sceneNumber: n,
      description: `${role} beat`,
      shotType: role === "hook" ? "close-up" : role === "cta" ? "medium" : "wide",
      durationSec: Math.max(3, input.durationTarget / total),
      visualPrompt: enrichVisualPromptForStock(raw, {
        topic: input.topic,
        language: input.language,
        sceneNumber: n,
      }),
      audioCue: bit,
    };
  }

  private fallback(input: StoryboardInput, sceneCount: number): StoryboardOutput["storyboard"] {
    const durationTarget = normalizeRequestedDurationSec(input.durationTarget);
    const sentences = input.script
      .replace(/\s+/g, " ")
      .split(/(?<=[.!?…])\s+/)
      .map((s) => s.trim())
      .filter(Boolean);
    let scenes: SceneSpec[] = [];
    for (let i = 0; i < sceneCount; i++) {
      const text = sentences[i] || sentences[sentences.length - 1] || input.script;
      const base = this.templateScene(i + 1, { ...input, script: text, durationTarget }, sceneCount);
      scenes.push({ ...base, description: text.slice(0, 120), audioCue: text });
    }
    scenes = normalizeSceneDurations(scenes, durationTarget);
    return { scenes, totalDurationSec: durationTarget };
  }
}
