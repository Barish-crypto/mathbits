import { spawn, execFile } from "node:child_process";
import { promisify } from "node:util";
import fs from "node:fs";
import path from "node:path";
import { getFFmpegCommand } from "../../utils/platform.js";
import { logger } from "../../utils/logger.js";
import { TTS_TEXT_MAX_CHARS } from "../../audio/pronunciation.js";

const execFileAsync = promisify(execFile);

/** Per-Speak chunk — long scripts are spoken sequentially into one WAV. */
export const SAPI_TTS_CHUNK_CHARS = 1200;

export function splitTextForSapi(text: string, maxChars = SAPI_TTS_CHUNK_CHARS): string[] {
  const t = (text || "").replace(/\s+/g, " ").trim();
  if (!t) return [];
  const limit =
    typeof maxChars === "number" && Number.isFinite(maxChars) && maxChars >= 32
      ? Math.floor(maxChars)
      : SAPI_TTS_CHUNK_CHARS;
  if (t.length <= limit) return [t];
  const chunks: string[] = [];
  let rest = t;
  while (rest.length > limit) {
    let cut = rest.lastIndexOf(". ", limit);
    if (cut < Math.floor(limit * 0.4)) cut = rest.lastIndexOf("? ", limit);
    if (cut < Math.floor(limit * 0.4)) cut = rest.lastIndexOf("! ", limit);
    if (cut < Math.floor(limit * 0.4)) cut = rest.lastIndexOf(" ", limit);
    if (cut < Math.floor(limit * 0.4)) cut = limit;
    else {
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
 * Free local Windows SAPI TTS fallback (no cloud key).
 * Voices are typically English desktop voices; still valid free audio for pipeline.
 * Multi-Speak chunks avoid the legacy single-call 1500-char truncate.
 */
export async function sapiTtsSynthesize(text: string, outMp3: string): Promise<{
  localPath: string;
  provider: "sapi_tts";
  mode: "real";
}> {
  fs.mkdirSync(path.dirname(outMp3), { recursive: true });
  const wavPath = outMp3.replace(/\.mp3$/i, ".wav");
  const ps1 = path.join(path.dirname(outMp3), "sapi_tts.ps1");
  const chunks = splitTextForSapi(text.slice(0, TTS_TEXT_MAX_CHARS));
  if (!chunks.length) throw new Error("SAPI TTS: empty text");

  const speakLines = chunks
    .map((c) => {
      const safe = c.replace(/'/g, "''");
      return `$s.Speak('${safe}')`;
    })
    .join("\n");

  const script = `
Add-Type -AssemblyName System.Speech
$s = New-Object System.Speech.Synthesis.SpeechSynthesizer
$s.Rate = 0
$s.SetOutputToWaveFile('${wavPath.replace(/'/g, "''")}')
${speakLines}
$s.Dispose()
`;
  fs.writeFileSync(ps1, script, "utf8");

  await new Promise<void>((resolve, reject) => {
    const child = spawn(
      "powershell.exe",
      ["-NoProfile", "-ExecutionPolicy", "Bypass", "-File", ps1],
      { windowsHide: true }
    );
    let err = "";
    child.stderr.on("data", (d) => {
      err += String(d);
    });
    child.on("error", reject);
    child.on("close", (code) => {
      if (code === 0 && fs.existsSync(wavPath) && fs.statSync(wavPath).size > 100) resolve();
      else reject(new Error(`SAPI TTS failed: ${err || code}`));
    });
  });

  // Convert wav → mp3 for renderer consistency
  await execFileAsync(
    getFFmpegCommand(),
    ["-y", "-i", wavPath, "-codec:a", "libmp3lame", "-q:a", "4", outMp3],
    { timeout: 120_000 }
  );
  if (!fs.existsSync(outMp3) || fs.statSync(outMp3).size < 100) {
    throw new Error("ffmpeg wav→mp3 failed");
  }

  try {
    fs.unlinkSync(wavPath);
    fs.unlinkSync(ps1);
  } catch {
    // ignore
  }
  logger.info("SAPI TTS ok", {
    outMp3,
    bytes: fs.statSync(outMp3).size,
    chunks: chunks.length,
  });
  return { localPath: outMp3, provider: "sapi_tts", mode: "real" };
}
