/**
 * PR0+PR1 VoiceOrchestrator (Abigail approved 2026-12-16).
 *
 * PR0: provider registry with language, voice-identity, license and
 * health gates. A provider is never silently substituted when that
 * would change the locked male voice or the license class.
 *
 * PR1: narration is synthesized per segment, with a bounded queue,
 * content-addressed cache, structured error taxonomy, measured
 * segment durations and a timing manifest for Visual/QA.
 *
 * This module evolves the existing CREATE exporter path; it does not
 * create a parallel TTS system outside M8.11.
 */
import { execFile } from "node:child_process";
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { promisify } from "node:util";
import { getFFmpegCommand } from "../utils/platform.js";
import { buildVisualSyncEvents, type VisualSyncEvent } from "./musicBed.js";
import { buildNumericMarkers, type NumericMarker } from "./numericMarkers.js";

const execFileAsync = promisify(execFile);

export type VoiceProviderId = "edge_tts" | "windows_sapi" | "piper_tts" | "vieneu_tts";
export type VoiceUsePolicy = "internal" | "commercial";
export type VoiceLicenseClass =
  | "commercial_cleared"
  | "noncommercial"
  | "unverified"
  | "unknown";
export type VoiceIdentityClass = "male_locked" | "unknown" | "female";
export type VoiceHealthState = "ready" | "missing" | "unsupported" | "error" | "unknown";

export interface VoiceProviderDefinition {
  id: VoiceProviderId;
  label: string;
  languages: string[];
  voiceId: string;
  identity: VoiceIdentityClass;
  license: VoiceLicenseClass;
  licenseNote: string;
  online: boolean;
  enabled: boolean;
  maxConcurrency: number;
}

export const VOICE_PROVIDER_REGISTRY: readonly VoiceProviderDefinition[] = [
  {
    // Primary (Abigail/Barish chốt 2026-12-16, hub e17485d6): preset nam
    // kể chuyện, emotion cues, 48kHz, chạy local CPU.
    id: "vieneu_tts",
    label: "VieNeu-TTS v3 Turbo",
    languages: ["vi", "en"],
    voiceId: "Thái Sơn",
    identity: "male_locked",
    license: "commercial_cleared",
    licenseNote:
      "Apache-2.0 covers weights, ONNX exports and preset-voice assets; preset audio may be used in commercial/monetized content, speakers consented (model card huggingface.co/ngoctham/VieNeu-TTS-v3-Turbo, verified 2026-12-16). Preset only, no voice cloning.",
    online: false,
    enabled: true,
    maxConcurrency: 1,
  },
  {
    // Fallback offline khi VieNeu hỏng; license noncommercial nên chỉ
    // internal/emergency, commercial policy sẽ chặn ở gate.
    id: "piper_tts",
    label: "Piper offline",
    languages: ["vi"],
    voiceId: "vi_VN-vivos-x_low#speaker55",
    identity: "male_locked",
    license: "noncommercial",
    licenseNote:
      "VIVOS dataset is CC BY-NC-SA 4.0; speaker 55 is internal/emergency only until rights are cleared.",
    online: false,
    enabled: true,
    maxConcurrency: 2,
  },
  {
    id: "windows_sapi",
    label: "Windows SAPI",
    languages: ["vi"],
    voiceId: "vi-VN",
    identity: "unknown",
    license: "unknown",
    licenseNote:
      "Installed voice identity and output rights depend on the Windows voice package; not locked male.",
    online: false,
    enabled: true,
    maxConcurrency: 1,
  },
  {
    // Bỏ khỏi đường chính 2026-12-16: endpoint bị chặn trong VM và
    // quyền monetize không rõ. Giữ định nghĩa/interface, không synth.
    id: "edge_tts",
    label: "Microsoft Edge TTS",
    languages: ["vi", "en"],
    voiceId: "vi-VN-NamMinhNeural",
    identity: "male_locked",
    license: "unverified",
    licenseNote:
      "Client license does not clear Microsoft service/voice/output rights for monetized publishing; removed from primary path 2026-12-16.",
    online: true,
    enabled: false,
    maxConcurrency: 2,
  },
] as const;

export interface VoiceGateDecision {
  provider: VoiceProviderDefinition;
  allowed: boolean;
  reasons: string[];
  warnings: string[];
}

export function resolveVoiceUsePolicy(env: NodeJS.ProcessEnv = process.env): VoiceUsePolicy {
  return env.MATHBITS_VOICE_USE_POLICY?.trim().toLowerCase() === "commercial"
    ? "commercial"
    : "internal";
}

function commercialClearances(env: NodeJS.ProcessEnv): Set<string> {
  return new Set(
    (env.MATHBITS_VOICE_COMMERCIAL_CLEARANCE || "")
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean)
  );
}

export function evaluateVoiceProviderGate(
  provider: VoiceProviderDefinition,
  opts: {
    language?: string;
    usePolicy?: VoiceUsePolicy;
    health?: VoiceHealthState;
    env?: NodeJS.ProcessEnv;
  } = {}
): VoiceGateDecision {
  const language = (opts.language || "vi").toLowerCase().split("-")[0]!;
  const usePolicy = opts.usePolicy || resolveVoiceUsePolicy(opts.env);
  const reasons: string[] = [];
  const warnings: string[] = [];

  if (!provider.enabled) reasons.push("provider_disabled");
  if (!provider.languages.includes(language)) reasons.push(`language_unsupported:${language}`);
  if (provider.identity === "female") reasons.push("voice_identity_mismatch:female");
  if (provider.identity === "unknown") {
    warnings.push("voice_identity_unknown:not_locked_male");
    if (usePolicy === "commercial") reasons.push("voice_identity_not_locked_male");
  }
  if (opts.health === "missing" || opts.health === "unsupported" || opts.health === "error") {
    reasons.push(`provider_health:${opts.health}`);
  }
  if (usePolicy === "commercial" && provider.license !== "commercial_cleared") {
    const cleared = commercialClearances(opts.env || process.env).has(provider.id);
    if (!cleared) reasons.push(`license_not_commercial_cleared:${provider.license}`);
    else warnings.push("license_cleared_by_explicit_operator_override");
  }
  if (usePolicy === "internal" && provider.license === "noncommercial") {
    warnings.push("license_noncommercial:internal_or_emergency_only");
  }
  if (provider.license === "unverified" || provider.license === "unknown") {
    warnings.push(`license_${provider.license}`);
  }
  return { provider, allowed: reasons.length === 0, reasons, warnings };
}

/**
 * Publish/commercial gate on the ACTUAL narration artifact (Paul QA
 * quality round 2026-12-16, verdict 11aa392f). The synth-time commercial
 * policy only applies when MATHBITS_VOICE_USE_POLICY=commercial; an
 * internal render that fell back to Piper (VIVOS CC BY-NC-SA) must still
 * never be publishable/monetizable. Consent evidence for VieNeu is at
 * model-card level and covers ONLY the packaged v3 Turbo presets, so
 * publish requires every segment to be vieneu_tts, model repo exactly
 * v3 Turbo (never a v2 CC BY-NC pack), preset inside the male
 * storytelling allowlist. Abigail still makes the final commercial-safe
 * call; this gate only blocks the known-bad paths in code.
 */
export const COMMERCIAL_VOICE_MODEL_REPOS = [
  "pnnbao-ump/VieNeu-TTS-v3-Turbo",
  "ngoctham/VieNeu-TTS-v3-Turbo",
] as const;
export const COMMERCIAL_VOICE_PRESET_ALLOWLIST = [
  "Thiện Minh",
  "Thanh Bình",
  "Thái Sơn",
  "Thiền Tâm Đức",
] as const;

export interface VoicePublishGateDecision {
  commercialPublishAllowed: boolean;
  providersUsed: VoiceProviderId[];
  reasons: string[];
}

export function evaluateVoicePublishGate(
  entries: Array<{ provider: VoiceProviderId; voice: string }>,
  opts: { modelRepo?: string } = {}
): VoicePublishGateDecision {
  const reasons: string[] = [];
  const providersUsed = [...new Set(entries.map((e) => e.provider))];
  if (entries.length === 0) reasons.push("publish_blocked_no_voice_segments");
  for (const provider of providersUsed) {
    if (provider === "piper_tts") {
      reasons.push("publish_blocked_noncommercial_fallback:piper_tts");
    } else if (provider !== "vieneu_tts") {
      reasons.push(`publish_blocked_provider_not_commercial_cleared:${provider}`);
    }
  }
  if (providersUsed.includes("vieneu_tts")) {
    const repo = (opts.modelRepo || COMMERCIAL_VOICE_MODEL_REPOS[0]).trim();
    if (!(COMMERCIAL_VOICE_MODEL_REPOS as readonly string[]).includes(repo)) {
      reasons.push(`publish_blocked_model_not_v3_turbo_allowlist:${repo}`);
    }
    for (const entry of entries) {
      if (entry.provider !== "vieneu_tts") continue;
      const preset = entry.voice.startsWith("vieneu-v3-turbo#")
        ? entry.voice.slice("vieneu-v3-turbo#".length)
        : entry.voice;
      if (!(COMMERCIAL_VOICE_PRESET_ALLOWLIST as readonly string[]).includes(preset)) {
        reasons.push(`publish_blocked_preset_not_allowlisted:${preset}`);
      }
    }
  }
  return {
    commercialPublishAllowed: reasons.length === 0,
    providersUsed,
    reasons: [...new Set(reasons)],
  };
}

export function eligibleVoiceProviders(
  opts: {
    language?: string;
    usePolicy?: VoiceUsePolicy;
    health?: Partial<Record<VoiceProviderId, VoiceHealthState>>;
    env?: NodeJS.ProcessEnv;
  } = {}
): VoiceGateDecision[] {
  return VOICE_PROVIDER_REGISTRY.map((provider) =>
    evaluateVoiceProviderGate(provider, {
      language: opts.language,
      usePolicy: opts.usePolicy,
      health: opts.health?.[provider.id],
      env: opts.env,
    })
  );
}

export type VoiceErrorClass =
  | "not_provisioned"
  | "endpoint_blocked"
  | "timeout"
  | "empty_audio"
  | "unsupported_language_or_voice"
  | "license_or_identity_gate"
  | "resource_exhausted"
  | "invalid_audio"
  | "unknown";

export interface ClassifiedVoiceError {
  provider: VoiceProviderId;
  errorClass: VoiceErrorClass;
  retryable: boolean;
  message: string;
}

export function classifyVoiceError(provider: VoiceProviderId, error: unknown): ClassifiedVoiceError {
  const message = error instanceof Error ? error.message : String(error);
  const m = message.toLowerCase();
  let errorClass: VoiceErrorClass = "unknown";
  if (/timeout|timed out|endpoint không đáp/.test(m)) errorClass = "timeout";
  else if (/wrong_version_number|ssl|econnreset|enotfound|network|endpoint|403|429|soft-ban/.test(m)) {
    errorClass = "endpoint_blocked";
  } else if (/empty|produced empty|0 byte|no audio/.test(m)) errorClass = "empty_audio";
  else if (/không tìm thấy model|missing|not found|enoent|no installed voice|chưa có/.test(m)) {
    errorClass = "not_provisioned";
  } else if (/chỉ cấu hình|unsupported|language|no installed voice for culture/.test(m)) {
    errorClass = "unsupported_language_or_voice";
  } else if (/license|identity|commercial/.test(m)) errorClass = "license_or_identity_gate";
  else if (/enomem|out of memory|resource|too many/.test(m)) errorClass = "resource_exhausted";
  else if (/invalid|decode|duration/.test(m)) errorClass = "invalid_audio";
  return {
    provider,
    errorClass,
    retryable: errorClass === "timeout" || errorClass === "endpoint_blocked",
    message,
  };
}

export interface VoiceSegmentInput {
  id: string;
  sceneId?: string;
  text: string;
  spokenText?: string;
  claimIds?: string[];
}

export interface VoiceSynthesisRequest {
  segment: VoiceSegmentInput;
  spokenText: string;
  outPath: string;
  language: string;
  ratePercent?: number;
}

export interface VoiceSynthesisResult {
  localPath: string;
  voice: string;
}

export type VoiceSynthesizeFn = (request: VoiceSynthesisRequest) => Promise<VoiceSynthesisResult>;

export interface VoiceTimingManifestEntry {
  segmentId: string;
  sceneId?: string;
  claimIds: string[];
  displayText: string;
  spokenText: string;
  startSec: number;
  endSec: number;
  durationSec: number;
  pauseAfterMs: number;
  provider: VoiceProviderId;
  voice: string;
  cacheHit: boolean;
  attempts: number;
  timingSource: "measured_segment";
  audioPath: string;
  audioBytes: number;
  audioSha256: string;
  gateWarnings: string[];
  errors: ClassifiedVoiceError[];
}

export interface VoiceTimingManifest {
  schemaVersion: "mathbits.voice.timing-manifest.v1";
  generatedAt: string;
  language: string;
  usePolicy: VoiceUsePolicy;
  voiceUsed: boolean;
  totalDurationSec: number;
  pauseBetweenSegmentsMs: number;
  entries: VoiceTimingManifestEntry[];
  providerGates: Array<{
    provider: VoiceProviderId;
    allowed: boolean;
    reasons: string[];
    warnings: string[];
    license: VoiceLicenseClass;
    identity: VoiceIdentityClass;
  }>;
  /** Artifact-level publish gate on providers/presets actually used. */
  publishGate: VoicePublishGateDecision;
  /** Phrase-level visual events so motion follows narration (3Blue1Brown standard). */
  visualEvents: VisualSyncEvent[];
  /**
   * Mốc đọc từng số trong narration (Abigail 2026-12-17: bỏ caption
   * nhưng số liệu phải khớp hình). Visual hiện đúng số/thanh đúng
   * scale tại mốc này; QA đối chiếu với claimIds. Vị trí trong
   * segment là ước lượng token, biên segment đo thật — xem
   * numericMarkers.ts.
   */
  numericMarkers: NumericMarker[];
}

export interface VoiceOrchestrationResult {
  voiceUsed: true;
  voicePath: string;
  fallbackReason: string | null;
  manifest: VoiceTimingManifest;
}

export interface VoiceOrchestratorOptions {
  segments: VoiceSegmentInput[];
  outputDir: string;
  language?: string;
  ratePercent?: number;
  usePolicy?: VoiceUsePolicy;
  pauseBetweenSegmentsMs?: number;
  cacheDir?: string;
  maxConcurrency?: number;
  maxRetriesPerProvider?: number;
  health?: Partial<Record<VoiceProviderId, VoiceHealthState>>;
  /**
   * Abigail 2026-12-16 (hub 16883a74): VieNeu phải qua thật, không
   * fallback Piper nữa. Khi đặt, chỉ provider này được synth; hỏng
   * thì fail rõ lý do thay vì lặng lẽ đổi giọng.
   */
  requireProvider?: VoiceProviderId;
  env?: NodeJS.ProcessEnv;
  synthesize: Partial<Record<VoiceProviderId, VoiceSynthesizeFn>>;
  probeDurationSec?: (filePath: string) => Promise<number>;
  concatAudio?: (segmentPaths: string[], pauseMs: number, outPath: string) => Promise<void>;
}

function sha256Text(text: string): string {
  return crypto.createHash("sha256").update(text).digest("hex");
}

function sha256File(filePath: string): string {
  return crypto.createHash("sha256").update(fs.readFileSync(filePath)).digest("hex");
}

export function voiceCacheKey(input: {
  provider: VoiceProviderId;
  voice: string;
  language: string;
  spokenText: string;
  ratePercent?: number;
}): string {
  return sha256Text(
    JSON.stringify({
      provider: input.provider,
      voice: input.voice,
      language: input.language,
      spokenText: input.spokenText,
      ratePercent: input.ratePercent ?? 0,
      pronunciationVersion: "mathbits-pronunciation-v1",
    })
  );
}

async function defaultProbeDurationSec(filePath: string): Promise<number> {
  const { stdout } = await execFileAsync(
    "ffprobe",
    [
      "-v",
      "error",
      "-show_entries",
      "format=duration",
      "-of",
      "default=noprint_wrappers=1:nokey=1",
      filePath,
    ],
    { timeout: 30_000, windowsHide: true }
  );
  const duration = Number.parseFloat(stdout.trim());
  if (!Number.isFinite(duration) || duration <= 0) {
    throw new Error(`invalid_audio: ffprobe duration=${stdout.trim()}`);
  }
  return duration;
}

async function defaultConcatAudio(
  segmentPaths: string[],
  pauseMs: number,
  outPath: string
): Promise<void> {
  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  const inputs: string[] = [];
  const filters: string[] = [];
  segmentPaths.forEach((segmentPath, index) => {
    inputs.push("-i", segmentPath);
    filters.push(`[${index}:a]aresample=48000,aformat=channel_layouts=mono[seg${index}]`);
  });
  const labels: string[] = [];
  segmentPaths.forEach((_, index) => {
    labels.push(`[seg${index}]`);
    if (index < segmentPaths.length - 1 && pauseMs > 0) {
      const silenceIndex = segmentPaths.length + labels.filter((l) => l.startsWith("[sil")).length;
      inputs.push(
        "-f",
        "lavfi",
        "-t",
        (pauseMs / 1000).toFixed(3),
        "-i",
        "anullsrc=r=48000:cl=mono"
      );
      filters.push(`[${silenceIndex}:a]aresample=48000,aformat=channel_layouts=mono[sil${index}]`);
      labels.push(`[sil${index}]`);
    }
  });
  filters.push(`${labels.join("")}concat=n=${labels.length}:v=0:a=1[aout]`);
  await execFileAsync(
    getFFmpegCommand(),
    [
      "-y",
      ...inputs,
      "-filter_complex",
      filters.join(";"),
      "-map",
      "[aout]",
      "-codec:a",
      "libmp3lame",
      "-b:a",
      "160k",
      outPath,
    ],
    { timeout: 180_000, windowsHide: true }
  );
}

async function mapWithConcurrency<T, R>(
  items: T[],
  concurrency: number,
  worker: (item: T, index: number) => Promise<R>
): Promise<R[]> {
  const results = new Array<R>(items.length);
  let next = 0;
  const runners = Array.from({ length: Math.max(1, Math.min(concurrency, items.length)) }, async () => {
    while (next < items.length) {
      const index = next++;
      results[index] = await worker(items[index]!, index);
    }
  });
  await Promise.all(runners);
  return results;
}

export async function synthesizeNarrationSegments(
  options: VoiceOrchestratorOptions
): Promise<VoiceOrchestrationResult> {
  const language = options.language || "vi";
  const usePolicy = options.usePolicy || resolveVoiceUsePolicy(options.env);
  const pauseMs = options.pauseBetweenSegmentsMs ?? 320;
  const maxRetries = Math.max(0, Math.min(2, options.maxRetriesPerProvider ?? 1));
  const gates = eligibleVoiceProviders({
    language,
    usePolicy,
    health: options.health,
    env: options.env,
  });
  const requireProvider =
    options.requireProvider ||
    ((options.env || process.env).MATHBITS_REQUIRE_VOICE_PROVIDER?.trim() as
      | VoiceProviderId
      | undefined) ||
    undefined;
  const allowed = gates.filter(
    (g) =>
      g.allowed &&
      options.synthesize[g.provider.id] &&
      (!requireProvider || g.provider.id === requireProvider)
  );
  if (!options.segments.length) {
    throw new Error("AUDIO_MODE_UNSATISFIABLE: no narration segments");
  }
  if (!allowed.length) {
    const detail = gates
      .map((g) => `${g.provider.id}:${g.allowed ? "no_synthesizer" : g.reasons.join(",")}`)
      .join(" | ");
    throw new Error(
      `AUDIO_MODE_UNSATISFIABLE: no eligible voice provider${requireProvider ? ` (required=${requireProvider}, fallback disabled)` : ""} (${detail})`
    );
  }

  fs.mkdirSync(options.outputDir, { recursive: true });
  const cacheDir = options.cacheDir || path.join(options.outputDir, "voice-cache");
  fs.mkdirSync(cacheDir, { recursive: true });
  const probeDuration = options.probeDurationSec || defaultProbeDurationSec;

  const synthesized = await mapWithConcurrency(
    options.segments,
    options.maxConcurrency ?? 2,
    async (segment, segmentIndex) => {
      const spokenText = (segment.spokenText || segment.text).replace(/\s+/g, " ").trim();
      if (spokenText.length < 4) {
        throw new Error(`AUDIO_MODE_UNSATISFIABLE: segment ${segment.id} has no spoken text`);
      }
      const errors: ClassifiedVoiceError[] = [];
      let attempts = 0;
      for (const gate of allowed) {
        const provider = gate.provider;
        const cacheKey = voiceCacheKey({
          provider: provider.id,
          voice: provider.voiceId,
          language,
          spokenText,
          ratePercent: options.ratePercent,
        });
        const cachedPath = path.join(cacheDir, `${cacheKey}.mp3`);
        const segmentPath = path.join(
          options.outputDir,
          `voice-segment-${String(segmentIndex + 1).padStart(3, "0")}.mp3`
        );
        if (fs.existsSync(cachedPath) && fs.statSync(cachedPath).size > 512) {
          fs.copyFileSync(cachedPath, segmentPath);
          const durationSec = await probeDuration(segmentPath);
          return {
            segment,
            spokenText,
            provider: provider.id,
            voice: provider.voiceId,
            audioPath: segmentPath,
            durationSec,
            cacheHit: true,
            attempts,
            gateWarnings: gate.warnings,
            errors,
          };
        }
        for (let retry = 0; retry <= maxRetries; retry++) {
          attempts++;
          try {
            const result = await options.synthesize[provider.id]!({
              segment,
              spokenText,
              outPath: segmentPath,
              language,
              ratePercent: options.ratePercent,
            });
            const bytes = fs.existsSync(result.localPath) ? fs.statSync(result.localPath).size : 0;
            if (bytes <= 512) throw new Error("empty_audio: synthesized file <=512 bytes");
            const durationSec = await probeDuration(result.localPath);
            if (durationSec < 0.2) throw new Error(`invalid_audio: duration=${durationSec}`);
            fs.copyFileSync(result.localPath, cachedPath);
            return {
              segment,
              spokenText,
              provider: provider.id,
              voice: result.voice || provider.voiceId,
              audioPath: result.localPath,
              durationSec,
              cacheHit: false,
              attempts,
              gateWarnings: gate.warnings,
              errors,
            };
          } catch (error) {
            const classified = classifyVoiceError(provider.id, error);
            errors.push(classified);
            if (!classified.retryable || retry === maxRetries) break;
          }
        }
      }
      const detail = errors
        .map((e) => `${e.provider}:${e.errorClass}:${e.message.slice(0, 160)}`)
        .join(" | ");
      throw new Error(
        `AUDIO_MODE_UNSATISFIABLE: segment ${segment.id} synthesis failed (${detail})`
      );
    }
  );

  let cursor = 0;
  const entries: VoiceTimingManifestEntry[] = synthesized.map((item, index) => {
    const startSec = cursor;
    const endSec = startSec + item.durationSec;
    cursor = endSec + (index < synthesized.length - 1 ? pauseMs / 1000 : 0);
    return {
      segmentId: item.segment.id,
      sceneId: item.segment.sceneId,
      claimIds: item.segment.claimIds || [],
      displayText: item.segment.text,
      spokenText: item.spokenText,
      startSec: Number(startSec.toFixed(3)),
      endSec: Number(endSec.toFixed(3)),
      durationSec: Number(item.durationSec.toFixed(3)),
      pauseAfterMs: index < synthesized.length - 1 ? pauseMs : 0,
      provider: item.provider,
      voice: item.voice,
      cacheHit: item.cacheHit,
      attempts: item.attempts,
      timingSource: "measured_segment",
      audioPath: item.audioPath,
      audioBytes: fs.statSync(item.audioPath).size,
      audioSha256: sha256File(item.audioPath),
      gateWarnings: item.gateWarnings,
      errors: item.errors,
    };
  });

  const voicePath = path.join(options.outputDir, "voiceover_segments.mp3");
  await (options.concatAudio || defaultConcatAudio)(
    entries.map((e) => e.audioPath),
    pauseMs,
    voicePath
  );
  if (!fs.existsSync(voicePath) || fs.statSync(voicePath).size <= 512) {
    throw new Error("AUDIO_MODE_UNSATISFIABLE: concatenated narration is empty");
  }

  const providersUsed = [...new Set(entries.map((e) => e.provider))];
  const fallbackReason =
    providersUsed.length === 1 && providersUsed[0] === allowed[0]!.provider.id
      ? null
      : `VOICE_PROVIDER_FALLBACK:${providersUsed.join(",")}`;
  const manifest: VoiceTimingManifest = {
    schemaVersion: "mathbits.voice.timing-manifest.v1",
    generatedAt: new Date().toISOString(),
    language,
    usePolicy,
    voiceUsed: true,
    totalDurationSec: Number(cursor.toFixed(3)),
    pauseBetweenSegmentsMs: pauseMs,
    entries,
    publishGate: evaluateVoicePublishGate(entries),
    visualEvents: buildVisualSyncEvents(entries),
    numericMarkers: buildNumericMarkers(entries),
    providerGates: gates.map((g) => ({
      provider: g.provider.id,
      allowed: g.allowed,
      reasons: g.reasons,
      warnings: g.warnings,
      license: g.provider.license,
      identity: g.provider.identity,
    })),
  };
  fs.writeFileSync(
    path.join(options.outputDir, "voice-timing-manifest.json"),
    JSON.stringify(manifest, null, 2),
    "utf8"
  );
  return { voiceUsed: true, voicePath, fallbackReason, manifest };
}
