import { describe, it } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import { planSceneVisual, planAllScenes, extractKeywords } from "./sceneVisualPlanner.js";
import { matchBestAsset, scoreCandidate, rejectReasons } from "./assetMatcher.js";
import { computeVisualScore, buildVisualJobReport, VISUAL_SCORE_PASS } from "./visualScore.js";
import { AssetCache } from "./assetCache.js";
import { buildSceneSvg, localSvgGenerate } from "../providers/adapters/localSvgAdapter.js";
import type { SceneVisualResult } from "./types.js";

describe("sceneVisualPlanner", () => {
  it("plans hook/visual/cta with Ken Burns and no solid preference", () => {
    const plans = planAllScenes(
      [
        { text: "Ba mẹo tăng tốc học TypeScript hôm nay.", role: "hook" },
        { text: "Dùng strict mode và tách module nhỏ.", role: "visual" },
        { text: "Theo dõi để xem phần tiếp theo.", role: "cta" },
      ],
      "TypeScript tips",
      { language: "vi" }
    );
    assert.equal(plans.length, 3);
    assert.ok(plans[0].motion);
    assert.equal(plans[0].transitionIn, "none");
    assert.equal(plans[1].transitionIn, "fade");
    assert.ok(plans.every((p) => p.rejectSolidAsPrimary));
    assert.ok(!plans[0].preferredKinds.includes("solid_fallback") || plans[0].preferredKinds.at(-1) !== "photo");
    assert.ok(plans[0].searchQueries.length >= 1);
    assert.ok(plans[0].safeZone.bottomPct > 0.1);
  });

  it("builds English stock-friendly queries per scene", () => {
    const q1 = extractKeywords(
      "Agent review local hữu ích với diff nhỏ",
      "Cursor AI agents giúp review code",
      "vi",
      { role: "hook", sceneNumber: 1 }
    );
    const q2 = extractKeywords(
      "Chạy agent trên commit giúp bắt bug sớm",
      "Cursor AI agents giúp review code",
      "vi",
      { role: "visual", sceneNumber: 2 }
    );
    assert.ok(q1.length >= 2);
    assert.ok(q1.some((q) => /[a-z]/i.test(q) && !/vertical$/.test(q) || /laptop|code|developer|ai|workspace/i.test(q)));
    assert.notDeepEqual(q1, q2);
    const qNan = extractKeywords("desk workspace", "AI tools", "en", {
      role: "visual",
      sceneNumber: Number.NaN,
    });
    assert.deepEqual(
      qNan,
      extractKeywords("desk workspace", "AI tools", "en", { role: "visual", sceneNumber: 1 })
    );
  });

  it("maps reading-books niche to English stock queries", () => {
    const q = extractKeywords(
      "3 quy tắc vàng để đọc sách mỗi ngày dù bận rộn",
      "Xây dựng thói quen đọc sách",
      "vi",
      { role: "visual", sceneNumber: 2 }
    );
    assert.ok(q.length >= 2);
    assert.ok(
      q.some((x) => /reading|book|library|habit|journal/i.test(x)),
      `expected reading stock queries, got ${JSON.stringify(q)}`
    );
    assert.ok(q.every((x) => /[a-z]/i.test(x)));
    assert.equal(
      q.some((x) => /quy tắc|vàng sách/i.test(x)),
      false,
      "must not push raw VN blobs to stock search"
    );
  });

  it("assigns title overlay on hook", () => {
    const p = planSceneVisual({
      sceneNumber: 1,
      role: "hook",
      sceneText: "Why local-first AI video wins",
      topic: "AI video tools",
      language: "en",
      index: 0,
    });
    assert.equal(p.overlayStyle, "title");
    assert.ok(p.overlayText);
  });
});

describe("assetMatcher", () => {
  it("rejects missing files and prefers photo over solid", () => {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "vis-match-"));
    const photo = path.join(tmp, "photo.jpg");
    fs.writeFileSync(photo, Buffer.alloc(50_000, 7));
    const plan = planSceneVisual({
      sceneNumber: 1,
      role: "visual",
      sceneText: "product demo desk",
      topic: "devtools",
      index: 1,
    });
    assert.equal(rejectReasons({ localPath: photo, kind: "photo", provider: "pexels" }, plan), null);
    const best = matchBestAsset(
      [
        { localPath: photo, kind: "photo", provider: "pexels", relevance: 0.9 },
        {
          localPath: path.join(tmp, "missing.png"),
          kind: "solid_fallback",
          provider: "ffmpeg_local",
        },
      ],
      plan
    );
    assert.equal(best.provider, "pexels");
    assert.ok(best.score > 50);
    assert.ok(
      scoreCandidate({ localPath: photo, kind: "photo", provider: "pexels", relevance: 0.9 }, plan) >
        scoreCandidate(
          { localPath: photo, kind: "solid_fallback", provider: "ffmpeg_local", relevance: 0.1 },
          plan
        )
    );
    const nanRel = scoreCandidate(
      { localPath: photo, kind: "photo", provider: "pexels", relevance: Number.NaN },
      plan
    );
    assert.ok(Number.isFinite(nanRel) && nanRel >= 0 && nanRel <= 100);
  });
});

describe("visualScore", () => {
  it("fails when all scenes are solid fallback", () => {
    const scenes: SceneVisualResult[] = [1, 2, 3].map((n) => ({
      plan: planSceneVisual({
        sceneNumber: n,
        role: n === 1 ? "hook" : n === 3 ? "cta" : "visual",
        sceneText: `scene ${n}`,
        topic: "t",
        index: n - 1,
      }),
      asset: {
        localPath: "x.png",
        kind: "solid_fallback",
        provider: "ffmpeg_local",
        score: 20,
        rejected: false,
        fromCache: false,
        bytes: 1000,
      },
      motion: "static",
      transitionIn: n === 1 ? "none" : "fade",
      overlayStyle: "none",
      safeZone: { topPct: 0.12, bottomPct: 0.22, sidePct: 0.06 },
    }));
    const scored = computeVisualScore(scenes);
    assert.equal(scored.visualPassed, false);
    assert.ok(scored.visualScore < VISUAL_SCORE_PASS);
    assert.ok(scored.failReasons.includes("all_scenes_solid_fallback"));
  });

  it("passes diverse SVG/photo scenes with motion", () => {
    const scenes: SceneVisualResult[] = [1, 2, 3].map((n) => ({
      plan: planSceneVisual({
        sceneNumber: n,
        role: n === 1 ? "hook" : n === 3 ? "cta" : "visual",
        sceneText: `rich scene ${n} about tools`,
        topic: "devtools",
        index: n - 1,
      }),
      asset: {
        localPath: "x.png",
        kind: n === 2 ? "photo" : "svg",
        provider: n === 2 ? "pexels" : "local_svg",
        score: 75,
        rejected: false,
        fromCache: false,
        bytes: 80_000,
      },
      motion: "zoom_in",
      transitionIn: n === 1 ? "none" : "fade",
      overlayText: n === 1 ? "Hook" : undefined,
      overlayStyle: n === 1 ? "title" : "none",
      safeZone: { topPct: 0.12, bottomPct: 0.22, sidePct: 0.06 },
    }));
    const report = buildVisualJobReport("job-test", scenes);
    assert.equal(report.visualPassed, true);
    assert.ok(report.visualScore >= VISUAL_SCORE_PASS);
    assert.equal(report.solidFallbackCount, 0);
  });

  it("fails when all scenes are SVG placeholders with near-identical bytes", () => {
    const scenes: SceneVisualResult[] = [1, 2, 3].map((n) => ({
      plan: planSceneVisual({
        sceneNumber: n,
        role: n === 1 ? "hook" : n === 3 ? "cta" : "visual",
        sceneText: `band scene ${n}`,
        topic: "devtools",
        index: n - 1,
      }),
      asset: {
        localPath: "x.png",
        kind: "svg",
        provider: "local_svg",
        score: 70,
        rejected: false,
        fromCache: false,
        bytes: 35780 + (n % 2),
      },
      motion: "zoom_in",
      transitionIn: n === 1 ? "none" : "fade",
      overlayStyle: "none",
      safeZone: { topPct: 0.12, bottomPct: 0.22, sidePct: 0.06 },
    }));
    const scored = computeVisualScore(scenes);
    assert.equal(scored.visualPassed, false);
    assert.ok(
      scored.failReasons.includes("all_scenes_svg_placeholder") ||
        scored.failReasons.includes("scene_assets_near_identical") ||
        scored.failReasons.includes("stock_configured_but_unused") ||
        scored.failReasons.includes("placeholder_primary_blocked") ||
        scored.failReasons.includes("majority_svg_no_stock")
    );
  });

  it("fails SVG-only even when asset scores look high (VP-42)", () => {
    const scenes: SceneVisualResult[] = [1, 2, 3].map((n) => ({
      plan: planSceneVisual({
        sceneNumber: n,
        role: n === 1 ? "hook" : n === 3 ? "cta" : "visual",
        sceneText: `reading scene ${n}`,
        topic: "đọc sách",
        index: n - 1,
      }),
      asset: {
        localPath: "x.png",
        kind: "svg",
        provider: "local_svg",
        score: 85,
        rejected: false,
        fromCache: false,
        bytes: 80_000 + n * 500,
      },
      motion: "zoom_in",
      transitionIn: n === 1 ? "none" : "fade",
      overlayStyle: "none",
      safeZone: { topPct: 0.12, bottomPct: 0.22, sidePct: 0.06 },
    }));
    const scored = computeVisualScore(scenes);
    assert.equal(scored.visualPassed, false);
    assert.equal(scored.stockCount, 0);
    assert.ok(scored.failReasons.includes("all_scenes_svg_placeholder"));
  });
});

describe("assetCache", () => {
  it("stores and retrieves attribution sidecars", () => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), "vis-cache-"));
    const cache = new AssetCache(root);
    const src = path.join(root, "src.png");
    fs.writeFileSync(src, Buffer.alloc(1200, 3));
    const key = cache.keyFor("local_svg", "query-a", "png");
    cache.put(key, src, "svg", "local_svg", {
      provider: "local_svg",
      license: "Generated locally (project-owned)",
      fetchedAt: new Date().toISOString(),
    });
    const hit = cache.get(key);
    assert.ok(hit);
    assert.equal(hit!.provider, "local_svg");
    assert.ok(hit!.attribution?.license);
    assert.ok(cache.stats().entries >= 1);
    assert.ok(Number.isFinite(cache.stats().bytes));
    assert.ok(cache.stats().bytes > 0);
  });

  it("list rejects non-finite limit (no slice(NaN/Infinity))", () => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), "vis-cache-lim-"));
    const cache = new AssetCache(root);
    assert.deepEqual(cache.list(Number.NaN), []);
    assert.deepEqual(cache.list(Number.POSITIVE_INFINITY), []);
    assert.deepEqual(cache.list(-1), []);
  });
});

describe("localSvgAdapter", () => {
  it("builds multi-shape SVG (not solid-only)", () => {
    const svg = buildSceneSvg({ label: "Tech", intent: "explainer", seed: "abc" });
    assert.ok(svg.includes("<linearGradient"));
    assert.ok(svg.includes("<circle"));
    assert.ok(svg.includes("Tech"));
  });

  it("buildSceneSvg rejects NaN width/height", () => {
    const svg = buildSceneSvg({
      label: "Tech",
      width: Number.NaN,
      height: Number.NaN,
      seed: "nan",
    });
    assert.match(svg, /width="1080"/);
    assert.match(svg, /height="1920"/);
    assert.ok(!svg.includes("NaN"));
  });

  it("rasterizes SVG to PNG via FFmpeg", async () => {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "vis-svg-"));
    const out = path.join(tmp, "scene.png");
    const r = await localSvgGenerate(out, { label: "Product", intent: "tool UI", seed: "p1" });
    assert.equal(r.provider, "local_svg");
    assert.ok(fs.existsSync(r.localPath));
    assert.ok(fs.statSync(r.localPath).size > 400);
  });
});
