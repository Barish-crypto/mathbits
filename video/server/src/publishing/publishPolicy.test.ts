import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { shouldDryRunPublish } from "./publishPolicy.js";

describe("shouldDryRunPublish", () => {
  it("defaults free_only to dry-run (never TikTok)", () => {
    const r = shouldDryRunPublish({ costMode: "free_only" });
    assert.equal(r.dryRun, true);
    assert.match(r.reason, /free_only|TikTok/i);
  });

  it("honors explicit dryRun=true", () => {
    const r = shouldDryRunPublish({ dryRun: true, costMode: "allow_paid" });
    assert.equal(r.dryRun, true);
    assert.match(r.reason, /dryRun/i);
  });

  it("honors PUBLISH_DRY_RUN env", () => {
    const r = shouldDryRunPublish({
      costMode: "allow_paid",
      publishDryRunEnv: "true",
    });
    assert.equal(r.dryRun, true);
    assert.match(r.reason, /PUBLISH_DRY_RUN/i);
  });

  it("allows live path only when cost allows and no dry flags", () => {
    const r = shouldDryRunPublish({ costMode: "allow_paid", dryRun: false });
    assert.equal(r.dryRun, false);
  });

  it("fail-closed: unknown / typo cost modes stay dry-run", () => {
    for (const costMode of ["free", "FREE", "paid_oops", "allow-paid", "prod", ""]) {
      const r = shouldDryRunPublish({ costMode, dryRun: false });
      assert.equal(r.dryRun, true, costMode);
      assert.match(r.reason, /COST_MODE|TikTok/i);
    }
  });
});
