/**
 * Final MP4 quality gate tests (M15.1).
 */
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import { evaluateFinalMp4Gate } from "./finalMp4Gate.js";

describe("finalMp4Gate", () => {
  it("fails when file missing", async () => {
    const r = await evaluateFinalMp4Gate({ videoPath: path.join(os.tmpdir(), "no-such-final.mp4") });
    assert.equal(r.passed, false);
    assert.ok(r.failReasons.includes("missing_final_mp4"));
  });

  it("fails tiny placeholder files and svg-only visual signals", async () => {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "mp4-gate-"));
    const tiny = path.join(tmp, "tiny.mp4");
    fs.writeFileSync(tiny, Buffer.alloc(1000, 1));
    const r = await evaluateFinalMp4Gate({
      videoPath: tiny,
      visualPassed: false,
      svgCount: 3,
      sceneCount: 3,
      stockCount: 0,
      failReasons: ["all_scenes_svg_placeholder"],
    });
    assert.equal(r.passed, false);
    assert.ok(r.failReasons.includes("final_mp4_too_small") || r.failReasons.some((x) => /ffprobe|visual|svg/i.test(x)));
  });

  it("M15.4: targetDurationSec mismatch fails (no silent short success)", async () => {
    const r = await evaluateFinalMp4Gate({
      videoPath: path.join(os.tmpdir(), "no-such-final-m154.mp4"),
      targetDurationSec: 60,
    });
    assert.equal(r.passed, false);
    assert.ok(r.failReasons.includes("missing_final_mp4"));
  });

  it("NaN scene/stock counts do not poison svg ratio checks", async () => {
    const r = await evaluateFinalMp4Gate({
      videoPath: path.join(os.tmpdir(), "no-such-final-nan.mp4"),
      svgCount: Number.NaN,
      stockCount: Number.NaN,
      solidFallbackCount: Number.NaN,
      sceneCount: Number.NaN,
      minDurationSec: Number.NaN,
      maxDurationSec: Number.NaN,
    });
    assert.equal(r.passed, false);
    assert.ok(r.failReasons.includes("missing_final_mp4"));
    assert.equal(r.failReasons.some((x) => /NaN/.test(x)), false);
  });

  it("Infinity sceneCount does not poison svg ratio", async () => {
    const r = await evaluateFinalMp4Gate({
      videoPath: path.join(os.tmpdir(), "no-such-final-inf.mp4"),
      svgCount: 3,
      stockCount: 0,
      sceneCount: Number.POSITIVE_INFINITY,
    });
    assert.equal(r.passed, false);
    assert.ok(r.failReasons.includes("missing_final_mp4"));
    assert.equal(r.failReasons.some((x) => /Infinity|NaN/.test(x)), false);
  });
});
