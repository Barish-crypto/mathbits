/**
 * M8.11 — Automated Visual Frame QA Gate (Real MP4 Pixel Inspection)
 *
 * Inspects the actual rendered experience.mp4 using FFmpeg rawvideo frames
 * decoded and measured in JS (no Python/numpy/Pillow dependency — CI images
 * without the scientific stack previously SKIPPED this gate, zeroing the
 * mandatory visual QA dimension and BLOCKING otherwise-good renders):
 *  1. Opening Black-Frame Guard (t = 0.0s mean luma > 12)
 *  2. Inter-Scene Visual Diversity Guard (mean pixel delta across scene midpoints > 2.5)
 *  3. Intra-Scene Motion Guard (frame delta across 1.0s inside scene 0 > 0.4)
 *
 * Honest degradation: if FFmpeg cannot decode frames, returns status="SKIPPED"
 * without fabricating pass results.
 */
import fs from "node:fs";
import path from "node:path";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { getFFmpegCommand } from "../utils/platform.js";
import { findCuratedStemSpec } from "../m87/curatedStemRegistry.js";
import { isViralContentFormat } from "../agents/manager.js";
import { resolvePythonInterpreter } from "../m89/pythonRuntime.js";
import {
  extractFrameSeries1Fps,
  sampleTimestamps1Fps,
  type FreezeSegment,
} from "../analysis/frameSeries.js";

const execFileAsync = promisify(execFile);

export interface M811LayoutQaResult {
  truncatedCount: number;
  truncatedSamples: string[];
}

export interface M811VisualFrameQaResult {
  status: "PASSED" | "WARN" | "SKIPPED";
  openingLuma: number | null;
  openingNotBlack: boolean | null;
  avgSceneDelta: number | null;
  scenesVisuallyDistinct: boolean | null;
  motionDelta: number | null;
  motionDetected: boolean | null;
  sampledTimestampsSec: number[];
  /**
   * Thống kê luma từng scene (meanLuma 0..255, lumaVariance phương sai
   * luma từng pixel) khi renderer/QA đo được — QA dùng bắt ảnh asset
   * đen/trắng/trống (ASSET_IMAGE_BLANK). Thiếu thì QA dựa vào
   * asset.imageStats/blackSeconds nếu có, không bịa số.
   */
  sceneFrameStats?: Array<{
    sceneIndex: number;
    meanLuma?: number | null;
    lumaVariance?: number | null;
  }> | null;
  /** QA frame 1 frame/giây: số frame đã kiểm tra + mốc giây lỗi. */
  sampledFrameCount?: number;
  blackSeconds?: number[];
  duplicateSeconds?: number[];
  lowMotionSeconds?: number[];
  freezeSegments?: FreezeSegment[];
  longestFreezeSec?: number;
  frozenRatio?: number;
  layoutQa?: M811LayoutQaResult | null;
  /** Vùng board bão hòa màu lớn kiểu mosaic/checkerboard placeholder. */
  placeholderMosaic?: boolean | null;
  saturatedBoardFraction?: number | null;
  /** Tỉ lệ pixel stage khác nền board tối: board trống/tĩnh thì thấp. */
  stageOccupancyFraction?: number | null;
  /**
   * Đường mắt đo thật trên MP4: tâm chuyển động (motion centroid) của
   * diff pixel giữa hai frame trong mỗi scene, chuẩn hoá 0..1.
   * pathLength = tổng quãng dịch tâm giữa các scene; distinctZones =
   * số ô lưới 3x3 tâm chuyển động đi qua; withinSceneTravel = tổng
   * dịch tâm trong scene. Ngưỡng QA: >=3 scene cần pathLength>=0.35
   * và distinctZones>=3 (tâm đứng một chỗ = mắt không được dẫn đi).
   */
  eyePath?: {
    sceneCentroids: Array<{ x: number; y: number } | null>;
    pathLength: number | null;
    distinctZones: number | null;
    withinSceneTravel: number | null;
  } | null;
  warnings: string[];
  checkedAt: string;
}

const FRAME_W = 270;
const FRAME_H = 480;

function meanLuma(frame: Buffer): number {
  let sum = 0;
  const pixels = FRAME_W * FRAME_H;
  for (let i = 0; i < pixels * 3; i += 3) {
    sum += 0.299 * frame[i]! + 0.587 * frame[i + 1]! + 0.114 * frame[i + 2]!;
  }
  return sum / pixels;
}

function meanAbsDelta(a: Buffer, b: Buffer): number {
  const n = Math.min(a.length, b.length, FRAME_W * FRAME_H * 3);
  let sum = 0;
  for (let i = 0; i < n; i++) sum += Math.abs(a[i]! - b[i]!);
  return sum / n;
}

/**
 * Tỉ lệ pixel bão hòa mạnh trong vùng board (stage). Mosaic plasma/
 * checkerboard generic che kín cảnh 1 cho ~0.53 trên video thật máu tĩnh
 * mạch, trong khi diagram/board thường <=0.06. Ngưỡng 0.45 bắt placeholder
 * mà không chạm board chữ/sơ đồ tối.
 */
export function saturatedBoardFraction(frame: Buffer): number {
  let sat = 0;
  let n = 0;
  const y0 = Math.floor(FRAME_H * 0.15);
  const y1 = Math.floor(FRAME_H * 0.63);
  const x0 = Math.floor(FRAME_W * 0.05);
  const x1 = Math.floor(FRAME_W * 0.92);
  for (let y = y0; y < y1; y++) {
    for (let x = x0; x < x1; x++) {
      const i = (y * FRAME_W + x) * 3;
      const r = frame[i]!, g = frame[i + 1]!, b = frame[i + 2]!;
      if (Math.max(r, g, b) - Math.min(r, g, b) > 70) sat += 1;
      n += 1;
    }
  }
  return n === 0 ? 0 : Number((sat / n).toFixed(3));
}

/** Độ chiếm khung của hình thật trong stage (khác nền board tối). */
export function stageOccupancyFraction(frame: Buffer): number {
  let occupied = 0;
  let n = 0;
  const y0 = Math.floor(FRAME_H * 0.15);
  const y1 = Math.floor(FRAME_H * 0.63);
  const x0 = Math.floor(FRAME_W * 0.05);
  const x1 = Math.floor(FRAME_W * 0.92);
  for (let y = y0; y < y1; y++) {
    for (let x = x0; x < x1; x++) {
      const i = (y * FRAME_W + x) * 3;
      const d = Math.abs(frame[i]! - 10) + Math.abs(frame[i + 1]! - 17) + Math.abs(frame[i + 2]! - 34);
      if (d > 75) occupied += 1;
      n += 1;
    }
  }
  return n === 0 ? 0 : Number((occupied / n).toFixed(3));
}

/** Tâm của vùng pixel thay đổi giữa hai frame (diff>25), chuẩn hoá 0..1. */
export function motionCentroid(a: Buffer, b: Buffer): { x: number; y: number; changedFraction: number } | null {
  let sx = 0, sy = 0, w = 0, changed = 0;
  const pixels = FRAME_W * FRAME_H;
  for (let p = 0; p < pixels; p++) {
    const yy = Math.floor(p / FRAME_W);
    if (yy < FRAME_H * 0.12 || yy > FRAME_H * 0.65) continue;
    const i = p * 3;
    const d = Math.abs(a[i]! - b[i]!) + Math.abs(a[i + 1]! - b[i + 1]!) + Math.abs(a[i + 2]! - b[i + 2]!);
    if (d > 75) {
      changed += 1;
      // Trọng số nổi bật thị giác: pixel bão hòa màu (điểm hút vàng/accent)
      // kéo tâm mạnh hơn nhiễu nền xám — đúng thứ mắt người bám theo.
      const sat = Math.max(
        Math.max(a[i]!, a[i + 1]!, a[i + 2]!) - Math.min(a[i]!, a[i + 1]!, a[i + 2]!),
        Math.max(b[i]!, b[i + 1]!, b[i + 2]!) - Math.min(b[i]!, b[i + 1]!, b[i + 2]!)
      );
      const weight = d * (1 + sat / 40);
      sx += (p % FRAME_W) * weight;
      sy += Math.floor(p / FRAME_W) * weight;
      w += weight;
    }
  }
  if (w === 0 || changed < pixels * 0.0005) return null;
  return {
    x: Number((sx / w / FRAME_W).toFixed(3)),
    y: Number((sy / w / FRAME_H).toFixed(3)),
    changedFraction: Number((changed / pixels).toFixed(4)),
  };
}
/** Tâm nổi bật của một frame: pixel sáng + bão hòa màu (điểm hút mắt). */
export function salienceCentroid(frame: Buffer): { x: number; y: number } | null {
  let sx = 0, sy = 0, w = 0;
  const pixels = FRAME_W * FRAME_H;
  for (let p = 0; p < pixels; p++) {
    const y = Math.floor(p / FRAME_W);
    // Chỉ vùng stage (loại caption vàng dưới + header): tâm hút của cơ chế.
    if (y < FRAME_H * 0.15 || y > FRAME_H * 0.63) continue;
    const i = p * 3;
    const r = frame[i]!, g = frame[i + 1]!, b = frame[i + 2]!;
    const sat = Math.max(r, g, b) - Math.min(r, g, b);
    const bright = Math.max(r, g, b);
    if (sat > 90 && bright > 150) {
      const focalHue = r > 200 && g > 160 && b < 110 ? 12 : 1;
      const weight = sat * bright * focalHue;
      sx += (p % FRAME_W) * weight;
      sy += Math.floor(p / FRAME_W) * weight;
      w += weight;
    }
  }
  if (w === 0) return null;
  return { x: Number((sx / w / FRAME_W).toFixed(3)), y: Number((sy / w / FRAME_H).toFixed(3)) };
}
export function eyePathMetrics(centroids: Array<{ x: number; y: number } | null>) {
  const pts = centroids.filter((c): c is { x: number; y: number } => Boolean(c));
  if (pts.length < 2) return { pathLength: null, distinctZones: null };
  let pathLength = 0;
  for (let i = 1; i < pts.length; i++) pathLength += Math.hypot(pts[i]!.x - pts[i - 1]!.x, pts[i]!.y - pts[i - 1]!.y);
  const zones = new Set(pts.map((p) => `${Math.min(2, Math.floor(p.x * 3))},${Math.min(2, Math.floor(p.y * 3))}`));
  return { pathLength: Number(pathLength.toFixed(3)), distinctZones: zones.size };
}

async function measureFrames(
  mp4Path: string,
  durationSec: number,
  sceneCount: number
): Promise<{
  openingLuma: number | null;
  motionDelta: number | null;
  avgSceneDelta: number | null;
  saturatedBoardFraction: number | null;
  stageOccupancyFraction: number | null;
  eyePath: M811VisualFrameQaResult["eyePath"];
  sampledTimestampsSec: number[];
  sampledFrameCount: number;
  blackSeconds: number[];
  duplicateSeconds: number[];
  lowMotionSeconds: number[];
  freezeSegments: FreezeSegment[];
  longestFreezeSec: number;
  frozenRatio: number;
} | null> {
  // QA frame 1 frame/giây một lượt ffmpeg (Abigail 2026-12-18): mọi kiểm
  // tra frame-based dùng chung chuỗi này thay vì ~3 frame/scene rời rạc.
  const series = await extractFrameSeries1Fps({ mp4Path, durationSec });
  if (!series || series.frames.length === 0) return null;
  const frames = series.frames;
  const a = series.analysis;
  const at = (sec: number): Buffer | undefined =>
    frames[Math.max(0, Math.min(frames.length - 1, Math.round(sec - 0.5)))];
  const openingLuma = frames[0] ? Number(meanLuma(frames[0]).toFixed(2)) : null;
  const m1 = at(1.0);
  const m2 = at(2.2);
  const motionDelta = m1 && m2 && m1 !== m2 ? Number(meanAbsDelta(m1, m2).toFixed(2)) : a.avgDelta;
  const sceneDur = durationSec / Math.max(1, sceneCount);
  const sceneFrames: Buffer[] = [];
  for (let i = 0; i < sceneCount; i++) {
    const f = at(i * sceneDur + sceneDur * 0.5);
    if (f) sceneFrames.push(f);
  }
  const sceneDeltas: number[] = [];
  for (let i = 0; i + 1 < sceneFrames.length; i++) {
    sceneDeltas.push(meanAbsDelta(sceneFrames[i]!, sceneFrames[i + 1]!));
  }
  const avgSceneDelta = sceneDeltas.length
    ? Number((sceneDeltas.reduce((x, y) => x + y, 0) / sceneDeltas.length).toFixed(2))
    : null;
  const satFracs = frames.map((f) => saturatedBoardFraction(f));
  const eyeCentroids: Array<{ x: number; y: number } | null> = [];
  let withinSceneTravel = 0;
  for (let sc = 0; sc < sceneCount; sc++) {
    const fa = at(sc * sceneDur + Math.min(0.4, sceneDur * 0.2));
    const fb = at((sc + 1) * sceneDur - Math.min(0.4, sceneDur * 0.2));
    const c = fa && fb && fa !== fb ? motionCentroid(fa, fb) : null;
    const startC = fa ? salienceCentroid(fa) : null;
    const endC = fb ? salienceCentroid(fb) : null;
    // Tâm mắt của scene = tâm nổi bật giữa scene (phần tử focal đang
    // hiện); motion centroid giữa hai mốc 1fps dễ bị caption/chữ kéo về
    // giữa khung nên chỉ làm fallback.
    const midC = sceneFrames[sc] ? salienceCentroid(sceneFrames[sc]!) : null;
    eyeCentroids.push(midC ?? (c ? { x: c.x, y: c.y } : endC));
    if (startC && endC) withinSceneTravel += Math.hypot(endC.x - startC.x, endC.y - startC.y);
    else if (c) withinSceneTravel += c.changedFraction;
  }
  const eye = eyePathMetrics(eyeCentroids);
  return {
    eyePath: {
      sceneCentroids: eyeCentroids,
      pathLength: eye.pathLength,
      distinctZones: eye.distinctZones,
      withinSceneTravel: Number(withinSceneTravel.toFixed(4)),
    },
    openingLuma,
    motionDelta,
    avgSceneDelta,
    saturatedBoardFraction: satFracs.length ? Math.max(...satFracs) : null,
    stageOccupancyFraction: frames.length
      ? Number((frames.reduce((x, f) => x + stageOccupancyFraction(f), 0) / frames.length).toFixed(3))
      : null,
    sampledTimestampsSec: a.samples.map((x) => x.timestampSec),
    sampledFrameCount: a.sampledFrameCount,
    blackSeconds: a.blackSeconds,
    duplicateSeconds: a.duplicateSeconds,
    lowMotionSeconds: a.lowMotionSeconds,
    freezeSegments: a.freezeSegments,
    longestFreezeSec: a.longestFreezeSec,
    frozenRatio: a.frozenRatio,
  };
}

const PY_MINIMAL_COVER_SCRIPT = `
import base64, json, os, sys
from PIL import Image, ImageDraw, ImageFont

payload = json.loads(base64.b64decode(sys.argv[1]).decode("utf-8"))
raw_title = str(payload.get("title") or "MathBits").strip()
out_path = str(payload["outPath"])
brand_name = str(payload.get("brandName") or "MathBits").strip()
accent_hex = str(payload.get("accentColor") or "#38BDF8").strip().lstrip("#")

def hex_to_rgb(h, fallback=(56, 189, 248)):
    if len(h) == 6:
        try:
            return (int(h[0:2], 16), int(h[2:4], 16), int(h[4:6], 16))
        except ValueError:
            return fallback
    return fallback

W, H = 1080, 1920
TOP_BG = (11, 16, 32)      # #0B1020
BOT_BG = (17, 26, 50)      # subtle vertical slate-navy gradient
ACCENT = hex_to_rgb(accent_hex)
WHITE = (255, 255, 255)    # #FFFFFF
MUTED = (148, 163, 184)    # #94A3B8

BOLD_FONTS = [
    "C:/Windows/Fonts/segoeuib.ttf",
    "C:/Windows/Fonts/arialbd.ttf",
    "C:/Windows/Fonts/calibrib.ttf",
    "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf",
]
REG_FONTS = [
    "C:/Windows/Fonts/segoeui.ttf",
    "C:/Windows/Fonts/arial.ttf",
    "/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf",
]

def load_font(candidates, size):
    for p in candidates:
        if os.path.exists(p):
            try:
                return ImageFont.truetype(p, size)
            except Exception:
                pass
    return ImageFont.load_default()

def shorten_title(text):
    t = " ".join(text.split())
    for sep in (" — ", " – ", " | "):
        if sep in t:
            head = t.split(sep, 1)[0].strip()
            if len(head) >= 8:
                t = head
                break
    return t or "MathBits"

def text_width(draw, text, font):
    bbox = draw.textbbox((0, 0), text, font=font)
    return bbox[2] - bbox[0]

def balanced_wrap(draw, text, font, max_w, max_lines=3):
    words = text.split()
    if not words:
        return [brand_name]
    if text_width(draw, text, font) <= max_w:
        return [text]

    # Try 2-line balanced split first (prefer breaking near semantic connectors like & / : / —)
    def break_penalty(left_words, right_words):
        pen = 0
        if not left_words or not right_words:
            return 0
        lw_last = left_words[-1].lower()
        rw_first = right_words[0].lower()
        # Small bonus for breaking right before '&' or after ':' / '—'
        if rw_first == "&":
            pen -= 140
        elif lw_last.endswith(":") or lw_last in ("&", "—", "–", "-"):
            pen -= 80
        # Penalize breaking inside common 2-word Vietnamese compound phrases
        if lw_last in ("cái", "quy", "bài", "thuật", "độ", "hệ", "mạng", "cây", "bảng", "lỗ", "hố", "vật", "phản", "liên", "quỹ", "tỉ", "tỷ", "định", "nguyên", "hiệu", "hiện", "siêu", "tới", "từ", "điện", "nhiệt", "năng", "lực", "bức", "thấu", "trao", "chứng", "điểm"):
            pen += 450
        return pen

    best_2 = None
    best_2_diff = 10**9
    for i in range(1, len(words)):
        l1 = " ".join(words[:i])
        l2 = " ".join(words[i:])
        w1 = text_width(draw, l1, font)
        w2 = text_width(draw, l2, font)
        if w1 <= max_w and w2 <= max_w:
            diff = abs(w1 - w2) + break_penalty(words[:i], words[i:])
            if diff < best_2_diff:
                best_2_diff = diff
                best_2 = [l1, l2]
    if best_2 is not None:
        return best_2

    # Try 3-line balanced split
    if max_lines >= 3 and len(words) >= 3:
        best_3 = None
        best_3_score = 10**9
        for i in range(1, len(words) - 1):
            l1 = " ".join(words[:i])
            w1 = text_width(draw, l1, font)
            if w1 > max_w:
                break
            for j in range(i + 1, len(words)):
                l2 = " ".join(words[i:j])
                w2 = text_width(draw, l2, font)
                if w2 > max_w:
                    break
                l3 = " ".join(words[j:])
                w3 = text_width(draw, l3, font)
                if w3 <= max_w:
                    score = (max(w1, w2, w3) - min(w1, w2, w3)) + break_penalty(words[:i], words[i:j]) + break_penalty(words[i:j], words[j:])
                    if score < best_3_score:
                        best_3_score = score
                        best_3 = [l1, l2, l3]
        if best_3 is not None:
            return best_3

    return None

# 1. Clean vertical slate-navy gradient background (zero clutter)
img = Image.new("RGB", (W, H), TOP_BG)
draw = ImageDraw.Draw(img)
for y in range(H):
    t = y / float(H - 1)
    r = int(TOP_BG[0] + (BOT_BG[0] - TOP_BG[0]) * t)
    g = int(TOP_BG[1] + (BOT_BG[1] - TOP_BG[1]) * t)
    b = int(TOP_BG[2] + (BOT_BG[2] - TOP_BG[2]) * t)
    draw.line([(0, y), (W, y)], fill=(r, g, b))

# 2. Huge, bold, centered Vietnamese title (max 3 short lines, generous margins)
title = shorten_title(raw_title)
max_text_w = W - 220  # 110px margin each side for tiny thumbnail readability
chosen_font = None
chosen_lines = None
chosen_size = 96

for size in range(108, 62, -4):
    font = load_font(BOLD_FONTS, size)
    wrapped = balanced_wrap(draw, title, font, max_text_w, max_lines=3)
    if wrapped is not None:
        chosen_font = font
        chosen_lines = wrapped
        chosen_size = size
        break

if chosen_font is None:
    chosen_size = 64
    chosen_font = load_font(BOLD_FONTS, chosen_size)
    words = title.split()
    lines = []
    cur = ""
    for w in words:
        cand = (cur + " " + w).strip()
        if text_width(draw, cand, chosen_font) <= max_text_w:
            cur = cand
        else:
            if cur:
                lines.append(cur)
            cur = w
    if cur:
        lines.append(cur)
    if len(lines) > 3:
        lines = lines[:3]
        while lines[2] and text_width(draw, lines[2] + "…", chosen_font) > max_text_w:
            lines[2] = lines[2][:-1].rstrip()
        lines[2] = lines[2] + "…"
    chosen_lines = lines

line_gap = int(chosen_size * 0.34)
line_metrics = []
for line in chosen_lines:
    bbox = draw.textbbox((0, 0), line, font=chosen_font)
    line_metrics.append((line, bbox[2] - bbox[0], bbox[3] - bbox[1], bbox[0], bbox[1]))

total_text_h = sum(m[2] for m in line_metrics) + line_gap * (len(line_metrics) - 1)

# Optical vertical center (slightly above geometric midpoint)
bar_w, bar_h, bar_gap = 120, 6, 48
block_h = bar_h + bar_gap + total_text_h
start_y = int((H * 0.48) - (block_h / 2.0))

# 3. Single subtle cyan accent bar (120x6px) above title
bar_x0 = (W - bar_w) // 2
bar_y0 = start_y
draw.rounded_rectangle(
    [bar_x0, bar_y0, bar_x0 + bar_w, bar_y0 + bar_h],
    radius=3,
    fill=ACCENT,
)

# 4. Crisp white centered title lines
cur_y = bar_y0 + bar_h + bar_gap
for line, lw, lh, bx0, by0 in line_metrics:
    x = int((W - lw) / 2.0) - bx0
    y = cur_y - by0
    draw.text((x, y), line, font=chosen_font, fill=WHITE)
    cur_y += lh + line_gap

# 5. Low-key MathBits watermark at the bottom
wm_font = load_font(REG_FONTS, 36)
wm_bbox = draw.textbbox((0, 0), brand_name, font=wm_font)
wm_w = wm_bbox[2] - wm_bbox[0]
wm_x = int((W - wm_w) / 2.0) - wm_bbox[0]
wm_y = H - 170 - wm_bbox[1]
draw.text((wm_x, wm_y), brand_name, font=wm_font, fill=MUTED)

os.makedirs(os.path.dirname(os.path.abspath(out_path)), exist_ok=True)
img.save(out_path, format="PNG", optimize=False)
`;

function isValidPngFile(filePath: string, minBytes = 2_000): boolean {
  try {
    if (!fs.existsSync(filePath)) return false;
    const stat = fs.statSync(filePath);
    if (stat.size <= minBytes) return false;
    const fd = fs.openSync(filePath, "r");
    const sig = Buffer.alloc(8);
    fs.readSync(fd, sig, 0, 8, 0);
    fs.closeSync(fd);
    return sig.equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]));
  } catch {
    return false;
  }
}

export function resolveCoverAccentColor(domain?: string): string {
  const normalized = (domain ?? "").trim().toLowerCase().replace(/[\s-]+/g, "_");
  switch (normalized) {
    case "astronomy":
    case "cryptography":
      return "#F59E0B";
    case "biology":
      return "#10B981";
    case "chemistry":
      return "#FB7185";
    case "ai":
    case "machine_learning":
    case "mathematics":
      return "#A78BFA";
    case "algorithms":
    case "physics":
    default:
      return "#38BDF8";
  }
}

/**
 * Prefer curated ≤2s viral hook for TikTok cover text; fall back to localized title.
 * Keeps cover punchy for myth/quiz/number shorts.
 */
export function resolveViralCoverTitle(topic: string | undefined, fallbackTitle?: string): string {
  const curated = topic ? findCuratedStemSpec(topic) : null;
  if (curated && isViralContentFormat(curated.contentFormat)) {
    const hook = (curated.hookNarration || curated.viralHookLines?.[0] || "").trim();
    if (hook) return hook.slice(0, 70);
  }
  const fallback = (fallbackTitle || "").trim();
  return fallback || "MathBits";
}

export async function generateTikTokCoverImage(
  mp4Path: string,
  coverOutPath: string,
  title?: string,
  domain?: string
): Promise<boolean> {
  const outDir = path.dirname(coverOutPath);
  try {
    fs.mkdirSync(outDir, { recursive: true });
    const payloadB64 = Buffer.from(
      JSON.stringify({
        title: (title ?? "").trim() || "MathBits",
        outPath: coverOutPath,
        brandName: "MathBits",
        accentColor: resolveCoverAccentColor(domain),
      }),
      "utf8"
    ).toString("base64");

    await execFileAsync(resolvePythonInterpreter(), ["-c", PY_MINIMAL_COVER_SCRIPT, payloadB64], {
      timeout: 15_000,
      env: { ...process.env, PYTHONUTF8: "1" },
    });

    if (isValidPngFile(coverOutPath, 5_000)) {
      return true;
    }
  } catch {
    // Fall back to MP4 frame extraction ONLY if Python/Pillow minimalist cover rendering fails
  }

  if (!mp4Path || !fs.existsSync(mp4Path)) return false;

  const ffmpegCmd = getFFmpegCommand();
  const ext = path.extname(coverOutPath) || ".png";
  const base = path.basename(coverOutPath, ext);
  const uniqueTag = `${process.pid}_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  const tempPaths: string[] = [];

  const extractCandidate = async (
    ts: number,
    label: string
  ): Promise<{ path: string; size: number } | null> => {
    const candPath = path.join(outDir, `${base}.tmp.${uniqueTag}.${label}${ext}`);
    tempPaths.push(candPath);
    try {
      await execFileAsync(
        ffmpegCmd,
        ["-y", "-v", "error", "-ss", String(ts), "-i", mp4Path, "-frames:v", "1", candPath],
        { timeout: 10_000 }
      );
      if (fs.existsSync(candPath)) {
        const size = fs.statSync(candPath).size;
        if (size > 2_000) {
          return { path: candPath, size };
        }
      }
    } catch {
      // Timestamp may exceed short video duration; ignore and fall back
    }
    return null;
  };

  try {
    fs.mkdirSync(outDir, { recursive: true });

    const candidateTimestamps = [0.8, 1.2, 1.8];
    const results = await Promise.all(
      candidateTimestamps.map((ts, idx) => extractCandidate(ts, `c${idx}`))
    );
    let valid = results.filter((r): r is { path: string; size: number } => r !== null);

    // Resilient fallback for videos shorter than 0.8s–1.8s
    if (valid.length === 0) {
      const fallback = await extractCandidate(0.5, "fb05");
      if (fallback) {
        valid = [fallback];
      } else {
        const fallbackZero = await extractCandidate(0.0, "fb00");
        if (fallbackZero) valid = [fallbackZero];
      }
    }

    if (valid.length === 0) return false;

    // Pick the sharpest/richest non-dark frame (highest lossless PNG byte size = highest entropy/detail)
    valid.sort((a, b) => b.size - a.size);
    const best = valid[0];

    if (fs.existsSync(coverOutPath)) {
      fs.unlinkSync(coverOutPath);
    }
    fs.renameSync(best.path, coverOutPath);

    return isValidPngFile(coverOutPath, 2_000);
  } catch {
    return false;
  } finally {
    for (const p of tempPaths) {
      try {
        if (fs.existsSync(p)) fs.unlinkSync(p);
      } catch {
        // Ignore cleanup errors
      }
    }
  }
}

function readLayoutQaFile(mp4Path: string, qaFramesDir?: string): M811LayoutQaResult | null {
  const candidates = [
    mp4Path ? path.join(path.dirname(mp4Path), "layout_qa.json") : "",
    qaFramesDir ? path.join(path.dirname(qaFramesDir), "layout_qa.json") : "",
  ].filter(Boolean);

  for (const filePath of candidates) {
    try {
      if (!fs.existsSync(filePath)) continue;
      const raw = JSON.parse(fs.readFileSync(filePath, "utf8")) as {
        truncatedCount?: unknown;
        truncatedSamples?: unknown;
      };
      const truncatedSamples = Array.isArray(raw.truncatedSamples)
        ? raw.truncatedSamples.map((s) => String(s)).filter(Boolean)
        : [];
      const truncatedCount =
        typeof raw.truncatedCount === "number" && Number.isFinite(raw.truncatedCount)
          ? raw.truncatedCount
          : truncatedSamples.length;
      return { truncatedCount, truncatedSamples };
    } catch {
      // ignore malformed layout_qa.json
    }
  }
  return null;
}

export async function runVisualFrameQa(params: {
  mp4Path: string;
  sceneCount: number;
  durationSec: number;
  qaFramesDir?: string;
}): Promise<M811VisualFrameQaResult> {
  const checkedAt = new Date().toISOString();
  const layoutQa = readLayoutQaFile(params.mp4Path, params.qaFramesDir);
  if (!params.mp4Path || !fs.existsSync(params.mp4Path)) {
    return {
      status: "SKIPPED",
      openingLuma: null,
      openingNotBlack: null,
      avgSceneDelta: null,
      scenesVisuallyDistinct: null,
      motionDelta: null,
      motionDetected: null,
      sampledTimestampsSec: [],
      layoutQa,
      warnings: ["MP4 file not found for visual frame QA"],
      checkedAt,
    };
  }

  const dur = Math.max(2, params.durationSec || 90);
  const scenes = Math.max(1, params.sceneCount || 15);
  const timestamps = sampleTimestamps1Fps(dur);

  try {
    const parsed = await measureFrames(params.mp4Path, dur, scenes);

    if (!parsed || (parsed.openingLuma === null && parsed.motionDelta === null && parsed.avgSceneDelta === null)) {
      return {
        status: "SKIPPED",
        openingLuma: null,
        openingNotBlack: null,
        avgSceneDelta: null,
        scenesVisuallyDistinct: null,
        motionDelta: null,
        motionDetected: null,
        sampledTimestampsSec: timestamps,
        sampledFrameCount: 0,
        layoutQa,
        warnings: ["Visual Frame QA: No frames could be decoded from MP4"],
        checkedAt,
      };
    }

    const warnings: string[] = [];
    const openingNotBlack = parsed.openingLuma !== null ? parsed.openingLuma >= 12.0 : null;
    if (openingNotBlack === false) {
      warnings.push(`Visual Frame QA: Opening frame at 0.0s is too dark (luma=${parsed.openingLuma})`);
    }
    const motionDetected = parsed.motionDelta !== null ? parsed.motionDelta >= 0.4 : null;
    if (motionDetected === false) {
      warnings.push(`Visual Frame QA: Low intra-scene motion detected (delta=${parsed.motionDelta})`);
    }
    const scenesVisuallyDistinct = parsed.avgSceneDelta !== null ? parsed.avgSceneDelta >= 2.5 : null;
    if (scenesVisuallyDistinct === false) {
      warnings.push(`Visual Frame QA: Consecutive scenes look too similar (avgSceneDelta=${parsed.avgSceneDelta})`);
    }
    const placeholderMosaic =
      parsed.saturatedBoardFraction !== null ? parsed.saturatedBoardFraction > 0.45 : null;
    if (placeholderMosaic) {
      warnings.push(
        `Visual Frame QA: Board bị vùng mosaic/checkerboard placeholder bão hòa màu che kín (saturatedBoardFraction=${parsed.saturatedBoardFraction})`
      );
    }
    if (parsed.stageOccupancyFraction !== null && parsed.stageOccupancyFraction < 0.06) {
      warnings.push(
        `Visual Frame QA: Stage gần như trống, hình không chiếm khung (stageOccupancyFraction=${parsed.stageOccupancyFraction})`
      );
    }
    for (const seg of parsed.freezeSegments) {
      warnings.push(
        `Visual Frame QA: Hình đứng yên ${seg.startSec}s-${seg.endSec}s (${seg.durationSec}s, 1 frame/giây)`
      );
    }
    const midBlack = parsed.blackSeconds.filter((t) => t > dur * 0.05 && t < dur * 0.95);
    if (midBlack.length > 0) {
      warnings.push(`Visual Frame QA: Frame đen ở giây ${midBlack.slice(0, 20).join(", ")}`);
    }
    if (parsed.lowMotionSeconds.length >= Math.max(4, Math.floor(parsed.sampledFrameCount * 0.25))) {
      warnings.push(
        `Visual Frame QA: ${parsed.lowMotionSeconds.length}/${parsed.sampledFrameCount} giây hình gần như đứng yên (chỉ chữ/thanh nhỏ đổi) tại ${parsed.lowMotionSeconds.slice(0, 12).join(", ")}s`
      );
    }
    // Bỏ nguyên tắc đường mắt (Abigail 2026-12-15): không cảnh báo tâm
    // chuyển động nữa; chuẩn là hình trực quan chiếm khung đúng cơ chế.
    if (layoutQa && layoutQa.truncatedCount > 0) {
      const samplePreview = layoutQa.truncatedSamples.slice(0, 3).join(" | ");
      warnings.push(
        `Visual Frame QA: Render-time text truncation detected (${layoutQa.truncatedCount} sample(s)${samplePreview ? `: ${samplePreview}` : ""})`
      );
    }

    return {
      status: warnings.length === 0 ? "PASSED" : "WARN",
      openingLuma: parsed.openingLuma,
      openingNotBlack,
      avgSceneDelta: parsed.avgSceneDelta,
      scenesVisuallyDistinct,
      motionDelta: parsed.motionDelta,
      motionDetected,
      sampledTimestampsSec: parsed.sampledTimestampsSec,
      sampledFrameCount: parsed.sampledFrameCount,
      blackSeconds: parsed.blackSeconds,
      duplicateSeconds: parsed.duplicateSeconds,
      lowMotionSeconds: parsed.lowMotionSeconds,
      freezeSegments: parsed.freezeSegments,
      longestFreezeSec: parsed.longestFreezeSec,
      frozenRatio: parsed.frozenRatio,
      layoutQa,
      placeholderMosaic,
      saturatedBoardFraction: parsed.saturatedBoardFraction,
      stageOccupancyFraction: parsed.stageOccupancyFraction,
      eyePath: parsed.eyePath,
      warnings,
      checkedAt,
    };
  } catch (err) {
    return {
      status: "SKIPPED",
      openingLuma: null,
      openingNotBlack: null,
      avgSceneDelta: null,
      scenesVisuallyDistinct: null,
      motionDelta: null,
      motionDetected: null,
      sampledTimestampsSec: timestamps,
      warnings: [`Visual Frame QA skipped: ${err instanceof Error ? err.message : String(err)}`],
      checkedAt,
    };
  }
}
