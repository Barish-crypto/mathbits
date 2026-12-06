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
    plan: { sceneNumber: 1, role: "hook", visualPrompt: "x", durationSec: 5 },
    asset: {
      kind: partial.kind || "stock",
      provider: "pexels",
      score: partial.score as number,
      bytes: partial.bytes as number,
      localPath: "",
      query: "desk",
    },
    motion: "static",
    transitionIn: "none",
    overlayStyle: "none",
  } as SceneVisualResult;
}

describe("computeVisualScore finite guards", () => {
  it("ignores NaN asset score/bytes and stays finite", () => {
    const r = computeVisualScore([
      scene({ score: Number.NaN, bytes: Number.NaN, kind: "stock" }),
      scene({ score: 80, bytes: 12_000, kind: "stock" }),
    ]);
    assert.ok(Number.isFinite(r.visualScore));
    assert.ok(r.visualScore >= 0 && r.visualScore <= 100);
  });
});
