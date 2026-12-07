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
    ]);    assert.ok(Number.isFinite(r.visualScore));
    assert.ok(r.visualScore >= 0 && r.visualScore <= 100);
  });
});
