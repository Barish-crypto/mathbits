/**
 * M4.1 educational encode profiles — H.264 + AAC for vertical / landscape.
 * Never use extremely low video bitrates. Free-produce may keep its own intermediates.
 */

export type EncodeOrientation = "vertical_9x16" | "landscape_16x9";

export interface EncodeProfile {
  id: string;
  orientation: EncodeOrientation;
  width: number;
  height: number;
  fps: number;
  videoCodec: "libx264";
  /** CRF primary quality control (lower = higher quality). */
  crf: number;
  preset: string;
  /** Soft floor for average video bitrate (kbps) — QC warning if below. */
  minVideoBitrateKbps: number;
  maxrate: string;
  bufsize: string;
  audioCodec: "aac";
  audioBitrate: string;
  audioSampleRate: number;
  pixFmt: "yuv420p";
}

export const PROFILE_VERTICAL_1080p30: EncodeProfile = {
  id: "m41-vertical-1080p30",
  orientation: "vertical_9x16",
  width: 1080,
  height: 1920,
  fps: 30,
  videoCodec: "libx264",
  /** CRF used as quality ceiling when paired with constrained bitrate. */
  crf: 18,
  preset: "medium",
  /**
   * Soft QC floor. Procedural algorithm boards are highly compressible; ABR may
   * land ~0.5–2 Mbps even with `-b:v 2.5M`. Extremely low (&lt;400) still fails.
   */
  minVideoBitrateKbps: 350,
  maxrate: "8M",
  bufsize: "16M",
  audioCodec: "aac",
  audioBitrate: "192k",
  audioSampleRate: 48000,
  pixFmt: "yuv420p",
};

export const PROFILE_LANDSCAPE_1080p30: EncodeProfile = {
  id: "m41-landscape-1080p30",
  orientation: "landscape_16x9",
  width: 1920,
  height: 1080,
  fps: 30,
  videoCodec: "libx264",
  crf: 18,
  preset: "medium",
  minVideoBitrateKbps: 800,
  maxrate: "10M",
  bufsize: "20M",
  audioCodec: "aac",
  audioBitrate: "192k",
  audioSampleRate: 48000,
  pixFmt: "yuv420p",
};

export function encodeProfileFor(
  orientation: EncodeOrientation,
  fps = 30
): EncodeProfile {
  const base =
    orientation === "landscape_16x9" ? PROFILE_LANDSCAPE_1080p30 : PROFILE_VERTICAL_1080p30;
  const safeFps = fps >= 48 ? 60 : fps >= 30 ? 30 : 30;
  return { ...base, fps: safeFps };
}

/** Target -b:v string from min floor (kbps → M). */
export function targetVideoBitrate(profile: EncodeProfile): string {
  // Request ≥2.5M ABR for vertical educational; QC floor may be lower for compressible boards.
  const mb =
    profile.orientation === "vertical_9x16"
      ? 2.5
      : Math.max(3, profile.minVideoBitrateKbps / 1000);
  return `${mb}M`;
}

/**
 * FFmpeg argv after -map.
 * Constrained VBR (`-b:v` + maxrate/bufsize). Do not pass CRF alongside `-b:v`
 * (x264 treats CRF as the rate-control mode and ignores the bitrate floor).
 * Profile.crf remains documented as the preferred quality target for CRF-only paths.
 */
export function ffmpegEncodeArgs(profile: EncodeProfile): string[] {
  const bv = targetVideoBitrate(profile);
  return [
    "-c:v",
    profile.videoCodec,
    "-preset",
    profile.preset,
    "-b:v",
    bv,
    "-maxrate",
    profile.maxrate,
    "-bufsize",
    profile.bufsize,
    "-pix_fmt",
    profile.pixFmt,
    "-r",
    String(profile.fps),
    "-c:a",
    profile.audioCodec,
    "-b:a",
    profile.audioBitrate,
    "-ar",
    String(profile.audioSampleRate),
    "-movflags",
    "+faststart",
  ];
}

export function assertProfileBitrateFloor(
  averageBitrateKbps: number | null | undefined,
  profile: EncodeProfile
): { ok: boolean; detail: string } {
  if (averageBitrateKbps == null || !Number.isFinite(averageBitrateKbps)) {
    return { ok: false, detail: "bitrate not measured (NOT_VERIFIED)" };
  }
  if (averageBitrateKbps < profile.minVideoBitrateKbps) {
    return {
      ok: false,
      detail: `avg ${Math.round(averageBitrateKbps)} kbps < floor ${profile.minVideoBitrateKbps}`,
    };
  }
  return {
    ok: true,
    detail: `avg ${Math.round(averageBitrateKbps)} kbps ≥ ${profile.minVideoBitrateKbps}`,
  };
}
