import { QuotaStore, quotaStore } from "../providers/quotaStore.js";
import { ProviderManager, providerManager } from "../providers/providerManager.js";
import { FreeProductionPipeline } from "../pipeline/freeProductionPipeline.js";
import {
  freeLlmImageDailyLimit,
  freeLlmImageNearRemaining,
} from "../providers/providerUtils.js";
import { logger } from "../utils/logger.js";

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

  constructor(dbPath?: string) {
    this.dbPath = dbPath;
    this.quotas = dbPath ? new QuotaStore(dbPath) : quotaStore;
    this.providers = dbPath ? new ProviderManager(dbPath) : providerManager;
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
    const daily = this.quotas.getDailyOutput();
    const board = await this.providers.getStatusBoard();
    const readyProviders = board.providers.filter((p) => p.status === "ready").map((p) => p.id);
    const blockedProviders = board.providers
      .filter((p) => p.status !== "ready")
      .map((p) => `${p.id}:${p.status}`);

    const remaining = Math.max(0, daily.target - daily.produced);
    let canProduce = !daily.paused && remaining > 0;
    let reason: string | undefined;

    const hasCompose = readyProviders.includes("ffmpeg_local");
    const hasImage =
      readyProviders.includes("pollinations") ||
      readyProviders.includes("ffmpeg_local") ||
      readyProviders.includes("freellmapi");
    const hasTts =
      readyProviders.includes("edge_tts") ||
      readyProviders.includes("sapi_tts") ||
      readyProviders.includes("freellmapi");

    if (!hasCompose || !hasImage || !hasTts) {
      canProduce = false;
      reason = "Missing ready free providers for image/tts/compose";
      this.quotas.setDailyPaused(true);
    } else if (daily.paused) {
      reason = "Paused";
    } else if (remaining <= 0) {
      canProduce = false;
      reason = "Daily target reached";
      this.quotas.setDailyPaused(true);
    }

    return {
      target: daily.target,
      remaining,
      paused: this.quotas.getDailyOutput().paused,
      spentCents: daily.spentCents,
      readyProviders,
      blockedProviders,
      canProduce,
      reason,
      softCaps: this.softCaps(),
    };
  }

  /** Clear pause when under daily target (manual resume). */
  resume(): SchedulerPlan | Promise<SchedulerPlan> {
    const daily = this.quotas.getDailyOutput();
    if (daily.produced < daily.target) {
      this.quotas.setDailyPaused(false);
    }
    return this.plan();
  }

  pickTopic(index?: number): string {
    const i = index ?? this.quotas.getDailyOutput().produced;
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
    const n = Math.min(count, plan.remaining);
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
        if (QUOTA_EXHAUST_RE.test(msg)) {
          this.quotas.setDailyPaused(true);
          plan = await this.plan();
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
