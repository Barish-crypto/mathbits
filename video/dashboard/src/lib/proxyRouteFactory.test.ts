import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { describe, it } from "node:test";
import { fileURLToPath } from "node:url";
import { buildBackendProxyPath } from "./proxyRouteFactory";

const here = path.dirname(fileURLToPath(import.meta.url));
const apiRoot = path.resolve(here, "../app/api");

const CONSOLIDATED_GROUPS = [
  "creator-studio",
  "distribution",
  "continuity",
  "autopilot",
  "business-intelligence",
  "learning",
  "cinematic",
  "teacher",
  "graph",
  "knowledge",
  "strategy",
] as const;

describe("proxyRouteFactory — buildBackendProxyPath & consolidated catch-all routes", () => {
  it("joins normalized prefix, encoded path segments, and query string", () => {
    assert.equal(
      buildBackendProxyPath("/api/creator-studio/", ["campaigns", "camp 1", "approve"], "?limit=20&sort=asc"),
      "/api/creator-studio/campaigns/camp%201/approve?limit=20&sort=asc"
    );
  });

  it("handles bare query string without leading ? and empty segments", () => {
    assert.equal(
      buildBackendProxyPath("api/distribution", ["analytics"], "window=7d"),
      "/api/distribution/analytics?window=7d"
    );
    assert.equal(
      buildBackendProxyPath("/api/graph", []),
      "/api/graph"
    );
  });

  it("rejects path traversal and slash injection segments", () => {
    assert.throws(() => buildBackendProxyPath("/api/teacher", ["..", "secrets"]), /Invalid proxy path segment/);
    assert.throws(() => buildBackendProxyPath("/api/teacher", ["."]), /Invalid proxy path segment/);
    assert.throws(() => buildBackendProxyPath("/api/teacher", ["foo/bar"]), /Invalid proxy path segment/);
    assert.throws(() => buildBackendProxyPath("/api/teacher", ["foo\\bar"]), /Invalid proxy path segment/);
  });

  it("wires all 11 consolidated BFF proxy domains to createBackendProxyHandlers", () => {
    for (const grp of CONSOLIDATED_GROUPS) {
      const routePath = path.join(apiRoot, grp, "[...path]", "route.ts");
      assert.equal(fs.existsSync(routePath), true, `Missing catch-all route for ${grp}`);
      const src = fs.readFileSync(routePath, "utf8");
      assert.match(src, /export const dynamic = "force-dynamic"/);
      assert.match(src, new RegExp(`createBackendProxyHandlers\\("/api/${grp}"\\)`));
      assert.match(src, /GET,\s*POST,\s*PUT,\s*PATCH,\s*DELETE/);
    }
  });
});
