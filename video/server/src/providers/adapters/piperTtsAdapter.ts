/**
 * Piper offline TTS fallback — giọng tiếng Việt thật, chạy được cả
 * Windows/Linux khi edge-tts bị chặn và máy không có SAPI voice vi-VN
 * (issue #3, Vương Voice lane 2026-12-15).
 *
 * Không fake voice: thiếu binary/model thì throw rõ kèm lệnh cài/tải.
 * Model KHÔNG commit vào repo (27–61MB); tải một lần:
 *   pip install piper-tts
 *   python -m piper.download_voices --download-dir <dir> vi_VN-vivos-x_low
 * Backend tự tải model về thư mục data mặc định khi cần giọng;
 * PIPER_MODEL_DIR / PIPER_VOICE_MODEL chỉ là override tuỳ chọn.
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
  out.push(path.join(defaultPiperModelDir(env, cwd), `${voiceId}.onnx`));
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
  // Tự provisioning trước khi đọc: thiếu binary/model thì tự tải/cài,
  // không bắt Abigail đặt PIPER_MODEL_DIR tay.
  const provisioned = await ensurePiperProvisioned();
  if (provisioned.state !== "ready") throw new Error(provisioned.detail);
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

/* ------------------------------------------------------------------ */
/* Tự provisioning (Abigail 2026-12-15: không làm thủ công nữa —       */
/* Abigail chỉ mở MO-DASHBOARD và bấm CREATE). Backend tự kiểm tra    */
/* binary + model ở thư mục data mặc định, thiếu thì tự tải/cài từ    */
/* nguồn chính thức với retry có giới hạn. PIPER_MODEL_DIR /          */
/* PIPER_VOICE_MODEL chỉ còn là override tuỳ chọn. Model binary       */
/* không commit vào repo.                                             */
/* ------------------------------------------------------------------ */

export type PiperProvisionState = "ready" | "downloading" | "missing" | "error";

export interface PiperProvisionStatus {
  state: PiperProvisionState;
  voiceId: string;
  speakerId: number;
  modelPath?: string;
  modelDir: string;
  binaryReady: boolean;
  detail: string;
}

export interface PiperProvisionDeps {
  fetchImpl?: typeof fetch;
  runCommand?: (command: string, args: string[]) => Promise<void>;
  maxAttempts?: number;
}

/** Nguồn chính thức của model Piper (rhasspy/piper-voices trên Hugging Face). */
export function piperModelUrls(voiceId: string): { onnx: string; json: string } {
  const m = /^([a-z]+)_([A-Z]+)-(.+)-([^-]+)$/.exec(voiceId);
  if (!m) throw new Error(`piper-tts: voice id không hợp lệ: ${voiceId}`);
  const [, family, region, name, quality] = m;
  const base =
    `https://huggingface.co/rhasspy/piper-voices/resolve/main/` +
    `${family}/${family}_${region}/${name}/${quality}/${voiceId}`;
  return { onnx: `${base}.onnx?download=true`, json: `${base}.onnx.json?download=true` };
}

/** Thư mục data mặc định chứa model, không bắt Abigail đặt tay. */
export function defaultPiperModelDir(
  env: NodeJS.ProcessEnv = process.env,
  cwd: string = process.cwd()
): string {
  if (env.PIPER_MODEL_DIR) return env.PIPER_MODEL_DIR;
  if (env.PIPER_VOICE_MODEL) return path.dirname(env.PIPER_VOICE_MODEL);
  // Backend chạy từ video/server -> server/data; launcher chạy từ video/ -> server/data.
  const base = path.basename(cwd) === "server" ? cwd : path.join(cwd, "server");
  return path.join(base, "data", "voices", "piper");
}

function modelFilesReady(modelPath: string): boolean {
  try {
    return (
      fs.statSync(modelPath).size > 1_000_000 &&
      fs.statSync(`${modelPath}.json`).size > 100
    );
  } catch {
    return false;
  }
}

async function defaultRunCommand(command: string, args: string[]): Promise<void> {
  await execFileAsync(command, args, { timeout: 300_000, windowsHide: true });
}

async function piperBinaryReady(
  env: NodeJS.ProcessEnv,
  runCommand: NonNullable<PiperProvisionDeps["runCommand"]>
): Promise<boolean> {
  if (env.PIPER_TTS_BIN) return fs.existsSync(env.PIPER_TTS_BIN);
  const python = env.PIPER_PYTHON || env.EDGE_TTS_PYTHON || "python";
  try {
    await runCommand(python, ["-c", "import piper"]);
    return true;
  } catch {
    return false;
  }
}

let provisioningInFlight: Promise<PiperProvisionStatus> | null = null;

/**
 * Bảo đảm Piper sẵn sàng: kiểm tra binary + model, thiếu thì tự cài
 * `piper-tts` (pip, nguồn PyPI chính thức) và tự tải model, retry tối đa
 * `maxAttempts` lần (mặc định 2). Không throw — trả trạng thái để tầng
 * trên quyết định fail sớm kèm lý do.
 */
export async function ensurePiperProvisioned(
  env: NodeJS.ProcessEnv = process.env,
  cwd: string = process.cwd(),
  deps: PiperProvisionDeps = {}
): Promise<PiperProvisionStatus> {
  if (provisioningInFlight) return provisioningInFlight;
  provisioningInFlight = (async (): Promise<PiperProvisionStatus> => {
    const voiceId = env.PIPER_VOICE_ID || PIPER_DEFAULT_VOICE_VI;
    const speakerId = resolvePiperSpeakerId(env);
    const modelDir = defaultPiperModelDir(env, cwd);
    const modelPath = env.PIPER_VOICE_MODEL || path.join(modelDir, `${voiceId}.onnx`);
    const fetchImpl = deps.fetchImpl || fetch;
    const runCommand = deps.runCommand || defaultRunCommand;
    const maxAttempts = Math.max(1, Math.min(3, deps.maxAttempts ?? 2));
    const autoProvision = env.PIPER_AUTO_PROVISION !== "0";

    let binaryReady = await piperBinaryReady(env, runCommand);
    let lastError = "";

    for (let attempt = 1; attempt <= maxAttempts; attempt++) {
      try {
        if (!binaryReady) {
          if (!autoProvision) {
            return { state: "missing", voiceId, speakerId, modelDir, binaryReady, detail: "piper-tts chưa cài và PIPER_AUTO_PROVISION=0" };
          }
          const python = env.PIPER_PYTHON || env.EDGE_TTS_PYTHON || "python";
          logger.info("piper-tts auto-install", { attempt });
          await runCommand(python, ["-m", "pip", "install", "--user", "piper-tts"]);
          binaryReady = await piperBinaryReady(env, runCommand);
          if (!binaryReady) throw new Error("cài piper-tts xong vẫn không import được");
        }
        if (!modelFilesReady(modelPath)) {
          if (!autoProvision) {
            return { state: "missing", voiceId, speakerId, modelDir, binaryReady, detail: `thiếu model ${voiceId} và PIPER_AUTO_PROVISION=0` };
          }
          logger.info("piper-tts auto-download model", { attempt, voiceId, modelDir });
          fs.mkdirSync(modelDir, { recursive: true });
          const urls = piperModelUrls(voiceId);
          for (const [url, dest] of [
            [urls.onnx, modelPath],
            [urls.json, `${modelPath}.json`],
          ] as const) {
            if (fs.existsSync(dest) && fs.statSync(dest).size > 100) continue;
            const res = await fetchImpl(url);
            if (!res.ok) throw new Error(`tải model HTTP ${res.status}: ${url}`);
            const buf = Buffer.from(await res.arrayBuffer());
            if (buf.length < 100) throw new Error(`tải model rỗng: ${url}`);
            const tmp = `${dest}.part`;
            fs.writeFileSync(tmp, buf);
            fs.renameSync(tmp, dest);
          }
        }
        if (binaryReady && modelFilesReady(modelPath)) {
          return {
            state: "ready", voiceId, speakerId, modelPath, modelDir, binaryReady,
            detail: `Piper sẵn sàng: ${voiceId}#speaker${speakerId}`,
          };
        }
        throw new Error("model/binary vẫn chưa đủ sau provisioning");
      } catch (e) {
        lastError = e instanceof Error ? e.message : String(e);
        logger.warn("piper-tts provisioning attempt failed", { attempt, error: lastError });
      }
    }
    return {
      state: "error", voiceId, speakerId, modelDir, binaryReady,
      detail: `Piper provisioning lỗi sau ${maxAttempts} lần: ${lastError}`,
    };
  })();
  try {
    return await provisioningInFlight;
  } finally {
    provisioningInFlight = null;
  }
}
