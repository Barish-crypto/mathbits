/**
 * Raise today's daily video target and clear pause so free production can continue ($0).
 *
 * Env:
 *   DATABASE_PATH       — default ./data/reel_factory.db
 *   DAILY_VIDEO_TARGET  — absolute target (optional; must be > produced)
 *   EXTEND_BY           — relative bump when absolute unset (default 5)
 */
import { QuotaStore } from "../src/providers/quotaStore.js";
import { freeLlmImageDailyLimit } from "../src/providers/providerUtils.js";
import { positiveIntOr } from "../src/utils/finiteNumber.js";

const dbPath = process.env.DATABASE_PATH || "./data/reel_factory.db";
const quotas = new QuotaStore(dbPath);
quotas.ensureDailyRow();
quotas.clearExpiredCooldowns();
quotas.ensureLimit("freellmapi", "image", freeLlmImageDailyLimit());

const before = quotas.getDailyOutput();
const absoluteRaw = process.env.DAILY_VIDEO_TARGET;
const absolute =
  absoluteRaw != null && String(absoluteRaw).trim() !== ""
    ? positiveIntOr(absoluteRaw, Number.NaN)
    : Number.NaN;
let after;
if (Number.isFinite(absolute) && absolute > 0) {
  const next = Math.max(Math.floor(absolute), before.produced + 1);
  after = quotas.extendDailyTarget(Math.max(1, next - before.target));
} else {
  after = quotas.extendDailyTarget(positiveIntOr(process.env.EXTEND_BY, 5));
}

console.log(
  JSON.stringify(
    {
      dbPath,
      before: { produced: before.produced, target: before.target, paused: before.paused },
      after: { produced: after.produced, target: after.target, paused: after.paused },
      freellmImageLimit: freeLlmImageDailyLimit(),
      freellmImageQuota: quotas.getProviderQuota("freellmapi", "image"),
      note: "paused cleared; FreeLLM soft cap synced; spentCents stays 0",
    },
    null,
    2
  )
);
