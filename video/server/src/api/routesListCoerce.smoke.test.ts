import { describe, it } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

describe("routes list coerce smoke", () => {
  it("budgets + jobs + analytics list paths coerce non-finite numerics", () => {
    const here = path.dirname(fileURLToPath(import.meta.url));
    const routesDir = path.join(here, "routes");
    const subRouterFiles = fs
      .readdirSync(routesDir)
      .filter((f) => f.endsWith(".ts"))
      .sort()
      .map((f) => fs.readFileSync(path.join(routesDir, f), "utf8"));
    const src = [fs.readFileSync(path.join(here, "routes.ts"), "utf8"), ...subRouterFiles].join("\n");
    assert.match(src, /limit_cents:[\s\S]{0,80}Number\.isFinite\(lim\)/);
    assert.match(src, /warning_threshold:[\s\S]{0,80}Number\.isFinite\(warn\)/);
    assert.match(src, /duration_target:[\s\S]{0,80}Number\.isFinite\(dt\)/);
    assert.match(src, /coerceAnalyticsCount\(r\.views\)/);
    assert.match(src, /normalizeRenderProgress\(r\.progress\)/);
  });
});
