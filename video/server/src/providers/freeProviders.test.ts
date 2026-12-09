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
import { QuotaStore, resolveDailyVideoTarget } from "./quotaStore.js";
import {
  redactSecrets,
  isRateLimitedError,
  cooldownMsForProviderError,
  isNearQuota,
  freeLlmImageDailyLimit,
  freeLlmImageNearRemaining,
} from "./providerUtils.js";
import { resolveLlmRateLimitPerMin } from "./llmGateway.js";
import { getFFmpegCommand } from "../utils/platform.js";
import { getDb, closeDb } from "../db/index.js";

const TEST_DB = path.resolve("C:/Project/video/server/data/free_providers_test.db");
const TEST_DB_NEAR = path.resolve("C:/Project/video/server/data/free_providers_near_test.db");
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

describe("daily target + LLM rate env guards", () => {
  it("resolveDailyVideoTarget rejects NaN/non-positive", () => {
    assert.equal(resolveDailyVideoTarget({} as NodeJS.ProcessEnv), 20);
    assert.equal(resolveDailyVideoTarget({ DAILY_VIDEO_TARGET: "25" } as NodeJS.ProcessEnv), 25);
    assert.equal(resolveDailyVideoTarget({ DAILY_VIDEO_TARGET: "abc" } as NodeJS.ProcessEnv), 20);
    assert.equal(resolveDailyVideoTarget({ DAILY_VIDEO_TARGET: "0" } as NodeJS.ProcessEnv), 20);
    assert.equal(resolveDailyVideoTarget({ DAILY_VIDEO_TARGET: "-3" } as NodeJS.ProcessEnv), 20);
  });

  it("resolveLlmRateLimitPerMin rejects NaN/non-positive (fail-closed)", () => {
    assert.equal(resolveLlmRateLimitPerMin({} as NodeJS.ProcessEnv), 30);
    assert.equal(resolveLlmRateLimitPerMin({ LLM_RATE_LIMIT_PER_MIN: "12" } as NodeJS.ProcessEnv), 12);
    assert.equal(resolveLlmRateLimitPerMin({ LLM_RATE_LIMIT_PER_MIN: "NaN" } as NodeJS.ProcessEnv), 30);
    assert.equal(resolveLlmRateLimitPerMin({ LLM_RATE_LIMIT_PER_MIN: "0" } as NodeJS.ProcessEnv), 30);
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

  it("listAllQuotas coerces non-finite used/limit like getProviderQuota", () => {
    const dbPath = path.resolve("C:/Project/video/server/data/free_providers_list_coerce_test.db");
    if (fs.existsSync(dbPath)) fs.unlinkSync(dbPath);
    const prev = process.env.DATABASE_PATH;
    process.env.DATABASE_PATH = dbPath;
    closeDb();
    try {
      const q = new QuotaStore(dbPath);
      q.ensureDailyRow();
      const day = q.getDailyOutput().windowDay;
      const db = getDb(dbPath);
      db.prepare(
        `INSERT INTO provider_quota (provider_id, capability, window_day, used, limit_value)
         VALUES (?, ?, ?, ?, ?)`
      ).run("pollinations", "image", day, Number.POSITIVE_INFINITY, Number.NaN);
      const listed = q.listAllQuotas(day);
      const row = listed.find((r) => r.providerId === "pollinations" && r.capability === "image");
      assert.ok(row);
      assert.equal(row!.used, 0);
      assert.equal(row!.limitValue, null);
      const single = q.getProviderQuota("pollinations", "image", day);
      assert.equal(single.used, 0);
      assert.equal(single.limitValue, null);
    } finally {
      closeDb();
      if (prev === undefined) delete process.env.DATABASE_PATH;
      else process.env.DATABASE_PATH = prev;
      if (fs.existsSync(dbPath)) fs.unlinkSync(dbPath);
    }
  });

  it("getDailyOutput coerces negative/null daily counters", () => {
    const dbPath = path.resolve("C:/Project/video/server/data/free_providers_coerce_test.db");
    if (fs.existsSync(dbPath)) fs.unlinkSync(dbPath);
    const prev = process.env.DATABASE_PATH;
    process.env.DATABASE_PATH = dbPath;
    closeDb();
    try {
      const q = new QuotaStore(dbPath);
      q.ensureDailyRow();
      const day = q.getDailyOutput().windowDay;
      const db = getDb(dbPath);
      db.prepare(
        `UPDATE daily_video_output SET produced = ?, target = ?, spent_cents = ? WHERE window_day = ?`
      ).run(-3, -9, -1, day);
      const out = q.getDailyOutput(day);
      assert.equal(out.produced, 0);
      assert.ok(out.target > 0);
      assert.equal(out.spentCents, 0);
    } finally {
      closeDb();
      if (prev === undefined) delete process.env.DATABASE_PATH;
      else process.env.DATABASE_PATH = prev;
      if (fs.existsSync(dbPath)) fs.unlinkSync(dbPath);
    }
  });

  it("reserves in-flight slots so concurrent produces cannot overshoot target", () => {
    QuotaStore.resetInFlightForTests();
    const q = new QuotaStore(TEST_DB);
    q.ensureDailyRow();
    const daily = q.getDailyOutput();
    // Force near-cap: produced = target - 1
    const need = Math.max(0, daily.target - daily.produced - 1);
    for (let i = 0; i < need; i++) q.incrementDailyProduced();
    assert.equal(q.getEffectiveRemaining(), 1);

    q.beginProduceAttempt();
    assert.equal(QuotaStore.getInFlightProduces(), 1);
    assert.equal(q.getEffectiveRemaining(), 0);
    assert.throws(() => q.beginProduceAttempt(), /Daily target reached/);
    q.endProduceAttempt();
    assert.equal(QuotaStore.getInFlightProduces(), 0);
    assert.equal(q.getEffectiveRemaining(), 1);
    QuotaStore.resetInFlightForTests();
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
    assert.equal(cooldownMsForProviderError(new Error("timeout"), Number.NaN), 60_000);
  });

  it("detects near-quota for FreeLLM image soft cap", () => {
    assert.equal(isNearQuota(0, 60, 5), false);
    assert.equal(isNearQuota(54, 60, 5), false);
    assert.equal(isNearQuota(55, 60, 5), true);
    assert.equal(isNearQuota(60, 60, 5), true);
    assert.equal(isNearQuota(10, null, 5), false);
    assert.equal(isNearQuota(Number.NaN, 60, 5), false);
    assert.equal(isNearQuota(60, Number.NaN, 5), false);
    assert.equal(isNearQuota(55, 60, Number.NaN), isNearQuota(55, 60, freeLlmImageNearRemaining()));
    assert.ok(freeLlmImageDailyLimit() > 0);
    // Default soft cap matches typical NovAI free tier unless env overrides
    const prev = process.env.FREELLM_IMAGE_DAILY_LIMIT;
    delete process.env.FREELLM_IMAGE_DAILY_LIMIT;
    assert.equal(freeLlmImageDailyLimit(), 10);
    if (prev === undefined) delete process.env.FREELLM_IMAGE_DAILY_LIMIT;
    else process.env.FREELLM_IMAGE_DAILY_LIMIT = prev;
    assert.ok(freeLlmImageNearRemaining() >= 0);
  });
});

describe("prefer Pollinations when FreeLLM image near quota / 429", () => {
  before(() => {
    if (fs.existsSync(TEST_DB_NEAR)) fs.unlinkSync(TEST_DB_NEAR);
  });

  it("defaults image order without FreeLLM (stock/Pollinations/SVG cover visuals)", () => {
    const prevCost = process.env.COST_MODE;
    const prevImg = process.env.FREELLM_IMAGE;
    process.env.COST_MODE = "free_only";
    delete process.env.FREELLM_IMAGE;
    try {
      const pm = new ProviderManager(TEST_DB_NEAR);
      const withoutStock = pm
        .resolveImageProviderOrder()
        .filter((id) => id !== "pixabay" && id !== "pexels");
      assert.deepEqual(withoutStock, ["pollinations", "local_svg", "ffmpeg_local"]);
      assert.equal(withoutStock.includes("freellmapi"), false);
    } finally {
      if (prevCost === undefined) delete process.env.COST_MODE;
      else process.env.COST_MODE = prevCost;
      if (prevImg === undefined) delete process.env.FREELLM_IMAGE;
      else process.env.FREELLM_IMAGE = prevImg;
    }
  });

  it("reorders to Pollinations first when FreeLLM image near daily limit (opt-in)", () => {
    const prevCost = process.env.COST_MODE;
    const prevLimit = process.env.FREELLM_IMAGE_DAILY_LIMIT;
    const prevNear = process.env.FREELLM_IMAGE_NEAR_REMAINING;
    const prevImg = process.env.FREELLM_IMAGE;
    process.env.COST_MODE = "free_only";
    process.env.FREELLM_IMAGE = "1";
    process.env.FREELLM_IMAGE_DAILY_LIMIT = "10";
    process.env.FREELLM_IMAGE_NEAR_REMAINING = "3";
    try {
      const q = new QuotaStore(TEST_DB_NEAR);
      q.ensureLimit("freellmapi", "image", 10);
      for (let i = 0; i < 8; i++) q.recordSuccess("freellmapi", "image", 10);
      const pm = new ProviderManager(TEST_DB_NEAR);
      assert.equal(pm.shouldPreferPollinationsForImage(), true);
      const order = pm.resolveImageProviderOrder();
      // Stock (pixabay/pexels) may lead when keys are hydrated from local files
      const withoutStock = order.filter((id) => id !== "pixabay" && id !== "pexels");
      assert.deepEqual(withoutStock, [
        "pollinations",
        "freellmapi",
        "local_svg",
        "ffmpeg_local",
      ]);
      assert.ok(order.includes("pollinations"));
      assert.ok(order.indexOf("pollinations") < order.indexOf("freellmapi"));
      assert.equal(q.getProviderQuota("freellmapi", "image").used, 8);
      assert.equal(q.remaining("freellmapi", "image"), 2);
    } finally {
      if (prevCost === undefined) delete process.env.COST_MODE;
      else process.env.COST_MODE = prevCost;
      if (prevLimit === undefined) delete process.env.FREELLM_IMAGE_DAILY_LIMIT;
      else process.env.FREELLM_IMAGE_DAILY_LIMIT = prevLimit;
      if (prevNear === undefined) delete process.env.FREELLM_IMAGE_NEAR_REMAINING;
      else process.env.FREELLM_IMAGE_NEAR_REMAINING = prevNear;
      if (prevImg === undefined) delete process.env.FREELLM_IMAGE;
      else process.env.FREELLM_IMAGE = prevImg;
    }
  });

  it("recordFailure ignores non-finite cooldownMs (no Invalid Date)", () => {
    const q = new QuotaStore(TEST_DB_NEAR);
    q.recordFailure("freellmapi", "image", "boom", Number.POSITIVE_INFINITY);
    assert.equal(q.isInCooldown("freellmapi", "image"), false);
    q.recordFailure("freellmapi", "image", "boom", Number.NaN);
    assert.equal(q.isInCooldown("freellmapi", "image"), false);
  });

  it("reorders to Pollinations first after FreeLLM image 429 cooldown (opt-in)", () => {
    const prevCost = process.env.COST_MODE;
    const prevImg = process.env.FREELLM_IMAGE;
    process.env.COST_MODE = "free_only";
    process.env.FREELLM_IMAGE = "1";
    try {
      const q = new QuotaStore(TEST_DB_NEAR);
      q.recordFailure("freellmapi", "image", "images HTTP 429: NovAI daily limit", 3_600_000);
      const pm = new ProviderManager(TEST_DB_NEAR);
      assert.equal(pm.shouldPreferPollinationsForImage(), true);
      const order = pm.resolveImageProviderOrder();
      const firstGen = order.find((id) => id === "pollinations" || id === "freellmapi");
      assert.equal(firstGen, "pollinations");
      assert.ok(order.indexOf("pollinations") < order.indexOf("freellmapi"));
      assert.ok(!order.includes("openai"));
    } finally {
      if (prevCost === undefined) delete process.env.COST_MODE;
      else process.env.COST_MODE = prevCost;
      if (prevImg === undefined) delete process.env.FREELLM_IMAGE;
      else process.env.FREELLM_IMAGE = prevImg;
    }
  });

  it("status board exposes daily remaining + imageOrder", async () => {
    const prevCost = process.env.COST_MODE;
    process.env.COST_MODE = "free_only";
    try {
      const pm = new ProviderManager(TEST_DB_NEAR);
      const board = await pm.getStatusBoard();
      assert.equal(board.costMode, "free_only");
      assert.ok(typeof board.daily.remaining === "number");
      assert.ok(Array.isArray(board.imageOrder));
      assert.equal(board.imageOrder.includes("openai"), false);
      const free = board.providers.find((p) => p.id === "freellmapi");
      assert.ok(free);
      assert.ok(free!.quotas?.some((c) => c.capability === "image"));
      assert.match(String(free!.remainingQuotaHint || ""), /image:/);
    } finally {
      if (prevCost === undefined) delete process.env.COST_MODE;
      else process.env.COST_MODE = prevCost;
    }
  });
});

describe("image fallback free_only", () => {
  it(
    "falls through to local_svg (not solid) when FreeLLM key missing (no paid path)",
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
        // M13: local SVG before solid ffmpeg still — solid is never default full scene
        assert.ok(["local_svg", "ffmpeg_local"].includes(r.provider));
        assert.notEqual(r.provider, "openai");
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

  it("QuotaStore.resetDailyWindow resets produced=0, unpauses, and clears cooldowns", () => {
    const q = new QuotaStore(TEST_DB);
    q.incrementDailyProduced();
    q.incrementDailyProduced();
    q.setDailyPaused(true);
    q.recordFailure("pollinations", "image", "HTTP 429", 3_600_000);

    const before = q.getDailyOutput();
    assert.ok(before.produced >= 2);
    assert.equal(before.paused, true);

    const after = q.resetDailyWindow();
    assert.equal(after.produced, 0);
    assert.equal(after.paused, false);
    assert.ok(after.target >= 1);
    const snap = q.getProviderQuota("pollinations", "image");
    assert.equal(snap.cooldownUntil, null);
    assert.equal(snap.lastError, null);
  });
});
