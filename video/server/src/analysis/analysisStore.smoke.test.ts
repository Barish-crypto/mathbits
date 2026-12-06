import { describe, it } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

describe("analysisStore smoke", () => {
  it("listJobs uses finite lim before slice", () => {
    const here = path.dirname(fileURLToPath(import.meta.url));
    const src = fs.readFileSync(path.join(here, "analysisStore.ts"), "utf8");
    assert.match(src, /Number\.isFinite\(limit\) && limit > 0/);
    assert.match(src, /\.slice\(0, lim\)/);
  });
});
