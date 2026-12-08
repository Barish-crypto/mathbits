import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { computeVisualScore } from "./visualScore.js";
import type { SceneVisualResult } from "./types.js";

function scene(partial: {
  score?: number;
  bytes?: number;
  kind?: SceneVisualResult["asset"]["kind"];
}): SceneVisualResult {
  return {
    plan: {
      sceneNumber: 1,
      role: "hook",
      sceneText: "x",
      visualIntent: "x",
      searchQueries: ["desk"],
      preferredKinds: ["photo"],
      motion: "static",
      transitionIn: "none",
      overlayStyle: "none",
      safeZone: { topPct: 10, bottomPct: 20, sidePct: 5 },
      rejectSolidAsPrimary: true,
      colorMood: "neutral",
    },
    asset: {
      kind: partial.kind || "photo",
      provider: "pexels",
      score: partial.score as number,
      bytes: partial.bytes as number,
      localPath: "",
      rejected: false,
      fromCache: false,
    },
    motion: "static",
    transitionIn: "none",
    overlayStyle: "none",
    safeZone: { topPct: 10, bottomPct: 20, sidePct: 5 },
  };
}

describe("computeVisualScore finite guards", () => {
  it("ignores NaN asset score/bytes and stays finite", () => {
    const r = computeVisualScore([
      scene({ score: Number.NaN, bytes: Number.NaN, kind: "photo" }),
      scene({ score: 80, bytes: 12_000, kind: "photo" }),
    ]);
    assert.ok(Number.isFinite(r.visualScore));
    assert.ok(r.visualScore >= 0 && r.visualScore <= 100);
  });

  it("passes MathBits algorithm_viz single-board without stock / Ken Burns", () => {
    const algo: SceneVisualResult = {
      ...scene({ score: 72, bytes: 66_000, kind: "ai_image" }),
      motion: "static",
      asset: {
        kind: "ai_image",
        provider: "algorithm_viz",
        score: 72,
        bytes: 66_000,
        localPath: "",
        rejected: false,
        fromCache: false,
        attribution: {
          provider: "algorithm_viz",
          license: "local",
          fetchedAt: new Date().toISOString(),
          // runtime fields used by isAlgorithmVizScene
          ...( { realtime: true, singleBoard: true } as object),
        } as SceneVisualResult["asset"]["attribution"],
      },
    };
    const r = computeVisualScore([algo]);
    assert.equal(r.visualPassed, true, `failReasons=${r.failReasons.join(",")}`);
    assert.ok(r.visualScore >= 55, `score=${r.visualScore}`);
    assert.ok(!r.failReasons.includes("stock_configured_but_unused"));
    assert.ok(!r.failReasons.includes("no_ken_burns_motion"));
  });

  it("passes algorithm_viz even with legacy low asset score (45) and static motion label", () => {
    const algo: SceneVisualResult = {
      ...scene({ score: 45, bytes: 116_064, kind: "ai_image" }),
      motion: "static",
      asset: {
        kind: "ai_image",
        provider: "algorithm_viz",
        score: 45,
        bytes: 116_064,
        localPath: "",
        rejected: false,
        fromCache: false,
        attribution: {
          provider: "algorithm_viz",
          license: "local",
          fetchedAt: new Date().toISOString(),
          ...({ realtime: true, singleBoard: true, algorithmTimeline: "x.timeline.json" } as object),
        } as SceneVisualResult["asset"]["attribution"],
      },
    };
    const r = computeVisualScore([algo]);
    assert.equal(r.visualPassed, true, `failReasons=${r.failReasons.join(",")}`);
    assert.ok(r.visualScore >= 55, `score=${r.visualScore}`);
    assert.deepEqual(r.failReasons, []);
  });
});
