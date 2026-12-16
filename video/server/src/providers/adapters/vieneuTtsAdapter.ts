/**
 * VieNeu-TTS v3 Turbo — primary voice (Abigail/Barish chốt 2026-12-16,
 * hub e17485d6). Edge NamMinh bỏ khỏi đường chính (endpoint bị chặn +
 * quyền monetize không rõ); Piper giữ fallback offline.
 *
 * License kiểm chứng độc lập 2026-12-16 từ model card chính thức
 * https://huggingface.co/ngoctham/VieNeu-TTS-v3-Turbo (upstream
 * pnnbao-ump/VieNeu-TTS-v3-Turbo): Apache-2.0 áp cho toàn bộ artifact
 * gồm weights, ONNX exports, configs/tokenizers và preset-voice assets;
 * audio tạo bằng preset voices dùng thương mại/monetize được, không phí
 * thêm; speakers preset đã consent cho AI training + synthetic speech.
 * Consent chỉ phủ preset đóng gói — KHÔNG clone giọng người thật.
 *
 * Chỉ dùng preset nam kể chuyện trong allowlist; env không đổi được
 * sang giọng nữ/news. Model không commit vào repo: backend tự
 * provision venv + SDK ghim version + model cache trong data dir,
 * Abigail chỉ mở MO-DASHBOARD bấm CREATE.
 */
import { randomUUID } from "node:crypto";
import { spawn, execFile, type ChildProcessWithoutNullStreams } from "node:child_process";
import { promisify } from "node:util";
import fs from "node:fs";
import path from "node:path";
import { getFFmpegCommand } from "../../utils/platform.js";
import { logger } from "../../utils/logger.js";

const execFileAsync = promisify(execFile);

export const VIENEU_SDK_VERSION = "3.8.7";
/**
 * Requirements ghim cho provisioning. `tokenizers<1` bắt buộc:
 * tokenizers 1.0.0 bỏ `Tokenizer.encode` mà vieneu 3.8.7 gọi trong
 * infer (AttributeError, tái hiện 2026-12-16 trên venv sạch) — import
 * vieneu vẫn qua nên readiness phải kiểm cả encode, không chỉ version.
 */
export const VIENEU_PIP_REQUIREMENTS = [
  `vieneu==${VIENEU_SDK_VERSION}`,
  "tokenizers<1",
] as const;
export const VIENEU_MODEL_REPO = "pnnbao-ump/VieNeu-TTS-v3-Turbo";
export const VIENEU_LICENSE_URL = "https://huggingface.co/ngoctham/VieNeu-TTS-v3-Turbo";
/** Preset nam kể chuyện được phép (SDK 3.8.7 list_preset_voices). */
export const VIENEU_MALE_STORYTELLING_PRESETS = [
  "Thiện Minh",
  "Thanh Bình",
  "Thái Sơn",
  "Thiền Tâm Đức",
] as const;
/**
 * Thái Sơn (Nam · Nam · kể chuyện) chốt bằng số đo 2026-12-16: chậm
 * nhất trong 3 preset kể chuyện (250 wpm vs Thiện Minh 274/Thanh Bình
 * 268), F0 median 116,6Hz; Thanh Bình F0 181,9Hz quá cao cho nam trầm.
 */
export const VIENEU_DEFAULT_PRESET = "Thái Sơn";
const VIENEU_TIMEOUT_MS = 600_000;

/** Preset khóa theo allowlist nam kể chuyện; env lạ/nữ -> mặc định. */
export function resolveVieneuPreset(env: NodeJS.ProcessEnv = process.env): string {
  const wanted = (env.VIENEU_PRESET || "").trim();
  return (VIENEU_MALE_STORYTELLING_PRESETS as readonly string[]).includes(wanted)
    ? wanted
    : VIENEU_DEFAULT_PRESET;
}

export function resolveVieneuPrecision(env: NodeJS.ProcessEnv = process.env): "int8" | "fp32" {
  return env.VIENEU_PRECISION?.trim().toLowerCase() === "fp32" ? "fp32" : "int8";
}

/** Thư mục data mặc định chứa venv + model cache VieNeu. */
export function defaultVieneuDataDir(
  env: NodeJS.ProcessEnv = process.env,
  cwd: string = process.cwd()
): string {
  if (env.VIENEU_DATA_DIR) return env.VIENEU_DATA_DIR;
  const base = path.basename(cwd) === "server" ? cwd : path.join(cwd, "server");
  return path.join(base, "data", "voices", "vieneu");
}

export function vieneuVenvPython(dataDir: string): string {
  return process.platform === "win32"
    ? path.join(dataDir, "venv", "Scripts", "python.exe")
    : path.join(dataDir, "venv", "bin", "python");
}

function vieneuEnv(env: NodeJS.ProcessEnv, dataDir: string): NodeJS.ProcessEnv {
  return {
    ...env,
    HF_HOME: env.HF_HOME || path.join(dataDir, "hf-cache"),
    // Xet từng làm tải model bị disconnect (Phase 2, 2026-12-16).
    HF_HUB_DISABLE_XET: env.HF_HUB_DISABLE_XET || "1",
  };
}

export type VieneuProvisionState = "ready" | "downloading" | "missing" | "error";

export interface VieneuProvisionStatus {
  state: VieneuProvisionState;
  preset: string;
  dataDir: string;
  pythonReady: boolean;
  modelCached: boolean;
  detail: string;
}

export interface VieneuProvisionDeps {
  runCommand?: (command: string, args: string[], env: NodeJS.ProcessEnv) => Promise<void>;
  maxAttempts?: number;
}

async function defaultRunCommand(
  command: string,
  args: string[],
  env: NodeJS.ProcessEnv
): Promise<void> {
  await execFileAsync(command, args, { timeout: 900_000, windowsHide: true, env });
}

function modelCacheReady(dataDir: string): boolean {
  const hub = path.join(dataDir, "hf-cache", "hub");
  try {
    return fs
      .readdirSync(hub)
      .some((name) => name.startsWith("models--pnnbao-ump--VieNeu-TTS-v3-Turbo"));
  } catch {
    return false;
  }
}

let provisioningInFlight: Promise<VieneuProvisionStatus> | null = null;

/**
 * Bảo đảm VieNeu sẵn sàng: venv riêng + `vieneu==3.8.7` từ PyPI chính
 * thức, model tải từ Hugging Face chính thức khi load lần đầu (sidecar
 * warm-load trong ensure). Retry giới hạn, không throw — trả trạng
 * thái để tầng trên fail sớm kèm lý do, không music_only lặng lẽ.
 */
export async function ensureVieneuProvisioned(
  env: NodeJS.ProcessEnv = process.env,
  cwd: string = process.cwd(),
  deps: VieneuProvisionDeps = {}
): Promise<VieneuProvisionStatus> {
  if (provisioningInFlight) return provisioningInFlight;
  provisioningInFlight = (async (): Promise<VieneuProvisionStatus> => {
    const preset = resolveVieneuPreset(env);
    const dataDir = defaultVieneuDataDir(env, cwd);
    const runCommand = deps.runCommand || defaultRunCommand;
    const maxAttempts = Math.max(1, Math.min(3, deps.maxAttempts ?? 2));
    const autoProvision = env.VIENEU_AUTO_PROVISION !== "0";
    const childEnv = vieneuEnv(env, dataDir);
    const venvPython = vieneuVenvPython(dataDir);
    const explicitPython = (env.VIENEU_PYTHON || "").trim();
    let lastError = "";

    const pythonReady = async (): Promise<string | null> => {
      for (const candidate of [explicitPython, venvPython].filter(Boolean)) {
        try {
          await runCommand(
            candidate,
            [
              "-c",
              `import importlib.metadata as m; assert m.version("vieneu") == "${VIENEU_SDK_VERSION}"; from tokenizers import Tokenizer; assert hasattr(Tokenizer, "encode"), "tokenizers>=1 breaks vieneu 3.8.7 infer"; import vieneu`,
            ],
            childEnv
          );
          return candidate;
        } catch {
          /* thử ứng viên tiếp theo */
        }
      }
      return null;
    };

    for (let attempt = 1; attempt <= maxAttempts; attempt++) {
      try {
        let python = await pythonReady();
        if (!python) {
          if (!autoProvision) {
            return {
              state: "missing",
              preset,
              dataDir,
              pythonReady: false,
              modelCached: modelCacheReady(dataDir),
              detail: `vieneu==${VIENEU_SDK_VERSION} chưa cài và VIENEU_AUTO_PROVISION=0`,
            };
          }
          const systemPython =
            env.PIPER_PYTHON || (process.platform === "win32" ? "python" : "python3");
          logger.info("vieneu auto-install", { attempt, version: VIENEU_SDK_VERSION });
          if (!fs.existsSync(venvPython)) {
            fs.mkdirSync(dataDir, { recursive: true });
            await runCommand(systemPython, ["-m", "venv", path.join(dataDir, "venv")], childEnv);
          }
          await runCommand(
            venvPython,
            ["-m", "pip", "install", ...VIENEU_PIP_REQUIREMENTS],
            childEnv
          );
          python = await pythonReady();
          if (!python) throw new Error("cài vieneu xong vẫn không import đúng version");
        }
        // Warm-load: tải model chính thức về cache + kiểm preset khóa
        // có thật trong roster của SDK đã ghim, trước khi báo ready.
        await runCommand(
          python,
          [
            "-c",
            [
              "from vieneu import Vieneu",
              `tts = Vieneu(mode="v3turbo", backend="onnx", precision="${resolveVieneuPrecision(env)}", threads=4)`,
              "voices = [v for _, v in tts.list_preset_voices()]",
              `assert ${JSON.stringify(preset)} in voices, voices`,
              `print("vieneu-ready", ${JSON.stringify(preset)})`,
            ].join("\n"),
          ],
          childEnv
        );
        return {
          state: "ready",
          preset,
          dataDir,
          pythonReady: true,
          modelCached: modelCacheReady(dataDir),
          detail: `VieNeu sẵn sàng: preset nam kể chuyện ${preset} (SDK ${VIENEU_SDK_VERSION}, Apache-2.0)`,
        };
      } catch (e) {
        lastError = e instanceof Error ? e.message : String(e);
        logger.warn("vieneu provisioning attempt failed", { attempt, error: lastError });
      }
    }
    return {
      state: "error",
      preset,
      dataDir,
      pythonReady: false,
      modelCached: modelCacheReady(dataDir),
      detail: `VieNeu provisioning lỗi sau ${maxAttempts} lần: ${lastError.slice(0, 300)}`,
    };
  })();
  try {
    return await provisioningInFlight;
  } finally {
    provisioningInFlight = null;
  }
}

/* ------------------------------------------------------------------ */
/* Sidecar bền: load model một lần, synth từng segment qua JSON lines. */
/* Load VieNeu tốn hàng chục giây; spawn mỗi segment là không chấp    */
/* nhận được cho job 15 cảnh. Hàng đợi tuần tự (maxConcurrency=1).    */
/* ------------------------------------------------------------------ */

const SIDECAR_SCRIPT = `
import json, os, sys, time
os.environ.setdefault("HF_HUB_DISABLE_XET", "1")
from vieneu import Vieneu
precision = os.environ.get("VIENEU_PRECISION", "int8")
t0 = time.perf_counter()
tts = Vieneu(mode="v3turbo", backend="onnx", precision=precision, threads=4)
print(json.dumps({"ready": True, "loadSec": time.perf_counter() - t0}), flush=True)
for line in sys.stdin:
    line = line.strip()
    if not line:
        continue
    req = json.loads(line)
    t = time.perf_counter()
    try:
        audio = tts.infer(req["text"], voice=req["voice"])
        tts.save(audio, req["outPath"])
        print(json.dumps({"id": req["id"], "ok": True,
                          "durationSec": len(audio) / 48000,
                          "synthSec": time.perf_counter() - t}), flush=True)
    except Exception as e:
        print(json.dumps({"id": req["id"], "ok": False, "error": str(e)[:500]}), flush=True)
`;

interface SidecarReply {
  id?: number;
  ready?: boolean;
  loadSec?: number;
  ok?: boolean;
  durationSec?: number;
  synthSec?: number;
  error?: string;
}

class VieneuSidecar {
  private child: ChildProcessWithoutNullStreams | null = null;
  private buffer = "";
  private nextId = 1;
  private pending = new Map<
    number,
    { resolve: (r: SidecarReply) => void; reject: (e: Error) => void }
  >();
  private readyPromise: Promise<void> | null = null;
  private queue: Promise<unknown> = Promise.resolve();
  loadSec = 0;

  constructor(
    private python: string,
    private env: NodeJS.ProcessEnv,
    private dataDir: string
  ) {}

  private start(): Promise<void> {
    if (this.readyPromise) return this.readyPromise;
    fs.mkdirSync(this.dataDir, { recursive: true });
    const scriptPath = path.join(this.dataDir, "vieneu_sidecar.py");
    fs.writeFileSync(scriptPath, SIDECAR_SCRIPT, "utf8");
    this.readyPromise = new Promise<void>((resolve, reject) => {
      const child = spawn(this.python, [scriptPath], {
        windowsHide: true,
        env: { ...this.env, VIENEU_PRECISION: resolveVieneuPrecision(this.env) },
      });
      this.child = child;
      let stderr = "";
      const timer = setTimeout(() => {
        child.kill();
        reject(new Error(`vieneu sidecar load timeout ${VIENEU_TIMEOUT_MS}ms: ${stderr.slice(0, 300)}`));
      }, VIENEU_TIMEOUT_MS);
      child.stderr.on("data", (d) => {
        stderr += String(d);
      });
      child.stdout.on("data", (d) => {
        this.buffer += String(d);
        let idx: number;
        while ((idx = this.buffer.indexOf("\n")) >= 0) {
          const line = this.buffer.slice(0, idx).trim();
          this.buffer = this.buffer.slice(idx + 1);
          if (!line) continue;
          let msg: SidecarReply;
          try {
            msg = JSON.parse(line) as SidecarReply;
          } catch {
            continue;
          }
          if (msg.ready) {
            this.loadSec = msg.loadSec || 0;
            clearTimeout(timer);
            resolve();
          } else if (typeof msg.id === "number") {
            const waiter = this.pending.get(msg.id);
            if (waiter) {
              this.pending.delete(msg.id);
              waiter.resolve(msg);
            }
          }
        }
      });
      child.on("error", (e) => {
        clearTimeout(timer);
        this.reset();
        reject(new Error(`vieneu sidecar không chạy được: ${e.message}`));
      });
      child.on("close", (code) => {
        clearTimeout(timer);
        const err = new Error(
          `vieneu sidecar thoát code=${code}: ${stderr.slice(0, 400)}`
        );
        for (const waiter of this.pending.values()) waiter.reject(err);
        this.pending.clear();
        this.reset();
        reject(err);
      });
    });
    return this.readyPromise;
  }

  private reset(): void {
    this.child = null;
    this.readyPromise = null;
    this.buffer = "";
  }

  async synth(text: string, voice: string, wavPath: string): Promise<SidecarReply> {
    const run = async (): Promise<SidecarReply> => {
      await this.start();
      const id = this.nextId++;
      const reply = new Promise<SidecarReply>((resolve, reject) => {
        const timer = setTimeout(() => {
          this.pending.delete(id);
          this.child?.kill();
          this.reset();
          reject(new Error(`vieneu synth timeout ${VIENEU_TIMEOUT_MS}ms`));
        }, VIENEU_TIMEOUT_MS);
        this.pending.set(id, {
          resolve: (r) => {
            clearTimeout(timer);
            resolve(r);
          },
          reject: (e) => {
            clearTimeout(timer);
            reject(e);
          },
        });
      });
      this.child!.stdin.write(
        JSON.stringify({ id, text, voice, outPath: wavPath }) + "\n"
      );
      const result = await reply;
      if (!result.ok) throw new Error(`vieneu synth failed: ${result.error || "unknown"}`);
      return result;
    };
    const chained = this.queue.then(run, run);
    this.queue = chained.catch(() => undefined);
    return chained;
  }
}

let sidecar: VieneuSidecar | null = null;

export interface VieneuTtsResult {
  localPath: string;
  provider: "vieneu_tts";
  mode: "real";
  voice: string;
  timingSource: "measured_segment";
  synthSec: number;
  durationSec: number;
}

export async function vieneuTtsSynthesize(
  text: string,
  outPath: string,
  language = "vi",
  _opts?: { ratePercent?: number }
): Promise<VieneuTtsResult> {
  const clean = String(text || "").replace(/\s+/g, " ").trim();
  if (clean.length < 4) throw new Error("vieneu-tts: empty text");
  if (!language.toLowerCase().startsWith("vi") && !language.toLowerCase().startsWith("en")) {
    throw new Error(`vieneu-tts: unsupported language ${language}`);
  }
  const provisioned = await ensureVieneuProvisioned();
  if (provisioned.state !== "ready") throw new Error(provisioned.detail);
  const preset = provisioned.preset;
  const dataDir = provisioned.dataDir;
  const python = (process.env.VIENEU_PYTHON || "").trim() || vieneuVenvPython(dataDir);
  if (!sidecar) sidecar = new VieneuSidecar(python, vieneuEnv(process.env, dataDir), dataDir);

  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  // Orchestrator synth song song 2 segment: Date.now() trung ms lam hai
  // segment dung chung tmpDir, segment xong truoc xoa wav cua segment kia
  // (loi that 2026-12-16 product-path proof hook-02). UUID moi lan synth.
  const tmpDir = path.join(path.dirname(outPath), `.vieneu_tts_${randomUUID()}`);
  fs.mkdirSync(tmpDir, { recursive: true });
  const wavPath = path.join(tmpDir, "voice.wav");
  try {
    const reply = await sidecar.synth(clean, preset, wavPath);
    if (!fs.existsSync(wavPath) || fs.statSync(wavPath).size <= 1000) {
      throw new Error("vieneu-tts: produced empty wav");
    }
    await execFileAsync(
      getFFmpegCommand(),
      ["-y", "-i", wavPath, "-codec:a", "libmp3lame", "-b:a", "160k", outPath],
      { timeout: 60_000, windowsHide: true }
    );
    if (!fs.existsSync(outPath) || fs.statSync(outPath).size <= 512) {
      throw new Error("vieneu-tts: produced empty mp3");
    }
    const voice = `vieneu-v3-turbo#${preset}`;
    logger.info("vieneu-tts ok", {
      outPath,
      voice,
      bytes: fs.statSync(outPath).size,
      synthSec: reply.synthSec,
      durationSec: reply.durationSec,
    });
    return {
      localPath: outPath,
      provider: "vieneu_tts",
      mode: "real",
      voice,
      timingSource: "measured_segment",
      synthSec: reply.synthSec || 0,
      durationSec: reply.durationSec || 0,
    };
  } finally {
    try {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    } catch {
      /* ignore */
    }
  }
}
