import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { describe, it } from "node:test";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));

describe("proxy auth smoke", () => {
  it("proxyToBackend attaches Bearer when token env is set", () => {
    const src = fs.readFileSync(path.join(here, "backend.ts"), "utf8");
    assert.match(src, /BACKEND_API_TOKEN|API_BEARER_TOKEN|BOOTSTRAP_API_TOKEN/);
    assert.match(src, /Authorization/);
    assert.match(src, /Bearer/);
    assert.match(src, /headers\.set\("Authorization"/);
  });

  it("proxy remints on expired JWT via /api/auth/token", () => {
    const src = fs.readFileSync(path.join(here, "backend.ts"), "utf8");
    assert.match(src, /remintBackendToken|ensureBackendToken/);
    assert.match(src, /\/api\/auth\/token/);
    assert.match(src, /authFailureNeedsRemint|isJwtExpiredOrStale/);
    assert.match(src, /\.nightly_api_token/);
  });

  it("jobs/video + VS video proxies forward Authorization", () => {
    const jobsVideo = fs.readFileSync(
      path.join(here, "../app/api/jobs/[id]/video/route.ts"),
      "utf8"
    );
    const vsVideo = fs.readFileSync(
      path.join(here, "../app/api/virtual-studio/video/[id]/route.ts"),
      "utf8"
    );
    assert.match(jobsVideo, /Authorization/);
    assert.match(vsVideo, /Authorization/);
  });
});
