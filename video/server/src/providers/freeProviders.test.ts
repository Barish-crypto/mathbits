import { describe, it, before } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import {
  assertCostAllowed,
  isCostTierAllowed,
  PaidServiceRejectedError,
  resolveCostMode,
} from "./costPolicy.js";
import { PROVIDER_CATALOG } from "./providerCatalog.js";
import { ProviderManager } from "./providerManager.js";
import { QuotaStore } from "./quotaStore.js";
import {
  redactSecrets,
  isRateLimitedError,
  cooldownMsForProviderError,
} from "./providerUtils.js";
import { getFFmpegCommand } from "../utils/platform.js";

const TEST_DB = path.resolve("C:/Project/video/server/data/free_providers_test.db");
const IMG_OUT = path.resolve("C:/Project/video/server/data/testassets/fallback_still.png");

function ffmpegOnPath(): boolean {
  try {
    execFileSync(getFFmpegCommand(), ["-version"], { stdio: "ignore" });
    return true;
  } catch {
    return false;
  }
}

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

describe("rate-limit helpers", () => {
  it("detects 429 / NovAI daily limit / Pollinations 402", () => {
    assert.equal(isRateLimitedError(new Error("images HTTP 429: daily limit")), true);
    assert.equal(isRateLimitedError("Pollinations HTTP 402"), true);
    assert.equal(isRateLimitedError("quota exhausted"), true);
    assert.equal(isRateLimitedError(new Error("images HTTP 500: boom")), false);
  });

  it("uses long cooldown for rate limits", () => {
    const short = cooldownMsForProviderError(new Error("timeout"), 60_000);
    assert.equal(short, 60_000);
    const long = cooldownMsForProviderError(new Error("HTTP 429 daily limit"), 60_000);
    assert.ok(long >= 60_000);
    assert.ok(long <= 12 * 60 * 60 * 1000);
  });
});

describe("image fallback free_only", () => {
  it(
    "falls through to ffmpeg_local when FreeLLM key missing (no paid path)",
    { skip: !ffmpegOnPath() },
    async () => {
      const prevCost = process.env.COST_MODE;
      const prevKey = process.env.FREELLM_API_KEY;
      process.env.COST_MODE = "free_only";
      delete process.env.FREELLM_API_KEY;
      // Force Pollinations unhealthy path by pointing at a dead base (still free)
      const prevPol = process.env.POLLINATIONS_BASE_URL;
      process.env.POLLINATIONS_BASE_URL = "http://127.0.0.1:9";
      try {
        const pm = new ProviderManager(TEST_DB);
        // Simulate FreeLLM/NovAI 429 already cooling down — skip to next free
        const q = new QuotaStore(TEST_DB);
        q.recordFailure("freellmapi", "image", "images HTTP 429: NovAI daily limit", 3_600_000);
        q.recordFailure("pollinations", "image", "Pollinations HTTP 402", 3_600_000);

        fs.mkdirSync(path.dirname(IMG_OUT), { recursive: true });
        if (fs.existsSync(IMG_OUT)) fs.unlinkSync(IMG_OUT);

        const r = await pm.generateSceneImage("simple blue gradient vertical still", IMG_OUT);
        assert.equal(r.provider, "ffmpeg_local");
        assert.ok(fs.existsSync(r.localPath));
        assert.ok(fs.statSync(r.localPath).size > 100);
        assert.throws(() => pm.rejectPaidOrThrow("openai"), PaidServiceRejectedError);
      } finally {
        if (prevCost === undefined) delete process.env.COST_MODE;
        else process.env.COST_MODE = prevCost;
        if (prevKey === undefined) delete process.env.FREELLM_API_KEY;
        else process.env.FREELLM_API_KEY = prevKey;
        if (prevPol === undefined) delete process.env.POLLINATIONS_BASE_URL;
        else process.env.POLLINATIONS_BASE_URL = prevPol;
      }
    }
  );
});
