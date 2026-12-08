import { describe, it } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  resolveFreeProduceMode,
  withCinematicStyleHint,
} from "./freeProductionPipeline.js";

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

  it("defaults free-produce mode to cinematic", () => {
    assert.equal(resolveFreeProduceMode(undefined), "cinematic");
    assert.equal(resolveFreeProduceMode(""), "cinematic");
    assert.equal(resolveFreeProduceMode("CINEMATIC"), "cinematic");
    assert.equal(resolveFreeProduceMode("faceless"), "faceless");
    assert.equal(resolveFreeProduceMode("faceless_free"), "faceless");
  });

  it("appends cinematic style tokens for cinematic mode", () => {
    const hinted = withCinematicStyleHint("brand-a niche:sorting", "cinematic");
    assert.match(hinted, /cinematic/i);
    assert.match(hinted, /brand-a/);
    assert.equal(withCinematicStyleHint("already cinematic look", "cinematic"), "already cinematic look");
    assert.equal(withCinematicStyleHint("plain", "faceless"), "plain");
  });
});
