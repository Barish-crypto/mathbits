import { getDb } from "../db/index.js";
import { getBuildStamp, type BuildStamp } from "./buildStamp.js";
import {
  PIPER_DEFAULT_SPEAKER_ID,
  PIPER_DEFAULT_VOICE_VI,
  resolvePiperModel,
} from "../providers/adapters/piperTtsAdapter.js";

export interface HealthStatus {
  status: "healthy" | "degraded" | "unhealthy";
  timestamp: string;
  database: "ok" | "error";
  details: string;
  /** Package + git tip so FE can detect stale BE after route adds. */
  version: string;
  /** SHA code đang chạy (đóng dấu lúc start) — preflight đối chiếu với git HEAD. */
  codeVersion: string | null;
  codeBranch: string | null;
  commit: string | null;
  commitShort: string | null;
  branch: string | null;
  dirty: boolean | null;
  node: string;
  startedAt: string;
  build: BuildStamp;
  /** Trạng thái giọng edge/SAPI/Piper — nhìn một cái là biết, không cần script ngoài. */
  voice: VoiceHealthSnapshot;
}

export interface VoiceHealthSnapshot {
  /** CREATE mặc định có giọng; music_only chỉ khi chọn rõ. */
  defaultAudioMode: "voice_and_music";
  piper: {
    voiceId: string;
    speakerId: number;
    modelReady: boolean;
    detail: string;
  };
  windowsSapi: { platform: string; detail: string };
  edgeTts: { detail: string };
}

/**
 * Chỉ hiển thị trạng thái tầng voice báo ra (integrator surfacing) —
 * không provisioning/TTS logic ở đây, phần đó thuộc lane Vương.
 */
export function voiceHealthSnapshot(): VoiceHealthSnapshot {
  let modelReady = false;
  let detail = "";
  try {
    const { modelPath } = resolvePiperModel();
    modelReady = true;
    detail = `model sẵn sàng: ${modelPath}`;
  } catch (e) {
    detail = e instanceof Error ? e.message : String(e);
  }
  return {
    defaultAudioMode: "voice_and_music",
    piper: {
      voiceId: PIPER_DEFAULT_VOICE_VI,
      speakerId: PIPER_DEFAULT_SPEAKER_ID,
      modelReady,
      detail,
    },
    windowsSapi: {
      platform: process.platform,
      detail:
        process.platform === "win32"
          ? "SAPI là tầng fallback thứ hai khi CREATE tổng hợp giọng"
          : "SAPI chỉ có trên Windows",
    },
    edgeTts: { detail: "edge-tts là tầng đầu; hỏng thì SAPI/Piper cứu, job ghi fallbackReason" },
  };
}

export function checkHealth(): HealthStatus {
  let dbStatus: "ok" | "error" = "ok";
  let details = "All systems operational";

  try {
    const db = getDb();
    const stmt = db.prepare("SELECT 1");
    stmt.run();
  } catch (e) {
    dbStatus = "error";
    details = e instanceof Error ? e.message : String(e);
  }

  const build = getBuildStamp();

  return {
    status: dbStatus === "ok" ? "healthy" : "unhealthy",
    timestamp: new Date().toISOString(),
    database: dbStatus,
    details,
    version: build.version,
    codeVersion: build.codeVersion,
    codeBranch: build.codeBranch,
    commit: build.commit,
    commitShort: build.commitShort,
    branch: build.branch,
    dirty: build.dirty,
    node: build.node,
    startedAt: build.startedAt,
    build,
    voice: voiceHealthSnapshot(),
  };
}
