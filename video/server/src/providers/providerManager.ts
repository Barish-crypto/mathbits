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
  freeLlmImageDailyLimit,
  freeLlmImageEnabled,
  freeLlmImageNearRemaining,
  isNearQuota,
} from "./providerUtils.js";
import { QuotaStore, quotaStore } from "./quotaStore.js";
import { ollamaHealth, ollamaChat } from "./adapters/ollamaAdapter.js";
import { pollinationsHealth, pollinationsGenerateImage } from "./adapters/pollinationsAdapter.js";
import {
  edgeTtsHealth,
  edgeTtsSynthesize,
  isEdgeTtsCircuitOpen,
  cooldownMsForEdgeError,
  getEdgeTtsCircuitSnapshot,
} from "./adapters/edgeTtsAdapter.js";
import { sapiTtsSynthesize } from "./adapters/sapiTtsAdapter.js";
import {
  freeLlmListModels,
  isFreeLlmConfigured,
  freeLlmChat,
  freeLlmImageGenerate,
  freeLlmSpeech,
} from "./adapters/freeLlmApiAdapter.js";
import { ffmpegHealth, ffmpegMakeStill, ffmpegMakeTone } from "./adapters/localFfmpegAssets.js";
import { isPexelsConfigured, pexelsHealth } from "./adapters/pexelsAdapter.js";
import { isPixabayConfigured, pixabayHealth } from "./adapters/pixabayAdapter.js";
import { localSvgHealth, localSvgGenerate } from "./adapters/localSvgAdapter.js";
import { logger } from "../utils/logger.js";

export interface ProviderCapQuotaView {
  capability: string;
  used: number;
  limitValue: number | null;
  remaining: number | null;
  cooldownUntil: string | null;
  nearExhaustion: boolean;
  lastSuccessAt: string | null;
  lastError: string | null;
}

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
  quotas: ProviderCapQuotaView[];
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

    // Surface cooldown/exhausted from quota before live probes when relevant
    const primaryCap = entry.capabilities[0] || "chat";
    if (this.quotas.isInCooldown(providerId, primaryCap)) return "cooldown";
    if (providerId === "freellmapi" && this.quotas.isInCooldown(providerId, "image")) {
      // Image cooldown alone does not disable chat/tts — continue probe
    } else if (this.quotas.isExhausted(providerId, primaryCap)) {
      return "exhausted";
    }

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
        if (this.quotas.isInCooldown("pollinations", "image")) return "cooldown";
        const h = await pollinationsHealth();
        return h.ok ? "ready" : "unhealthy";
      }
      case "edge_tts": {
        if (isEdgeTtsCircuitOpen()) return "cooldown";
        const h = await edgeTtsHealth();
        return h.ok ? "ready" : "unhealthy";
      }
      case "sapi_tts":
        return process.platform === "win32" ? "ready" : "disabled";
      case "ffmpeg_local": {
        const h = await ffmpegHealth();
        return h.ok ? "ready" : "unhealthy";
      }
      case "local_svg": {
        const h = await localSvgHealth();
        return h.ok ? "ready" : "unhealthy";
      }
      case "pexels": {
        if (!isPexelsConfigured()) return "needs_key";
        if (this.quotas.isInCooldown("pexels", "image")) return "cooldown";
        if (this.quotas.isExhausted("pexels", "image")) return "exhausted";
        const h = await pexelsHealth();
        return h.ok ? "ready" : "unhealthy";
      }
      case "pixabay": {
        if (!isPixabayConfigured()) return "needs_key";
        if (this.quotas.isInCooldown("pixabay", "image")) return "cooldown";
        if (this.quotas.isExhausted("pixabay", "image")) return "exhausted";
        const h = await pixabayHealth();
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

  /**
   * Prefer Pollinations for image when FreeLLM is near daily quota, cooling down
   * after 429, exhausted, or last error was rate-limited — still free_only ($0).
   */
  shouldPreferPollinationsForImage(): boolean {
    this.quotas.ensureLimit("freellmapi", "image", freeLlmImageDailyLimit());
    const q = this.quotas.getProviderQuota("freellmapi", "image");
    if (this.quotas.isInCooldown("freellmapi", "image")) return true;
    if (this.quotas.isExhausted("freellmapi", "image")) return true;
    if (isNearQuota(q.used, q.limitValue, freeLlmImageNearRemaining())) return true;
    if (q.lastError && isRateLimitedError(q.lastError)) return true;
    return false;
  }

  /**
   * Free image chain under free_only — never includes paid providers.
   * Stock (Pexels/Pixabay) → Pollinations → optional FreeLLM image → local SVG → FFmpeg still.
   * FreeLLM image is opt-in (FREELLM_IMAGE=1); default chain does not need it.
   */
  resolveImageProviderOrder(): string[] {
    const stock: string[] = [];
    if (isPexelsConfigured()) stock.push("pexels");
    if (isPixabayConfigured()) stock.push("pixabay");
    const freellm = freeLlmImageEnabled() ? (["freellmapi"] as const) : [];
    if (!freellm.length || this.shouldPreferPollinationsForImage()) {
      return [...stock, "pollinations", ...freellm, "local_svg", "ffmpeg_local"];
    }
    return [...stock, ...freellm, "pollinations", "local_svg", "ffmpeg_local"];
  }

  private buildCapQuotas(entry: ProviderCatalogEntry): ProviderCapQuotaView[] {
    if (entry.id === "freellmapi" && entry.capabilities.includes("image")) {
      this.quotas.ensureLimit("freellmapi", "image", freeLlmImageDailyLimit());
    }
    return entry.capabilities.map((cap) => {
      const q = this.quotas.getProviderQuota(entry.id, cap);
      const remaining = q.limitValue != null ? Math.max(0, q.limitValue - q.used) : null;
      return {
        capability: cap,
        used: q.used,
        limitValue: q.limitValue,
        remaining,
        cooldownUntil: q.cooldownUntil,
        nearExhaustion: isNearQuota(q.used, q.limitValue),
        lastSuccessAt: q.lastSuccessAt,
        lastError: q.lastError,
      };
    });
  }

  async getStatusBoard(): Promise<{
    costMode: CostMode;
    daily: ReturnType<QuotaStore["getDailyOutput"]> & { remaining: number; inFlight: number };
    imageOrder: string[];
    preferPollinations: boolean;
    /** Edge TTS process-local soft-ban — prefer SAPI while open. */
    ttsCircuit: ReturnType<typeof getEdgeTtsCircuitSnapshot>;
    providers: ProviderStatusView[];
  }> {
    // Soft FreeLLM image cap so remaining is visible on the board
    this.quotas.ensureLimit("freellmapi", "image", freeLlmImageDailyLimit());

    const providers: ProviderStatusView[] = [];
    for (const entry of PROVIDER_CATALOG) {
      let status = await this.healthCheck(entry.id);
      const quotas = this.buildCapQuotas(entry);
      const imageQ = quotas.find((c) => c.capability === "image");
      // Prefer showing image cooldown on FreeLLM when image is the constrained media path
      if (
        entry.id === "freellmapi" &&
        status === "ready" &&
        imageQ?.cooldownUntil &&
        Number.isFinite(Date.parse(imageQ.cooldownUntil)) &&
        Date.parse(imageQ.cooldownUntil) > Date.now()
      ) {
        status = "cooldown";
      }
      const configured = keyConfigured(entry);
      const hintParts = quotas
        .filter((c) => c.limitValue != null)
        .map((c) => `${c.capability}:${c.remaining}/${c.limitValue}`);
      const primary =
        quotas.find((c) => c.capability === "image") ||
        quotas.find((c) => c.lastError || c.lastSuccessAt) ||
        quotas[0];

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
        remainingQuotaHint: hintParts.length > 0 ? hintParts.join(" · ") : null,
        quotas,
        lastSuccessAt: primary?.lastSuccessAt ?? null,
        lastError: primary?.lastError ?? null,
        docsUrl: entry.docsUrl,
        onboarding: entry.onboarding,
        allowedUnderCostMode: isCostTierAllowed(entry.costTier, this.costMode),
      });
    }

    this.quotas.assertZeroSpend();
    const daily = this.quotas.getDailyOutput();
    const preferPollinations = this.shouldPreferPollinationsForImage();
    const ttsCircuit = getEdgeTtsCircuitSnapshot();
    return {
      costMode: this.costMode,
      daily: {
        ...daily,
        inFlight: QuotaStore.getInFlightProduces(),
        remaining: this.quotas.getEffectiveRemaining(),
      },
      imageOrder: this.resolveImageProviderOrder(),
      preferPollinations,
      ttsCircuit,
      providers,
    };
  }

  async generateScript(
    topic: string,
    language: string,
    opts?: { research?: string }
  ): Promise<{
    script: string;
    provider: string;
    model?: string;
  }> {
    const order = ["freellmapi", "ollama"];
    let lastErr: unknown;
    const researchBit = (opts?.research || "").trim().slice(0, 400);
    for (const id of order) {
      try {
        assertCostAllowed(id, PROVIDER_CATALOG.find((p) => p.id === id)!.costTier, this.costMode);
        if (this.quotas.isInCooldown(id, "script") || this.quotas.isExhausted(id, "script")) continue;
        const status = await this.healthCheck(id);
        if (status !== "ready") continue;

        const prompt =
          language.startsWith("vi")
            ? `Viết kịch bản voiceover TikTok tiếng Việt (~55-90 từ, đọc khoảng 15-30 giây) về: ${topic}.
${researchBit ? `Dựa trên research: ${researchBit}\n` : ""}Cấu trúc 3 phần rõ: (1) HOOK câu mở gây chú ý (cụ thể, không generic), (2) BODY 1-2 mẹo/hành động cụ thể có số hoặc bước, (3) CTA follow/save ngắn.
Giọng nói tự nhiên như đang nói chuyện. Chỉ trả về lời thoại, không tiêu đề, không giải thích.`
            : `Write a TikTok voiceover (~55-90 words, ~15-30 seconds spoken) about: ${topic}.
${researchBit ? `Use this research: ${researchBit}\n` : ""}Structure: (1) specific HOOK (not generic), (2) BODY with 1-2 concrete tips/actions with numbers or steps, (3) short follow/save CTA.
Natural spoken tone. Return only spoken lines — no titles or explanations.`;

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
   * Free image chain: stock (if keyed) → Pollinations → optional FreeLLM → local SVG → FFmpeg still.
   * Solid color is last resort only — never the default full-scene visual.
   * FreeLLM image requires FREELLM_IMAGE=1. Never paid fallback.
   */
  async generateSceneImage(
    prompt: string,
    outPath: string,
    opts?: { preferPollinations?: boolean }
  ): Promise<{ localPath: string; provider: string }> {
    // Never include paid OpenAI ImageProvider here — free_only must stay $0.
    if (freeLlmImageEnabled()) {
      this.quotas.ensureLimit("freellmapi", "image", freeLlmImageDailyLimit());
    }
    const preferPollinations =
      opts?.preferPollinations === true ||
      !freeLlmImageEnabled() ||
      this.shouldPreferPollinationsForImage();
    // When caller forces preferPollinations, still keep SVG before solid
    const order = preferPollinations
      ? ([
          ...(isPexelsConfigured() ? ["pexels"] : []),
          ...(isPixabayConfigured() ? ["pixabay"] : []),
          "pollinations",
          ...(freeLlmImageEnabled() ? ["freellmapi"] : []),
          "local_svg",
          "ffmpeg_local",
        ] as string[])
      : this.resolveImageProviderOrder();
    logger.info("image provider order", {
      order,
      preferPollinations,
      freellmImage: freeLlmImageEnabled(),
      free_only: this.costMode === "free_only",
    });
    let lastErr: unknown;
    for (const id of order) {
      try {
        const entry = PROVIDER_CATALOG.find((p) => p.id === id);
        if (!entry) continue;
        assertCostAllowed(id, entry.costTier, this.costMode);
        if (this.quotas.isInCooldown(id, "image") || this.quotas.isExhausted(id, "image")) {
          logger.info("image provider skipped (cooldown/exhausted)", { id });
          continue;
        }
        if (id === "ffmpeg_local" || id === "local_svg") {
          // local last-resorts — proceed even if health probe flaky
        } else if (id === "freellmapi") {
          if (!freeLlmImageEnabled() || !isFreeLlmConfigured()) continue;
        } else if (id === "pexels" || id === "pixabay") {
          // Stock is resolved via VisualIntelligenceEngine; skip here to avoid double-fetch
          // when generateSceneImage is used as AI/local fallback only.
          continue;
        } else {
          const status = await this.healthCheck(id);
          if (status !== "ready") {
            logger.info("image provider skipped (not ready)", { id, status });
            continue;
          }
        }

        if (id === "freellmapi") {
          if (!freeLlmImageEnabled() || !isFreeLlmConfigured()) continue;
          const r = await freeLlmImageGenerate(prompt, outPath);
          this.quotas.recordSuccess(id, "image", freeLlmImageDailyLimit());
          return { localPath: r.localPath, provider: id };
        }
        if (id === "pollinations") {
          const r = await pollinationsGenerateImage(prompt, outPath);
          this.quotas.recordSuccess(id, "image");
          return { localPath: r.localPath, provider: id };
        }
        if (id === "local_svg") {
          const label = prompt
            .replace(/\b(bright|vertical|photoreal|no black|daylight|tiktok)\b/gi, " ")
            .replace(/\s+/g, " ")
            .trim()
            .slice(0, 40);
          const r = await localSvgGenerate(outPath, {
            label: label || prompt.slice(0, 32),
            intent: prompt.slice(0, 36),
            seed: prompt.slice(0, 64),
          });
          this.quotas.recordSuccess(id, "image");
          return { localPath: r.localPath, provider: id };
        }
        if (id === "ffmpeg_local") {
          // Bright labeled still — never black; used only after SVG/AI fail
          const label = prompt
            .replace(/\b(bright|vertical|photoreal|no black|daylight|tiktok)\b/gi, " ")
            .replace(/\s+/g, " ")
            .trim()
            .slice(0, 40);
          const p = await ffmpegMakeStill(outPath, { label: label || prompt.slice(0, 32) });
          this.quotas.recordSuccess(id, "image");
          return { localPath: p, provider: id };
        }
      } catch (e) {
        lastErr = e;
        const msg = e instanceof Error ? e.message : String(e);
        const cool =
          id === "pollinations" && /\b402\b/.test(msg)
            ? 120_000
            : cooldownMsForProviderError(e, 60_000);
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
    const { freeLlmSpeechFits } = await import("./adapters/freeLlmApiAdapter.js");
    // Edge first; SAPI before FreeLLM when text exceeds FreeLLM's ~500-char speech cap.
    const order = freeLlmSpeechFits(text)
      ? ["edge_tts", "freellmapi", "sapi_tts"]
      : ["edge_tts", "sapi_tts", "freellmapi"];
    let lastErr: unknown;
    for (const id of order) {
      try {
        const entry = PROVIDER_CATALOG.find((p) => p.id === id)!;
        assertCostAllowed(id, entry.costTier, this.costMode);
        if (this.quotas.isInCooldown(id, "tts") || this.quotas.isExhausted(id, "tts")) continue;
        const status = await this.healthCheck(id);
        if (status !== "ready") continue;

        if (id === "freellmapi" && isFreeLlmConfigured()) {
          if (!freeLlmSpeechFits(text)) continue;
          const r = await freeLlmSpeech(text, outPath);
          this.quotas.recordSuccess(id, "tts");
          return { localPath: r.localPath, provider: id };
        }
        if (id === "edge_tts") {
          if (isEdgeTtsCircuitOpen()) continue;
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
        const msg = e instanceof Error ? e.message : String(e);
        const cool = id === "edge_tts" ? cooldownMsForEdgeError(e) : 60_000;
        this.quotas.recordFailure(id, "tts", msg, cool);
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
