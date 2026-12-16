/**
 * Trạng thái giọng theo tầng + voice smoke (issue #5, Vương Voice lane).
 *
 * Readiness thật từng tầng VieNeu/Piper/SAPI cho health/dashboard:
 * - vieneu_tts: PRIMARY (chốt 2026-12-16) — preset nam kể chuyện khóa
 *   allowlist, SDK ghim version, model cache; provision=true thì tự
 *   cài/tải trong giới hạn.
 * - piper_tts: fallback offline, model vi_VN-vivos-x_low speaker 55
 *   đúng size/SHA-256; provision=true thì tự tải/cài trong giới hạn.
 * - windows_sapi: chỉ Windows, kiểm voice culture vi-VN thật qua SAPI.
 * - edge_tts: đã bỏ khỏi đường chính (endpoint bị chặn + monetize
 *   không rõ), chỉ còn báo trạng thái disabled trung thực.
 *
 * Abigail không làm thủ công: chỉ mở MO-DASHBOARD và bấm CREATE.
 */
import { execFile, spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { promisify } from "node:util";
import {
  defaultPiperModelDir,
  ensurePiperProvisioned,
  piperTtsSynthesize,
  PIPER_DEFAULT_SPEAKER_ID,
  PIPER_DEFAULT_VOICE_VI,
  verifyPiperModelFiles,
  type PiperProvisionDeps,
} from "../providers/adapters/piperTtsAdapter.js";
import { prepareTtsText } from "./pronunciation.js";
import {
  defaultVieneuDataDir,
  ensureVieneuProvisioned,
  resolveVieneuPreset,
  vieneuTtsSynthesize,
  vieneuVenvPython,
  type VieneuProvisionDeps,
} from "../providers/adapters/vieneuTtsAdapter.js";

const execFileAsync = promisify(execFile);

export type VoiceTierState = "ready" | "downloading" | "missing" | "error" | "unsupported";

export interface VoiceTierStatus {
  tier: "vieneu_tts" | "edge_tts" | "windows_sapi" | "piper_tts";
  state: VoiceTierState;
  voice: string;
  detail: string;
}

export interface VoiceStatusReport {
  anyReady: boolean;
  tiers: VoiceTierStatus[];
}

export interface VoiceStatusProbes {
  edgeReady?: () => Promise<boolean>;
  sapiReady?: () => Promise<boolean>;
  piperDeps?: PiperProvisionDeps;
  vieneuDeps?: VieneuProvisionDeps;
}

/** Giọng edge nam khóa cho lane Vương (không HoaiMy nữ). */
export const EDGE_TTS_VOICE_VI_MALE = "vi-VN-NamMinhNeural";

function edgePythonCandidates(env: NodeJS.ProcessEnv = process.env): string[] {
  const explicit = (env.EDGE_TTS_PYTHON || env.PIPER_PYTHON || "").trim();
  return explicit ? [explicit] : ["python", "python3", "py"];
}

/** Probe thật: có python nào import được edge_tts không. */
export async function probeEdgeTtsReady(env: NodeJS.ProcessEnv = process.env): Promise<boolean> {
  for (const candidate of edgePythonCandidates(env)) {
    try {
      await execFileAsync(candidate, ["-c", "import edge_tts"], {
        timeout: 10_000,
        windowsHide: true,
      });
      return true;
    } catch {
      /* thử ứng viên tiếp theo */
    }
  }
  return false;
}

/** Probe thật SAPI: Windows + voice culture vi-VN đã cài. */
export async function probeWindowsSapiReady(): Promise<boolean> {
  if (process.platform !== "win32") return false;
  const script =
    "Add-Type -AssemblyName System.Speech; " +
    "$v = (New-Object System.Speech.Synthesis.SpeechSynthesizer).GetInstalledVoices() | " +
    "Where-Object { $_.VoiceInfo.Culture.Name -eq 'vi-VN' }; " +
    "if ($v) { 'vi-VN' } else { exit 3 }";
  try {
    const { stdout } = await execFileAsync(
      "powershell.exe",
      ["-NoProfile", "-NonInteractive", "-Command", script],
      { timeout: 15_000, windowsHide: true }
    );
    return stdout.includes("vi-VN");
  } catch {
    return false;
  }
}

function vieneuTierSync(): VoiceTierStatus {
  const dataDir = defaultVieneuDataDir();
  const pythonReady =
    Boolean((process.env.VIENEU_PYTHON || "").trim()) || fs.existsSync(vieneuVenvPython(dataDir));
  const hub = path.join(dataDir, "hf-cache", "hub");
  let modelCached = false;
  try {
    modelCached = fs
      .readdirSync(hub)
      .some((name) => name.startsWith("models--pnnbao-ump--VieNeu-TTS-v3-Turbo"));
  } catch {
    modelCached = false;
  }
  const preset = resolveVieneuPreset();
  return {
    tier: "vieneu_tts",
    state: pythonReady && modelCached ? "ready" : "missing",
    voice: `vieneu-v3-turbo#${preset}`,
    detail:
      pythonReady && modelCached
        ? `VieNeu primary sẵn sàng: preset nam kể chuyện ${preset}`
        : "VieNeu chưa provision đủ — job cần giọng sẽ tự cài/tải (retry giới hạn) trước khi đọc",
  };
}

function piperTierFromVerify(): VoiceTierStatus {
  const modelDir = defaultPiperModelDir();
  const modelPath =
    process.env.PIPER_VOICE_MODEL || path.join(modelDir, `${PIPER_DEFAULT_VOICE_VI}.onnx`);
  const verify = verifyPiperModelFiles(modelPath);
  return {
    tier: "piper_tts",
    state: verify.ok ? "ready" : "missing",
    voice: `${PIPER_DEFAULT_VOICE_VI}#speaker${PIPER_DEFAULT_SPEAKER_ID}`,
    detail: verify.ok
      ? verify.detail
      : `${verify.detail} — job cần giọng sẽ tự provisioning (retry giới hạn) trước khi đọc`,
  };
}

/**
 * Snapshot đồng bộ cho /health + /api/v1/voice/status (Barish wire):
 * không tải model trong health poll, chỉ kiểm trạng thái thật hiện có.
 */
export function getVoiceTierStatusSync(): VoiceStatusReport {
  const tiers: VoiceTierStatus[] = [];
  let edgeReady = false;
  for (const candidate of edgePythonCandidates()) {
    const probe = spawnSync(candidate, ["-c", "import edge_tts"], {
      timeout: 5_000,
      windowsHide: true,
    });
    if (probe.status === 0) {
      edgeReady = true;
      break;
    }
  }
  tiers.push(vieneuTierSync());
  tiers.push({
    tier: "edge_tts",
    state: "unsupported",
    voice: EDGE_TTS_VOICE_VI_MALE,
    detail: edgeReady
      ? "edge-tts đã bỏ khỏi đường chính 2026-12-16 (monetize không rõ), không synth"
      : "edge-tts đã bỏ khỏi đường chính 2026-12-16, không synth",
  });
  tiers.push(
    process.platform !== "win32"
      ? {
          tier: "windows_sapi",
          state: "unsupported",
          voice: "vi-VN",
          detail: `SAPI chỉ chạy trên Windows (platform=${process.platform})`,
        }
      : {
          tier: "windows_sapi",
          state: "missing",
          voice: "vi-VN",
          detail: "kiểm voice vi-VN thật khi job/smoke chạy (không chặn health poll)",
        }
  );
  tiers.push(piperTierFromVerify());
  return { anyReady: tiers.some((t) => t.state === "ready"), tiers };
}

/**
 * Báo trạng thái từng tầng. `provision: true` thì tự sửa Piper trong
 * giới hạn (tải model/cài binary, retry có hạn) trước khi báo.
 */
export async function getVoiceTierStatus(
  opts: { provision?: boolean; probes?: VoiceStatusProbes } = {}
): Promise<VoiceStatusReport> {
  const tiers: VoiceTierStatus[] = [];
  if (opts.provision) {
    const vieneu = await ensureVieneuProvisioned(process.env, process.cwd(), opts.probes?.vieneuDeps);
    tiers.push({
      tier: "vieneu_tts",
      state: vieneu.state,
      voice: `vieneu-v3-turbo#${vieneu.preset}`,
      detail: vieneu.detail,
    });
  } else {
    tiers.push(vieneuTierSync());
  }
  tiers.push({
    tier: "edge_tts",
    state: "unsupported",
    voice: EDGE_TTS_VOICE_VI_MALE,
    detail: "edge-tts đã bỏ khỏi đường chính 2026-12-16 (endpoint bị chặn + monetize không rõ)",
  });
  if (process.platform !== "win32") {
    tiers.push({
      tier: "windows_sapi",
      state: "unsupported",
      voice: "vi-VN",
      detail: `SAPI chỉ chạy trên Windows (platform=${process.platform})`,
    });
  } else {
    const ready = opts.probes?.sapiReady ? await opts.probes.sapiReady() : await probeWindowsSapiReady();
    tiers.push({
      tier: "windows_sapi",
      state: ready ? "ready" : "missing",
      voice: "vi-VN",
      detail: ready ? "SAPI voice vi-VN sẵn sàng" : "chưa có SAPI voice vi-VN trên máy này",
    });
  }
  if (opts.provision) {
    const piper = await ensurePiperProvisioned(process.env, process.cwd(), opts.probes?.piperDeps);
    tiers.push({
      tier: "piper_tts",
      state: piper.state,
      voice: `${piper.voiceId}#speaker${piper.speakerId}`,
      detail: piper.detail,
    });
  } else {
    tiers.push(piperTierFromVerify());
  }
  return { anyReady: tiers.some((t) => t.state === "ready"), tiers };
}

/**
 * Cổng trước render cho job cần giọng: tự sửa trong giới hạn, không
 * tầng nào sẵn sàng thì throw rõ lý do từng tầng — không lặng lẽ
 * rơi xuống music_only.
 */
export async function ensureVoiceReadyForJob(
  opts: { probes?: VoiceStatusProbes } = {}
): Promise<VoiceStatusReport> {
  const report = await getVoiceTierStatus({ provision: true, probes: opts.probes });
  if (!report.anyReady) {
    const reasons = report.tiers.map((t) => `${t.tier}=${t.state}: ${t.detail}`).join(" | ");
    throw new Error(`VOICE_UNAVAILABLE: không tầng giọng nào sẵn sàng — ${reasons}`);
  }
  return report;
}

export interface VoiceSmokeResult {
  voiceUsed: boolean;
  tier: "vieneu_tts" | "piper_tts";
  voice: string;
  bytes: number;
  fallbackReason: string | null;
}

/**
 * Voice smoke trong sản phẩm: tổng hợp thật một câu kinh tế ngắn bằng
 * VieNeu primary (tự provisioning trước), hỏng thì Piper fallback cứu.
 * Không fake: cả hai hỏng thì voiceUsed=false kèm lý do từng tầng.
 */
export async function runVoiceSmoke(
  opts: {
    text?: string;
    synthesize?: typeof piperTtsSynthesize;
    synthesizeVieneu?: typeof vieneuTtsSynthesize;
  } = {}
): Promise<VoiceSmokeResult> {
  const piperVoice = `${PIPER_DEFAULT_VOICE_VI}#speaker${PIPER_DEFAULT_SPEAKER_ID}`;
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "mathbits-voice-smoke-"));
  const outPath = path.join(dir, "smoke.mp3");
  const spoken = prepareTtsText(
    opts.text || "Đô la chiếm 56,70% dự trữ ngoại hối toàn cầu.",
    "vi"
  );
  let vieneuError = "";
  try {
    const synthVieneu = opts.synthesizeVieneu ?? vieneuTtsSynthesize;
    const res = await synthVieneu(spoken, outPath, "vi");
    const bytes = fs.existsSync(res.localPath) ? fs.statSync(res.localPath).size : 0;
    if (bytes > 512) {
      return { voiceUsed: true, tier: "vieneu_tts", voice: res.voice, bytes, fallbackReason: null };
    }
    vieneuError = "VIENEU_SMOKE_EMPTY_OUTPUT";
  } catch (e) {
    vieneuError = `VIENEU_SMOKE_FAILED:${e instanceof Error ? e.message.slice(0, 200) : String(e)}`;
  }
  try {
    const synth = opts.synthesize ?? piperTtsSynthesize;
    const res = await synth(spoken, outPath, "vi", { ratePercent: -12 });
    const bytes = fs.existsSync(res.localPath) ? fs.statSync(res.localPath).size : 0;
    return {
      voiceUsed: bytes > 512,
      tier: "piper_tts",
      voice: res.voice || piperVoice,
      bytes,
      fallbackReason:
        bytes > 512
          ? `VOICE_PROVIDER_FALLBACK:piper_tts (${vieneuError})`
          : `PIPER_SMOKE_EMPTY_OUTPUT (${vieneuError})`,
    };
  } catch (e) {
    return {
      voiceUsed: false,
      tier: "piper_tts",
      voice: piperVoice,
      bytes: 0,
      fallbackReason: `${vieneuError} | PIPER_SMOKE_FAILED:${e instanceof Error ? e.message.slice(0, 200) : String(e)}`,
    };
  } finally {
    try {
      fs.rmSync(dir, { recursive: true, force: true });
    } catch {
      /* ignore */
    }
  }
}
