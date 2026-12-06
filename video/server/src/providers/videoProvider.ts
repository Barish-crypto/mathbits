import { logger } from "../utils/logger.js";
import { positiveIntOr } from "../utils/finiteNumber.js";
import {
  isUsableSecret,
  ProviderNotConfiguredError,
  resolveProviderMode,
  withRetryAndTimeout,
  type ProviderMode,
} from "./providerUtils.js";

export interface VideoResult {
  url: string;
  provider: string;
  model: string;
  jobId: string;
  mode: ProviderMode;
}

export class VideoProvider {
  private baseUrl = process.env.VIDEO_BASE_URL || "";
  private apiKey = process.env.VIDEO_API_KEY || "";
  private model = process.env.VIDEO_MODEL || "default";
  private mode: ProviderMode;

  constructor() {
    this.mode = resolveProviderMode("VIDEO_PROVIDER");
  }

  getMode(): ProviderMode {
    return this.mode;
  }

  isConfigured(): boolean {
    return isUsableSecret(this.apiKey) && isUsableSecret(this.baseUrl);
  }

  async generate(prompt: string, imageUrl?: string): Promise<VideoResult> {
    if (this.mode === "mock") {
      logger.warn("VideoProvider explicit mock", { prompt: prompt.substring(0, 50) });
      const jobId = `mock-job-${Date.now()}`;
      return {
        url: `mock://video-${jobId}.mp4`,
        provider: "mock",
        model: this.model,
        jobId,
        mode: "mock",
      };
    }

    if (!this.isConfigured()) {
      throw new ProviderNotConfiguredError(
        "video",
        "VIDEO_API_KEY/VIDEO_BASE_URL missing/placeholder. Set real values or VIDEO_PROVIDER=mock."
      );
    }

    logger.info("VideoProvider generate", { mode: "real", model: this.model });
    return withRetryAndTimeout(
      async (signal) => {
        const response = await fetch(`${this.baseUrl}/generate`, {
          method: "POST",
          headers: {
            Authorization: `Bearer ${this.apiKey}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            prompt,
            imageUrl,
            model: this.model,
          }),
          signal,
        });

        if (!response.ok) {
          throw new Error(`Video API error: ${response.status} ${response.statusText}`);
        }

        const data = (await response.json()) as { url?: string; jobId?: string };
        if (!data.url || !data.jobId) {
          throw new Error("Video API error: missing url/jobId");
        }

        return {
          url: data.url,
          provider: "video-api",
          model: this.model,
          jobId: data.jobId,
          mode: "real" as const,
        };
      },
      {
        retries: positiveIntOr(process.env.VIDEO_RETRIES, 2),
        timeoutMs: positiveIntOr(process.env.VIDEO_TIMEOUT_MS, 90_000),
        label: "video:generate",
      }
    );
  }

  async pollStatus(jobId: string): Promise<{ status: string; url?: string; mode: ProviderMode }> {
    if (this.mode === "mock") {
      return { status: "completed", url: `mock://video-${jobId}.mp4`, mode: "mock" };
    }

    if (!this.isConfigured()) {
      throw new ProviderNotConfiguredError(
        "video",
        "Cannot poll video status without credentials. Set VIDEO_* or VIDEO_PROVIDER=mock."
      );
    }

    return withRetryAndTimeout(
      async (signal) => {
        const response = await fetch(`${this.baseUrl}/status/${jobId}`, {
          headers: { Authorization: `Bearer ${this.apiKey}` },
          signal,
        });
        if (!response.ok) {
          throw new Error(`Video status error: ${response.status}`);
        }
        const data = (await response.json()) as { status?: string; url?: string };
        return { status: data.status || "unknown", url: data.url, mode: "real" as const };
      },
      {
        retries: positiveIntOr(process.env.VIDEO_RETRIES, 1),
        timeoutMs: positiveIntOr(process.env.VIDEO_TIMEOUT_MS, 30_000),
        label: "video:status",
      }
    );
  }
}

export const videoProvider = new VideoProvider();
