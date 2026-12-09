/**
 * M6.4 — Content Integrity, Magic-Byte MIME Detection & Real Media Probing (Phases D & J).
 *
 * - Streaming SHA256 computation
 * - Magic-byte MIME detection (never trusts file extension alone)
 * - Real FFprobe execution via `getFFprobeCommand()` (`execFileSync`, zero shell injection)
 * - Real PNG/JPEG/GIF/WEBP/BMP header parsing & SRT/VTT subtitle parsing
 * - Never fabricates unavailable metadata fields
 */
import { execFileSync } from "node:child_process";
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { getFFprobeCommand } from "../utils/platform.js";
import type {
  ArtifactMediaMetadata,
  AudioMediaMetadata,
  ImageMediaMetadata,
  SubtitleMediaMetadata,
  VideoMediaMetadata,
} from "./types.js";

export function computeSha256Buffer(buf: Buffer): string {
  return crypto.createHash("sha256").update(buf).digest("hex");
}

export function computeSha256File(filePath: string): string {
  const hash = crypto.createHash("sha256");
  const fd = fs.openSync(filePath, "r");
  try {
    const chunk = Buffer.allocUnsafe(64 * 1024);
    let bytesRead = 0;
    while ((bytesRead = fs.readSync(fd, chunk, 0, chunk.length, null)) > 0) {
      hash.update(bytesRead === chunk.length ? chunk : chunk.subarray(0, bytesRead));
    }
  } finally {
    fs.closeSync(fd);
  }
  return hash.digest("hex");
}

function isLikelyUtf8Text(buf: Buffer): boolean {
  if (buf.length === 0) return true;
  const sample = buf.subarray(0, Math.min(buf.length, 4096));
  let suspicious = 0;
  for (let i = 0; i < sample.length; i++) {
    const b = sample[i]!;
    if (b === 0) return false; // NUL byte -> binary
    if (b < 9 || (b > 13 && b < 32)) suspicious++;
  }
  return suspicious / sample.length < 0.05;
}

/**
 * Inspect magic bytes first; only consult text structure (JSON, VTT, SRT) for UTF-8 buffers.
 * Never relies blindly on filename extensions.
 */
export function detectMimeFromBuffer(buf: Buffer, filenameHint?: string): string {
  if (buf.length === 0) return "application/octet-stream";

  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    buf.length >= 8 &&
    buf[0] === 0x89 &&
    buf[1] === 0x50 &&
    buf[2] === 0x4e &&
    buf[3] === 0x47 &&
    buf[4] === 0x0d &&
    buf[5] === 0x0a &&
    buf[6] === 0x1a &&
    buf[7] === 0x0a
  ) {
    return "image/png";
  }

  // JPEG: FF D8 FF
  if (buf.length >= 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) {
    return "image/jpeg";
  }

  // GIF: GIF87a / GIF89a
  if (buf.length >= 6 && (buf.subarray(0, 6).toString("ascii") === "GIF87a" || buf.subarray(0, 6).toString("ascii") === "GIF89a")) {
    return "image/gif";
  }

  // RIFF container: WEBP or WAV
  if (buf.length >= 12 && buf.subarray(0, 4).toString("ascii") === "RIFF") {
    const tag = buf.subarray(8, 12).toString("ascii");
    if (tag === "WEBP") return "image/webp";
    if (tag === "WAVE") return "audio/wav";
  }

  // BMP: 42 4D
  if (buf.length >= 2 && buf[0] === 0x42 && buf[1] === 0x4d) {
    return "image/bmp";
  }

  // ISO-BMFF / MP4 / M4A: bytes 4..7 == 'ftyp'
  if (buf.length >= 12 && buf.subarray(4, 8).toString("ascii") === "ftyp") {
    const brand = buf.subarray(8, 12).toString("ascii");
    if (brand === "M4A " || brand === "M4B ") return "audio/mp4";
    return "video/mp4";
  }

  // EBML / Matroska / WebM: 1A 45 DF A3
  if (buf.length >= 4 && buf[0] === 0x1a && buf[1] === 0x45 && buf[2] === 0xdf && buf[3] === 0xa3) {
    return "video/webm";
  }

  // MP3: ID3 tag or MPEG frame sync FF FB / FF F3 / FF F2
  if (
    (buf.length >= 3 && buf.subarray(0, 3).toString("ascii") === "ID3") ||
    (buf.length >= 2 && buf[0] === 0xff && (buf[1] === 0xfb || buf[1] === 0xf3 || buf[1] === 0xf2))
  ) {
    return "audio/mpeg";
  }

  // ADTS AAC: FF F1 / FF F9
  if (buf.length >= 2 && buf[0] === 0xff && (buf[1] === 0xf1 || buf[1] === 0xf9)) {
    return "audio/aac";
  }

  // OGG
  if (buf.length >= 4 && buf.subarray(0, 4).toString("ascii") === "OggS") {
    return "audio/ogg";
  }

  // FLAC
  if (buf.length >= 4 && buf.subarray(0, 4).toString("ascii") === "fLaC") {
    return "audio/flac";
  }

  // PDF
  if (buf.length >= 5 && buf.subarray(0, 5).toString("ascii") === "%PDF-") {
    return "application/pdf";
  }

  // Executable / script binary magic detection (PE MZ, ELF, Mach-O)
  if (buf.length >= 2 && buf[0] === 0x4d && buf[1] === 0x5a) {
    return "application/x-msdownload";
  }
  if (buf.length >= 4 && buf[0] === 0x7f && buf[1] === 0x45 && buf[2] === 0x4c && buf[3] === 0x46) {
    return "application/x-elf";
  }

  // UTF-8 structured text detection
  if (isLikelyUtf8Text(buf)) {
    const head = buf.subarray(0, Math.min(buf.length, 8192)).toString("utf8").trimStart();
    if (head.startsWith("WEBVTT")) return "text/vtt";
    if (/^\d+\r?\n\d{2}:\d{2}:\d{2},\d{3}\s+-->\s+\d{2}:\d{2}:\d{2},\d{3}/.test(head)) {
      return "application/x-subrip";
    }
    if (head.startsWith("[Script Info]")) return "text/x-ssa";
    if (head.startsWith("<svg") || (head.startsWith("<?xml") && head.includes("<svg"))) {
      return "image/svg+xml";
    }
    if ((head.startsWith("{") || head.startsWith("[")) && buf.length <= 16 * 1024 * 1024) {
      try {
        JSON.parse(buf.toString("utf8"));
        return "application/json";
      } catch {
        // Not valid JSON
      }
    }
    if (filenameHint && /\.md$/i.test(filenameHint)) return "text/markdown";
    return "text/plain";
  }

  return "application/octet-stream";
}

export function detectMimeFromFile(filePath: string): string {
  const fd = fs.openSync(filePath, "r");
  try {
    const stat = fs.fstatSync(fd);
    const readLen = Math.min(stat.size, 65536);
    const buf = Buffer.allocUnsafe(readLen);
    fs.readSync(fd, buf, 0, readLen, 0);
    // If potentially JSON larger than 64KB, check full file up to 16MB
    const headMime = detectMimeFromBuffer(buf, path.basename(filePath));
    if (
      headMime === "text/plain" &&
      stat.size > readLen &&
      stat.size <= 16 * 1024 * 1024 &&
      (buf.subarray(0, 64).toString("utf8").trimStart().startsWith("{") ||
        buf.subarray(0, 64).toString("utf8").trimStart().startsWith("["))
    ) {
      try {
        JSON.parse(fs.readFileSync(filePath, "utf8"));
        return "application/json";
      } catch {
        return "text/plain";
      }
    }
    return headMime;
  } finally {
    fs.closeSync(fd);
  }
}

function parseRationalFps(raw: string | undefined): number | undefined {
  if (!raw || typeof raw !== "string") return undefined;
  const parts = raw.split("/");
  if (parts.length === 2) {
    const num = Number(parts[0]);
    const den = Number(parts[1]);
    if (Number.isFinite(num) && Number.isFinite(den) && den > 0) {
      return Math.round((num / den) * 1000) / 1000;
    }
    return undefined;
  }
  const n = Number(raw);
  return Number.isFinite(n) && n > 0 ? Math.round(n * 1000) / 1000 : undefined;
}

function parseFinitePositive(v: unknown): number | undefined {
  const n = Number(v);
  return Number.isFinite(n) && n > 0 ? n : undefined;
}

/**
 * Execute real FFprobe binary (no shell) and extract only measured fields.
 * Returns null if FFprobe fails or file is not probeable.
 */
export function probeMediaWithFFprobe(filePath: string): VideoMediaMetadata | AudioMediaMetadata | null {
  if (!fs.existsSync(filePath)) return null;
  const stat = fs.statSync(filePath);
  const ffprobeBin = getFFprobeCommand();
  try {
    const stdout = execFileSync(
      ffprobeBin,
      ["-v", "error", "-print_format", "json", "-show_format", "-show_streams", filePath],
      { encoding: "utf8", timeout: 15_000, windowsHide: true }
    );
    const parsed = JSON.parse(stdout) as {
      format?: Record<string, unknown>;
      streams?: Array<Record<string, unknown>>;
    };
    const streams = Array.isArray(parsed.streams) ? parsed.streams : [];
    const format = parsed.format ?? {};
    const vStream = streams.find((s) => s.codec_type === "video" && String(s.disposition ? (s.disposition as Record<string, unknown>).attached_pic : 0) !== "1");
    const aStream = streams.find((s) => s.codec_type === "audio");
    const now = new Date().toISOString();

    if (vStream) {
      const meta: VideoMediaMetadata = {
        kind: "video",
        container_format: typeof format.format_name === "string" ? format.format_name : undefined,
        video_codec: typeof vStream.codec_name === "string" ? vStream.codec_name : undefined,
        audio_codec: aStream && typeof aStream.codec_name === "string" ? aStream.codec_name : undefined,
        width: parseFinitePositive(vStream.width),
        height: parseFinitePositive(vStream.height),
        fps: parseRationalFps(String(vStream.avg_frame_rate ?? vStream.r_frame_rate ?? "")),
        duration_sec: parseFinitePositive(format.duration ?? vStream.duration),
        video_bitrate_bps: parseFinitePositive(vStream.bit_rate ?? format.bit_rate),
        audio_bitrate_bps: aStream ? parseFinitePositive(aStream.bit_rate) : undefined,
        sample_rate_hz: aStream ? parseFinitePositive(aStream.sample_rate) : undefined,
        channels: aStream ? parseFinitePositive(aStream.channels) : undefined,
        file_size_bytes: stat.size,
        probed_by: "ffprobe",
        probed_at: now,
      };
      return meta;
    }

    if (aStream) {
      const meta: AudioMediaMetadata = {
        kind: "audio",
        codec: typeof aStream.codec_name === "string" ? aStream.codec_name : undefined,
        duration_sec: parseFinitePositive(format.duration ?? aStream.duration),
        sample_rate_hz: parseFinitePositive(aStream.sample_rate),
        channels: parseFinitePositive(aStream.channels),
        bitrate_bps: parseFinitePositive(aStream.bit_rate ?? format.bit_rate),
        file_size_bytes: stat.size,
        probed_by: "ffprobe",
        probed_at: now,
      };
      return meta;
    }

    return null;
  } catch {
    return null;
  }
}

export function probeImageMetadata(filePath: string, detectedMime: string): ImageMediaMetadata | null {
  if (!fs.existsSync(filePath)) return null;
  const stat = fs.statSync(filePath);
  const buf = fs.readFileSync(filePath);
  const now = new Date().toISOString();

  // PNG IHDR: bytes 16..23 -> width(4), height(4), colorType at 25
  if (detectedMime === "image/png" && buf.length >= 26) {
    const width = buf.readUInt32BE(16);
    const height = buf.readUInt32BE(20);
    const colorType = buf[25];
    const colorMap: Record<number, string> = {
      0: "grayscale",
      2: "rgb",
      3: "indexed",
      4: "grayscale+alpha",
      6: "rgba",
    };
    return {
      kind: "image",
      format: "png",
      width,
      height,
      color_profile: colorMap[colorType ?? -1],
      file_size_bytes: stat.size,
      probed_by: "header_parser",
      probed_at: now,
    };
  }

  // GIF: bytes 6..9 -> width(2 LE), height(2 LE)
  if (detectedMime === "image/gif" && buf.length >= 10) {
    return {
      kind: "image",
      format: "gif",
      width: buf.readUInt16LE(6),
      height: buf.readUInt16LE(8),
      file_size_bytes: stat.size,
      probed_by: "header_parser",
      probed_at: now,
    };
  }

  // BMP: bytes 18..25 -> width(4 LE), height(4 LE)
  if (detectedMime === "image/bmp" && buf.length >= 26) {
    return {
      kind: "image",
      format: "bmp",
      width: Math.abs(buf.readInt32LE(18)),
      height: Math.abs(buf.readInt32LE(22)),
      file_size_bytes: stat.size,
      probed_by: "header_parser",
      probed_at: now,
    };
  }

  // JPEG: scan SOF0 (0xC0) / SOF2 (0xC2)
  if (detectedMime === "image/jpeg" && buf.length >= 4) {
    let offset = 2;
    while (offset + 9 < buf.length) {
      if (buf[offset] !== 0xff) break;
      const marker = buf[offset + 1]!;
      const segLen = buf.readUInt16BE(offset + 2);
      if (marker === 0xc0 || marker === 0xc2) {
        const height = buf.readUInt16BE(offset + 5);
        const width = buf.readUInt16BE(offset + 7);
        const comps = buf[offset + 9];
        return {
          kind: "image",
          format: "jpeg",
          width,
          height,
          color_profile: comps === 3 ? "ycbcr" : comps === 1 ? "grayscale" : undefined,
          file_size_bytes: stat.size,
          probed_by: "header_parser",
          probed_at: now,
        };
      }
      if (segLen < 2) break;
      offset += 2 + segLen;
    }
    return {
      kind: "image",
      format: "jpeg",
      file_size_bytes: stat.size,
      probed_by: "header_parser",
      probed_at: now,
    };
  }

  if (detectedMime.startsWith("image/")) {
    return {
      kind: "image",
      format: detectedMime.replace("image/", ""),
      file_size_bytes: stat.size,
      probed_by: "header_parser",
      probed_at: now,
    };
  }
  return null;
}

function parseTimestampSec(ts: string): number | undefined {
  const m = ts.trim().match(/^(?:(\d{1,2}):)?(\d{2}):(\d{2})[.,](\d{3})$/);
  if (!m) return undefined;
  const h = Number(m[1] ?? 0);
  const min = Number(m[2]);
  const sec = Number(m[3]);
  const ms = Number(m[4]);
  return h * 3600 + min * 60 + sec + ms / 1000;
}

export function probeSubtitleMetadata(
  filePath: string,
  detectedMime: string,
  language?: string
): SubtitleMediaMetadata | null {
  if (!fs.existsSync(filePath)) return null;
  const stat = fs.statSync(filePath);
  const raw = fs.readFileSync(filePath, "utf8");
  const isVtt = detectedMime === "text/vtt" || raw.trimStart().startsWith("WEBVTT");
  const isSrt = detectedMime === "application/x-subrip" || /^\d+\r?\n\d{2}:\d{2}:\d{2},\d{3}\s+-->/.test(raw.trimStart());
  const isAss = detectedMime === "text/x-ssa" || raw.trimStart().startsWith("[Script Info]");

  const format: SubtitleMediaMetadata["format"] = isVtt ? "vtt" : isSrt ? "srt" : isAss ? "ass" : "unknown";
  const timeMatches = [...raw.matchAll(/(\d{1,2}:)?\d{2}:\d{2}[.,]\d{3}\s+-->\s+((?:\d{1,2}:)?\d{2}:\d{2}[.,]\d{3})/g)];
  let maxEndSec: number | undefined;
  for (const m of timeMatches) {
    const endSec = parseTimestampSec(m[2] ?? "");
    if (endSec !== undefined && (maxEndSec === undefined || endSec > maxEndSec)) {
      maxEndSec = Math.round(endSec * 1000) / 1000;
    }
  }
  const assDialogueCount = isAss ? (raw.match(/^Dialogue:/gm) ?? []).length : 0;

  return {
    kind: "subtitle",
    format,
    language,
    cue_count: isAss ? assDialogueCount : timeMatches.length,
    duration_sec: maxEndSec,
    encoding: "utf-8",
    file_size_bytes: stat.size,
    probed_by: "subtitle_parser",
    probed_at: new Date().toISOString(),
  };
}

export function probeArtifactMedia(opts: {
  filePath: string;
  detectedMime: string;
  artifactType: string;
  language?: string;
}): ArtifactMediaMetadata | null {
  const { filePath, detectedMime, artifactType, language } = opts;
  if (
    detectedMime.startsWith("video/") ||
    detectedMime.startsWith("audio/") ||
    artifactType === "FINAL_VIDEO" ||
    artifactType === "VIDEO_CLIP" ||
    artifactType === "AUDIO"
  ) {
    return probeMediaWithFFprobe(filePath);
  }
  if (detectedMime.startsWith("image/") || artifactType === "IMAGE_FRAME") {
    return probeImageMetadata(filePath, detectedMime);
  }
  if (
    detectedMime === "text/vtt" ||
    detectedMime === "application/x-subrip" ||
    detectedMime === "text/x-ssa" ||
    artifactType === "SUBTITLE"
  ) {
    return probeSubtitleMetadata(filePath, detectedMime, language);
  }
  return null;
}
