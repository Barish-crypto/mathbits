/**
 * Piper offline TTS fallback — giọng tiếng Việt thật, chạy được cả
 * Windows/Linux khi edge-tts bị chặn và máy không có SAPI voice vi-VN
 * (issue #3, Vương Voice lane 2026-12-15).
 *
 * Không fake voice: thiếu binary/model thì throw rõ kèm lệnh cài/tải.
 * Model KHÔNG commit vào repo (27–61MB); tải một lần:
 *   pip install piper-tts
 *   python -m piper.download_voices --download-dir <dir> vi_VN-vivos-x_low
 * rồi trỏ PIPER_MODEL_DIR (hoặc PIPER_VOICE_MODEL) tới thư mục/file model.
 *
 * Giọng đọc của Vương là giọng NAM (Abigail đã setup: Muse voice nam
 * trầm/chậm, MathBits EDGE_TTS_VOICE_VI_MALE=vi-VN-NamMinhNeural), nên
 * Piper mặc định cũng phải nam: vi_VN-vivos-x_low speaker 55
 * (VIVOSDEV10, median F0 đo được ~124Hz). Bản 25hours_single là giọng
 * nữ (~227Hz) — không dùng làm mặc định cho Vương.
 * Đã verify ngoài repo (Linux, 2026-12-15): speaker 55 đọc câu đô la/
 * dự trữ ngoại hối ra MP3 7,34s, mean -20,9dB trước loudnorm. Timing là
 * proportional_estimate (không có word boundary thật như edge-tts VTT).
 */
import { spawn, execFile } from "node:child_process";
import { promisify } from "node:util";
import fs from "node:fs";
import path from "node:path";
import { getFFmpegCommand } from "../../utils/platform.js";
import { logger } from "../../utils/logger.js";

const execFileAsync = promisify(execFile);

export interface PiperTtsResult {
  localPath: string;
  provider: "piper_tts";
  mode: "real";
  voice: string;
  timingSource: "proportional_estimate";
}

export const PIPER_DEFAULT_VOICE_VI = "vi_VN-vivos-x_low";
/** Speaker nam trầm trong model vivos (VIVOSDEV10). */
export const PIPER_DEFAULT_SPEAKER_ID = 55;

/** Speaker Piper hiệu lực; env ghi đè phải là số nguyên không âm. */
export function resolvePiperSpeakerId(env: NodeJS.ProcessEnv = process.env): number {
  const parsed = Number.parseInt(env.PIPER_SPEAKER_ID || "", 10);
  return Number.isInteger(parsed) && parsed >= 0 ? parsed : PIPER_DEFAULT_SPEAKER_ID;
}
const PIPER_TIMEOUT_MS = 180_000;

/** Thư mục model ứng viên, theo thứ tự ưu tiên. Thuần để test được. */
export function piperModelCandidates(
  env: NodeJS.ProcessEnv,
  cwd: string,
  voiceId: string
): string[] {
  const out: string[] = [];
  if (env.PIPER_VOICE_MODEL) out.push(env.PIPER_VOICE_MODEL);
  if (env.PIPER_MODEL_DIR) out.push(path.join(env.PIPER_MODEL_DIR, `${voiceId}.onnx`));
  out.push(path.join(cwd, "data", "voices", "piper", `${voiceId}.onnx`));
  out.push(path.join(cwd, "..", "data", "voices", "piper", `${voiceId}.onnx`));
  out.push(path.join(cwd, "voices", `${voiceId}.onnx`));
  return [...new Set(out)];
}

export function resolvePiperModel(
  env: NodeJS.ProcessEnv = process.env,
  cwd: string = process.cwd(),
  language = "vi"
): { modelPath: string; voiceId: string } {
  if (!language.toLowerCase().startsWith("vi")) {
    throw new Error(`piper-tts: chỉ cấu hình giọng vi, nhận language=${language}`);
  }
  const voiceId = env.PIPER_VOICE_ID || PIPER_DEFAULT_VOICE_VI;
  for (const candidate of piperModelCandidates(env, cwd, voiceId)) {
    if (fs.existsSync(candidate) && fs.existsSync(`${candidate}.json`)) {
      return { modelPath: candidate, voiceId };
    }
  }
  throw new Error(
    `piper-tts: không tìm thấy model ${voiceId}.onnx (+ .json). ` +
      `Tải bằng: python -m piper.download_voices --download-dir <dir> ${voiceId} ` +
      `rồi đặt PIPER_MODEL_DIR=<dir> hoặc PIPER_VOICE_MODEL=<file.onnx>`
  );
}

/** ratePercent của edge-tts (-12 = chậm hơn 12%) -> length-scale của Piper. */
export function piperLengthScale(ratePercent?: number): number {
  const rate =
    typeof ratePercent === "number" && Number.isFinite(ratePercent)
      ? Math.max(-50, Math.min(50, ratePercent))
      : 0;
  return Math.round((1 / (1 + rate / 100)) * 1000) / 1000;
}

export async function piperTtsSynthesize(
  text: string,
  outPath: string,
  language = "vi",
  opts?: { ratePercent?: number }
): Promise<PiperTtsResult> {
  const clean = String(text || "").replace(/\s+/g, " ").trim();
  if (clean.length < 4) throw new Error("piper-tts: empty text");
  const { modelPath, voiceId } = resolvePiperModel(process.env, process.cwd(), language);
  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  const tmpDir = path.join(path.dirname(outPath), `.piper_tts_${Date.now()}`);
  fs.mkdirSync(tmpDir, { recursive: true });
  const textPath = path.join(tmpDir, "narration.txt");
  const wavPath = path.join(tmpDir, "voice.wav");
  fs.writeFileSync(textPath, clean, "utf8");

  const bin = process.env.PIPER_TTS_BIN;
  const python = process.env.PIPER_PYTHON || process.env.EDGE_TTS_PYTHON || "python";
  const speakerId = resolvePiperSpeakerId();
  const args = [
    "-m", modelPath,
    "-s", String(speakerId),
    "-i", textPath,
    "-f", wavPath,
    "--length-scale", String(piperLengthScale(opts?.ratePercent)),
    "--sentence-silence", "0.25",
  ];
  const command = bin || python;
  const commandArgs = bin ? args : ["-m", "piper", ...args];

  try {
    await new Promise<void>((resolve, reject) => {
      const child = spawn(command, commandArgs, { windowsHide: true });
      let err = "";
      const timer = setTimeout(() => {
        child.kill();
        reject(new Error(`piper-tts: timeout ${PIPER_TIMEOUT_MS}ms`));
      }, PIPER_TIMEOUT_MS);
      child.stderr.on("data", (d) => { err += String(d); });
      child.on("error", (e) => {
        clearTimeout(timer);
        reject(new Error(
          `piper-tts: không chạy được ${command} (${e.message}). ` +
          `Cài bằng: pip install piper-tts, hoặc đặt PIPER_TTS_BIN/PIPER_PYTHON`
        ));
      });
      child.on("close", (code) => {
        clearTimeout(timer);
        if (code === 0 && fs.existsSync(wavPath) && fs.statSync(wavPath).size > 1000) resolve();
        else reject(new Error(`piper-tts failed (code=${code}): ${err.slice(0, 400)}`));
      });
    });
    await execFileAsync(
      getFFmpegCommand(),
      ["-y", "-i", wavPath, "-codec:a", "libmp3lame", "-b:a", "128k", outPath],
      { timeout: 60_000 }
    );
    if (!fs.existsSync(outPath) || fs.statSync(outPath).size <= 512) {
      throw new Error("piper-tts: produced empty mp3");
    }
    const voice = `${voiceId}#speaker${speakerId}`;
    logger.info("piper-tts ok", { outPath, voice, bytes: fs.statSync(outPath).size });
    return {
      localPath: outPath,
      provider: "piper_tts",
      mode: "real",
      voice,
      timingSource: "proportional_estimate",
    };
  } finally {
    try {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    } catch {
      /* ignore */
    }
  }
}
