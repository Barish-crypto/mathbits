import { spawn } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { logger } from "../../utils/logger.js";
import { parseVttPhrases } from "../../audio/wordTimestamps.js";
import type { PhraseTimestamp } from "../../audio/types.js";

export interface EdgeTtsResult {
  localPath: string;
  provider: "edge_tts";
  mode: "real";
  voice: string;
  rate?: string;
  vttPath?: string;
  phrases?: PhraseTimestamp[];
}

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

export async function edgeTtsSynthesize(
  text: string,
  outPath: string,
  language = "vi",
  opts?: { voice?: string; ratePercent?: number; writeSubtitles?: boolean }
): Promise<EdgeTtsResult> {
  const voice = pickEdgeVoice(language, opts?.voice);
  const rate = formatEdgeRate(opts?.ratePercent ?? 0);
  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  const vttPath = outPath.replace(/\.[^.]+$/, "") + ".vtt";
  const writeSubs = opts?.writeSubtitles !== false;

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
        text.slice(0, 1400),
        "--write-media",
        outPath,
      ];
      if (withSubs) args.push("--write-subtitles", vttPath);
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
    await run(writeSubs);
  } catch (e) {
    // Older edge-tts builds may lack --write-subtitles; still produce audio.
    if (writeSubs) {
      logger.warn("edge-tts with subtitles failed; retry without", {
        error: e instanceof Error ? e.message.slice(0, 160) : String(e),
      });
      await run(false);
    } else {
      throw e;
    }
  }

  let phrases: PhraseTimestamp[] | undefined;
  if (writeSubs && fs.existsSync(vttPath)) {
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
