import fs from "node:fs";
import path from "node:path";
import { BaseAgent } from "./base.js";
import { AgentContext, VisualAsset } from "./types.js";
import { enrichVisualPromptForStock, stockSearchQueryFromPrompt } from "./agentHelpers.js";
import { PRODUCTION_PROMPT_VERSION } from "../prompts/productionPrompts.js";
import { gateVisualPrompt } from "../prompts/promptQualityGates.js";

export interface VisualGeneratorInput {
  scenes: { sceneNumber: number; visualPrompt: string; role?: string }[];
  /** Topic for Pixabay English query enrichment. */
  topic?: string;
  language?: string;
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
  version = "1.3.0";
  timeoutMs = 120000;
  maxRetries = 2;

  protected async executeInternal(
    input: VisualGeneratorInput,
    ctx: AgentContext
  ): Promise<VisualGeneratorOutput> {
    const visualHint = (input.promptHints?.visualHint || "").trim();
    const enrichedScenes = input.scenes.map((s) => {
      const withHint = visualHint
        ? `${s.visualPrompt}\nVisual craft: ${visualHint.slice(0, 280)}`
        : s.visualPrompt;
      const prompt = enrichVisualPromptForStock(withHint, {
        topic: input.topic,
        language: input.language,
        sceneNumber: s.sceneNumber,
      });
      return { ...s, visualPrompt: prompt };
    });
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
