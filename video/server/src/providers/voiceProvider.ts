import { logger } from "../utils/logger.js";
import fs from "node:fs";
import path from "node:path";
import { positiveIntOr } from "../utils/finiteNumber.js";
import {
  isUsableSecret,
  ProviderNotConfiguredError,
  resolveProviderMode,
  withRetryAndTimeout,
  type ProviderMode,
} from "./providerUtils.js";

export interface VoiceGenResult {
  audioUrl: string;
  localPath: string;
  subtitlePath?: string;
  provider: string;
  mode: ProviderMode;
}

export class VoiceProvider {
  private apiKey: string;
  private mode: ProviderMode;
  private voiceId: string;
  private baseUrl: string;

  constructor() {
    this.apiKey = process.env.VOICE_API_KEY || "";
    this.mode = resolveProviderMode("VOICE_PROVIDER");
    this.voiceId = process.env.VOICE_ID || "21m00Tcm4TlvDq8ikWAM";
    this.baseUrl = process.env.VOICE_BASE_URL || "https://api.elevenlabs.io/v1";
  }

  getMode(): ProviderMode {
    return this.mode;
  }

  isConfigured(): boolean {
    return isUsableSecret(this.apiKey);
  }

  async generate(text: string, jobId: string): Promise<VoiceGenResult> {
    if (this.mode === "mock") {
      logger.warn("VoiceProvider explicit mock", { jobId, chars: text.length });
      return {
        audioUrl: "mock://voice.mp3",
        localPath: path.join("outputs", jobId, "voiceover.mock.mp3"),
        provider: "mock",
        mode: "mock",
      };
    }

    if (!this.isConfigured()) {
      throw new ProviderNotConfiguredError(
        "voice",
        "VOICE_API_KEY missing/placeholder. Set a real key or VOICE_PROVIDER=mock."
      );
    }

    logger.info("VoiceProvider generate", { mode: "real", jobId, chars: text.length });
    return withRetryAndTimeout(
      async (signal) => {
        const response = await fetch(`${this.baseUrl}/text-to-speech/${this.voiceId}`, {
          method: "POST",
          headers: {
            "xi-api-key": this.apiKey,
            "Content-Type": "application/json",
            Accept: "audio/mpeg",
          },
          body: JSON.stringify({
            text,
            model_id: process.env.VOICE_MODEL || "eleven_multilingual_v2",
            voice_settings: { stability: 0.5, similarity_boost: 0.5 },
          }),
          signal,
        });

        if (!response.ok) {
          throw new Error(`Voice API Error: ${response.status}`);
        }

        const dir = path.join(process.cwd(), "outputs", jobId);
        if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
        const localPath = path.join(dir, "voiceover.mp3");
        const buffer = Buffer.from(await response.arrayBuffer());
        fs.writeFileSync(localPath, buffer);

        return {
          audioUrl: localPath,
          localPath,
          provider: "elevenlabs",
          mode: "real" as const,
        };
      },
      {
        retries: positiveIntOr(process.env.VOICE_RETRIES, 2),
        timeoutMs: positiveIntOr(process.env.VOICE_TIMEOUT_MS, 60_000),
        label: "voice:generate",
      }
    );
  }
}

export const voiceProvider = new VoiceProvider();
