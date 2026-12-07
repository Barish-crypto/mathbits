import { describe, it } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

describe("routes list coerce smoke", () => {
  it("budgets + jobs + analytics list paths coerce non-finite numerics", () => {
    const here = path.dirname(fileURLToPath(import.meta.url));
    const src = fs.readFileSync(path.join(here, "routes.ts"), "utf8");
    assert.match(src, /limit_cents:[\s\S]{0,80}Number\.isFinite\(lim\)/);
    assert.match(src, /warning_threshold:[\s\S]{0,80}Number\.isFinite\(warn\)/);
    assert.match(src, /duration_target:[\s\S]{0,80}Number\.isFinite\(dt\)/);
    assert.match(src, /coerceAnalyticsCount\(r\.views\)/);
    assert.match(src, /normalizeRenderProgress\(r\.progress\)/);
  });
});
