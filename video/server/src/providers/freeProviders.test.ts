import { describe, it, before } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import {
  assertCostAllowed,
  isCostTierAllowed,
  PaidServiceRejectedError,
  resolveCostMode,
} from "./costPolicy.js";
import { PROVIDER_CATALOG } from "./providerCatalog.js";
import { ProviderManager } from "./providerManager.js";
import { QuotaStore } from "./quotaStore.js";
import { redactSecrets } from "./providerUtils.js";

const TEST_DB = path.resolve("C:/Project/video/server/data/free_providers_test.db");

describe("cost policy $0 enforcement", () => {
  it("defaults to free_only", () => {
    assert.equal(resolveCostMode({} as NodeJS.ProcessEnv), "free_only");
  });

  it("allows free tiers and rejects paid under free_only", () => {
    assert.equal(isCostTierAllowed("free", "free_only"), true);
    assert.equal(isCostTierAllowed("free_local", "free_only"), true);
    assert.equal(isCostTierAllowed("free_anonymous", "free_only"), true);
    assert.equal(isCostTierAllowed("trial_credit", "free_only"), false);
    assert.equal(isCostTierAllowed("paid", "free_only"), false);
    assert.throws(() => assertCostAllowed("openai", "paid", "free_only"), PaidServiceRejectedError);
  });

  it("catalog marks openai as paid", () => {
    const openai = PROVIDER_CATALOG.find((p) => p.id === "openai");
    assert.ok(openai);
    assert.equal(openai!.costTier, "paid");
  });
});

describe("redaction", () => {
  it("never echoes full secrets", () => {
    const red = redactSecrets({ FREELLM_API_KEY: "freellmapi-super-secret-key-123456" });
    assert.ok(!String(red.FREELLM_API_KEY).includes("super-secret"));
    assert.match(String(red.FREELLM_API_KEY), /…/);
  });
});

describe("quota store", () => {
  before(() => {
    if (fs.existsSync(TEST_DB)) fs.unlinkSync(TEST_DB);
  });

  it("tracks daily produced and zero spend", () => {
    const q = new QuotaStore(TEST_DB);
    q.ensureDailyRow();
    assert.equal(q.getDailyOutput().produced, 0);
    q.incrementDailyProduced();
    assert.equal(q.getDailyOutput().produced, 1);
    q.assertZeroSpend();
    q.recordSuccess("pollinations", "image", 100);
    assert.equal(q.getProviderQuota("pollinations", "image").used, 1);
  });
});

describe("provider manager paid rejection", () => {
  it("rejects openai under free_only", async () => {
    const prev = process.env.COST_MODE;
    process.env.COST_MODE = "free_only";
    try {
      const pm = new ProviderManager(TEST_DB);
      assert.throws(() => pm.rejectPaidOrThrow("openai"), PaidServiceRejectedError);
    } finally {
      if (prev === undefined) delete process.env.COST_MODE;
      else process.env.COST_MODE = prev;
    }
  });
});
