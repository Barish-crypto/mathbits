import { QuotaStore, quotaStore } from "../providers/quotaStore.js";
import { ProviderManager, providerManager } from "../providers/providerManager.js";
import { FreeProductionPipeline } from "../pipeline/freeProductionPipeline.js";
import {
  freeLlmImageDailyLimit,
  freeLlmImageNearRemaining,
} from "../providers/providerUtils.js";
import { logger } from "../utils/logger.js";
import { getDb } from "../db/index.js";
import { loadPriorProductions, pickFreshTopic } from "../content/priorProductions.js";

const DEFAULT_TOPICS_VI = [
  "3 mẹo học tiếng Anh mỗi ngày",
  "Thói quen buổi sáng tăng năng suất",
  "AI giúp làm việc nhanh hơn",
  "Cách tiết kiệm tiền đơn giản",
  "Tips chăm sóc sức khỏe tinh thần",
  "Nấu ăn healthy trong 10 phút",
  "Du lịch Việt Nam giá rẻ",
  "Kỹ năng giao tiếp nơi làm việc",
  "Tự động hóa công việc văn phòng",
  "Xây dựng thói quen đọc sách",
  "Làm content TikTok cho người mới",
  "Quản lý thời gian Pomodoro",
  "Đầu tư kiến thức thay vì hàng hiệu",
  "Mẹo ngủ ngon hơn",
  "Tập thể dục tại nhà không cần máy",
  "Học kỹ năng mới miễn phí online",
  "Viết journal mỗi tối",
  "Làm sạch không gian làm việc",
  "Networking chân thành",
  "Review công cụ AI miễn phí",
];

const QUOTA_EXHAUST_RE =
  /exhausted|rate limit|429|402|quota|daily limit|paused|target reached|payment.?required|novai/i;

export interface SchedulerSoftCaps {
  freellmImageDailyLimit: number;
  freellmImageNearRemaining: number;
  pollinations402CooldownSec: number;
  note: string;
}

export interface SchedulerPlan {
  target: number;
  remaining: number;
  paused: boolean;
  spentCents: number;
  readyProviders: string[];
  blockedProviders: string[];
  canProduce: boolean;
  reason?: string;
  softCaps: SchedulerSoftCaps;
}

export class DailyQuotaScheduler {
  private quotas: QuotaStore;
  private providers: ProviderManager;
  private dbPath?: string;
  private autoTimer: ReturnType<typeof setInterval> | null = null;
  private autoBootTimer: ReturnType<typeof setTimeout> | null = null;
  private autoRunning = false;
  private autoStopped = true;

  constructor(dbPath?: string) {
    this.dbPath = dbPath;
    this.quotas = dbPath ? new QuotaStore(dbPath) : quotaStore;
    this.providers = dbPath ? new ProviderManager(dbPath) : providerManager;
  }

  /** True when DAILY_AUTO_PRODUCE=1/true (background loop). */
  static autoProduceEnabled(): boolean {
    const v = (process.env.DAILY_AUTO_PRODUCE || "").trim().toLowerCase();
    return v === "1" || v === "true" || v === "yes" || v === "on";
  }

  static autoIntervalMs(): number {
    const n = Number(process.env.DAILY_AUTO_INTERVAL_MS || 1_800_000); // 30m
    // Reject NaN / sub-minute (busy-loop risk) — fail closed to 30m default.
    if (!Number.isFinite(n) || n < 60_000) return 1_800_000;
    return Math.floor(n);
  }

  /** Resolve loop interval; reject NaN / sub-minute overrides. */
  static resolveAutoIntervalMs(overrideMs?: number): number {
    if (typeof overrideMs === "number" && Number.isFinite(overrideMs) && overrideMs >= 60_000) {
      return overrideMs;
    }
    return DailyQuotaScheduler.autoIntervalMs();
  }

  isAutoLoopActive(): boolean {
    return this.autoTimer != null;
  }

  /**
   * Background daily produce. Skips ticks when paused / quota exhausted
   * (runBatch already pauses on 429/402/exhausted). Does not publish.
   */
  startAutoLoop(opts?: { intervalMs?: number; language?: string }): void {
    if (this.autoTimer || this.autoBootTimer) return;
    this.autoStopped = false;
    const intervalMs = DailyQuotaScheduler.resolveAutoIntervalMs(opts?.intervalMs);
    const language = opts?.language || process.env.DAILY_AUTO_LANGUAGE || "vi";
    logger.info("Daily auto produce loop started", { intervalMs, language });
    const tick = async () => {
      if (this.autoStopped || this.autoRunning) return;
      this.autoRunning = true;
      try {
        const plan = await this.plan();
        if (!plan.canProduce) {
          logger.info("Daily auto tick skipped", {
            reason: plan.reason,
            paused: plan.paused,
            remaining: plan.remaining,
          });
          return;
        }
        const result = await this.runBatch(1, language);
        if (result.skippedReason) {
          logger.info("Daily auto tick paused/skipped", {
            skippedReason: result.skippedReason,
            paused: result.plan.paused,
          });
        } else {
          logger.info("Daily auto tick produced", {
            count: result.produced.length,
            jobIds: result.results.map((r) => r.jobId),
          });
        }
      } catch (e) {
        if (this.autoStopped) return;
        logger.error("Daily auto tick failed", {
          error: e instanceof Error ? e.message : String(e),
        });
      } finally {
        this.autoRunning = false;
      }
    };
    // First tick after a short delay so server can finish boot
    this.autoBootTimer = setTimeout(() => {
      this.autoBootTimer = null;
      void tick();
    }, 15_000);
    if (typeof this.autoBootTimer.unref === "function") this.autoBootTimer.unref();
    this.autoTimer = setInterval(() => void tick(), intervalMs);
    if (typeof this.autoTimer.unref === "function") this.autoTimer.unref();
  }

  stopAutoLoop(): void {
    this.autoStopped = true;
    if (this.autoBootTimer) {
      clearTimeout(this.autoBootTimer);
      this.autoBootTimer = null;
    }
    if (this.autoTimer) {
      clearInterval(this.autoTimer);
      this.autoTimer = null;
    }
    logger.info("Daily auto produce loop stopped");
  }

  /** Sticky daily pause + stop background auto loop. Does not require AuthZ (caller gates). */
  async pause(): Promise<SchedulerPlan> {
    this.quotas.setDailyPaused(true);
    this.stopAutoLoop();
    return this.plan();
  }

  softCaps(): SchedulerSoftCaps {
    return {
      freellmImageDailyLimit: freeLlmImageDailyLimit(),
      freellmImageNearRemaining: freeLlmImageNearRemaining(),
      pollinations402CooldownSec: 120,
      note: "See docs/FREE_IMAGE_SOFT_CAPS.md — free_only, never paid",
    };
  }

  async plan(): Promise<SchedulerPlan> {
    this.quotas.ensureDailyRow();
    this.quotas.assertZeroSpend();
    this.quotas.clearExpiredCooldowns();
    // Keep FreeLLM soft cap aligned with env (default 10) so inflated DB values cannot hide exhaustion.
    this.quotas.ensureLimit("freellmapi", "image", freeLlmImageDailyLimit());
    const daily = this.quotas.getDailyOutput();
    const board = await this.providers.getStatusBoard();
    const readyProviders = board.providers.filter((p) => p.status === "ready").map((p) => p.id);
    const blockedProviders = board.providers
      .filter((p) => p.status !== "ready")
      .map((p) => `${p.id}:${p.status}`);

    const remaining = this.quotas.getEffectiveRemaining();
    let canProduce = !daily.paused && remaining > 0;
    let reason: string | undefined;

    // Local free fallbacks: ffmpeg stills + Edge/SAPI TTS keep $0 production alive
    // even when FreeLLM/Pollinations are cooling down after 429/402.
    const hasCompose = readyProviders.includes("ffmpeg_local");
    const hasImage =
      readyProviders.includes("pollinations") ||
      readyProviders.includes("ffmpeg_local") ||
      readyProviders.includes("freellmapi") ||
      readyProviders.includes("local_svg");
    const hasTts =
      readyProviders.includes("edge_tts") ||
      readyProviders.includes("sapi_tts") ||
      readyProviders.includes("freellmapi");
    const freeFallbacksReady = hasCompose && hasImage && hasTts;

    if (!freeFallbacksReady) {
      // Soft-block this tick only — do NOT sticky-pause the day.
      // Transient provider-board blips (or FreeLLM/Pollinations cooldown) must not
      // freeze $0 production once ffmpeg_local / local_svg / edge_tts return.
      canProduce = false;
      reason = "Missing ready free providers for image/tts/compose";
    } else if (daily.produced >= daily.target) {
      // Sticky pause only when the day is actually done — never because in-flight
      // reservations temporarily drive getEffectiveRemaining() to 0.
      canProduce = false;
      reason = "Daily target reached — POST /api/scheduler/daily/resume with extendBy";
      this.quotas.setDailyPaused(true);
    } else if (remaining <= 0) {
      // produced < target but in-flight slots fill the gap — soft-block this tick only.
      canProduce = false;
      reason = "In-flight production holding daily slots";
    } else if (daily.paused) {
      // Sticky pause from earlier quota events — keep blocked until explicit resume.
      canProduce = false;
      reason = "Paused";
    }

    return {
      target: this.quotas.getDailyOutput().target,
      remaining: this.quotas.getEffectiveRemaining(),
      paused: this.quotas.getDailyOutput().paused,
      spentCents: daily.spentCents,
      readyProviders,
      blockedProviders,
      canProduce,
      reason,
      softCaps: this.softCaps(),
    };
  }

  /**
   * Clear pause when under daily target. Pass `extendBy` to raise target and resume
   * after a full day (produced >= target) without waiting for midnight.
   */
  async resume(opts?: { extendBy?: number }): Promise<SchedulerPlan> {
    const daily = this.quotas.getDailyOutput();
    const extendRaw = opts?.extendBy;
    const extendBy =
      typeof extendRaw === "number" && Number.isFinite(extendRaw) && extendRaw > 0
        ? Math.floor(extendRaw)
        : 0;
    if (extendBy > 0) {
      this.quotas.extendDailyTarget(extendBy);
    } else if (daily.produced < daily.target) {
      this.quotas.setDailyPaused(false);
    } else if (daily.produced >= daily.target) {
      // At cap with no extend — leave paused; plan() explains how to continue.
      this.quotas.setDailyPaused(true);
    }
    return this.plan();
  }

  /** Reset today's daily video counter to 0, clear pause + provider cooldowns, and return fresh plan. */
  async resetDay(): Promise<SchedulerPlan> {
    this.quotas.resetDailyWindow();
    return this.plan();
  }

  pickTopic(index?: number): string {
    if (index === undefined) {
      try {
        const db = getDb(this.dbPath);
        const priors = loadPriorProductions(db, { limit: 40 }).map((r) => r.topic);
        if (priors.length > 0) {
          const fresh = pickFreshTopic(DEFAULT_TOPICS_VI, priors);
          if (fresh) return fresh;
        }
      } catch {
        // fallback to deterministic rotation below
      }
    }
    const produced = this.quotas.getDailyOutput().produced;
    const iRaw = index ?? produced;
    const i =
      typeof iRaw === "number" && Number.isFinite(iRaw) && iRaw >= 0
        ? Math.floor(iRaw)
        : Number.isFinite(produced) && produced >= 0
          ? Math.floor(produced)
          : 0;
    return DEFAULT_TOPICS_VI[i % DEFAULT_TOPICS_VI.length];
  }

  /**
   * Produce up to `count` videos within free quotas. Never switches to paid.
   * Pauses when plan.canProduce is false or quota/429/402 exhaustion hits.
   */
  async runBatch(count = 1, language = "vi"): Promise<{
    produced: string[];
    results: Array<{ topic: string; outputPath: string; jobId: string; providersUsed: Record<string, string> }>;
    skippedReason?: string;
    plan: SchedulerPlan;
  }> {
    const produced: string[] = [];
    const results: Array<{
      topic: string;
      outputPath: string;
      jobId: string;
      providersUsed: Record<string, string>;
    }> = [];
    let plan = await this.plan();
    if (!plan.canProduce) {
      return { produced, results, skippedReason: plan.reason, plan };
    }

    const pipeline = new FreeProductionPipeline(this.dbPath);
    const countSafe =
      typeof count === "number" && Number.isFinite(count) && count > 0 ? Math.floor(count) : 1;
    const remainingSafe =
      typeof plan.remaining === "number" && Number.isFinite(plan.remaining) && plan.remaining > 0
        ? Math.floor(plan.remaining)
        : 0;
    const n = Math.min(countSafe, remainingSafe);
    for (let i = 0; i < n; i++) {
      plan = await this.plan();
      if (!plan.canProduce) {
        return { produced, results, skippedReason: plan.reason, plan };
      }
      const topic = this.pickTopic();
      try {
        const result = await pipeline.produce({
          topic,
          language,
          styleHint: "faceless vertical bright",
          preferPollinations: true,
          userId: "daily-scheduler",
        });
        produced.push(result.outputPath);
        results.push({
          topic,
          outputPath: result.outputPath,
          jobId: result.jobId,
          providersUsed: result.providersUsed,
        });
        logger.info("Scheduler produced video", {
          outputPath: result.outputPath,
          providers: result.providersUsed,
          agents: result.agents?.filter((a) => a.status === "ran").map((a) => a.agent),
        });
      } catch (e) {
        const msg = e instanceof Error ? e.message : String(e);
        logger.error("Scheduler production failed", { error: msg });
        // Only sticky-pause the whole day when free fallbacks are gone or daily target is done.
        // Single-provider FreeLLM/Pollinations 429/402 must not freeze $0 production
        // while ffmpeg_local / local_svg / edge_tts remain ready.
        if (QUOTA_EXHAUST_RE.test(msg) || /Daily target reached/i.test(msg)) {
          plan = await this.plan();
          const fallbacksStillReady =
            plan.readyProviders.includes("ffmpeg_local") &&
            (plan.readyProviders.includes("local_svg") ||
              plan.readyProviders.includes("ffmpeg_local") ||
              plan.readyProviders.includes("pollinations") ||
              plan.readyProviders.includes("freellmapi")) &&
            (plan.readyProviders.includes("edge_tts") ||
              plan.readyProviders.includes("sapi_tts") ||
              plan.readyProviders.includes("freellmapi"));
          const targetDone = plan.remaining <= 0;
          if (targetDone || !fallbacksStillReady || /Daily target reached|Missing ready/i.test(msg)) {
            this.quotas.setDailyPaused(true);
            plan = await this.plan();
            return { produced, results, skippedReason: msg, plan };
          }
          logger.info("Quota-like error ignored for daily pause — free fallbacks still ready", {
            error: msg.slice(0, 200),
            readyProviders: plan.readyProviders,
          });
          return { produced, results, skippedReason: msg, plan };
        }
        throw e;
      }
    }
    plan = await this.plan();
    return { produced, results, plan };
  }
}

export const dailyQuotaScheduler = new DailyQuotaScheduler();
