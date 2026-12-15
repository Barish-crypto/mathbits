/**
 * Trạng thái giọng theo tầng + voice smoke (issue #5, Vương Voice lane).
 *
 * Readiness thật từng tầng edge/SAPI/Piper cho health/dashboard:
 * - edge_tts: python import được edge_tts (giọng nam vi-VN-NamMinhNeural);
 *   endpoint có thể vẫn bị chặn lúc synth — job ghi fallbackReason và
 *   tầng dưới cứu, không báo ready giả cho endpoint chưa thử.
 * - windows_sapi: chỉ Windows, kiểm voice culture vi-VN thật qua SAPI.
 * - piper_tts: binary import được + model vi_VN-vivos-x_low speaker 55
 *   đúng size/SHA-256; provision=true thì tự tải/cài trong giới hạn.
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

const execFileAsync = promisify(execFile);

export type VoiceTierState = "ready" | "downloading" | "missing" | "error" | "unsupported";

export interface VoiceTierStatus {
  tier: "edge_tts" | "windows_sapi" | "piper_tts";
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
  tiers.push({
    tier: "edge_tts",
    state: edgeReady ? "ready" : "missing",
    voice: EDGE_TTS_VOICE_VI_MALE,
    detail: edgeReady
      ? `edge-tts import được, giọng nam ${EDGE_TTS_VOICE_VI_MALE} (endpoint kiểm lúc synth)`
      : "chưa có python import được edge_tts — SAPI/Piper sẽ cứu khi job chạy",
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
  try {
    const ready = opts.probes?.edgeReady ? await opts.probes.edgeReady() : await probeEdgeTtsReady();
    tiers.push({
      tier: "edge_tts",
      state: ready ? "ready" : "missing",
      voice: EDGE_TTS_VOICE_VI_MALE,
      detail: ready
        ? `edge-tts sẵn sàng (${EDGE_TTS_VOICE_VI_MALE}, endpoint kiểm lúc synth)`
        : "chưa có python import được edge_tts — tầng dưới sẽ cứu",
    });
  } catch (e) {
    tiers.push({
      tier: "edge_tts",
      state: "error",
      voice: EDGE_TTS_VOICE_VI_MALE,
      detail: e instanceof Error ? e.message : String(e),
    });
  }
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
  tier: "piper_tts";
  voice: string;
  bytes: number;
  fallbackReason: string | null;
}

/**
 * Voice smoke trong sản phẩm: tổng hợp thật một câu kinh tế ngắn bằng
 * Piper (tự provisioning trước), kiểm file audio thật. Không fake:
 * hỏng thì voiceUsed=false kèm lý do tầng Piper.
 */
export async function runVoiceSmoke(
  opts: { text?: string; synthesize?: typeof piperTtsSynthesize } = {}
): Promise<VoiceSmokeResult> {
  const voice = `${PIPER_DEFAULT_VOICE_VI}#speaker${PIPER_DEFAULT_SPEAKER_ID}`;
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "mathbits-voice-smoke-"));
  const outPath = path.join(dir, "smoke.mp3");
  try {
    const synth = opts.synthesize ?? piperTtsSynthesize;
    const res = await synth(
      prepareTtsText(opts.text || "Đô la chiếm 56,70% dự trữ ngoại hối toàn cầu.", "vi"),
      outPath,
      "vi",
      { ratePercent: -12 }
    );
    const bytes = fs.existsSync(res.localPath) ? fs.statSync(res.localPath).size : 0;
    return {
      voiceUsed: bytes > 512,
      tier: "piper_tts",
      voice: res.voice || voice,
      bytes,
      fallbackReason: bytes > 512 ? null : "PIPER_SMOKE_EMPTY_OUTPUT",
    };
  } catch (e) {
    return {
      voiceUsed: false,
      tier: "piper_tts",
      voice,
      bytes: 0,
      fallbackReason: `PIPER_SMOKE_FAILED:${e instanceof Error ? e.message.slice(0, 240) : String(e)}`,
    };
  } finally {
    try {
      fs.rmSync(dir, { recursive: true, force: true });
    } catch {
      /* ignore */
    }
  }
}
