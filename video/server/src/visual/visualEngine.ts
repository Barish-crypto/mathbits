/**
 * Visual Intelligence Engine — plan scenes, fetch free assets, match/cache, score.
 * M15.1: multi-query stock search, key-file hydration, prefer photos over SVG bands.
 */
import fs from "node:fs";
import path from "node:path";
import { planAllScenes } from "./sceneVisualPlanner.js";
import { AssetCache } from "./assetCache.js";
import { matchBestAsset, type CandidateAsset } from "./assetMatcher.js";
import { buildVisualJobReport } from "./visualScore.js";
import type { SceneVisualPlan, SceneVisualResult, VisualJobReport } from "./types.js";
import { isPexelsConfigured, pexelsSearchAndDownload, pexelsDailySoftCap } from "../providers/adapters/pexelsAdapter.js";
import { isPixabayConfigured, pixabaySearchAndDownload, pixabayDailySoftCap } from "../providers/adapters/pixabayAdapter.js";
import { getPixabayApiKey, getPexelsApiKey } from "../providers/providerKeyFiles.js";
import { localSvgGenerate } from "../providers/adapters/localSvgAdapter.js";
import { ProviderManager } from "../providers/providerManager.js";
import { QuotaStore } from "../providers/quotaStore.js";
import { logger } from "../utils/logger.js";

export interface ResolveVisualsInput {
  jobId: string;
  topic: string;
  language?: string;
  styleHint?: string;
  scenes: Array<{ text: string; role: string }>;
  workDir: string;
  preferPollinations?: boolean;
  dbPath?: string;
  /** Skip network stock when true (tests). */
  skipStock?: boolean;
}

export class VisualIntelligenceEngine {
  private cache: AssetCache;
  private managers: ProviderManager;
  private quotas: QuotaStore;

  constructor(opts?: { cacheRoot?: string; dbPath?: string }) {
    this.cache = new AssetCache(opts?.cacheRoot);
    const db = opts?.dbPath || process.env.DATABASE_PATH || "./data/reel_factory.db";
    this.managers = new ProviderManager(db);
    this.quotas = new QuotaStore(db);
  }

  getCache(): AssetCache {
    return this.cache;
  }

  plan(input: ResolveVisualsInput): SceneVisualPlan[] {
    return planAllScenes(input.scenes, input.topic, {
      language: input.language,
      styleHint: input.styleHint,
    });
  }

  private async tryStock(
    plan: SceneVisualPlan,
    sceneDir: string,
    usedPhotoIds?: Set<string>
  ): Promise<CandidateAsset[]> {
    const out: CandidateAsset[] = [];
    const queries = (plan.searchQueries.length ? plan.searchQueries : [plan.visualIntent.slice(0, 40)]).slice(
      0,
      4
    );
    const used = usedPhotoIds || new Set<string>();

    const tryOne = async (
      provider: "pexels" | "pixabay",
      query: string,
      download: () => Promise<{
        localPath: string;
        attribution: CandidateAsset["attribution"];
        photoId?: string;
      }>
    ): Promise<boolean> => {
      // Scene-scoped cache key so scenes don't clone the same stock frame
      const cacheKey = this.cache.keyFor(
        provider,
        `${query}|s${plan.sceneNumber}|${[...used].slice(-3).join(",")}`,
        "jpg"
      );
      const hit = this.cache.get(cacheKey);
      if (hit) {
        const pid = hit.attribution?.photoId;
        if (pid && used.has(pid)) {
          /* fall through to fresh download */
        } else {
          if (pid) used.add(pid);
          out.push({
            localPath: hit.localPath,
            kind: "photo",
            provider,
            attribution: hit.attribution,
            fromCache: true,
            relevance: provider === "pexels" ? 0.88 : 0.82,
          });
          return true;
        }
      }
      try {
        const r = await download();
        if (r.photoId) used.add(r.photoId);
        this.cache.put(cacheKey, r.localPath, "photo", provider, r.attribution);
        this.quotas.recordSuccess(provider, "image", provider === "pexels" ? pexelsDailySoftCap() : pixabayDailySoftCap());
        out.push({
          localPath: r.localPath,
          kind: "photo",
          provider,
          attribution: r.attribution,
          fromCache: false,
          relevance: provider === "pexels" ? 0.92 : 0.88,
        });
        return true;
      } catch (e) {
        const msg = e instanceof Error ? e.message : String(e);
        this.quotas.recordFailure(provider, "image", msg, 120_000);
        logger.warn(`${provider} asset failed`, { error: msg.slice(0, 160), query: query.slice(0, 60) });
        return false;
      }
    };

    if (isPexelsConfigured()) {
      this.quotas.ensureLimit("pexels", "image", pexelsDailySoftCap());
      if (!this.quotas.isInCooldown("pexels", "image") && !this.quotas.isExhausted("pexels", "image")) {
        for (const query of queries) {
          const dest = path.join(sceneDir, `pexels_${plan.sceneNumber}_${out.length}.jpg`);
          const ok = await tryOne("pexels", query, async () => {
            const r = await pexelsSearchAndDownload(query, dest);
            return { localPath: r.localPath, attribution: r.attribution, photoId: r.photoId };
          });
          if (ok) break;
        }
      }
    }

    if (isPixabayConfigured()) {
      this.quotas.ensureLimit("pixabay", "image", pixabayDailySoftCap());
      if (!this.quotas.isInCooldown("pixabay", "image") && !this.quotas.isExhausted("pixabay", "image")) {
        for (let qi = 0; qi < queries.length; qi++) {
          const query = queries[qi];
          const dest = path.join(sceneDir, `pixabay_${plan.sceneNumber}_${out.length}.jpg`);
          const ok = await tryOne("pixabay", query, async () => {
            const r = await pixabaySearchAndDownload(query, dest, {
              hitIndex: Math.max(0, plan.sceneNumber - 1 + qi),
              excludeIds: used,
            });
            return { localPath: r.localPath, attribution: r.attribution, photoId: r.photoId };
          });
          if (ok) break;
        }
      }
    }

    return out;
  }

  private async tryAiImage(
    plan: SceneVisualPlan,
    sceneDir: string,
    preferPollinations: boolean
  ): Promise<CandidateAsset[]> {
    const out: CandidateAsset[] = [];
    const prompt = [
      plan.visualIntent,
      plan.colorMood,
      "vertical 9:16 photoreal editorial still, bright daylight, no text overlay, no watermark",
    ]
      .filter(Boolean)
      .join(", ")
      .slice(0, 380);
    const dest = path.join(sceneDir, `ai_${plan.sceneNumber}.png`);
    try {
      const r = await this.managers.generateSceneImage(prompt, dest, { preferPollinations });
      const kind =
        r.provider === "ffmpeg_local"
          ? ("solid_fallback" as const)
          : r.provider === "local_svg"
            ? ("svg" as const)
            : ("ai_image" as const);
      out.push({
        localPath: r.localPath,
        kind,
        provider: r.provider,
        fromCache: false,
        relevance: kind === "ai_image" ? 0.75 : 0.2,
      });
    } catch (e) {
      logger.warn("AI image for visual engine failed", {
        error: e instanceof Error ? e.message : String(e),
      });
    }
    return out;
  }

  private async trySvg(plan: SceneVisualPlan, sceneDir: string): Promise<CandidateAsset[]> {
    const dest = path.join(sceneDir, `svg_${plan.sceneNumber}.png`);
    try {
      const r = await localSvgGenerate(dest, {
        label: plan.overlayText || plan.role,
        intent: plan.searchQueries[0] || plan.visualIntent.slice(0, 32),
        seed: `${plan.sceneNumber}|${plan.visualIntent}|${plan.searchQueries[0] || ""}`,
      });
      const cacheKey = this.cache.keyFor(
        "local_svg",
        `${plan.sceneNumber}|${plan.searchQueries[0]}|${plan.visualIntent.slice(0, 24)}`,
        "png"
      );
      this.cache.put(cacheKey, r.localPath, "svg", "local_svg", r.attribution);
      return [
        {
          localPath: r.localPath,
          kind: "svg",
          provider: "local_svg",
          attribution: r.attribution,
          fromCache: false,
          relevance: 0.35,
        },
      ];
    } catch (e) {
      logger.warn("local SVG failed", { error: e instanceof Error ? e.message : String(e) });
      return [];
    }
  }

  async resolveScene(
    plan: SceneVisualPlan,
    workDir: string,
    opts?: { preferPollinations?: boolean; skipStock?: boolean; usedPhotoIds?: Set<string> }
  ): Promise<SceneVisualResult> {
    const sceneDir = path.join(workDir, "visual", `scene_${plan.sceneNumber}`);
    fs.mkdirSync(sceneDir, { recursive: true });

    const candidates: CandidateAsset[] = [];
    if (!opts?.skipStock) {
      candidates.push(...(await this.tryStock(plan, sceneDir, opts?.usedPhotoIds)));
    }
    // Prefer stock/AI; SVG last so matcher picks photos when present
    candidates.push(
      ...(await this.tryAiImage(plan, sceneDir, opts?.preferPollinations !== false))
    );
    candidates.push(...(await this.trySvg(plan, sceneDir)));

    const asset = matchBestAsset(candidates, plan, { allowSolidFallback: true });
    if (!asset.localPath || !fs.existsSync(asset.localPath)) {
      const emergency = path.join(sceneDir, `emergency_${plan.sceneNumber}.png`);
      const r = await localSvgGenerate(emergency, {
        label: plan.role,
        intent: plan.visualIntent.slice(0, 32),
        seed: `emergency|${plan.sceneNumber}|${Date.now()}`,
      });
      asset.localPath = r.localPath;
      asset.kind = "svg";
      asset.provider = "local_svg";
      asset.attribution = r.attribution;
      asset.rejected = false;
      asset.score = Math.max(
        typeof asset.score === "number" && Number.isFinite(asset.score) ? asset.score : 0,
        28
      );
      asset.bytes = fs.statSync(r.localPath).size;
    }

    const canonical = path.join(workDir, `scene_${plan.sceneNumber}${path.extname(asset.localPath) || ".png"}`);
    const canonicalPng = path.join(workDir, `scene_${plan.sceneNumber}.png`);
    const destPath = asset.kind === "photo" && /\.jpe?g$/i.test(asset.localPath) ? canonical : canonicalPng;
    if (path.resolve(asset.localPath) !== path.resolve(destPath)) {
      fs.copyFileSync(asset.localPath, destPath);
      asset.localPath = destPath;
    }

    return {
      plan,
      asset,
      motion: plan.motion,
      transitionIn: plan.transitionIn,
      overlayText: plan.overlayText,
      overlayStyle: plan.overlayStyle,
      safeZone: plan.safeZone,
    };
  }

  async resolveAll(input: ResolveVisualsInput): Promise<VisualJobReport> {
    // Force-hydrate stock keys from gitignored files before any is*Configured checks
    getPixabayApiKey();
    getPexelsApiKey();
    if (!input.skipStock && !isPixabayConfigured() && !isPexelsConfigured()) {
      logger.warn("No Pixabay/Pexels key hydrated — stock photos unavailable; visual gate will fail SVG primary");
    }
    const plans = this.plan(input);
    const results: SceneVisualResult[] = [];
    // VP-90: seed with recent cross-job IDs so consecutive reels don't clone stock
    const { loadRecentStockIds, rememberStockIds } = await import("./recentStockIds.js");
    const usedPhotoIds = loadRecentStockIds();
    const jobPhotoIds: string[] = [];
    for (const plan of plans) {
      const scene = await this.resolveScene(plan, input.workDir, {
        preferPollinations: input.preferPollinations,
        skipStock: input.skipStock,
        usedPhotoIds,
      });
      const pid = scene.asset.attribution?.photoId;
      if (pid) {
        usedPhotoIds.add(pid);
        jobPhotoIds.push(pid);
      }
      results.push(scene);
      logger.info("visual scene resolved", {
        jobId: input.jobId,
        scene: plan.sceneNumber,
        provider: scene.asset.provider,
        kind: scene.asset.kind,
        score: scene.asset.score,
        motion: scene.motion,
        queries: plan.searchQueries.slice(0, 2),
      });
    }
    if (jobPhotoIds.length) rememberStockIds(jobPhotoIds);
    const report = buildVisualJobReport(input.jobId, results);
    fs.mkdirSync(input.workDir, { recursive: true });
    fs.writeFileSync(
      path.join(input.workDir, "visual_report.json"),
      JSON.stringify(report, null, 2),
      "utf8"
    );
    return report;
  }
}
