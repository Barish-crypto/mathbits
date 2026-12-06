import { spawn, execFile } from "node:child_process";
import { promisify } from "node:util";
import fs from "node:fs";
import path from "node:path";
import { logger } from "../../utils/logger.js";
import { parseVttPhrases } from "../../audio/wordTimestamps.js";
import type { PhraseTimestamp } from "../../audio/types.js";
import { getFFmpegCommand } from "../../utils/platform.js";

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

/** Prefer Vietnamese neural voice for vi scripts. */
export function pickEdgeVoice(language: string, voiceOverride?: string): string {
  if (voiceOverride) return voiceOverride;
  const lang = language.toLowerCase();
  if (lang.startsWith("vi")) return process.env.EDGE_TTS_VOICE_VI || "vi-VN-HoaiMyNeural";
  return process.env.EDGE_TTS_VOICE_EN || "en-US-JennyNeural";
}

export function formatEdgeRate(ratePercent: number): string {
  const n = Math.max(-50, Math.min(50, Math.round(ratePercent || 0)));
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
  if (t.length <= maxChars) return [t];
  const chunks: string[] = [];
  let rest = t;
  while (rest.length > maxChars) {
    let cut = rest.lastIndexOf(". ", maxChars);
    if (cut < Math.floor(maxChars * 0.4)) cut = rest.lastIndexOf("? ", maxChars);
    if (cut < Math.floor(maxChars * 0.4)) cut = rest.lastIndexOf("! ", maxChars);
    if (cut < Math.floor(maxChars * 0.4)) cut = rest.lastIndexOf("; ", maxChars);
    if (cut < Math.floor(maxChars * 0.4)) cut = rest.lastIndexOf(" ", maxChars);
    if (cut < Math.floor(maxChars * 0.4)) cut = maxChars;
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

export async function edgeTtsHealth(): Promise<{ ok: boolean; error?: string }> {
  return new Promise((resolve) => {
    const child = spawn("python", ["-c", "import edge_tts; print('ok')"], {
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
      "python",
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
    child.on("error", () => resolve(["vi-VN-HoaiMyNeural", "vi-VN-NamMinhNeural"]));
    child.on("close", () => {
      const names = out
        .trim()
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean);
      resolve(names.length ? names : ["vi-VN-HoaiMyNeural", "vi-VN-NamMinhNeural"]);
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
      const child = spawn("python", args, {
        windowsHide: true,
        env: { ...process.env, PYTHONIOENCODING: "utf-8" },
      });
      let stderr = "";
      child.stderr.on("data", (d) => {
        stderr += String(d);
      });
      child.on("error", reject);
      child.on("close", (code) => {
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
        process.env.EDGE_TTS_VOICE_VI || "vi-VN-HoaiMyNeural",
        "vi-VN-NamMinhNeural",
        "vi-VN-HoaiMyNeural",
      ]
    : [
        process.env.EDGE_TTS_VOICE_EN || "en-US-JennyNeural",
        "en-US-GuyNeural",
        "en-US-AriaNeural",
      ];
  return [...new Set([primary, ...pool])];
}

function isTransientEdgeError(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : String(err);
  return /ConnectionClosedBeforeAudio|close code 1006|websocket|try again later|rate.?limit|blocking of your IP/i.test(
    msg
  );
}

export async function edgeTtsSynthesize(
  text: string,
  outPath: string,
  language = "vi",
  opts?: { voice?: string; ratePercent?: number; writeSubtitles?: boolean }
): Promise<EdgeTtsResult> {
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
  for (const voice of voices) {
    try {
      return await edgeTtsSynthesizeWithVoice(text, outPath, chunks, voice, rate, vttPath, writeSubs);
    } catch (e) {
      lastErr = e;
      if (!isTransientEdgeError(e)) throw e;
      logger.warn("edge-tts transient failure; trying alternate voice", {
        voice,
        error: e instanceof Error ? e.message.slice(0, 160) : String(e),
      });
    }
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
      await synthesizeOneChunk(chunks[i], chunkMedia, voice, rate, chunkVtt, writeSubs);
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
        dur = Number(String(stdout).trim());
      } catch {
        dur = 0;
      }
      if (!(dur > 0) && allPhrases.length) {
        const last = allPhrases[allPhrases.length - 1];
        dur = Math.max(0, last.endSec - timeOffset);
      }
      if (!(dur > 0)) {
        // ~bytes/16000 rough mp3 estimate
        dur = Math.max(1, fs.statSync(chunkMedia).size / 16000);
      }
      timeOffset += dur;
    }

    await concatAudioFiles(chunkPaths, outPath);

    if (writeSubs && allPhrases.length) {
      const lines = ["WEBVTT", ""];
      allPhrases.forEach((p, idx) => {
        const fmt = (sec: number) => {
          const h = Math.floor(sec / 3600);
          const m = Math.floor((sec % 3600) / 60);
          const s = Math.floor(sec % 60);
          const ms = Math.floor((sec % 1) * 1000);
          return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}.${String(ms).padStart(3, "0")}`;
        };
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
