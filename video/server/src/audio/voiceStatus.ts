/**
 * Trạng thái giọng theo tầng — interface cho Barish hiển thị trên
 * dashboard/API (Vương Voice lane, Abigail 2026-12-15: không làm thủ
 * công, Abigail chỉ mở MO-DASHBOARD và bấm CREATE).
 *
 * Barish wire `getVoiceTierStatus()` vào endpoint audio status; module
 * này không tự sửa route/UI ngoài lane voice.
 */
import {
  ensurePiperProvisioned,
  PIPER_DEFAULT_SPEAKER_ID,
  PIPER_DEFAULT_VOICE_VI,
  type PiperProvisionDeps,
} from "../providers/adapters/piperTtsAdapter.js";

export type VoiceTierState = "ready" | "downloading" | "missing" | "error" | "unsupported";

export interface VoiceTierStatus {
  tier: "edge_tts" | "windows_sapi" | "piper_tts";
  state: VoiceTierState;
  voice: string;
  detail: string;
}

export interface VoiceStatusReport {
  /** Có ít nhất một tầng sẵn sàng đọc giọng nam tiếng Việt. */
  anyReady: boolean;
  tiers: VoiceTierStatus[];
}

export interface VoiceStatusProbes {
  edgeReady?: () => Promise<boolean>;
  sapiReady?: () => Promise<boolean>;
  piperDeps?: PiperProvisionDeps;
}

/**
 * Báo trạng thái từng tầng. `provision: true` thì tự sửa Piper trong
 * giới hạn (tải model/cài binary, retry có hạn) trước khi báo.
 */
export async function getVoiceTierStatus(
  opts: { provision?: boolean; probes?: VoiceStatusProbes } = {}
): Promise<VoiceStatusReport> {
  const tiers: VoiceTierStatus[] = [];

  const edgeVoice = process.env.EDGE_TTS_VOICE_VI_MALE || "vi-VN-NamMinhNeural";
  try {
    const ready = opts.probes?.edgeReady ? await opts.probes.edgeReady() : false;
    tiers.push({
      tier: "edge_tts",
      state: ready ? "ready" : "error",
      voice: edgeVoice,
      detail: ready
        ? `edge-tts sẵn sàng (${edgeVoice})`
        : "edge-tts chưa xác nhận được (endpoint/package/IP) — sẽ thử khi job chạy",
    });
  } catch (e) {
    tiers.push({
      tier: "edge_tts", state: "error", voice: edgeVoice,
      detail: e instanceof Error ? e.message : String(e),
    });
  }

  if (process.platform !== "win32") {
    tiers.push({
      tier: "windows_sapi", state: "unsupported", voice: "vi-VN",
      detail: `SAPI chỉ chạy trên Windows (platform=${process.platform})`,
    });
  } else {
    const ready = opts.probes?.sapiReady ? await opts.probes.sapiReady() : false;
    tiers.push({
      tier: "windows_sapi",
      state: ready ? "ready" : "missing",
      voice: "vi-VN",
      detail: ready ? "SAPI voice vi-VN sẵn sàng" : "chưa xác nhận SAPI voice vi-VN trên máy này",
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
    tiers.push({
      tier: "piper_tts", state: "missing",
      voice: `${PIPER_DEFAULT_VOICE_VI}#speaker${PIPER_DEFAULT_SPEAKER_ID}`,
      detail: "chưa kiểm tra provisioning (gọi với provision=true để tự sửa)",
    });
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
