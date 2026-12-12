import fs from "node:fs";
import path from "node:path";
import { BaseAgent } from "./base.js";
import { AgentContext, VisualAsset } from "./types.js";
import { enrichVisualPromptForStock, stockSearchQueryFromPrompt } from "./agentHelpers.js";
import { PRODUCTION_PROMPT_VERSION } from "../prompts/productionPrompts.js";
import { gateVisualPrompt } from "../prompts/promptQualityGates.js";
import { findCuratedStemSpec, type CuratedContentFormat } from "../m87/curatedStemRegistry.js";
import { isViralContentFormat } from "./manager.js";

export interface VisualGeneratorInput {
  scenes: { sceneNumber: number; visualPrompt: string; role?: string }[];
  /** Topic for Pixabay English query enrichment. */
  topic?: string;
  language?: string;
  /** Viral STEM format — biases prompts toward 3-beat myth/quiz motion graphics. */
  contentFormat?: CuratedContentFormat;
  /** When set, download stock into this dir (live Pixabay if keyed). */
  workDir?: string;
  /**
   * Pre-resolved live assets from Visual Intelligence — prefer these over mock/fetch.
   * Pipeline should pass these so the agent records real URLs (not mock://).
   */
  liveAssets?: VisualAsset[];
  /** Force live stock fetch when Pixabay is configured (default: only if workDir set). */
  preferPixabay?: boolean;
  /** M17.1 Prompt Intelligence visual craft hint appended into prompts. */
  promptHints?: { visualHint?: string };
}

/** Craft line for viral STEM stock/motion prompts (TikTok vertical, no text overlay). */
export function buildViralVisualCraftHint(
  topic: string | undefined,
  contentFormat?: CuratedContentFormat,
  sceneNumber?: number
): string | null {
  if (!topic) return null;
  const curated = findCuratedStemSpec(topic);
  const format = contentFormat ?? curated?.contentFormat;
  if (!isViralContentFormat(format)) return null;
  const diagram = curated?.diagramType || "concept_map";
  const formula = curated?.keyFormula ? curated.keyFormula.replace(/^KEY:\s*/i, "").slice(0, 80) : "";
  // No sceneNumber ⇒ whole-board craft (used as VisualGenerator aggregate hint).
  // Previously fell through to scene-3 payoff wording for every format.
  let beat: string;
  if (sceneNumber == null || !Number.isFinite(sceneNumber)) {
    beat =
      format === "quiz_reveal"
        ? "3-beat quiz: bet → reveal+equation → payoff"
        : format === "surprising_number"
          ? "3-beat number: magnitude hero → mechanism → payoff"
          : "3-beat myth: bust → mechanism+equation → payoff";
  } else if (format === "quiz_reveal") {
    beat =
      sceneNumber === 1
        ? "quiz bet tension freeze-frame"
        : sceneNumber === 2
          ? "reveal + governing equation highlight"
          : "everyday payoff punch";
  } else if (format === "surprising_number") {
    beat =
      sceneNumber === 1
        ? "shocking number hero graphic"
        : sceneNumber === 2
          ? "mechanism diagram"
          : "real-world payoff";
  } else {
    beat =
      sceneNumber === 1
        ? "myth bust flash contrast"
        : sceneNumber === 2
          ? "mechanism + equation"
          : "everyday analogy payoff";
  }
  const heroMagnitude =
    format === "surprising_number" &&
    sceneNumber === 1 &&
    curated?.statPills?.[0]
      ? `hero magnitude: ${curated.statPills[0][0]} ${curated.statPills[0][1]}`
      : "";
  const hookLead = (curated?.hookNarration || curated?.viralHookLines?.[0] || "").trim();
  const hookBeat =
    sceneNumber === 1 && hookLead
      ? format === "quiz_reveal"
        ? `quiz prompt: ${hookLead}`
        : format === "myth_vs_fact"
          ? `myth bust hook: ${hookLead}`
          : ""
      : "";
  return [
    `STEM viral ${format}`,
    `beat: ${beat}`,
    heroMagnitude,
    hookBeat,
    `diagram:${diagram}`,
    formula ? `formula:${formula}` : "",
    "vertical 9:16, high contrast daylight, single subject, NO text overlay, NO watermark",
  ]
    .filter(Boolean)
    .join(", ");
}

/** Enrich scene prompts with curated viral visual craft (idempotent if already tagged). */
export function applyViralVisualEnrichment(
  scenes: { sceneNumber: number; visualPrompt: string; role?: string }[],
  topic: string | undefined,
  contentFormat?: CuratedContentFormat
): { sceneNumber: number; visualPrompt: string; role?: string }[] {
  if (!topic || !isViralContentFormat(contentFormat ?? findCuratedStemSpec(topic)?.contentFormat)) {
    return scenes;
  }
  return scenes.map((s) => {
    if (/STEM viral (myth_vs_fact|quiz_reveal|surprising_number)/i.test(s.visualPrompt)) {
      return s;
    }
    const craft = buildViralVisualCraftHint(topic, contentFormat, s.sceneNumber);
    if (!craft) return s;
    return { ...s, visualPrompt: `${s.visualPrompt}\n${craft}` };
  });
}

export interface VisualGeneratorOutput {
  assets: VisualAsset[];
  providerHints?: string[];
  promptVersion?: string;
  gateFailReasons?: string[];
}

function agentVisualLiveEnabled(): boolean {
  const v = (process.env.AGENT_VISUAL || "").trim().toLowerCase();
  if (v === "off" || v === "0" || v === "mock") return false;
  // Mirror AGENT_LLM=off for unit tests unless AGENT_VISUAL=live explicitly
  if ((process.env.AGENT_LLM || "").trim().toLowerCase() === "off" && v !== "live") return false;
  return true;
}

export class VisualGeneratorAgent extends BaseAgent<VisualGeneratorInput, VisualGeneratorOutput> {
  name = "VisualGeneratorAgent";
  version = "1.4.1";
  timeoutMs = 120000;
  maxRetries = 2;

  protected async executeInternal(
    input: VisualGeneratorInput,
    ctx: AgentContext
  ): Promise<VisualGeneratorOutput> {
    const format = input.contentFormat ?? findCuratedStemSpec(input.topic || "")?.contentFormat;
    const viralScenes = applyViralVisualEnrichment(input.scenes, input.topic, format);
    const viralCraft = isViralContentFormat(format)
      ? buildViralVisualCraftHint(input.topic, format) || ""
      : "";
    const visualHint = [input.promptHints?.visualHint || "", viralCraft]
      .map((s) => s.trim())
      .filter(Boolean)
      .join(" | ")
      .trim();
    const enrichedScenes = viralScenes.map((s) => {
      const withHint = visualHint
        ? `${s.visualPrompt}\nVisual craft: ${visualHint.slice(0, 360)}`
        : s.visualPrompt;
      const prompt = enrichVisualPromptForStock(withHint, {
        topic: input.topic,
        language: input.language,
        sceneNumber: s.sceneNumber,
      });
      return { ...s, visualPrompt: prompt };
    });
    if (isViralContentFormat(format)) {
      ctx.logger("info", "VisualGeneratorAgent viral visual enrich", {
        contentFormat: format,
        scenes: enrichedScenes.length,
      });
    }
    const gateFails = new Set<string>();
    for (const s of enrichedScenes) {
      for (const r of gateVisualPrompt(s.visualPrompt).failReasons) gateFails.add(r);
    }

    // Prefer pipeline-resolved assets (real file:// / stock paths)
    if (Array.isArray(input.liveAssets) && input.liveAssets.length > 0) {
      const byScene = new Map(input.liveAssets.map((a) => [a.sceneNumber, a]));
      const assets = enrichedScenes.map((s) => {
        const live = byScene.get(s.sceneNumber);
        if (live) return { ...live, prompt: live.prompt || s.visualPrompt };
        return {
          sceneNumber: s.sceneNumber,
          url: `mock://scene-${s.sceneNumber}.png`,
          prompt: s.visualPrompt,
        };
      });
      ctx.logger("info", "VisualGeneratorAgent used liveAssets", {
        count: assets.length,
        promptVersion: PRODUCTION_PROMPT_VERSION,
      });
      return {
        assets,
        providerHints: assets.map((a) => (a.url.startsWith("mock://") ? "mock" : "live_pipeline")),
        promptVersion: PRODUCTION_PROMPT_VERSION,
        gateFailReasons: [...gateFails],
      };
    }

    const wantLive =
      agentVisualLiveEnabled() &&
      (input.preferPixabay === true || Boolean(input.workDir));

    if (wantLive && input.workDir) {
      try {
        const { isPixabayConfigured, pixabaySearchAndDownload } = await import(
          "../providers/adapters/pixabayAdapter.js"
        );
        if (isPixabayConfigured()) {
          fs.mkdirSync(input.workDir, { recursive: true });
          const assets: VisualAsset[] = [];
          const hints: string[] = [];
          const exclude = new Set<string>();
          for (let i = 0; i < enrichedScenes.length; i++) {
            const s = enrichedScenes[i];
            const query = stockSearchQueryFromPrompt({
              visualPrompt: s.visualPrompt,
              topic: input.topic,
              language: input.language,
              sceneNumber: s.sceneNumber,
              role: s.role,
            });
            const outPath = path.join(input.workDir, `pixabay_scene_${s.sceneNumber}.jpg`);
            try {
              const r = await pixabaySearchAndDownload(query, outPath, {
                orientation: "vertical",
                hitIndex: i,
                excludeIds: exclude,
              });
              exclude.add(r.photoId);
              assets.push({
                sceneNumber: s.sceneNumber,
                url: `file://${r.localPath}`,
                prompt: s.visualPrompt,
              });
              hints.push("pixabay");
              ctx.logger("info", "VisualGeneratorAgent Pixabay hit", {
                scene: s.sceneNumber,
                query,
                photoId: r.photoId,
              });
            } catch (e) {
              ctx.logger("warn", "VisualGeneratorAgent Pixabay scene failed", {
                scene: s.sceneNumber,
                error: e instanceof Error ? e.message : String(e),
              });
              assets.push({
                sceneNumber: s.sceneNumber,
                url: `mock://scene-${s.sceneNumber}.png`,
                prompt: s.visualPrompt,
              });
              hints.push("mock_fallback");
            }
          }
          return {
            assets,
            providerHints: hints,
            promptVersion: PRODUCTION_PROMPT_VERSION,
            gateFailReasons: [...gateFails],
          };
        }
        ctx.logger("info", "VisualGeneratorAgent Pixabay not configured — mock assets");
      } catch (e) {
        ctx.logger("warn", "VisualGeneratorAgent live stock path failed", {
          error: e instanceof Error ? e.message : String(e),
        });
      }
    }

    const assets: VisualAsset[] = enrichedScenes.map((s) => ({
      sceneNumber: s.sceneNumber,
      url: `mock://scene-${s.sceneNumber}.png`,
      prompt: s.visualPrompt,
    }));
    return {
      assets,
      providerHints: assets.map(() => "mock"),
      promptVersion: PRODUCTION_PROMPT_VERSION,
      gateFailReasons: [...gateFails],
    };
  }
}
