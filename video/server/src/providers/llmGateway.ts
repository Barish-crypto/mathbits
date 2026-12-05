import { logger } from "../utils/logger.js";
import {
  isUsableSecret,
  ProviderNotConfiguredError,
  resolveProviderMode,
  withRetryAndTimeout,
  type ProviderMode,
} from "./providerUtils.js";

export interface LLMMessage {
  role: "system" | "user" | "assistant";
  content: string;
}

export interface LLMResponse {
  content: string;
  tokensUsed: number;
  model: string;
  provider: string;
  mode: ProviderMode;
}

type ProviderConfig = { baseUrl: string; apiKey: string; defaultModel: string };

/** Simple process-local LLM call budget to avoid burning FreeLLM quota. */
class LlmRateBudget {
  private windowStart = Date.now();
  private count = 0;

  constructor(
    private readonly maxPerWindow = Number(process.env.LLM_RATE_LIMIT_PER_MIN || 30),
    private readonly windowMs = 60_000
  ) {}

  take(): void {
    const now = Date.now();
    if (now - this.windowStart >= this.windowMs) {
      this.windowStart = now;
      this.count = 0;
    }
    if (this.count >= this.maxPerWindow) {
      throw new Error(
        `LLM rate limit exceeded (${this.maxPerWindow}/min). Refusing call to protect quota (fail-closed).`
      );
    }
    this.count += 1;
  }
}

export class LLMGateway {
  private providers: Map<string, ProviderConfig> = new Map();
  private mode: ProviderMode;
  private preferredOrder: string[];
  private rateBudget = new LlmRateBudget();

  constructor() {
    this.mode = resolveProviderMode("LLM_PROVIDER");
    this.loadProviders();
    const preferred = (process.env.LLM_FALLBACK_ORDER || "freellmapi,openai,gemini")
      .split(",")
      .map((s) => s.trim().toLowerCase())
      .filter(Boolean);
    this.preferredOrder = preferred;
  }

  private loadProviders() {
    const openaiKey = process.env.OPENAI_API_KEY;
    const openaiUrl = process.env.OPENAI_BASE_URL || "https://api.openai.com/v1";
    if (isUsableSecret(openaiKey)) {
      this.providers.set("openai", {
        baseUrl: openaiUrl,
        apiKey: openaiKey!,
        defaultModel: process.env.OPENAI_MODEL || "gpt-4o",
      });
    }

    const geminiKey = process.env.GEMINI_API_KEY;
    if (isUsableSecret(geminiKey)) {
      this.providers.set("gemini", {
        baseUrl: process.env.GEMINI_BASE_URL || "https://generativelanguage.googleapis.com/v1beta/openai",
        apiKey: geminiKey!,
        defaultModel: process.env.GEMINI_MODEL || "gemini-1.5-pro",
      });
    }

    const freeLlmKey = process.env.FREELLM_API_KEY;
    const freeLlmUrl = process.env.FREELLM_BASE_URL || "https://freellmapi.com/v1";
    if (isUsableSecret(freeLlmKey)) {
      this.providers.set("freellmapi", {
        baseUrl: freeLlmUrl.replace(/\/$/, ""),
        apiKey: freeLlmKey!,
        defaultModel: process.env.FREELLM_MODEL || "gpt-4o-mini",
      });
    }
  }

  getMode(): ProviderMode {
    return this.mode;
  }

  listConfiguredProviders(): string[] {
    return [...this.providers.keys()];
  }

  isConfigured(provider?: string): boolean {
    if (provider) return this.providers.has(provider);
    return this.providers.size > 0;
  }

  private mockResponse(provider: string, model?: string): LLMResponse {
    logger.warn("LLMGateway returning explicit mock response", { provider, mode: "mock" });
    return {
      content: `[MOCK:${provider}] Simulated LLM response. Set LLM_PROVIDER=real and configure API keys for live calls.`,
      tokensUsed: 0,
      model: model || "mock-model",
      provider: "mock",
      mode: "mock",
    };
  }

  private async chatOnce(
    provider: string,
    config: ProviderConfig,
    messages: LLMMessage[],
    model: string | undefined,
    signal: AbortSignal
  ): Promise<LLMResponse> {
    const response = await fetch(`${config.baseUrl}/chat/completions`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${config.apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: model || config.defaultModel,
        messages,
        temperature: 0.7,
      }),
      signal,
    });

    if (!response.ok) {
      const error = await response.text();
      throw new Error(`API Error (${provider}): ${response.status} ${error}`);
    }

    const data = (await response.json()) as {
      choices?: Array<{ message?: { content?: string } }>;
      usage?: { total_tokens?: number };
      model?: string;
    };
    const content = data.choices?.[0]?.message?.content;
    if (!content) {
      throw new Error(`API Error (${provider}): empty completion content`);
    }

    return {
      content,
      tokensUsed: data.usage?.total_tokens || 0,
      model: data.model || model || config.defaultModel,
      provider,
      mode: "real",
    };
  }

  /**
   * Chat with an explicit provider, or auto-select via fallback order.
   * Mock mode only when LLM_PROVIDER/PROVIDER_MODE=mock.
   * Missing credentials in real mode throws (does not fake success).
   */
  async chat(provider: string | "auto", messages: LLMMessage[], model?: string): Promise<LLMResponse> {
    if (this.mode === "mock") {
      return this.mockResponse(provider === "auto" ? "auto" : provider, model);
    }

    // Fail-closed: never call live APIs without credentials; never soft-succeed.
    const candidates =
      provider === "auto"
        ? this.preferredOrder.filter((p) => this.providers.has(p))
        : this.providers.has(provider)
          ? [provider]
          : [];

    if (candidates.length === 0) {
      const wanted = provider === "auto" ? this.preferredOrder.join("|") : provider;
      throw new ProviderNotConfiguredError(
        `llm:${wanted}`,
        `No usable LLM credentials for "${wanted}". Configure FREELLM_API_KEY / OPENAI_API_KEY / GEMINI_API_KEY, or set LLM_PROVIDER=mock.`
      );
    }

    // Quota guard before any network call
    this.rateBudget.take();

    let lastError: unknown;
    for (const name of candidates) {
      const config = this.providers.get(name)!;
      try {
        logger.info("LLMGateway chat", { provider: name, mode: "real", model: model || config.defaultModel });
        const result = await withRetryAndTimeout(
          (signal) => this.chatOnce(name, config, messages, model, signal),
          {
            retries: Number(process.env.LLM_RETRIES || 2),
            timeoutMs: Number(process.env.LLM_TIMEOUT_MS || 30_000),
            label: `llm:${name}`,
          }
        );
        return result;
      } catch (e) {
        lastError = e;
        logger.warn("LLMGateway provider failed, trying fallback", {
          provider: name,
          error: e instanceof Error ? e.message : String(e),
        });
      }
    }

    throw lastError instanceof Error
      ? lastError
      : new Error(`All LLM providers failed for ${provider}`);
  }
}

export const llmGateway = new LLMGateway();
