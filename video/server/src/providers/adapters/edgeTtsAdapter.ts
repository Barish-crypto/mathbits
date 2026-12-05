import { spawn } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { logger } from "../../utils/logger.js";

export interface EdgeTtsResult {
  localPath: string;
  provider: "edge_tts";
  mode: "real";
  voice: string;
}

/** Prefer Vietnamese neural voice for vi scripts. */
export function pickEdgeVoice(language: string): string {
  const lang = language.toLowerCase();
  if (lang.startsWith("vi")) return process.env.EDGE_TTS_VOICE_VI || "vi-VN-HoaiMyNeural";
  return process.env.EDGE_TTS_VOICE_EN || "en-US-JennyNeural";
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

export async function edgeTtsSynthesize(
  text: string,
  outPath: string,
  language = "vi"
): Promise<EdgeTtsResult> {
  const voice = pickEdgeVoice(language);
  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  // Write text to temp file to avoid argv length / quoting issues
  const txtPath = outPath + ".txt";
  fs.writeFileSync(txtPath, text, "utf8");

  await new Promise<void>((resolve, reject) => {
    // Prefer --text to avoid Windows console codepage issues with --file
    const args = ["-m", "edge_tts", "--voice", voice, "--text", text.slice(0, 1200), "--write-media", outPath];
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
      try {
        fs.unlinkSync(txtPath);
      } catch {
        // ignore
      }
      if (code === 0 && fs.existsSync(outPath) && fs.statSync(outPath).size > 100) {
        resolve();
      } else {
        reject(new Error(`edge-tts failed (code=${code}): ${stderr.slice(0, 400)}`));
      }
    });
  });

  logger.info("edge-tts ok", { outPath, voice, bytes: fs.statSync(outPath).size });
  return { localPath: outPath, provider: "edge_tts", mode: "real", voice };
}
