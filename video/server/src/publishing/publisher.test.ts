// Publisher suite lives in publishing.test.ts (mock mode) and oauth/oauth.test.ts (real/activation).
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { Publisher } from "./publisher.js";

describe("Publisher smoke", () => {
  it("exposes activation report", () => {
    const previous = process.env.PUBLISH_PROVIDER;
    process.env.PUBLISH_PROVIDER = "real";
    try {
      const report = new Publisher().getActivationReport();
      assert.equal(report.length, 3);
      assert.ok(report.every((r) => ["tiktok", "instagram", "youtube"].includes(r.platform)));
    } finally {
      if (previous === undefined) delete process.env.PUBLISH_PROVIDER;
      else process.env.PUBLISH_PROVIDER = previous;
    }
  });
});
