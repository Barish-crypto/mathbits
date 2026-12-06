import { describe, it } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

describe("modules mp4 findings smoke", () => {
  it("blackRatio/heuristic counters use Number.isFinite before toFixed/print", () => {
    const here = path.dirname(fileURLToPath(import.meta.url));
    const src = fs.readFileSync(path.join(here, "modules.ts"), "utf8");
    assert.match(src, /Number\.isFinite\(deep\.blackRatio\)/);
    assert.match(src, /Number\.isFinite\(deep\.freezeEvents\)/);
    assert.match(src, /Number\.isFinite\(deep\.duplicatePairs\)/);
    assert.match(src, /Number\.isFinite\(deep\.placeholderSuspects\)/);
  });

  it("baseProv coerces non-finite confidence/durationMs", () => {
    const here = path.dirname(fileURLToPath(import.meta.url));
    const src = fs.readFileSync(path.join(here, "modules.ts"), "utf8");
    assert.match(src, /Number\.isFinite\(partial\.confidence\)/);
    assert.match(src, /Number\.isFinite\(partial\.durationMs\)/);
  });
});
