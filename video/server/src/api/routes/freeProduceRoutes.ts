/**
 * Legacy sub-router 4 — Free-produce pipeline, Brands, Visual, Audio,
 * Content. Restored on surviving engines (brand registry/settings,
 * ContentIntelligenceEngine, scene visual planner, voice planner) after
 * the prune removed the handlers.
 */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import type { LegacyApiSubRouterModule } from "./types.js";
import { bodyRecord, send } from "./shared.js";
import { finiteOr } from "../../utils/finiteNumber.js";
import {
  getBrandPack,
  listBrandSummaries,
  readBrandPreference,
  resolveBrandTopic,
  writeBrandPreference,
} from "../../content/brands/index.js";
import { ContentIntelligenceEngine } from "../../content/contentEngine.js";
import { SCORE_DISCLAIMER } from "../../content/contentScore.js";
import { CONTENT_SCORE_PASS } from "../../content/types.js";
import { planAllScenes } from "../../visual/sceneVisualPlanner.js";
import { VISUAL_SCORE_PASS } from "../../visual/types.js";
import { planVoice } from "../../audio/voicePlanner.js";
import { AUDIO_SCORE_PASS } from "../../audio/types.js";
import { isEpidemicConfigured } from "../../audio/epidemicMcp.js";
import { getPexelsApiKey, getPixabayApiKey } from "../../providers/providerKeyFiles.js";
import { isCostTierAllowed, resolveCostMode } from "../../providers/costPolicy.js";

function contentHistory(): Array<Record<string, unknown>> {
  const root = path.resolve(process.cwd(), "outputs", "free");
  let dirs: string[] = [];
  try {
    dirs = fs
      .readdirSync(root, { withFileTypes: true })
      .filter((d) => d.isDirectory())
      .map((d) => d.name);
  } catch {
    return [];
  }
  const rows: Array<{ mtimeMs: number; row: Record<string, unknown> }> = [];
  for (const dir of dirs) {
    const reportPath = path.join(root, dir, "content_report.json");
    try {
      const stat = fs.statSync(reportPath);
      const raw = JSON.parse(fs.readFileSync(reportPath, "utf8")) as {
        jobId?: unknown;
        selectedTopic?: { title?: unknown } | string;
        contentPassed?: unknown;
        scores?: { overall?: unknown };
      };
      const overall = raw.scores?.overall;
      rows.push({
        mtimeMs: stat.mtimeMs,
        row: {
          jobId: typeof raw.jobId === "string" ? raw.jobId : dir,
          topic:
            typeof raw.selectedTopic === "string"
              ? raw.selectedTopic
              : typeof raw.selectedTopic?.title === "string"
                ? raw.selectedTopic.title
                : undefined,
          contentPassed: raw.contentPassed === true,
          // Non-finite legacy scores are omitted, never surfaced as Infinity.
          overall: typeof overall === "number" && Number.isFinite(overall) ? overall : undefined,
        },
      });
    } catch {
      // Unreadable/partial report — skip, do not fabricate a history row.
    }
  }
  return rows
    .sort((a, b) => b.mtimeMs - a.mtimeMs)
    .slice(0, 20)
    .map((r) => r.row);
}

export const freeProduceSubRouter: LegacyApiSubRouterModule = {
  id: "legacy-free-produce",
  domain: "free_produce_brands_visual_audio_content",
  handler: async (ctx) => {
    const { method, path: routePath } = ctx;

    if (method === "GET" && routePath === "/api/brands") {
      return send(ctx, 200, { brands: listBrandSummaries() });
    }

    const brandMatch = routePath.match(/^\/api\/brands\/([^/]+)$/);
    if (method === "GET" && brandMatch) {
      const brand = getBrandPack(decodeURIComponent(brandMatch[1]));
      if (!brand) return send(ctx, 404, { error: "Brand not found" });
      return send(ctx, 200, { brand });
    }

    if (method === "GET" && routePath === "/api/settings/brand") {
      const preference = readBrandPreference();
      return send(ctx, 200, { preference, brand: getBrandPack(preference.brandId) });
    }

    if (method === "PUT" && routePath === "/api/settings/brand") {
      const body = bodyRecord(ctx);
      try {
        const preference = writeBrandPreference({
          brandId: typeof body.brandId === "string" ? body.brandId : undefined,
          nicheId: typeof body.nicheId === "string" ? body.nicheId : undefined,
          hookStyle: typeof body.hookStyle === "string" ? body.hookStyle : undefined,
          scriptTemplateId:
            typeof body.scriptTemplateId === "string" ? body.scriptTemplateId : undefined,
        });
        return send(ctx, 200, { preference, brand: getBrandPack(preference.brandId) });
      } catch (e) {
        return send(ctx, 400, { error: e instanceof Error ? e.message : String(e) });
      }
    }

    if (method === "GET" && routePath === "/api/visual/status") {
      return send(ctx, 200, {
        visualScorePass: VISUAL_SCORE_PASS,
        solidColorIsDefault: false,
        providers: {
          local_svg: { configured: true },
          pollinations: { configured: true },
          pexels: { configured: Boolean(getPexelsApiKey()) },
          pixabay: { configured: Boolean(getPixabayApiKey()) },
        },
        features: { kenBurns: true, rejectSolidAsPrimary: true },
      });
    }

    if (method === "POST" && routePath === "/api/visual/plan") {
      const body = bodyRecord(ctx);
      const topic = typeof body.topic === "string" ? body.topic.trim() : "";
      if (!topic) return send(ctx, 400, { error: "topic is required" });
      const language = typeof body.language === "string" ? body.language : "vi";
      const scenes = Array.isArray(body.scenes)
        ? (body.scenes as Array<Record<string, unknown>>).map((s, i) => ({
            text: typeof s.text === "string" ? s.text : topic,
            role: typeof s.role === "string" ? s.role : i === 0 ? "hook" : "main",
          }))
        : [
            { text: topic, role: "hook" },
            { text: topic, role: "main" },
            { text: topic, role: "cta" },
          ];
      const plans = planAllScenes(scenes, topic, {
        language,
        styleHint: typeof body.styleHint === "string" ? body.styleHint : undefined,
      });
      return send(ctx, 200, { topic, plans });
    }

    if (method === "GET" && routePath === "/api/audio/status") {
      const costMode = resolveCostMode();
      return send(ctx, 200, {
        audioScorePass: AUDIO_SCORE_PASS,
        features: {
          ducking: true,
          loudnorm: true,
          epidemicMusic: isEpidemicConfigured(),
        },
        providers: {
          edge_tts: { configured: true },
          sapi_tts: { configured: process.platform === "win32" },
          elevenlabs: { blockedUnderFreeOnly: !isCostTierAllowed("paid", costMode) },
          epidemic_sound: {
            configured: isEpidemicConfigured(),
            role: "BGM via Epidemic Sound MCP",
          },
        },
      });
    }

    if (method === "POST" && routePath === "/api/audio/plan") {
      const body = bodyRecord(ctx);
      const script = typeof body.script === "string" ? body.script : "";
      if (!script.trim()) return send(ctx, 400, { error: "script is required" });
      const plan = planVoice({
        topic: typeof body.topic === "string" ? body.topic : "",
        script,
        language: typeof body.language === "string" ? body.language : undefined,
        category: typeof body.category === "string" ? body.category : undefined,
        styleHint: typeof body.styleHint === "string" ? body.styleHint : undefined,
      });
      return send(ctx, 200, { plan });
    }

    if (method === "GET" && routePath === "/api/content/status") {
      return send(ctx, 200, {
        contentScorePass: CONTENT_SCORE_PASS,
        features: {
          multiScriptAbc: true,
          noFabricatedTrends: true,
          scoresNotViewPredictors: true,
        },
        disclaimer: SCORE_DISCLAIMER,
        history: contentHistory(),
      });
    }

    if (method === "POST" && routePath === "/api/content/plan") {
      const body = bodyRecord(ctx);
      const brandId = typeof body.brandId === "string" ? body.brandId : undefined;
      const nicheId = typeof body.nicheId === "string" ? body.nicheId : undefined;
      const topic =
        (typeof body.topic === "string" && body.topic.trim()) ||
        resolveBrandTopic({ brandId, nicheId }) ||
        "";
      if (!topic) return send(ctx, 400, { error: "topic is required" });
      const rawDuration = body.durationSec ?? body.durationTargetSec ?? body.durationTarget;
      const durationTargetSec = Math.min(
        120,
        Math.max(15, Math.floor(finiteOr(rawDuration, 22)))
      );
      const workDir = fs.mkdtempSync(path.join(os.tmpdir(), "content-plan-"));
      const report = await new ContentIntelligenceEngine().resolveAll({
        jobId: `plan-${Date.now()}`,
        topic,
        language: typeof body.language === "string" ? body.language : "vi",
        category: typeof body.category === "string" ? body.category : undefined,
        brandId,
        nicheId,
        hookStyle: typeof body.hookStyle === "string" ? body.hookStyle : undefined,
        scriptTemplateId:
          typeof body.scriptTemplateId === "string" ? body.scriptTemplateId : undefined,
        durationTargetSec,
        workDir,
      });
      return send(ctx, 200, {
        durationTargetSec,
        topic,
        brandId: brandId ?? null,
        note: "Preview only — no video render, no publish.",
        report,
      });
    }

    return false;
  },
};
