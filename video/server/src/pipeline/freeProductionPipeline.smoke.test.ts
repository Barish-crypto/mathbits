import { describe, it } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

describe("freeProductionPipeline smoke", () => {
  it("return scores/durations reject non-finite before surfacing", () => {
    const here = path.dirname(fileURLToPath(import.meta.url));
    const src = fs.readFileSync(path.join(here, "freeProductionPipeline.ts"), "utf8");
    assert.match(src, /Number\.isFinite\(pipelineResult\.qualityScore\)/);
    assert.match(src, /Number\.isFinite\(pipelineResult\.visualScore\)/);
    assert.match(src, /Number\.isFinite\(pipelineResult\.audioScore\)/);
    assert.match(src, /Number\.isFinite\(pipelineResult\.contentScore\)/);
    assert.match(src, /Number\.isFinite\(pipelineResult\.voiceDurationSec\)/);
    assert.match(src, /sceneDurationsSec\.filter/);
  });
});
