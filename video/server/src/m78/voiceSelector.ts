/**
 * M7.8 — Capability-Aware Voice Selection & Synthesis Bridge.
 * Strictly reuses existing `edgeTtsAdapter.ts` and `sapiTtsAdapter.ts`.
 * Never fabricates providers, never silently switches languages, and logs every fallback.
 */

import { execFile } from "node:child_process";
import { promisify } from "node:util";
import fs from "node:fs";
import path from "node:path";
import {
  edgeTtsHealth,
  edgeTtsSynthesize,
  pickEdgeVoice,
} from "../providers/adapters/edgeTtsAdapter.js";
import { sapiTtsSynthesize } from "../providers/adapters/sapiTtsAdapter.js";
import type {
  M78CapabilityStatus,
  M78ProviderFallbackEvent,
  M78VoiceMetadata,
} from "./types.js";

const execFileAsync = promisify(execFile);

/** Known Edge TTS neural voices exposed by existing adapter (availability probed live). */
const EDGE_VOICE_CATALOG: Array<{
  voiceId: string;
  language: string;
  locale: string;
  gender: string;
}> = [
  { voiceId: "en-US-JennyNeural", language: "en", locale: "en-US", gender: "Female" },
  { voiceId: "en-US-GuyNeural", language: "en", locale: "en-US", gender: "Male" },
  { voiceId: "en-US-AriaNeural", language: "en", locale: "en-US", gender: "Female" },
  { voiceId: "vi-VN-HoaiMyNeural", language: "vi", locale: "vi-VN", gender: "Female" },
  { voiceId: "vi-VN-NamMinhNeural", language: "vi", locale: "vi-VN", gender: "Male" },
];

export interface M78ProviderCapabilitiesReport {
  probedAt: string;
  edgeTts: {
    status: M78CapabilityStatus;
    pythonModuleInstalled: boolean;
    error?: string;
  };
  sapiTts: {
    status: M78CapabilityStatus;
    installedVoices: Array<{ name: string; locale: string; gender: string }>;
    error?: string;
  };
  unsupportedProviders: Array<{ provider: string; status: M78CapabilityStatus; reason: string }>;
  voices: M78VoiceMetadata[];
  supportedLanguages: string[];
}

let cachedCapabilities: M78ProviderCapabilitiesReport | null = null;

async function probeSapiVoices(): Promise<{
  ok: boolean;
  voices: Array<{ name: string; locale: string; gender: string }>;
  error?: string;
}> {
  if (process.platform !== "win32") {
    return { ok: false, voices: [], error: "Windows SAPI only available on win32" };
  }
  try {
    const psCmd =
      "Add-Type -AssemblyName System.Speech; $s = New-Object System.Speech.Synthesis.SpeechSynthesizer; " +
      "$s.GetInstalledVoices() | ForEach-Object { $v = $_.VoiceInfo; Write-Output ($v.Name + '|' + $v.Culture.Name + '|' + $v.Gender) }; $s.Dispose()";
    const { stdout } = await execFileAsync(
      "powershell.exe",
      ["-NoProfile", "-ExecutionPolicy", "Bypass", "-Command", psCmd],
      { timeout: 8000, windowsHide: true }
    );
    const voices = String(stdout || "")
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter(Boolean)
      .map((line) => {
        const [name, locale, gender] = line.split("|");
        return {
          name: (name || "").trim(),
          locale: (locale || "en-US").trim(),
          gender: (gender || "Unknown").trim(),
        };
      })
      .filter((v) => v.name.length > 0);
    return { ok: voices.length > 0, voices };
  } catch (e) {
    return { ok: false, voices: [], error: e instanceof Error ? e.message : String(e) };
  }
}

export async function probeAudioCapabilities(opts?: {
  forceRefresh?: boolean;
}): Promise<M78ProviderCapabilitiesReport> {
  if (cachedCapabilities && !opts?.forceRefresh) {
    return cachedCapabilities;
  }

  const [edge, sapi] = await Promise.all([edgeTtsHealth(), probeSapiVoices()]);
  const voices: M78VoiceMetadata[] = [];

  if (edge.ok) {
    for (const v of EDGE_VOICE_CATALOG) {
      voices.push({
        provider: "edge_tts",
        voiceId: v.voiceId,
        language: v.language,
        locale: v.locale,
        gender: v.gender,
        supportedFormats: ["mp3"],
        availability: "AVAILABLE",
        configurationStatus: "CONFIGURED",
        measuredLatencyMs: null,
        limitations: [
          "Requires outbound internet access to Microsoft Edge TTS endpoint",
          "Voice naturalness is NOT automatically verified without human listening",
        ],
      });
    }
  }

  if (sapi.ok) {
    for (const v of sapi.voices) {
      const lang = v.locale.toLowerCase().split("-")[0] || "en";
      voices.push({
        provider: "sapi_tts",
        voiceId: v.name,
        language: lang,
        locale: v.locale,
        gender: v.gender,
        supportedFormats: ["wav", "mp3"],
        availability: "AVAILABLE",
        configurationStatus: "OFFLINE_LOCAL",
        measuredLatencyMs: null,
        limitations: [
          "Desktop concatenative/parametric voice — lower prosodic expressiveness than neural TTS",
          "Language limited strictly to installed OS voice packs",
        ],
      });
    }
  }

  const supportedLanguages = [...new Set(voices.map((v) => v.language))];

  cachedCapabilities = {
    probedAt: new Date().toISOString(),
    edgeTts: {
      status: edge.ok ? "AVAILABLE" : "NOT_CONFIGURED",
      pythonModuleInstalled: edge.ok,
      error: edge.error,
    },
    sapiTts: {
      status: sapi.ok ? "AVAILABLE" : "UNSUPPORTED",
      installedVoices: sapi.voices,
      error: sapi.error,
    },
    unsupportedProviders: [
      { provider: "piper", status: "UNSUPPORTED", reason: "Python piper package not installed on host" },
      { provider: "kokoro", status: "UNSUPPORTED", reason: "Python kokoro package not installed on host" },
      { provider: "elevenlabs", status: "NOT_CONFIGURED", reason: "Paid cloud API disabled by free/local-first policy" },
      { provider: "whisper_asr", status: "UNSUPPORTED", reason: "No local Whisper ASR model configured for automated intelligibility check" },
      { provider: "lip_sync", status: "UNSUPPORTED", reason: "No lip-sync validation engine installed" },
    ],
    voices,
    supportedLanguages,
  };

  return cachedCapabilities;
}

export interface VoiceSelectionResult {
  selectedProvider: "edge_tts" | "sapi_tts" | "none";
  selectedVoice: M78VoiceMetadata | null;
  fallbackChain: string[];
  fallbackEvents: M78ProviderFallbackEvent[];
  capabilityStatus: M78CapabilityStatus;
  error?: string;
}

/**
 * Capability-aware voice selection.
 * Rule: NEVER silently switch languages if no voice exists for the requested language.
 */
export function selectVoiceForRequest(
  capabilities: M78ProviderCapabilitiesReport,
  opts: {
    language: string;
    preferredProvider?: "auto" | "edge_tts" | "sapi_tts" | "missing_provider";
    voiceId?: string;
  }
): VoiceSelectionResult {
  const reqLang = (opts.language || "en").toLowerCase().split("-")[0] || "en";
  const pref = opts.preferredProvider || "auto";
  const fallbackEvents: M78ProviderFallbackEvent[] = [];

  if (pref === "missing_provider") {
    return {
      selectedProvider: "none",
      selectedVoice: null,
      fallbackChain: [],
      fallbackEvents: [
        {
          attemptedProvider: "missing_provider",
          reason: "Requested TTS provider is not installed or configured",
          fallbackToProvider: null,
          timestamp: new Date().toISOString(),
        },
      ],
      capabilityStatus: "BLOCKED",
      error: "TTS provider missing/not configured",
    };
  }

  // Validate explicit voiceId if provided
  if (opts.voiceId) {
    const exact = capabilities.voices.find((v) => v.voiceId === opts.voiceId);
    if (!exact) {
      return {
        selectedProvider: "none",
        selectedVoice: null,
        fallbackChain: [],
        fallbackEvents: [
          {
            attemptedProvider: pref,
            attemptedVoiceId: opts.voiceId,
            reason: `Requested voiceId '${opts.voiceId}' does not exist in probed provider inventory`,
            fallbackToProvider: null,
            timestamp: new Date().toISOString(),
          },
        ],
        capabilityStatus: "BLOCKED",
        error: `INVALID_VOICE_ID: ${opts.voiceId}`,
      };
    }
    if (exact.language !== reqLang) {
      return {
        selectedProvider: "none",
        selectedVoice: null,
        fallbackChain: [],
        fallbackEvents: [
          {
            attemptedProvider: exact.provider,
            attemptedVoiceId: exact.voiceId,
            reason: `Voice language '${exact.language}' does not match requested language '${reqLang}' (no silent language switch)`,
            fallbackToProvider: null,
            timestamp: new Date().toISOString(),
          },
        ],
        capabilityStatus: "BLOCKED",
        error: `LANGUAGE_MISMATCH: requested=${reqLang}, voice=${exact.language}`,
      };
    }
    return {
      selectedProvider: exact.provider,
      selectedVoice: exact,
      fallbackChain: exact.provider === "edge_tts" && capabilities.sapiTts.status === "AVAILABLE" && reqLang === "en"
        ? ["edge_tts", "sapi_tts"]
        : [exact.provider],
      fallbackEvents,
      capabilityStatus: "AVAILABLE",
    };
  }

  // Filter voices matching requested language strictly (never silently switch language!)
  const langVoices = capabilities.voices.filter((v) => v.language === reqLang);
  if (langVoices.length === 0) {
    return {
      selectedProvider: "none",
      selectedVoice: null,
      fallbackChain: [],
      fallbackEvents: [
        {
          attemptedProvider: pref,
          reason: `No configured TTS voice supports requested language '${reqLang}' (available: ${capabilities.supportedLanguages.join(", ") || "none"})`,
          fallbackToProvider: null,
          timestamp: new Date().toISOString(),
        },
      ],
      capabilityStatus: "UNSUPPORTED",
      error: `UNSUPPORTED_LANGUAGE: ${reqLang}`,
    };
  }

  const edgeVoices = langVoices.filter((v) => v.provider === "edge_tts");
  const sapiVoices = langVoices.filter((v) => v.provider === "sapi_tts");

  if (pref === "sapi_tts") {
    if (sapiVoices.length > 0) {
      return {
        selectedProvider: "sapi_tts",
        selectedVoice: sapiVoices[0]!,
        fallbackChain: ["sapi_tts"],
        fallbackEvents,
        capabilityStatus: "AVAILABLE",
      };
    }
    return {
      selectedProvider: "none",
      selectedVoice: null,
      fallbackChain: [],
      fallbackEvents: [
        {
          attemptedProvider: "sapi_tts",
          reason: `Windows SAPI has no installed voice for language '${reqLang}'`,
          fallbackToProvider: null,
          timestamp: new Date().toISOString(),
        },
      ],
      capabilityStatus: "BLOCKED",
      error: `SAPI_LANGUAGE_UNAVAILABLE: ${reqLang}`,
    };
  }

  if (pref === "edge_tts" || pref === "auto") {
    if (edgeVoices.length > 0) {
      const preferredId = pickEdgeVoice(reqLang);
      const chosen = edgeVoices.find((v) => v.voiceId === preferredId) || edgeVoices[0]!;
      return {
        selectedProvider: "edge_tts",
        selectedVoice: chosen,
        fallbackChain: sapiVoices.length > 0 ? ["edge_tts", "sapi_tts"] : ["edge_tts"],
        fallbackEvents,
        capabilityStatus: "AVAILABLE",
      };
    }
    if (pref === "auto" && sapiVoices.length > 0) {
      fallbackEvents.push({
        attemptedProvider: "edge_tts",
        reason: "edge_tts unavailable; falling back to local Windows SAPI",
        fallbackToProvider: "sapi_tts",
        timestamp: new Date().toISOString(),
      });
      return {
        selectedProvider: "sapi_tts",
        selectedVoice: sapiVoices[0]!,
        fallbackChain: ["sapi_tts"],
        fallbackEvents,
        capabilityStatus: "AVAILABLE",
      };
    }
  }

  return {
    selectedProvider: "none",
    selectedVoice: null,
    fallbackChain: [],
    fallbackEvents,
    capabilityStatus: "BLOCKED",
    error: "No valid TTS provider available",
  };
}

export interface SynthesizeNarrationResult {
  ok: boolean;
  providerUsed: "edge_tts" | "sapi_tts" | "none";
  voiceUsed: string | null;
  outPath: string | null;
  measuredLatencyMs: number;
  fallbackEvents: M78ProviderFallbackEvent[];
  error?: string;
}

/**
 * Synthesize real narration audio using existing adapters with honest timeout & fallback logging.
 */
export async function synthesizeNarrationReal(opts: {
  text: string;
  language: string;
  outMp3Path: string;
  selectedProvider: "edge_tts" | "sapi_tts" | "none";
  voiceId?: string;
  ratePercent?: number;
  allowSapiFallback?: boolean;
  timeoutMs?: number;
  signal?: AbortSignal;
}): Promise<SynthesizeNarrationResult> {
  const fallbackEvents: M78ProviderFallbackEvent[] = [];
  const t0 = Date.now();
  fs.mkdirSync(path.dirname(opts.outMp3Path), { recursive: true });

  if (opts.signal?.aborted) {
    return {
      ok: false,
      providerUsed: "none",
      voiceUsed: null,
      outPath: null,
      measuredLatencyMs: Date.now() - t0,
      fallbackEvents,
      error: "CANCELLED",
    };
  }

  if (opts.selectedProvider === "none") {
    return {
      ok: false,
      providerUsed: "none",
      voiceUsed: null,
      outPath: null,
      measuredLatencyMs: Date.now() - t0,
      fallbackEvents,
      error: "BLOCKED: No configured TTS provider",
    };
  }

  const withTimeout = async <T>(p: Promise<T>, ms: number): Promise<T> => {
    let timer: NodeJS.Timeout | undefined;
    try {
      return await Promise.race([
        p,
        new Promise<T>((_, reject) => {
          timer = setTimeout(() => reject(new Error(`PROVIDER_TIMEOUT after ${ms}ms`)), ms);
        }),
      ]);
    } finally {
      if (timer) clearTimeout(timer);
    }
  };

  const timeoutMs = opts.timeoutMs ?? 45_000;

  if (opts.selectedProvider === "edge_tts") {
    try {
      const res = await withTimeout(
        edgeTtsSynthesize(opts.text, opts.outMp3Path, opts.language, {
          voice: opts.voiceId,
          ratePercent: opts.ratePercent ?? 0,
        }),
        timeoutMs
      );
      if (opts.signal?.aborted) {
        return {
          ok: false,
          providerUsed: "none",
          voiceUsed: null,
          outPath: null,
          measuredLatencyMs: Date.now() - t0,
          fallbackEvents,
          error: "CANCELLED",
        };
      }
      return {
        ok: true,
        providerUsed: "edge_tts",
        voiceUsed: res.voice,
        outPath: res.localPath,
        measuredLatencyMs: Date.now() - t0,
        fallbackEvents,
      };
    } catch (e) {
      const reason = e instanceof Error ? e.message : String(e);
      const isEnglish = opts.language.toLowerCase().startsWith("en");
      if (opts.allowSapiFallback !== false && isEnglish && process.platform === "win32") {
        fallbackEvents.push({
          attemptedProvider: "edge_tts",
          attemptedVoiceId: opts.voiceId,
          reason,
          fallbackToProvider: "sapi_tts",
          timestamp: new Date().toISOString(),
        });
        try {
          const sapiRes = await withTimeout(
            sapiTtsSynthesize(opts.text, opts.outMp3Path),
            timeoutMs
          );
          return {
            ok: true,
            providerUsed: "sapi_tts",
            voiceUsed: "Microsoft David Desktop",
            outPath: sapiRes.localPath,
            measuredLatencyMs: Date.now() - t0,
            fallbackEvents,
          };
        } catch (sapiErr) {
          fallbackEvents.push({
            attemptedProvider: "sapi_tts",
            reason: sapiErr instanceof Error ? sapiErr.message : String(sapiErr),
            fallbackToProvider: null,
            timestamp: new Date().toISOString(),
          });
          return {
            ok: false,
            providerUsed: "none",
            voiceUsed: null,
            outPath: null,
            measuredLatencyMs: Date.now() - t0,
            fallbackEvents,
            error: `All TTS providers failed (edge_tts: ${reason})`,
          };
        }
      }
      fallbackEvents.push({
        attemptedProvider: "edge_tts",
        attemptedVoiceId: opts.voiceId,
        reason,
        fallbackToProvider: null,
        timestamp: new Date().toISOString(),
      });
      return {
        ok: false,
        providerUsed: "none",
        voiceUsed: null,
        outPath: null,
        measuredLatencyMs: Date.now() - t0,
        fallbackEvents,
        error: reason,
      };
    }
  }

  // Local Windows SAPI direct synthesis. Off Windows this is a capability
  // fact, not a spawn failure: report BLOCKED honestly instead of leaking
  // "spawn powershell.exe ENOENT" as the synthesis error.
  if (process.platform !== "win32") {
    return {
      ok: false,
      providerUsed: "none",
      voiceUsed: null,
      outPath: null,
      measuredLatencyMs: Date.now() - t0,
      fallbackEvents,
      error: `BLOCKED: Windows SAPI TTS unavailable on ${process.platform}`,
    };
  }
  try {
    const sapiRes = await withTimeout(sapiTtsSynthesize(opts.text, opts.outMp3Path), timeoutMs);
    return {
      ok: true,
      providerUsed: "sapi_tts",
      voiceUsed: opts.voiceId || "Microsoft David Desktop",
      outPath: sapiRes.localPath,
      measuredLatencyMs: Date.now() - t0,
      fallbackEvents,
    };
  } catch (e) {
    const reason = e instanceof Error ? e.message : String(e);
    fallbackEvents.push({
      attemptedProvider: "sapi_tts",
      attemptedVoiceId: opts.voiceId,
      reason,
      fallbackToProvider: null,
      timestamp: new Date().toISOString(),
    });
    return {
      ok: false,
      providerUsed: "none",
      voiceUsed: null,
      outPath: null,
      measuredLatencyMs: Date.now() - t0,
      fallbackEvents,
      error: reason,
    };
  }
}
