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
import crypto from "node:crypto";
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

/**
 * Speaker Piper khóa cứng 55 (giọng nam, issue #5): env không được đổi
 * sang speaker khác — đổi speaker là đổi giọng đọc của Vương.
 */
export function resolvePiperSpeakerId(_env: NodeJS.ProcessEnv = process.env): number {
  return PIPER_DEFAULT_SPEAKER_ID;
}

/**
 * Kích thước + SHA-256 của model chính thức vi_VN-vivos-x_low
 * (rhasspy/piper-voices), đo trên bản tải chính thức 2026-12-15.
 * Provisioning kiểm cả hai trước khi báo ready; file lệch là tải lại
 * trong giới hạn retry, không đọc bằng model hỏng/giả.
 */
export const PIPER_MODEL_EXPECTED = {
  onnxSize: 27_789_413,
  onnxSha256: "6ab13374eb0862021a545befe7727aef59e16117f1c075aa9e0362237ecc98ae",
  jsonSize: 5_592,
  jsonSha256: "9dc373d69b0e4f39d864cb8ac9fe42cee49817a0f02d831e57a9ce6e944e234a",
} as const;

export interface PiperModelExpectation {
  onnxSize: number;
  onnxSha256: string;
  jsonSize: number;
  jsonSha256: string;
}

function sha256File(filePath: string): string {
  return crypto.createHash("sha256").update(fs.readFileSync(filePath)).digest("hex");
}

const modelVerifyCache = new Map<string, { size: number; mtimeMs: number; ok: boolean; detail: string }>();

/**
 * Kiểm model thật: đủ .onnx + .onnx.json, đúng size/SHA-256 của bản
 * chính thức, json khai đúng dataset vivos / ngôn ngữ vi_VN và có
 * speaker 55. Cache theo size+mtime để health poll không hash lại.
 */
export function verifyPiperModelFiles(
  modelPath: string,
  expected: PiperModelExpectation = PIPER_MODEL_EXPECTED
): { ok: boolean; detail: string } {
  try {
    const onnxStat = fs.statSync(modelPath);
    const jsonStat = fs.statSync(`${modelPath}.json`);
    const cacheKey = `${modelPath}|${expected.onnxSha256}`;
    const cached = modelVerifyCache.get(cacheKey);
    if (cached && cached.size === onnxStat.size && cached.mtimeMs === onnxStat.mtimeMs) {
      return { ok: cached.ok, detail: cached.detail };
    }
    let detail = "";
    if (onnxStat.size !== expected.onnxSize) {
      detail = `model .onnx size=${onnxStat.size} != ${expected.onnxSize} (bản chính thức)`;
    } else if (jsonStat.size !== expected.jsonSize) {
      detail = `model .onnx.json size=${jsonStat.size} != ${expected.jsonSize} (bản chính thức)`;
    } else if (sha256File(modelPath) !== expected.onnxSha256) {
      detail = "model .onnx SHA-256 không khớp bản chính thức rhasspy/piper-voices";
    } else if (sha256File(`${modelPath}.json`) !== expected.jsonSha256) {
      detail = "model .onnx.json SHA-256 không khớp bản chính thức rhasspy/piper-voices";
    } else {
      const meta = JSON.parse(fs.readFileSync(`${modelPath}.json`, "utf8")) as {
        dataset?: string;
        num_speakers?: number;
        language?: { code?: string };
      };
      if (meta.dataset !== "vivos" || meta.language?.code !== "vi_VN") {
        detail = `model json dataset/language sai: ${meta.dataset}/${meta.language?.code}`;
      } else if (!meta.num_speakers || meta.num_speakers <= PIPER_DEFAULT_SPEAKER_ID) {
        detail = `model json num_speakers=${meta.num_speakers} không có speaker ${PIPER_DEFAULT_SPEAKER_ID}`;
      } else {
        detail = `model ${PIPER_DEFAULT_VOICE_VI} đúng size/SHA-256, speaker ${PIPER_DEFAULT_SPEAKER_ID} sẵn sàng`;
      }
    }
    const ok = detail.startsWith("model " + PIPER_DEFAULT_VOICE_VI + " đúng");
    modelVerifyCache.set(cacheKey, { size: onnxStat.size, mtimeMs: onnxStat.mtimeMs, ok, detail });
    return { ok, detail };
  } catch (e) {
    return { ok: false, detail: `thiếu model ${PIPER_DEFAULT_VOICE_VI}.onnx (+ .json): ${e instanceof Error ? e.message : String(e)}` };
  }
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
  const voiceId = PIPER_DEFAULT_VOICE_VI; // khóa cứng giọng nam (issue #5), PIPER_MODEL_DIR chỉ override thư mục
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
  const python = process.env.PIPER_PYTHON || process.env.EDGE_TTS_PYTHON || (process.platform === "win32" ? "python" : "python3");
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
  /** Chỉ cho test: kỳ vọng size/SHA của fixture thay bản chính thức. */
  expectedModel?: PiperModelExpectation;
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

function modelFilesReady(modelPath: string, expected?: PiperModelExpectation): boolean {
  return verifyPiperModelFiles(modelPath, expected).ok;
}

async function defaultRunCommand(command: string, args: string[]): Promise<void> {
  await execFileAsync(command, args, { timeout: 300_000, windowsHide: true });
}

/** Python trong venv tự provision (PEP 668: pip --user bị chặn trên Linux). */
export function piperVenvPython(modelDir: string): string {
  return process.platform === "win32"
    ? path.join(modelDir, "venv", "Scripts", "python.exe")
    : path.join(modelDir, "venv", "bin", "python");
}

async function piperBinaryReady(
  env: NodeJS.ProcessEnv,
  runCommand: NonNullable<PiperProvisionDeps["runCommand"]>
): Promise<boolean> {
  if (env.PIPER_TTS_BIN) return fs.existsSync(env.PIPER_TTS_BIN);
  const python = env.PIPER_PYTHON || env.EDGE_TTS_PYTHON || (process.platform === "win32" ? "python" : "python3");
  for (const candidate of [python, piperVenvPython(defaultPiperModelDir(env))]) {
    try {
      await runCommand(candidate, ["-c", "import piper"]);
      if (candidate !== python) env.PIPER_PYTHON = candidate;
      return true;
    } catch { /* try next candidate */ }
  }
  return false;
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
    const voiceId = PIPER_DEFAULT_VOICE_VI; // khóa cứng giọng nam (issue #5), PIPER_MODEL_DIR chỉ override thư mục
    const speakerId = resolvePiperSpeakerId(env);
    const modelDir = defaultPiperModelDir(env, cwd);
    const modelPath = env.PIPER_VOICE_MODEL || path.join(modelDir, `${voiceId}.onnx`);
    const fetchImpl = deps.fetchImpl || fetch;
    const runCommand = deps.runCommand || defaultRunCommand;
    const maxAttempts = Math.max(1, Math.min(3, deps.maxAttempts ?? 2));
    const autoProvision = env.PIPER_AUTO_PROVISION !== "0";
    const expected = deps.expectedModel ?? PIPER_MODEL_EXPECTED;

    let binaryReady = await piperBinaryReady(env, runCommand);
    let lastError = "";

    for (let attempt = 1; attempt <= maxAttempts; attempt++) {
      try {
        if (!binaryReady) {
          if (!autoProvision) {
            return { state: "missing", voiceId, speakerId, modelDir, binaryReady, detail: "piper-tts chưa cài và PIPER_AUTO_PROVISION=0" };
          }
          const python = env.PIPER_PYTHON || env.EDGE_TTS_PYTHON || (process.platform === "win32" ? "python" : "python3");
          logger.info("piper-tts auto-install", { attempt });
          try {
            await runCommand(python, ["-m", "pip", "install", "--user", "piper-tts"]);
          } catch {
            // PEP 668 externally-managed Python: provision into a venv
            // under the model dir instead of failing CREATE.
            const venvPython = piperVenvPython(modelDir);
            if (!fs.existsSync(venvPython)) {
              fs.mkdirSync(modelDir, { recursive: true });
              await runCommand(python, ["-m", "venv", path.join(modelDir, "venv")]);
            }
            await runCommand(venvPython, ["-m", "pip", "install", "piper-tts"]);
            env.PIPER_PYTHON = venvPython;
          }
          binaryReady = await piperBinaryReady(env, runCommand);
          if (!binaryReady) throw new Error("cài piper-tts xong vẫn không import được");
        }
        if (!modelFilesReady(modelPath, expected)) {
          if (!autoProvision) {
            return { state: "missing", voiceId, speakerId, modelDir, binaryReady, detail: `thiếu model ${voiceId} và PIPER_AUTO_PROVISION=0` };
          }
          logger.info("piper-tts auto-download model", { attempt, voiceId, modelDir });
          fs.mkdirSync(modelDir, { recursive: true });
          const urls = piperModelUrls(voiceId);
          for (const [url, dest, wantSize, wantSha] of [
            [urls.onnx, modelPath, expected.onnxSize, expected.onnxSha256],
            [urls.json, `${modelPath}.json`, expected.jsonSize, expected.jsonSha256],
          ] as const) {
            if (
              fs.existsSync(dest) &&
              fs.statSync(dest).size === wantSize &&
              sha256File(dest) === wantSha
            ) {
              continue;
            }
            const res = await fetchImpl(url);
            if (!res.ok) throw new Error(`tải model HTTP ${res.status}: ${url}`);
            const buf = Buffer.from(await res.arrayBuffer());
            if (buf.length !== wantSize) {
              throw new Error(`tải model sai size ${buf.length} != ${wantSize}: ${url}`);
            }
            const sha = crypto.createHash("sha256").update(buf).digest("hex");
            if (sha !== wantSha) {
              throw new Error(`tải model SHA-256 không khớp bản chính thức: ${url}`);
            }
            const tmp = `${dest}.part`;
            fs.writeFileSync(tmp, buf);
            fs.renameSync(tmp, dest);
          }
        }
        if (binaryReady && modelFilesReady(modelPath, expected)) {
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
