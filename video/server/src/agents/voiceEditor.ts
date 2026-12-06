import fs from "node:fs";
import path from "node:path";
import { BaseAgent } from "./base.js";
import { AgentContext, VoiceAsset } from "./types.js";
import { estimateSpokenSec } from "./agentHelpers.js";
import { normalizeRequestedDurationSec } from "../pipeline/durationIntegrity.js";
import {
  buildVoiceSyncedSubtitles,
  sanitizeSpokenScript,
} from "../pipeline/subtitleTiming.js";
import { formatSrtTimestamp } from "../utils/srtTime.js";

export interface VoiceEditorInput {
  script: string;
  language: string;
  /** Target spoken length — never hardcode 30. */
  durationTargetSec?: number;
  workDir?: string;
  /**
   * Pre-resolved voice from Audio Intelligence — prefer over mock/live TTS.
   */
  liveVoice?: Partial<VoiceAsset> & { provider?: string; voiceId?: string };
  /** Force ProviderManager TTS when workDir set (default off in unit tests). */
  liveTts?: boolean;
}

export interface VoiceEditorOutput {
  voice: VoiceAsset;
  providerHints?: string[];
  subtitleCueCount?: number;
}

function agentTtsLiveEnabled(explicit?: boolean): boolean {
  if (explicit === true) return true;
  if (explicit === false) return false;
  const v = (process.env.AGENT_TTS || "").trim().toLowerCase();
  if (v === "off" || v === "0" || v === "mock") return false;
  if ((process.env.AGENT_LLM || "").trim().toLowerCase() === "off" && v !== "live") return false;
  return v === "live" || v === "1" || v === "on";
}

function writeSrt(
  cues: { text: string; startSec: number; endSec: number }[],
  srtPath: string
): void {
  const lines: string[] = [];
  cues.forEach((c, i) => {
    lines.push(String(i + 1));
    lines.push(`${formatSrtTimestamp(c.startSec)} --> ${formatSrtTimestamp(c.endSec)}`);
    lines.push(c.text);
    lines.push("");
  });
  fs.mkdirSync(path.dirname(srtPath), { recursive: true });
  fs.writeFileSync(srtPath, lines.join("\n"), "utf8");
}

export class VoiceEditorAgent extends BaseAgent<VoiceEditorInput, VoiceEditorOutput> {
  name = "VoiceEditorAgent";
  version = "1.2.0";
  timeoutMs = 120000;
  maxRetries = 2;

  protected async executeInternal(
    input: VoiceEditorInput,
    ctx: AgentContext
  ): Promise<VoiceEditorOutput> {
    const spoken = sanitizeSpokenScript(input.script) || input.script;
    const estimated = estimateSpokenSec(spoken);
    const requested =
      typeof input.durationTargetSec === "number" && Number.isFinite(input.durationTargetSec)
        ? input.durationTargetSec
        : Number.isFinite(estimated) && estimated > 0
          ? estimated
          : 30;
    const target = normalizeRequestedDurationSec(requested);

    // Prefer pipeline Audio Intelligence output
    if (input.liveVoice?.audioUrl) {
      const durationSec =
        typeof input.liveVoice.durationSec === "number" &&
        Number.isFinite(input.liveVoice.durationSec) &&
        input.liveVoice.durationSec > 0
          ? input.liveVoice.durationSec
          : target;
      const cues = buildVoiceSyncedSubtitles(spoken, durationSec, {
        maxChars: 28,
        minCueSec: 0.7,
        maxCueSec: 3.0,
      });
      let subtitleUrl = input.liveVoice.subtitleUrl || "mock://subtitles.srt";
      if (input.workDir && cues.length) {
        const srtPath = path.join(input.workDir, "agent_voice_subs.srt");
        writeSrt(cues, srtPath);
        subtitleUrl = `file://${srtPath}`;
      }
      ctx.logger("info", "VoiceEditorAgent used liveVoice", {
        durationSec,
        provider: input.liveVoice.provider,
        cues: cues.length,
      });
      return {
        voice: {
          audioUrl: input.liveVoice.audioUrl,
          subtitleUrl,
          durationSec,
        },
        providerHints: [input.liveVoice.provider || "live_pipeline"],
        subtitleCueCount: cues.length,
      };
    }

    if (agentTtsLiveEnabled(input.liveTts) && input.workDir) {
      fs.mkdirSync(input.workDir, { recursive: true });
      const outPath = path.join(input.workDir, "agent_voice.mp3");
      try {
        const { ProviderManager } = await import("../providers/providerManager.js");
        const pm = new ProviderManager();
        const r = await pm.generateVoice(spoken, outPath, input.language || "vi");
        let durationSec = target;
        try {
          const { probeDurationSec } = await import("../audio/audioScore.js");
          const probed = await probeDurationSec(r.localPath);
          if (typeof probed === "number" && Number.isFinite(probed) && probed > 0) {
            durationSec = probed;
          }
        } catch {
          durationSec = estimateSpokenSec(spoken) || target;
        }
        const cues = buildVoiceSyncedSubtitles(spoken, durationSec, {
          maxChars: 28,
          minCueSec: 0.7,
          maxCueSec: 3.0,
        });
        const srtPath = path.join(input.workDir, "agent_voice_subs.srt");
        writeSrt(cues, srtPath);
        ctx.logger("info", "VoiceEditorAgent live TTS", {
          provider: r.provider,
          durationSec,
          cues: cues.length,
        });
        return {
          voice: {
            audioUrl: `file://${r.localPath}`,
            subtitleUrl: `file://${srtPath}`,
            durationSec,
          },
          providerHints: [r.provider],
          subtitleCueCount: cues.length,
        };
      } catch (e) {
        ctx.logger("warn", "VoiceEditorAgent live TTS failed — mock with target duration", {
          error: e instanceof Error ? e.message : String(e),
        });
      }
    }

    // Deterministic mock: duration follows target (never hardcoded 30-only)
    const durationSec = target;
    const cues = buildVoiceSyncedSubtitles(spoken, durationSec, {
      maxChars: 28,
      minCueSec: 0.7,
      maxCueSec: 3.0,
    });
    let subtitleUrl = "mock://subtitles.srt";
    if (input.workDir) {
      const srtPath = path.join(input.workDir, "agent_voice_subs.srt");
      writeSrt(cues, srtPath);
      subtitleUrl = `file://${srtPath}`;
    }
    return {
      voice: {
        audioUrl: "mock://voice.mp3",
        subtitleUrl,
        durationSec,
      },
      providerHints: ["mock"],
      subtitleCueCount: cues.length,
    };
  }
}
