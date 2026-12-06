import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  BACKEND_URL_CACHE_TTL_MS,
  clearBackendUrlCacheState,
  emptyBackendUrlCache,
  rememberBackendUrl,
  shouldReuseCachedBackendUrl,
} from "./backendCache.js";

describe("backendUrl cache policy", () => {
  it("does not reuse failed probe cache", () => {
    const failed = rememberBackendUrl(emptyBackendUrlCache(), "http://127.0.0.1:3000", false, 1000);
    assert.equal(shouldReuseCachedBackendUrl(failed, 1001), false);
  });

  it("reuses successful probe within TTL only", () => {
    const ok = rememberBackendUrl(emptyBackendUrlCache(), "http://192.168.1.10:3000", true, 1000);
    assert.equal(shouldReuseCachedBackendUrl(ok, 1000 + BACKEND_URL_CACHE_TTL_MS - 1), true);
    assert.equal(shouldReuseCachedBackendUrl(ok, 1000 + BACKEND_URL_CACHE_TTL_MS + 1), false);
  });

  it("clear resets sticky state", () => {
    const cleared = clearBackendUrlCacheState();
    assert.equal(cleared.url, null);
    assert.equal(cleared.probedOk, false);
  });

  it("does not reuse when nowMs is NaN", () => {
    const ok = rememberBackendUrl(emptyBackendUrlCache(), "http://192.168.1.10:3000", true, 1000);
    assert.equal(shouldReuseCachedBackendUrl(ok, Number.NaN), false);
  });
});
