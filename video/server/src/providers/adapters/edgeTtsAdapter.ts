import { spawn, spawnSync, execFile } from "node:child_process";
import { promisify } from "node:util";
import fs from "node:fs";
import path from "node:path";
import { logger } from "../../utils/logger.js";
import { parsePositiveDurationSec } from "../../utils/finiteNumber.js";
import { parseVttPhrases } from "../../audio/wordTimestamps.js";
import type { PhraseTimestamp } from "../../audio/types.js";
import { getFFmpegCommand } from "../../utils/platform.js";
import { formatSrtTimestamp } from "../../utils/srtTime.js";

const execFileAsync = promisify(execFile);

export interface EdgeTtsResult {
  localPath: string;
  provider: "edge_tts";
  mode: "real";
  voice: string;
  rate?: string;
  vttPath?: string;
  phrases?: PhraseTimestamp[];
}

/** Per-invocation text budget — longer scripts are chunked + concatenated. */
export const EDGE_TTS_CHUNK_CHARS = 1200;
/** Timeout mỗi chunk edge-tts: endpoint treo không được treo cả job. */
export const EDGE_TTS_CHUNK_TIMEOUT_MS = 90_000;

/**
 * Giọng tiếng Việt khóa nam cho lane Vương (Abigail setup giọng nam
 * bình tĩnh): mặc định vi-VN-NamMinhNeural, override chỉ qua
 * EDGE_TTS_VOICE_VI_MALE / EDGE_TTS_VOICE_VI tường minh.
 */
export function pickEdgeVoice(language: string, voiceOverride?: string): string {
  if (voiceOverride) return voiceOverride;
  const lang = language.toLowerCase();
  if (lang.startsWith("vi")) {
    return (
      process.env.EDGE_TTS_VOICE_VI_MALE ||
      process.env.EDGE_TTS_VOICE_VI ||
      "vi-VN-NamMinhNeural"
    );
  }
  return process.env.EDGE_TTS_VOICE_EN || "en-US-JennyNeural";
}

export function formatEdgeRate(ratePercent: number): string {
  const raw =
    typeof ratePercent === "number" && Number.isFinite(ratePercent) ? ratePercent : 0;
  const n = Math.max(-50, Math.min(50, Math.round(raw)));
  if (n === 0) return "+0%";
  return n > 0 ? `+${n}%` : `${n}%`;
}

/**
 * Split long TTS scripts on sentence/word boundaries so each edge-tts call
 * stays under EDGE_TTS_CHUNK_CHARS. Legacy single-call slice(0,1400) truncated
 * 60–120s targets down to ~30–35s of audio.
 */
export function splitTextForEdgeTts(text: string, maxChars = EDGE_TTS_CHUNK_CHARS): string[] {
  const t = (text || "").replace(/\s+/g, " ").trim();
  if (!t) return [];
  const limit =
    typeof maxChars === "number" && Number.isFinite(maxChars) && maxChars >= 32
      ? Math.floor(maxChars)
      : EDGE_TTS_CHUNK_CHARS;
  if (t.length <= limit) return [t];
  const chunks: string[] = [];
  let rest = t;
  while (rest.length > limit) {
    let cut = rest.lastIndexOf(". ", limit);
    if (cut < Math.floor(limit * 0.4)) cut = rest.lastIndexOf("? ", limit);
    if (cut < Math.floor(limit * 0.4)) cut = rest.lastIndexOf("! ", limit);
    if (cut < Math.floor(limit * 0.4)) cut = rest.lastIndexOf("; ", limit);
    if (cut < Math.floor(limit * 0.4)) cut = rest.lastIndexOf(" ", limit);
    if (cut < Math.floor(limit * 0.4)) cut = limit;
    else {
      // include the punctuation / space delimiter
      const ch = rest[cut];
      cut = ch === " " ? cut : cut + 2;
    }
    const piece = rest.slice(0, cut).trim();
    if (piece) chunks.push(piece);
    rest = rest.slice(cut).trim();
  }
  if (rest) chunks.push(rest);
  return chunks;
}

/**
 * Python có edge_tts không phải lúc nào cũng là `python` (Windows Store
 * stub / venv khác). Probe các ứng viên một lần, cache lại; env
 * EDGE_TTS_PYTHON thắng tuyệt đối. Không ứng viên nào import được thì
 * trả ứng viên đầu để lỗi gốc hiện rõ trong fallbackReason.
 */
let cachedEdgePython: string | null = null;
export function resolveEdgeTtsPython(): string {
  if (cachedEdgePython) return cachedEdgePython;
  const explicit = process.env.EDGE_TTS_PYTHON?.trim();
  const candidates = explicit ? [explicit] : ["python", "python3", "py"];
  for (const candidate of candidates) {
    try {
      const probe = spawnSync(candidate, ["-c", "import edge_tts"], {
        encoding: "utf8",
        timeout: 15_000,
        windowsHide: true,
      });
      if (probe.status === 0) {
        cachedEdgePython = candidate;
        return candidate;
      }
    } catch {
      /* thử ứng viên kế */
    }
  }
  cachedEdgePython = candidates[0]!;
  return cachedEdgePython;
}

export async function edgeTtsHealth(): Promise<{ ok: boolean; error?: string }> {
  return new Promise((resolve) => {
    const child = spawn(resolveEdgeTtsPython(), ["-c", "import edge_tts; print('ok')"], {
      windowsHide: true,
    });
    let err = "";
    child.stderr.on("data", (d) => {
      err += String(d);
    });
    child.on("error", (e) => resolve({ ok: false, error: e.message }));
    child.on("close", (code) => {
      if (code === 0) resolve({ ok: true });
      else resolve({ ok: false, error: err || `exit ${code}` });
    });
  });
}

export async function listVietnameseEdgeVoices(): Promise<string[]> {
  return new Promise((resolve) => {
    const child = spawn(
      resolveEdgeTtsPython(),
      [
        "-c",
        "import asyncio,edge_tts; print(','.join(v['ShortName'] for v in asyncio.run(edge_tts.list_voices()) if v['Locale'].startswith('vi')))",
      ],
      { windowsHide: true, env: { ...process.env, PYTHONIOENCODING: "utf-8" } }
    );
    let out = "";
    child.stdout.on("data", (d) => {
      out += String(d);
    });
    child.on("error", () => resolve(["vi-VN-NamMinhNeural"]));
    child.on("close", () => {
      const names = out
        .trim()
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean);
      resolve(names.length ? names : ["vi-VN-NamMinhNeural"]);
    });
  });
}

async function synthesizeOneChunk(
  text: string,
  outPath: string,
  voice: string,
  rate: string,
  vttPath: string | undefined,
  writeSubs: boolean
): Promise<void> {
  const run = (withSubs: boolean) =>
    new Promise<void>((resolve, reject) => {
      // Use --rate=VALUE (not separate argv). Negative rates like "-4%" start with "-"
      // and argparse treats them as a new flag → "argument --rate: expected one argument".
      const args = [
        "-m",
        "edge_tts",
        "--voice",
        voice,
        `--rate=${rate}`,
        "--text",
        text,
        "--write-media",
        outPath,
      ];
      if (withSubs && vttPath) args.push("--write-subtitles", vttPath);
      const child = spawn(resolveEdgeTtsPython(), args, {
        windowsHide: true,
        env: { ...process.env, PYTHONIOENCODING: "utf-8" },
      });
      let stderr = "";
      const timer = setTimeout(() => {
        child.kill();
        reject(new Error(`edge-tts timeout ${EDGE_TTS_CHUNK_TIMEOUT_MS}ms (endpoint không đáp)`));
      }, EDGE_TTS_CHUNK_TIMEOUT_MS);
      child.stderr.on("data", (d) => {
        stderr += String(d);
      });
      child.on("error", (e) => { clearTimeout(timer); reject(e); });
      child.on("close", (code) => {
        clearTimeout(timer);
        if (code === 0 && fs.existsSync(outPath) && fs.statSync(outPath).size > 100) {
          resolve();
        } else {
          reject(new Error(`edge-tts failed (code=${code}): ${stderr.slice(0, 400)}`));
        }
      });
    });

  try {
    await run(writeSubs && !!vttPath);
  } catch (e) {
    if (writeSubs && vttPath) {
      logger.warn("edge-tts with subtitles failed; retry without", {
        error: e instanceof Error ? e.message.slice(0, 160) : String(e),
      });
      await run(false);
    } else {
      throw e;
    }
  }
}

async function concatAudioFiles(paths: string[], outPath: string): Promise<void> {
  if (paths.length === 1) {
    fs.copyFileSync(paths[0], outPath);
    return;
  }
  const listPath = outPath.replace(/\.[^.]+$/, "") + "_concat.txt";
  fs.writeFileSync(
    listPath,
    paths.map((p) => `file '${p.replace(/\\/g, "/").replace(/'/g, "'\\''")}'`).join("\n"),
    "utf8"
  );
  await execFileAsync(
    getFFmpegCommand(),
    ["-y", "-f", "concat", "-safe", "0", "-i", listPath, "-c", "copy", outPath],
    { timeout: 120_000 }
  );
}

function alternateEdgeVoices(language: string, primary: string): string[] {
  const lang = language.toLowerCase();
  const pool = lang.startsWith("vi")
    ? [
        // Không fallback sang giọng nữ: hỏng tầng edge thì SAPI/Piper
        // giọng nam cứu, giữ đúng giọng đọc của Vương.
        process.env.EDGE_TTS_VOICE_VI_MALE ||
          process.env.EDGE_TTS_VOICE_VI ||
          "vi-VN-NamMinhNeural",
      ]
    : [
        process.env.EDGE_TTS_VOICE_EN || "en-US-JennyNeural",
        "en-US-GuyNeural",
        "en-US-AriaNeural",
      ];
  return [...new Set([primary, ...pool])];
}

/** Microsoft often blocks the egress IP — alternate voices share the same IP. */
export function isEdgeIpBlockError(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : String(err);
  return /blocking of your IP|Invalid response status|403|451|rate.?limit|throttl/i.test(msg);
}

/** Websocket/1006 flakes that sometimes recover after a short pause. */
export function isTransientEdgeError(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : String(err);
  if (isEdgeIpBlockError(err)) return true;
  return /ConnectionClosedBeforeAudio|close code 1006|websocket|try again later|No audio was received/i.test(
    msg
  );
}

/** Quota cooldown: IP/rate → longer; plain 1006 → short so SAPI failover stays snappy. */
export function cooldownMsForEdgeError(err: unknown): number {
  if (isEdgeIpBlockError(err)) return 120_000;
  if (isTransientEdgeError(err)) return 15_000;
  return 60_000;
}

/** Process-local soft ban so concurrent jobs do not hammer a blocked Microsoft IP. */
const EDGE_IP_CIRCUIT_MS = 120_000;
/** After all voices exhaust on plain 1006/websocket flakes — brief pause before retry. */
export const EDGE_TRANSIENT_CIRCUIT_MS = 15_000;
let edgeCircuitOpenUntil = 0;
let edgeCircuitReason: "ip_rate" | "transient_exhausted" | null = null;

export function isEdgeTtsCircuitOpen(now = Date.now()): boolean {
  return now < edgeCircuitOpenUntil;
}

export function tripEdgeTtsCircuit(
  ms = EDGE_IP_CIRCUIT_MS,
  now = Date.now(),
  reason: "ip_rate" | "transient_exhausted" = "ip_rate"
): void {
  const ttl =
    typeof ms === "number" && Number.isFinite(ms) && ms > 0 ? ms : EDGE_IP_CIRCUIT_MS;
  const base = typeof now === "number" && Number.isFinite(now) ? now : Date.now();
  edgeCircuitOpenUntil = Math.max(edgeCircuitOpenUntil, base + ttl);
  edgeCircuitReason = reason;
}

/** Snapshot for Settings / status board — never claims ready while soft-banned. */
export function getEdgeTtsCircuitSnapshot(now = Date.now()): {
  open: boolean;
  openUntil: string | null;
  remainingMs: number;
  reason: "ip_rate" | "transient_exhausted" | null;
} {
  const until = Number.isFinite(edgeCircuitOpenUntil) ? edgeCircuitOpenUntil : 0;
  const open = Number.isFinite(now) && now < until;
  if (!open) {
    return { open: false, openUntil: null, remainingMs: 0, reason: null };
  }
  return {
    open: true,
    openUntil: new Date(until).toISOString(),
    remainingMs: Math.max(0, until - now),
    reason: edgeCircuitReason,
  };
}

/** Test helper — clears process-local soft ban. */
export function resetEdgeTtsCircuit(): void {
  edgeCircuitOpenUntil = 0;
  edgeCircuitReason = null;
}

function sleep(ms: number): Promise<void> {
  const budget = typeof ms === "number" && Number.isFinite(ms) && ms > 0 ? Math.floor(ms) : 0;
  if (budget <= 0) return Promise.resolve();
  return new Promise((resolve) => setTimeout(resolve, budget));
}

const CHUNK_TRANSIENT_RETRIES = 2;
const CHUNK_RETRY_BASE_MS = 700;

async function synthesizeOneChunkWithRetries(
  text: string,
  outPath: string,
  voice: string,
  rate: string,
  vttPath: string | undefined,
  writeSubs: boolean
): Promise<void> {
  let lastErr: unknown;
  for (let attempt = 0; attempt <= CHUNK_TRANSIENT_RETRIES; attempt++) {
    try {
      if (fs.existsSync(outPath)) {
        try {
          fs.unlinkSync(outPath);
        } catch {
          /* ignore */
        }
      }
      if (vttPath && fs.existsSync(vttPath)) {
        try {
          fs.unlinkSync(vttPath);
        } catch {
          /* ignore */
        }
      }
      await synthesizeOneChunk(text, outPath, voice, rate, vttPath, writeSubs);
      return;
    } catch (e) {
      lastErr = e;
      if (isEdgeIpBlockError(e)) {
        tripEdgeTtsCircuit();
        throw e;
      }
      if (!isTransientEdgeError(e) || attempt >= CHUNK_TRANSIENT_RETRIES) throw e;
      const wait = CHUNK_RETRY_BASE_MS * (attempt + 1);
      logger.warn("edge-tts chunk transient; retrying", {
        attempt: attempt + 1,
        waitMs: wait,
        error: e instanceof Error ? e.message.slice(0, 140) : String(e),
      });
      await sleep(wait);
    }
  }
  throw lastErr instanceof Error ? lastErr : new Error("edge-tts chunk failed");
}

export async function edgeTtsSynthesize(
  text: string,
  outPath: string,
  language = "vi",
  opts?: { voice?: string; ratePercent?: number; writeSubtitles?: boolean }
): Promise<EdgeTtsResult> {
  if (isEdgeTtsCircuitOpen()) {
    const untilLabel = Number.isFinite(edgeCircuitOpenUntil)
      ? new Date(edgeCircuitOpenUntil).toISOString()
      : "unknown";
    throw new Error(`edge-tts circuit open (IP/rate soft-ban until ${untilLabel})`);
  }

  const primaryVoice = pickEdgeVoice(language, opts?.voice);
  const voices = alternateEdgeVoices(language, primaryVoice);
  const rate = formatEdgeRate(opts?.ratePercent ?? 0);
  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  const vttPath = outPath.replace(/\.[^.]+$/, "") + ".vtt";
  const writeSubs = opts?.writeSubtitles !== false;
  const chunks = splitTextForEdgeTts(text);
  if (!chunks.length) {
    throw new Error("edge-tts: empty text");
  }

  let lastErr: unknown;
  let sawTransient = false;
  for (let vi = 0; vi < voices.length; vi++) {
    const voice = voices[vi];
    try {
      return await edgeTtsSynthesizeWithVoice(text, outPath, chunks, voice, rate, vttPath, writeSubs);
    } catch (e) {
      lastErr = e;
      if (isEdgeIpBlockError(e)) {
        tripEdgeTtsCircuit(EDGE_IP_CIRCUIT_MS, Date.now(), "ip_rate");
        logger.warn("edge-tts IP/rate block — fail fast to local TTS", {
          voice,
          error: e instanceof Error ? e.message.slice(0, 160) : String(e),
        });
        // Alternate neural voices share the blocked IP — do not burn more attempts.
        throw e instanceof Error ? e : new Error(String(e));
      }
      if (!isTransientEdgeError(e)) throw e;
      sawTransient = true;
      logger.warn("edge-tts transient failure; trying alternate voice", {
        voice,
        error: e instanceof Error ? e.message.slice(0, 160) : String(e),
      });
      if (vi < voices.length - 1) {
        await sleep(CHUNK_RETRY_BASE_MS);
      }
    }
  }
  // Exhausted voices on 1006/websocket flakes — brief soft-ban so next job prefers SAPI.
  if (sawTransient) {
    tripEdgeTtsCircuit(EDGE_TRANSIENT_CIRCUIT_MS, Date.now(), "transient_exhausted");
    logger.warn("edge-tts transient exhausted — short circuit open", {
      ms: EDGE_TRANSIENT_CIRCUIT_MS,
    });
  }
  throw lastErr instanceof Error ? lastErr : new Error("edge-tts failed");
}

async function edgeTtsSynthesizeWithVoice(
  text: string,
  outPath: string,
  chunks: string[],
  voice: string,
  rate: string,
  vttPath: string,
  writeSubs: boolean
): Promise<EdgeTtsResult> {
  void text;
  const tmpDir = path.join(path.dirname(outPath), `.edge_tts_${Date.now()}`);
  fs.mkdirSync(tmpDir, { recursive: true });
  const chunkPaths: string[] = [];
  const allPhrases: PhraseTimestamp[] = [];
  let timeOffset = 0;

  try {
    for (let i = 0; i < chunks.length; i++) {
      const chunkMedia = path.join(tmpDir, `chunk_${i}.mp3`);
      const chunkVtt = path.join(tmpDir, `chunk_${i}.vtt`);
      await synthesizeOneChunkWithRetries(chunks[i], chunkMedia, voice, rate, chunkVtt, writeSubs);
      chunkPaths.push(chunkMedia);

      if (writeSubs && fs.existsSync(chunkVtt)) {
        try {
          const phrases = parseVttPhrases(fs.readFileSync(chunkVtt, "utf8"));
          for (const p of phrases) {
            allPhrases.push({
              ...p,
              startSec: p.startSec + timeOffset,
              endSec: p.endSec + timeOffset,
            });
          }
        } catch {
          /* proportional timestamps filled upstream */
        }
      }

      // Prefer ffprobe via ffmpeg sibling; fall back to phrase end / file size heuristic
      let dur = 0;
      try {
        const { getFFprobeCommand } = await import("../../utils/platform.js");
        const { stdout } = await execFileAsync(
          getFFprobeCommand(),
          ["-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", chunkMedia],
          { timeout: 30_000 }
        );
        dur = parsePositiveDurationSec(String(stdout).trim());
      } catch {
        dur = 0;
      }
      if (!(dur > 0) && allPhrases.length) {
        const last = allPhrases[allPhrases.length - 1];
        const end =
          typeof last.endSec === "number" && Number.isFinite(last.endSec) ? last.endSec : 0;
        const offset = Number.isFinite(timeOffset) ? timeOffset : 0;
        dur = Math.max(0, end - offset);
      }
      if (!(dur > 0)) {
        // ~bytes/16000 rough mp3 estimate
        const bytes = fs.statSync(chunkMedia).size;
        dur = Number.isFinite(bytes) && bytes > 0 ? Math.max(1, bytes / 16000) : 1;
      }
      timeOffset += Number.isFinite(dur) ? dur : 1;
    }

    await concatAudioFiles(chunkPaths, outPath);

    if (writeSubs && allPhrases.length) {
      const lines = ["WEBVTT", ""];
      allPhrases.forEach((p, idx) => {
        // Reuse finite SRT formatter; VTT uses '.' millisecond separator.
        const fmt = (sec: number) => formatSrtTimestamp(sec).replace(",", ".");
        lines.push(String(idx + 1));
        lines.push(`${fmt(p.startSec)} --> ${fmt(p.endSec)}`);
        lines.push(p.text);
        lines.push("");
      });
      fs.writeFileSync(vttPath, lines.join("\n"), "utf8");
    }
  } finally {
    try {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    } catch {
      /* ignore */
    }
  }

  let phrases: PhraseTimestamp[] | undefined = allPhrases.length ? allPhrases : undefined;
  if (!phrases && writeSubs && fs.existsSync(vttPath)) {
    try {
      phrases = parseVttPhrases(fs.readFileSync(vttPath, "utf8"));
    } catch {
      phrases = undefined;
    }
  }

  logger.info("edge-tts ok", {
    outPath,
    voice,
    rate,
    chunks: chunks.length,
    bytes: fs.statSync(outPath).size,
    phrases: phrases?.length || 0,
  });
  return {
    localPath: outPath,
    provider: "edge_tts",
    mode: "real",
    voice,
    rate,
    vttPath: fs.existsSync(vttPath) ? vttPath : undefined,
    phrases,
  };
}
