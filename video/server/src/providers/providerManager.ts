import {
  PROVIDER_CATALOG,
  type MediaCapability,
  type ProviderCatalogEntry,
  type ProviderHealthStatus,
} from "./providerCatalog.js";
import {
  assertCostAllowed,
  isCostTierAllowed,
  resolveCostMode,
  type CostMode,
  PaidServiceRejectedError,
} from "./costPolicy.js";
import {
  isUsableSecret,
  isRateLimitedError,
  cooldownMsForProviderError,
  redactSecrets,
} from "./providerUtils.js";
import { QuotaStore, quotaStore } from "./quotaStore.js";
import { ollamaHealth, ollamaChat } from "./adapters/ollamaAdapter.js";
import { pollinationsHealth, pollinationsGenerateImage } from "./adapters/pollinationsAdapter.js";
import { edgeTtsHealth, edgeTtsSynthesize } from "./adapters/edgeTtsAdapter.js";
import { sapiTtsSynthesize } from "./adapters/sapiTtsAdapter.js";
import {
  freeLlmListModels,
  isFreeLlmConfigured,
  freeLlmChat,
  freeLlmImageGenerate,
  freeLlmSpeech,
} from "./adapters/freeLlmApiAdapter.js";
import { ffmpegHealth, ffmpegMakeStill, ffmpegMakeTone } from "./adapters/localFfmpegAssets.js";
import { logger } from "../utils/logger.js";

export interface ProviderStatusView {
  id: string;
  name: string;
  capabilities: MediaCapability[];
  costTier: string;
  auth: string;
  status: ProviderHealthStatus;
  keyConfigured: boolean;
  keyFingerprint: string | null;
  baseUrl: string;
  freeQuotaNotes: string;
  remainingQuotaHint: string | null;
  lastSuccessAt: string | null;
  lastError: string | null;
  docsUrl: string;
  onboarding?: string;
  allowedUnderCostMode: boolean;
}

function keyFingerprint(value?: string | null): string | null {
  if (!isUsableSecret(value)) return null;
  const v = value!.trim();
  if (v.length <= 8) return "****";
  return `${v.slice(0, 4)}…${v.slice(-4)}`;
}

function resolveBaseUrl(entry: ProviderCatalogEntry): string {
  if (entry.baseUrlEnv && process.env[entry.baseUrlEnv]) {
    return process.env[entry.baseUrlEnv]!.replace(/\/$/, "");
  }
  return entry.defaultBaseUrl;
}

function keyConfigured(entry: ProviderCatalogEntry): boolean {
  if (entry.auth === "none" || entry.auth === "local_binary") {
    return true; // not a cloud key — health decides readiness
  }
  if (!entry.keyEnv) return false;
  return isUsableSecret(process.env[entry.keyEnv]);
}

export class ProviderManager {
  readonly costMode: CostMode;
  private quotas: QuotaStore;

  constructor(dbPath?: string) {
    this.costMode = resolveCostMode();
    this.quotas = dbPath ? new QuotaStore(dbPath) : quotaStore;
  }

  listCatalog(): ProviderCatalogEntry[] {
    return PROVIDER_CATALOG;
  }

  /** Prefer free providers for a capability; paid ones omitted under free_only. */
  candidatesFor(capability: MediaCapability): ProviderCatalogEntry[] {
    return PROVIDER_CATALOG.filter(
      (p) =>
        p.capabilities.includes(capability) &&
        isCostTierAllowed(p.costTier, this.costMode) &&
        !p.paidByDefault
    );
  }

  async healthCheck(providerId: string): Promise<ProviderHealthStatus> {
    const entry = PROVIDER_CATALOG.find((p) => p.id === providerId);
    if (!entry) return "unverified";
    if (!isCostTierAllowed(entry.costTier, this.costMode)) return "disabled";

    switch (providerId) {
      case "freellmapi": {
        if (!isFreeLlmConfigured()) return "needs_key";
        const models = await freeLlmListModels(true);
        if (!models.ok) return models.error === "needs_key" ? "needs_key" : "unhealthy";
        if (models.models.length === 0) return "exhausted";
        return "ready";
      }
      case "ollama": {
        const h = await ollamaHealth();
        return h.ok ? "ready" : "unhealthy";
      }
      case "pollinations": {
        const h = await pollinationsHealth();
        return h.ok ? "ready" : "unhealthy";
      }
      case "edge_tts": {
        const h = await edgeTtsHealth();
        return h.ok ? "ready" : "unhealthy";
      }
      case "sapi_tts":
        return process.platform === "win32" ? "ready" : "disabled";
      case "ffmpeg_local": {
        const h = await ffmpegHealth();
        return h.ok ? "ready" : "unhealthy";
      }
      case "openai":
      case "elevenlabs":
        if (!keyConfigured(entry)) return "needs_key";
        return "disabled"; // paid/trial blocked unless cost mode allows
      case "gemini":
        if (!keyConfigured(entry)) return "needs_registration";
        return this.costMode === "free_only" ? "disabled" : "unverified";
      default:
        return "unverified";
    }
  }

  async getStatusBoard(): Promise<{
    costMode: CostMode;
    daily: ReturnType<QuotaStore["getDailyOutput"]>;
    providers: ProviderStatusView[];
  }> {
    const providers: ProviderStatusView[] = [];
    for (const entry of PROVIDER_CATALOG) {
      const status = await this.healthCheck(entry.id);
      const caps = entry.capabilities;
      const q = this.quotas.getProviderQuota(entry.id, caps[0] || "chat");
      const configured = keyConfigured(entry);
      const remaining =
        q.limitValue != null ? String(Math.max(0, q.limitValue - q.used)) : null;

      providers.push({
        id: entry.id,
        name: entry.name,
        capabilities: entry.capabilities,
        costTier: entry.costTier,
        auth: entry.auth,
        status,
        keyConfigured: configured,
        keyFingerprint: entry.keyEnv ? keyFingerprint(process.env[entry.keyEnv]) : null,
        baseUrl: resolveBaseUrl(entry),
        freeQuotaNotes: entry.freeQuotaNotes,
        remainingQuotaHint: remaining,
        lastSuccessAt: q.lastSuccessAt,
        lastError: q.lastError,
        docsUrl: entry.docsUrl,
        onboarding: entry.onboarding,
        allowedUnderCostMode: isCostTierAllowed(entry.costTier, this.costMode),
      });
    }

    this.quotas.assertZeroSpend();
    return {
      costMode: this.costMode,
      daily: this.quotas.getDailyOutput(),
      providers,
    };
  }

  async generateScript(topic: string, language: string): Promise<{
    script: string;
    provider: string;
    model?: string;
  }> {
    const order = ["freellmapi", "ollama"];
    let lastErr: unknown;
    for (const id of order) {
      try {
        assertCostAllowed(id, PROVIDER_CATALOG.find((p) => p.id === id)!.costTier, this.costMode);
        if (this.quotas.isInCooldown(id, "script") || this.quotas.isExhausted(id, "script")) continue;
        const status = await this.healthCheck(id);
        if (status !== "ready") continue;

        const prompt =
          language.startsWith("vi")
            ? `Viết kịch bản video TikTok ngắn (45-70 từ) bằng tiếng Việt về chủ đề: ${topic}. Chỉ trả về nội dung lời thoại, không giải thích.`
            : `Write a short TikTok voiceover script (45-70 words) about: ${topic}. Return only the spoken lines.`;

        if (id === "freellmapi") {
          const r = await freeLlmChat([{ role: "user", content: prompt }]);
          this.quotas.recordSuccess(id, "script");
          return { script: r.content, provider: id, model: r.model };
        }
        if (id === "ollama") {
          const r = await ollamaChat([{ role: "user", content: prompt }]);
          this.quotas.recordSuccess(id, "script");
          return { script: r.content, provider: id, model: r.model };
        }
      } catch (e) {
        lastErr = e;
        this.quotas.recordFailure(id, "script", e instanceof Error ? e.message : String(e), 30_000);
        logger.warn("script provider failed", { id, error: e instanceof Error ? e.message : String(e) });
      }
    }

    // Deterministic free local fallback (still $0) — not a mock success claim for cloud
    const fallback =
      language.startsWith("vi")
        ? `Xin chào! Hôm nay nói về ${topic}. Ba ý nhanh: bắt đầu đơn giản, thực hành mỗi ngày, và chia sẻ kết quả. Theo dõi để xem phần tiếp theo!`
        : `Hey! Quick take on ${topic}: start simple, practice daily, share your progress. Follow for part two!`;
    this.quotas.recordSuccess("ffmpeg_local", "script");
    logger.warn("Using deterministic local script fallback", {
      reason: lastErr instanceof Error ? lastErr.message : String(lastErr || "none ready"),
    });
    return { script: fallback, provider: "local_template", model: "template-v1" };
  }

  /**
   * Free image chain under free_only: FreeLLM/NovAI → Pollinations → FFmpeg still.
   * On 429/402/quota: no paid fallback; long cooldown on the failing provider; continue.
   */
  async generateSceneImage(
    prompt: string,
    outPath: string
  ): Promise<{ localPath: string; provider: string }> {
    // Never include paid OpenAI ImageProvider here — free_only must stay $0.
    const order = ["freellmapi", "pollinations", "ffmpeg_local"];
    let lastErr: unknown;
    for (const id of order) {
      try {
        const entry = PROVIDER_CATALOG.find((p) => p.id === id)!;
        assertCostAllowed(id, entry.costTier, this.costMode);
        if (this.quotas.isInCooldown(id, "image") || this.quotas.isExhausted(id, "image")) {
          logger.info("image provider skipped (cooldown/exhausted)", { id });
          continue;
        }
        const status = await this.healthCheck(id);
        // Always allow ffmpeg_local as last-resort still even if health probe flaky
        if (status !== "ready" && id !== "ffmpeg_local") {
          logger.info("image provider skipped (not ready)", { id, status });
          continue;
        }

        if (id === "freellmapi" && isFreeLlmConfigured()) {
          const r = await freeLlmImageGenerate(prompt, outPath);
          this.quotas.recordSuccess(id, "image");
          return { localPath: r.localPath, provider: id };
        }
        if (id === "freellmapi") {
          continue; // configured=false — try next free provider
        }
        if (id === "pollinations") {
          const r = await pollinationsGenerateImage(prompt, outPath);
          this.quotas.recordSuccess(id, "image");
          return { localPath: r.localPath, provider: id };
        }
        if (id === "ffmpeg_local") {
          const p = await ffmpegMakeStill(outPath, { label: prompt.slice(0, 32) });
          this.quotas.recordSuccess(id, "image");
          return { localPath: p, provider: id };
        }
      } catch (e) {
        lastErr = e;
        const msg = e instanceof Error ? e.message : String(e);
        const cool = cooldownMsForProviderError(e, 60_000);
        this.quotas.recordFailure(id, "image", msg, cool);
        logger.warn("image provider failed, trying next free fallback", {
          id,
          rateLimited: isRateLimitedError(e),
          cooldownMs: cool,
          error: msg.slice(0, 200),
        });
      }
    }
    throw lastErr instanceof Error ? lastErr : new Error("All image providers failed");
  }

  async generateVoice(
    text: string,
    outPath: string,
    language: string
  ): Promise<{ localPath: string; provider: string }> {
    const order = ["freellmapi", "edge_tts", "sapi_tts"];
    let lastErr: unknown;
    for (const id of order) {
      try {
        const entry = PROVIDER_CATALOG.find((p) => p.id === id)!;
        assertCostAllowed(id, entry.costTier, this.costMode);
        if (this.quotas.isInCooldown(id, "tts") || this.quotas.isExhausted(id, "tts")) continue;
        const status = await this.healthCheck(id);
        if (status !== "ready") continue;

        if (id === "freellmapi" && isFreeLlmConfigured()) {
          const r = await freeLlmSpeech(text, outPath);
          this.quotas.recordSuccess(id, "tts");
          return { localPath: r.localPath, provider: id };
        }
        if (id === "edge_tts") {
          const r = await edgeTtsSynthesize(text, outPath, language);
          this.quotas.recordSuccess(id, "tts");
          return { localPath: r.localPath, provider: id };
        }
        if (id === "sapi_tts") {
          const r = await sapiTtsSynthesize(text, outPath);
          this.quotas.recordSuccess(id, "tts");
          return { localPath: r.localPath, provider: id };
        }
      } catch (e) {
        lastErr = e;
        this.quotas.recordFailure(id, "tts", e instanceof Error ? e.message : String(e), 60_000);
      }
    }
    throw lastErr instanceof Error ? lastErr : new Error("All TTS providers failed");
  }

  async generateBackgroundAudio(outPath: string, durationSec: number): Promise<{ localPath: string; provider: string }> {
    assertCostAllowed("ffmpeg_local", "free_local", this.costMode);
    const p = await ffmpegMakeTone(outPath, durationSec);
    this.quotas.recordSuccess("ffmpeg_local", "music");
    return { localPath: p, provider: "ffmpeg_local" };
  }

  rejectPaidOrThrow(providerId: string): void {
    const entry = PROVIDER_CATALOG.find((p) => p.id === providerId);
    if (!entry) throw new Error(`Unknown provider ${providerId}`);
    assertCostAllowed(providerId, entry.costTier, this.costMode);
  }

  safeLogEnv(): Record<string, string> {
    return redactSecrets({
      COST_MODE: this.costMode,
      FREELLM_BASE_URL: process.env.FREELLM_BASE_URL || "",
      FREELLM_API_KEY: process.env.FREELLM_API_KEY || "",
      OPENAI_API_KEY: process.env.OPENAI_API_KEY || "",
    }) as Record<string, string>;
  }
}

export const providerManager = new ProviderManager();
export { PaidServiceRejectedError };
