import { describe, it } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

describe("render25d smoke", () => {
  it("vignette skips non-finite/zero maxR (no ÷0 Infinity dark)", () => {
    const here = path.dirname(fileURLToPath(import.meta.url));
    const src = fs.readFileSync(path.join(here, "render25d.ts"), "utf8");
    assert.match(src, /Number\.isFinite\(maxR\) && maxR > 0/);
  });
});
