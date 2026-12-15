/**
 * Windows SAPI local TTS fallback (System.Speech) — giọng thật trên máy
 * Windows khi edge-tts unavailable (endpoint bị chặn / package thiếu /
 * IP soft-ban, issue #3 2026-12-15). Cùng interface kết quả với
 * edgeTtsSynthesize để exporter cắm thẳng; không fake voice: không có
 * giọng tiếng Việt cài trên máy thì throw rõ ràng.
 */
import { spawn, execFile } from "node:child_process";
import { promisify } from "node:util";
import fs from "node:fs";
import path from "node:path";
import { getFFmpegCommand } from "../../utils/platform.js";
import { logger } from "../../utils/logger.js";

const execFileAsync = promisify(execFile);

export interface SapiTtsResult {
  localPath: string;
  provider: "windows_sapi";
  mode: "real";
  voice: string;
}

const SAPI_TIMEOUT_MS = 120_000;

function psQuote(s: string): string {
  return `'${s.replace(/'/g, "''")}'`;
}

/**
 * Tổng hợp giọng bằng SAPI: chọn voice theo culture vi-VN trước, fallback
 * voice mặc định của máy chỉ khi language không phải vi. Text truyền qua
 * file UTF-8 để tránh lỗi encoding argv trên Windows.
 */
export async function windowsSapiSynthesize(
  text: string,
  outPath: string,
  language = "vi"
): Promise<SapiTtsResult> {
  if (process.platform !== "win32") {
    throw new Error(`windows-sapi: chỉ chạy trên Windows (platform=${process.platform})`);
  }
  const clean = String(text || "").replace(/\s+/g, " ").trim();
  if (clean.length < 4) throw new Error("windows-sapi: empty text");
  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  const tmpDir = path.join(path.dirname(outPath), `.sapi_tts_${Date.now()}`);
  fs.mkdirSync(tmpDir, { recursive: true });
  const textPath = path.join(tmpDir, "narration.txt");
  const wavPath = path.join(tmpDir, "voice.wav");
  fs.writeFileSync(textPath, clean, "utf8");
  const culture = language.toLowerCase().startsWith("vi") ? "vi-VN" : "en-US";
  const script = [
    "Add-Type -AssemblyName System.Speech",
    "$synth = New-Object System.Speech.Synthesis.SpeechSynthesizer",
    `$voices = $synth.GetInstalledVoices() | Where-Object { $_.Enabled -and $_.VoiceInfo.Culture.Name -eq ${psQuote(culture)} }`,
    `if (-not $voices) { throw "windows-sapi: no installed voice for culture ${culture}; install a ${culture} voice in Windows Settings > Time & language > Speech" }`,
    "$voice = @($voices)[0].VoiceInfo.Name",
    "$synth.SelectVoice($voice)",
    `$synth.SetOutputToWaveFile(${psQuote(wavPath)})`,
    `$text = Get-Content -Raw -Encoding UTF8 ${psQuote(textPath)}`,
    "$synth.Speak($text)",
    "$synth.Dispose()",
    "Write-Output $voice",
  ].join("; ");

  try {
    const voiceName = await new Promise<string>((resolve, reject) => {
      const child = spawn(
        "powershell.exe",
        ["-NoProfile", "-NonInteractive", "-ExecutionPolicy", "Bypass", "-Command", script],
        { windowsHide: true }
      );
      let out = "";
      let err = "";
      const timer = setTimeout(() => {
        child.kill();
        reject(new Error(`windows-sapi: timeout ${SAPI_TIMEOUT_MS}ms`));
      }, SAPI_TIMEOUT_MS);
      child.stdout.on("data", (d) => { out += String(d); });
      child.stderr.on("data", (d) => { err += String(d); });
      child.on("error", (e) => { clearTimeout(timer); reject(e); });
      child.on("close", (code) => {
        clearTimeout(timer);
        if (code === 0 && fs.existsSync(wavPath) && fs.statSync(wavPath).size > 1000) {
          resolve(out.trim().split(/\r?\n/).pop() || culture);
        } else {
          reject(new Error(`windows-sapi failed (code=${code}): ${(err || out).slice(0, 400)}`));
        }
      });
    });
    await execFileAsync(
      getFFmpegCommand(),
      ["-y", "-i", wavPath, "-codec:a", "libmp3lame", "-b:a", "128k", outPath],
      { timeout: 60_000 }
    );
    if (!fs.existsSync(outPath) || fs.statSync(outPath).size <= 512) {
      throw new Error("windows-sapi: produced empty mp3");
    }
    logger.info("windows-sapi ok", { outPath, voice: voiceName, bytes: fs.statSync(outPath).size });
    return { localPath: outPath, provider: "windows_sapi", mode: "real", voice: voiceName };
  } finally {
    try {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    } catch {
      /* ignore */
    }
  }
}
