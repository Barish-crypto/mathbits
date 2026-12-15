import { BaseAgent } from "./base.js";
import { AgentContext, Storyboard, SceneSpec } from "./types.js";
import { extractJson, freeAgentChat } from "./freeLlmAssist.js";
import { getPromptHintsForAgents } from "../prompts/promptIntelligence.js";
import {
  PRODUCTION_PROMPT_VERSION,
  renderProductionPrompt,
} from "../prompts/productionPrompts.js";
import { gateStoryboardScenes } from "../prompts/promptQualityGates.js";
import {
  enrichVisualPromptForStock,
  normalizeSceneDurations,
  stockSearchQueryFromPrompt,
} from "./agentHelpers.js";
import { normalizeRequestedDurationSec } from "../pipeline/durationIntegrity.js";
import { findCuratedStemSpec, type CuratedContentFormat } from "../m87/curatedStemRegistry.js";
import {
  isViralContentFormat,
  resolveEffectiveContentFormat,
  resolveViralDurationTargetSec,
} from "./manager.js";

export interface StoryboardInput {
  script: string;
  durationTarget: number;
  topic?: string;
  language?: string;
  sceneCount?: number;
  /** Optional viral/content format — biases deterministic 3-beat STEM boards. */
  contentFormat?: CuratedContentFormat;
  /** Optional Prompt Intelligence visual/storyboard hints (M15.2 / M17.1). */
  promptHints?: { visualHint?: string; storyboardHint?: string };
  /** Prior QA self-improve patches for visual/duration lessons. */
  lessonPatches?: string[];
}

/** FreeLLM craft note so live boards keep the curated 3-beat viral structure. */
export function buildViralStoryboardFormatHint(
  topic: string | undefined,
  contentFormat?: CuratedContentFormat
): string {
  if (!topic) return "";
  const format = contentFormat ?? findCuratedStemSpec(topic)?.contentFormat;
  if (format === "myth_vs_fact") {
    return `\nViral STEM myth_vs_fact board: ~15 short scenes in 90s (hook, misconception, mechanism steps, example, boundary, payoff, A/B) — (1) myth bust hook, (2) mechanism + equation, (3) everyday payoff. Vertical 9:16, no text overlay.`;
  }
  if (format === "quiz_reveal") {
    return `\nViral STEM quiz_reveal board: ~15 short scenes in 90s (hook, misconception, mechanism steps, example, boundary, payoff, A/B) — (1) A-vs-B bet tension, (2) reveal + governing law, (3) general-rule payoff. Vertical 9:16, no text overlay.`;
  }
  if (format === "surprising_number") {
    return `\nViral STEM surprising_number board: ~15 short scenes in 90s (hook, misconception, mechanism steps, example, boundary, payoff, A/B) — (1) shocking magnitude hero, (2) mechanism + equation, (3) human-scale payoff. Vertical 9:16, no text overlay.`;
  }
  return "";
}

/** Deterministic 3-scene viral STEM board from curated registry (myth/quiz/number). */
export function buildCuratedViralStoryboardFallback(
  topic: string | undefined,
  language: string | undefined,
  durationTargetSec: number
): Storyboard | null {
  if (!topic) return null;
  const curated = findCuratedStemSpec(topic);
  if (!curated) return null;
  const format = curated.contentFormat ?? "explainer";
  if (format !== "myth_vs_fact" && format !== "quiz_reveal" && format !== "surprising_number") {
    return null;
  }
  const durationTarget = normalizeRequestedDurationSec(durationTargetSec);
  const roles =
    format === "quiz_reveal"
      ? (["quiz bet", "reveal + equation", "everyday payoff"] as const)
      : format === "myth_vs_fact"
        ? (["myth bust hook", "mechanism + equation", "everyday payoff"] as const)
        : (["shocking number hook", "mechanism + equation", "everyday payoff"] as const);
  const shotTypes = ["close-up", "wide", "medium"] as const;
  // 90s: mỗi cảnh gốc curated tách thành nhiều nhịp sâu (không kéo tĩnh).
  const targetScenes = Math.max(3, Math.min(18, Math.round(durationTarget / 6)));
  const depthBeats = ["hiểu lầm", "cơ chế bước 1", "cơ chế bước 2", "ví dụ cụ thể", "con số/giới hạn", "payoff"];
  const expanded = Array.from({ length: targetScenes }, (_, k) => ({
    scene: curated.scenes[Math.min(2, Math.floor((k / targetScenes) * 3))]!,
    beat: depthBeats[k % depthBeats.length]!,
    k,
  }));
  let scenes: SceneSpec[] = expanded.map(({ scene, beat, k }) => { const i = Math.min(2, Math.floor((k / targetScenes) * 3));
    const role = roles[i] ?? "visual";
    const cards = scene.cards.join(" | ");
    const heroPill =
      format === "surprising_number" && i === 0 && curated.statPills[0]
        ? `hero magnitude: ${curated.statPills[0][0]} ${curated.statPills[0][1]}`
        : "";
    const hookLead = (curated.hookNarration || curated.viralHookLines?.[0] || "").trim();
    const hookBeat =
      i === 0 && hookLead
        ? format === "quiz_reveal"
          ? `quiz prompt: ${hookLead}`
          : format === "myth_vs_fact"
            ? `myth bust hook: ${hookLead}`
            : ""
        : "";
    const raw = [
      "bright vertical TikTok still",
      "vivid daylight, high contrast, no black frame",
      `STEM ${format} beat: ${role}`,
      heroPill,
      hookBeat,
      `diagram archetype: ${curated.diagramType || "concept_map"}`,
      `scene title: ${scene.title}`,
      `cards: ${cards}`,
      "single clear subject centered, photoreal, no text overlay",
    ]
      .filter(Boolean)
      .join(", ");
    return {
      sceneNumber: k + 1,
      description: `${scene.title} — ${beat}: ${scene.purpose}`.slice(0, 160),
      shotType: shotTypes[k % 3] ?? "medium",
      durationSec: durationTarget / targetScenes,
      visualPrompt: enrichVisualPromptForStock(raw, {
        topic,
        language,
        sceneNumber: k + 1,
      }),
      audioCue: k % Math.max(1, Math.round(targetScenes / 3)) === 0 ? scene.script : `${beat}: ${scene.cards[k % 3]}`,
    };
  });
  scenes = normalizeSceneDurations(scenes, durationTarget);
  return { scenes, totalDurationSec: durationTarget };
}

export interface StoryboardOutput {
  storyboard: Storyboard;
  promptVersion?: string;
  gateFailReasons?: string[];
}

export class StoryboardAgent extends BaseAgent<StoryboardInput, StoryboardOutput> {
  name = "StoryboardAgent";
  version = "1.4.1";
  timeoutMs = 60000;
  maxRetries = 2;

  protected async executeInternal(input: StoryboardInput, ctx: AgentContext): Promise<StoryboardOutput> {
    const format = resolveEffectiveContentFormat(input.topic, input.contentFormat);
    const durationTarget = resolveViralDurationTargetSec(input.durationTarget, format);
    const viralFormatHint = buildViralStoryboardFormatHint(input.topic, format);
    const rawScenes =
      typeof input.sceneCount === "number" && Number.isFinite(input.sceneCount) && input.sceneCount > 0
        ? Math.floor(input.sceneCount)
        : Math.max(3, Math.round(durationTarget / 6));
    // 90s mặc định: ~15 cảnh ngắn; sceneCount tường minh vẫn thắng.
    const sceneCount = Math.min(Math.max(rawScenes, 2), 24);
    const perScene = Math.round((durationTarget / sceneCount) * 10) / 10;
    let visualHint = input.promptHints?.visualHint || input.promptHints?.storyboardHint;
    if (!visualHint && input.topic) {
      try {
        const h = await getPromptHintsForAgents({
          topic: input.topic,
          language: input.language,
          role: "visual",
        });
        visualHint = h.visualHint || h.storyboardHint;
      } catch {
        /* ignore */
      }
    }
    const lessonBit = (input.lessonPatches || [])
      .map((p) => String(p || "").trim())
      .filter(Boolean)
      .slice(0, 6)
      .join(" | ");
    const craft =
      viralFormatHint +
      (visualHint ? `\nVisual craft (sanitized): ${visualHint.slice(0, 280)}` : "") +
      (input.promptHints?.storyboardHint &&
      input.promptHints.storyboardHint !== visualHint
        ? `\nStoryboard craft: ${input.promptHints.storyboardHint.slice(0, 200)}`
        : "") +
      (lessonBit ? `\nPrior QA lessons (apply): ${lessonBit.slice(0, 400)}` : "");
    const sampleQuery = stockSearchQueryFromPrompt({
      visualPrompt: input.script.slice(0, 120),
      topic: input.topic,
      language: input.language,
      sceneNumber: 1,
      role: "hook",
    });
    const rendered = renderProductionPrompt(
      "storyboard",
      {
        sceneCount,
        topic: input.topic || "(from script)",
        script: input.script.slice(0, 700),
        craft,
        dur: durationTarget,
        perScene,
        sampleQuery,
      },
      { language: input.language }
    );
    const prompt = rendered.text;

    const live = await freeAgentChat(prompt, { label: "StoryboardAgent", requireJson: true });
    if (live) {
      const parsed = extractJson<{ scenes?: SceneSpec[]; totalDurationSec?: number }>(live.content);
      if (Array.isArray(parsed?.scenes) && parsed!.scenes!.length > 0) {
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
              typeof s.durationSec === "number" &&
              Number.isFinite(s.durationSec) &&
              s.durationSec > 0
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
        const gates = gateStoryboardScenes({ scenes, durationTargetSec: durationTarget });
        ctx.logger("info", "StoryboardAgent used free LLM", {
          provider: live.provider,
          promptVersion: rendered.version,
          gateFailReasons: gates.failReasons,
        });
        return {
          storyboard: {
            scenes,
            totalDurationSec: durationTarget,
          },
          promptVersion: rendered.version,
          gateFailReasons: gates.failReasons,
        };
      }
    }

    const curatedViral = buildCuratedViralStoryboardFallback(
      input.topic,
      input.language,
      durationTarget
    );
    return {
      storyboard: curatedViral ?? this.fallback({ ...input, durationTarget }, sceneCount),
      promptVersion: PRODUCTION_PROMPT_VERSION,
    };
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
      durationSec: Math.max(3, normalizeRequestedDurationSec(input.durationTarget) / Math.max(1, total)),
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
