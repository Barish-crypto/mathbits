import { logger } from "../utils/logger.js";
import { positiveIntOr } from "../utils/finiteNumber.js";
import {
  isUsableSecret,
  ProviderNotConfiguredError,
  resolveProviderMode,
  withRetryAndTimeout,
  type ProviderMode,
} from "./providerUtils.js";

export interface ImageResult {
  url: string;
  provider: string;
  model: string;
  mode: ProviderMode;
}

export class ImageProvider {
  private baseUrl = process.env.IMAGE_BASE_URL || "https://api.openai.com/v1";
  private apiKey = process.env.IMAGE_API_KEY || "";
  private model = process.env.IMAGE_MODEL || "dall-e-3";
  private mode: ProviderMode;

  constructor() {
    this.mode = resolveProviderMode("IMAGE_PROVIDER");
  }

  getMode(): ProviderMode {
    return this.mode;
  }

  isConfigured(): boolean {
    return isUsableSecret(this.apiKey);
  }

  async generate(
    prompt: string,
    size: "1024x1024" | "1792x1024" | "1024x1792" = "1024x1792"
  ): Promise<ImageResult> {
    if (this.mode === "mock") {
      logger.warn("ImageProvider explicit mock", { prompt: prompt.substring(0, 50) });
      return {
        url: `mock://image-${Date.now()}.png`,
        provider: "mock",
        model: this.model,
        mode: "mock",
      };
    }

    if (!this.isConfigured()) {
      throw new ProviderNotConfiguredError(
        "image",
        "IMAGE_API_KEY missing/placeholder. Set a real key or IMAGE_PROVIDER=mock."
      );
    }

    logger.info("ImageProvider generate", { mode: "real", model: this.model, size });
    return withRetryAndTimeout(
      async (signal) => {
        const response = await fetch(`${this.baseUrl}/images/generations`, {
          method: "POST",
          headers: {
            Authorization: `Bearer ${this.apiKey}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            model: this.model,
            prompt,
            n: 1,
            size,
          }),
          signal,
        });

        if (!response.ok) {
          throw new Error(`Image API error: ${response.status} ${response.statusText}`);
        }

        const data = (await response.json()) as { data?: Array<{ url?: string }> };
        const url = data.data?.[0]?.url;
        if (!url) throw new Error("Image API error: missing image url");

        return {
          url,
          provider: "openai-compatible",
          model: this.model,
          mode: "real" as const,
        };
      },
      {
        retries: positiveIntOr(process.env.IMAGE_RETRIES, 2),
        timeoutMs: positiveIntOr(process.env.IMAGE_TIMEOUT_MS, 60_000),
        label: "image:generate",
      }
    );
  }
}

export const imageProvider = new ImageProvider();
