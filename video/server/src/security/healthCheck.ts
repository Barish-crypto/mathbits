import { getDb } from "../db/index.js";
import { getBuildStamp, type BuildStamp } from "./buildStamp.js";
import {
  PIPER_DEFAULT_SPEAKER_ID,
  PIPER_DEFAULT_VOICE_VI,
} from "../providers/adapters/piperTtsAdapter.js";
import {
  getVoiceTierStatusSync,
  type VoiceTierStatus,
} from "../audio/voiceStatus.js";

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
  windowsSapi: { platform: string; state: string; detail: string };
  edgeTts: { voice: string; state: string; detail: string };
  /** Readiness thật từng tầng (issue #5) cho dashboard. */
  anyReady: boolean;
  tiers: VoiceTierStatus[];
}

/**
 * Readiness thật từng tầng từ lane Voice (issue #5): edge import được
 * + giọng nam, SAPI theo platform, Piper model đúng size/SHA speaker
 * 55. Giữ shape cũ cho dashboard của Barish, thêm tiers/anyReady.
 * Không provisioning trong health poll — job CREATE tự sửa.
 */
export function voiceHealthSnapshot(): VoiceHealthSnapshot {
  const report = getVoiceTierStatusSync();
  const tier = (name: VoiceTierStatus["tier"]) => report.tiers.find((x) => x.tier === name)!;
  const piper = tier("piper_tts");
  const sapi = tier("windows_sapi");
  const edge = tier("edge_tts");
  return {
    defaultAudioMode: "voice_and_music",
    piper: {
      voiceId: PIPER_DEFAULT_VOICE_VI,
      speakerId: PIPER_DEFAULT_SPEAKER_ID,
      modelReady: piper.state === "ready",
      detail: piper.detail,
    },
    windowsSapi: { platform: process.platform, state: sapi.state, detail: sapi.detail },
    edgeTts: { voice: edge.voice, state: edge.state, detail: edge.detail },
    anyReady: report.anyReady,
    tiers: report.tiers,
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
