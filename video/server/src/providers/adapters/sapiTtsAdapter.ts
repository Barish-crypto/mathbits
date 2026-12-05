import { spawn } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { getFFmpegCommand } from "../../utils/platform.js";
import { logger } from "../../utils/logger.js";

/**
 * Free local Windows SAPI TTS fallback (no cloud key).
 * Voices are typically English desktop voices; still valid free audio for pipeline.
 */
export async function sapiTtsSynthesize(text: string, outMp3: string): Promise<{
  localPath: string;
  provider: "sapi_tts";
  mode: "real";
}> {
  fs.mkdirSync(path.dirname(outMp3), { recursive: true });
  const wavPath = outMp3.replace(/\.mp3$/i, ".wav");
  const ps1 = path.join(path.dirname(outMp3), "sapi_tts.ps1");
  const safeText = text.replace(/'/g, "''").slice(0, 1500);
  const script = `
Add-Type -AssemblyName System.Speech
$s = New-Object System.Speech.Synthesis.SpeechSynthesizer
$s.Rate = 0
$s.SetOutputToWaveFile('${wavPath.replace(/'/g, "''")}')
$s.Speak('${safeText}')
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
  const ffmpeg = getFFmpegCommand();
  await new Promise<void>((resolve, reject) => {
    const child = spawn(ffmpeg, ["-y", "-i", wavPath, "-codec:a", "libmp3lame", "-q:a", "4", outMp3], {
      windowsHide: true,
    });
    child.on("error", reject);
    child.on("close", (code) => {
      if (code === 0 && fs.existsSync(outMp3)) resolve();
      else reject(new Error(`ffmpeg wav→mp3 failed code=${code}`));
    });
  });

  try {
    fs.unlinkSync(wavPath);
    fs.unlinkSync(ps1);
  } catch {
    // ignore
  }
  logger.info("SAPI TTS ok", { outMp3, bytes: fs.statSync(outMp3).size });
  return { localPath: outMp3, provider: "sapi_tts", mode: "real" };
}
