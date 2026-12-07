import { describe, it, before, after } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { closeDb, getDb } from "../db/index.js";
import { DailyQuotaScheduler } from "./dailyQuotaScheduler.js";
import { QuotaStore } from "../providers/quotaStore.js";
import { freeLlmImageDailyLimit } from "../providers/providerUtils.js";

const TEST_DB = path.resolve("C:/Project/video/server/data/scheduler_daily_test.db");

describe("DailyQuotaScheduler", () => {
  before(() => {
    process.env.COST_MODE = "free_only";
    process.env.AGENT_LLM = "off";
    closeDb();
    if (fs.existsSync(TEST_DB)) fs.unlinkSync(TEST_DB);
    getDb(TEST_DB);
  });

  after(() => {
    closeDb(TEST_DB);
    if (fs.existsSync(TEST_DB)) fs.unlinkSync(TEST_DB);
  });

  it("exposes soft caps aligned with FreeLLM image default 10", () => {
    const prev = process.env.FREELLM_IMAGE_DAILY_LIMIT;
    delete process.env.FREELLM_IMAGE_DAILY_LIMIT;
    assert.equal(freeLlmImageDailyLimit(), 10);
    const sched = new DailyQuotaScheduler(TEST_DB);
    const caps = sched.softCaps();
    assert.equal(caps.freellmImageDailyLimit, 10);
    assert.equal(caps.pollinations402CooldownSec, 120);
    if (prev === undefined) delete process.env.FREELLM_IMAGE_DAILY_LIMIT;
    else process.env.FREELLM_IMAGE_DAILY_LIMIT = prev;
  });

  it("plan includes softCaps and reports cannot produce when paused at target", async () => {
    const quotas = new QuotaStore(TEST_DB);
    quotas.ensureDailyRow();
    const daily = quotas.getDailyOutput();
    for (let i = daily.produced; i < daily.target; i++) quotas.incrementDailyProduced();
    quotas.setDailyPaused(true);
    const sched = new DailyQuotaScheduler(TEST_DB);
    const plan = await sched.plan();
    assert.equal(plan.canProduce, false);
    assert.ok(plan.softCaps.freellmImageDailyLimit > 0);
    assert.ok(plan.paused || plan.remaining === 0);
  });

  it("resume clears pause when under target", async () => {
    closeDb(TEST_DB);
    if (fs.existsSync(TEST_DB)) fs.unlinkSync(TEST_DB);
    getDb(TEST_DB);
    const quotas = new QuotaStore(TEST_DB);
    quotas.ensureDailyRow();
    quotas.setDailyPaused(true);
    const before = quotas.getDailyOutput();
    assert.ok(before.produced < before.target);
    const sched = new DailyQuotaScheduler(TEST_DB);
    const plan = await sched.resume();
    assert.equal(plan.paused, false);
    assert.equal(plan.canProduce, true);
  });

  it("resume with extendBy raises target after daily cap", async () => {
    closeDb(TEST_DB);
    if (fs.existsSync(TEST_DB)) fs.unlinkSync(TEST_DB);
    getDb(TEST_DB);
    QuotaStore.resetInFlightForTests();
    const quotas = new QuotaStore(TEST_DB);
    quotas.ensureDailyRow();
    const daily = quotas.getDailyOutput();
    for (let i = daily.produced; i < daily.target; i++) quotas.incrementDailyProduced();
    quotas.setDailyPaused(true);
    const atCap = quotas.getDailyOutput();
    assert.equal(atCap.produced, atCap.target);
    assert.equal(atCap.paused, true);

    const sched = new DailyQuotaScheduler(TEST_DB);
    const stillBlocked = await sched.resume();
    assert.equal(stillBlocked.canProduce, false);
    assert.ok(/target reached/i.test(stillBlocked.reason || ""));

    const plan = await sched.resume({ extendBy: 5 });
    assert.equal(plan.paused, false);
    assert.equal(plan.target, atCap.target + 5);
    assert.equal(plan.remaining, 5);
    assert.equal(plan.canProduce, true);

    const ignored = await sched.resume({ extendBy: Number.NaN });
    assert.equal(ignored.target, plan.target);
    assert.equal(sched.pickTopic(Number.NaN), sched.pickTopic(0));
  });

  it("ensureLimit syncs soft cap downward for FreeLLM safety", () => {
    const quotas = new QuotaStore(TEST_DB);
    quotas.ensureLimit("freellmapi", "image", 60);
    assert.equal(quotas.getProviderQuota("freellmapi", "image").limitValue, 60);
    quotas.ensureLimit("freellmapi", "image", 10);
    assert.equal(quotas.getProviderQuota("freellmapi", "image").limitValue, 10);
  });

  it("plan soft-blocks missing free providers without sticky daily pause", () => {
    const src = fs.readFileSync(path.resolve("src/scheduler/dailyQuotaScheduler.ts"), "utf8");
    assert.match(src, /Missing ready free providers for image\/tts\/compose/);
    // Must soft-block this tick (canProduce=false) without setDailyPaused in that branch.
    assert.doesNotMatch(
      src,
      /Missing ready free providers for image\/tts\/compose";\s*\r?\n\s*this\.quotas\.setDailyPaused\(true\)/
    );
    assert.match(
      src,
      /do NOT sticky-pause the day|Soft-block this tick only/i
    );
  });

  it("plan sticky-pauses only on produced>=target, not in-flight remaining==0", async () => {
    const src = fs.readFileSync(path.resolve("src/scheduler/dailyQuotaScheduler.ts"), "utf8");
    assert.match(src, /daily\.produced >= daily\.target/);
    assert.match(src, /In-flight production holding daily slots/);
    // In-flight soft-block branch must not call setDailyPaused.
    const inflightIdx = src.indexOf('reason = "In-flight production holding daily slots"');
    assert.ok(inflightIdx > 0);
    const afterInflight = src.slice(inflightIdx, inflightIdx + 180);
    assert.doesNotMatch(afterInflight, /setDailyPaused\(true\)/);

    const quotas = new QuotaStore(TEST_DB);
    quotas.ensureDailyRow();
    // Force produced < target but in-flight exhausting remaining.
    const daily = quotas.getDailyOutput();
    assert.ok(daily.produced < daily.target);
    QuotaStore.resetInFlightForTests();
    const slots = daily.target - daily.produced;
    for (let i = 0; i < slots; i++) quotas.beginProduceAttempt();
    assert.equal(quotas.getEffectiveRemaining(), 0);

    const sched = new DailyQuotaScheduler(TEST_DB);
    // Soft-block either as missing providers OR in-flight; either way must not sticky-pause.
    const plan = await sched.plan();
    assert.equal(plan.canProduce, false);
    assert.equal(quotas.getDailyOutput().paused, false, "in-flight must not sticky-pause");
    assert.ok(
      plan.reason === "In-flight production holding daily slots" ||
        /Missing ready free providers/i.test(String(plan.reason || "")),
      plan.reason
    );
    QuotaStore.resetInFlightForTests();
  });

  it("auto loop start/stop respects DAILY_AUTO_PRODUCE flag", () => {
    const prev = process.env.DAILY_AUTO_PRODUCE;
    process.env.DAILY_AUTO_PRODUCE = "1";
    assert.equal(DailyQuotaScheduler.autoProduceEnabled(), true);
    process.env.DAILY_AUTO_PRODUCE = "0";
    assert.equal(DailyQuotaScheduler.autoProduceEnabled(), false);
    const sched = new DailyQuotaScheduler(TEST_DB);
    assert.equal(sched.isAutoLoopActive(), false);
    sched.startAutoLoop({ intervalMs: 60_000 });
    assert.equal(sched.isAutoLoopActive(), true);
    sched.stopAutoLoop();
    assert.equal(sched.isAutoLoopActive(), false);
    if (prev === undefined) delete process.env.DAILY_AUTO_PRODUCE;
    else process.env.DAILY_AUTO_PRODUCE = prev;
  });

  it("resolveAutoIntervalMs rejects NaN and sub-minute overrides", () => {
    const fallback = DailyQuotaScheduler.autoIntervalMs();
    assert.equal(DailyQuotaScheduler.resolveAutoIntervalMs(Number.NaN), fallback);
    assert.equal(DailyQuotaScheduler.resolveAutoIntervalMs(1000), fallback);
    assert.equal(DailyQuotaScheduler.resolveAutoIntervalMs(120_000), 120_000);
  });

  it("autoIntervalMs rejects NaN env and floors fractional ms", () => {
    const prev = process.env.DAILY_AUTO_INTERVAL_MS;
    try {
      process.env.DAILY_AUTO_INTERVAL_MS = "NaN";
      assert.equal(DailyQuotaScheduler.autoIntervalMs(), 1_800_000);
      process.env.DAILY_AUTO_INTERVAL_MS = "90000.9";
      assert.equal(DailyQuotaScheduler.autoIntervalMs(), 90_000);
      process.env.DAILY_AUTO_INTERVAL_MS = "500";
      assert.equal(DailyQuotaScheduler.autoIntervalMs(), 1_800_000);
    } finally {
      if (prev === undefined) delete process.env.DAILY_AUTO_INTERVAL_MS;
      else process.env.DAILY_AUTO_INTERVAL_MS = prev;
    }
  });
});
