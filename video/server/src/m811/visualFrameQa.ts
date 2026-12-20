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
hero_icons = [str(x).strip().lower() for x in (payload.get("heroIcons") or []) if str(x).strip()]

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
    "/usr/share/fonts/truetype/liberation/LiberationSans-Bold.ttf",
    "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf",
]
REG_FONTS = [
    "C:/Windows/Fonts/segoeui.ttf",
    "C:/Windows/Fonts/arial.ttf",
    "/usr/share/fonts/truetype/liberation/LiberationSans-Regular.ttf",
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

# Cover họ vacuum-fall: hình cơ chế lông vũ + búa/bi sắt LỚN trên sân khấu
# sáng (chuẩn fixture làn 7), không chỉ chữ nền tối. Họ khác giữ cover cũ.
def _cover_feather(draw, cx, cy, s):
    import math as _m
    ang = -1.12
    ux, uy = _m.cos(ang), _m.sin(ang)
    vx, vy = -uy, ux
    base = (cx - 0.95 * s * ux, cy - 0.95 * s * uy)
    tip = (cx + 0.95 * s * ux, cy + 0.95 * s * uy)
    left, right = [], []
    for i in range(25):
        u = i / 24.0
        wdt = 0.42 * s * _m.sin(_m.pi * min(1.0, 0.12 + u * 0.95)) ** 0.8 * min(1.0, 0.15 + u * 3.5)
        px = base[0] + (tip[0] - base[0]) * u
        py = base[1] + (tip[1] - base[1]) * u
        left.append((px + vx * wdt, py + vy * wdt))
        right.append((px - vx * wdt * 0.82, py - vy * wdt * 0.82))
    draw.polygon(left + right[::-1], fill=(248, 250, 252), outline=(120, 72, 20), width=max(3, int(s * 0.05)))
    draw.polygon([p for p in left[17:]] + [tip] + [p for p in right[17:]][::-1], fill=(146, 64, 14))
    for i in range(3, 23, 2):
        u = i / 24.0
        px = base[0] + (tip[0] - base[0]) * u
        py = base[1] + (tip[1] - base[1]) * u
        wdt = 0.42 * s * _m.sin(_m.pi * min(1.0, 0.12 + u * 0.95)) ** 0.8 * min(1.0, 0.15 + u * 3.5)
        col = (180, 120, 60) if u > 0.68 else (165, 145, 125)
        draw.line([(px, py), (px + vx * wdt * 0.92 + ux * 0.10 * s, py + vy * wdt * 0.92 + uy * 0.10 * s)], fill=col, width=max(2, int(s * 0.035)))
        draw.line([(px, py), (px - vx * wdt * 0.76 + ux * 0.10 * s, py - vy * wdt * 0.76 + uy * 0.10 * s)], fill=col, width=max(2, int(s * 0.035)))
    draw.line([base, tip], fill=(120, 72, 20), width=max(3, int(s * 0.07)))
    draw.line([base, (base[0] - ux * 0.18 * s, base[1] - uy * 0.18 * s)], fill=(180, 120, 60), width=max(3, int(s * 0.09)))

def _cover_hammer(draw, cx, cy, s):
    draw.polygon([(cx - 0.13 * s, cy - 0.45 * s), (cx + 0.13 * s, cy - 0.45 * s),
                  (cx + 0.17 * s, cy + 0.92 * s), (cx - 0.17 * s, cy + 0.92 * s)],
                 fill=(180, 110, 50), outline=(90, 50, 15), width=max(3, int(s * 0.04)))
    hx0, hx1, hy0, hy1 = cx - 0.72 * s, cx + 0.38 * s, cy - 0.92 * s, cy - 0.38 * s
    draw.rectangle([hx0, hy0, hx1, hy1], fill=(100, 116, 139), outline=(30, 41, 59), width=max(3, int(s * 0.05)))
    draw.rectangle([hx0, hy0, hx0 + 0.16 * s, hy1], fill=(226, 232, 240), outline=(30, 41, 59), width=max(2, int(s * 0.04)))
    claw = [(hx1, hy0 + 0.04 * s), (cx + 0.82 * s, hy0 + 0.10 * s),
            (cx + 0.95 * s, cy - 0.42 * s), (cx + 0.80 * s, cy - 0.18 * s),
            (cx + 0.62 * s, cy - 0.48 * s), (hx1, hy1 - 0.06 * s)]
    draw.polygon(claw, fill=(100, 116, 139), outline=(30, 41, 59), width=max(3, int(s * 0.05)))

def _cover_iron_ball(draw, cx, cy, s):
    r = 0.82 * s
    draw.ellipse([cx - r * 0.85, cy + r * 0.78, cx + r * 0.85, cy + r * 1.02], fill=(30, 41, 59))
    draw.ellipse([cx - r, cy - r, cx + r, cy + r], fill=(51, 65, 85), outline=(15, 23, 42), width=max(3, int(s * 0.05)))
    for rr, col in ((0.86, (71, 85, 105)), (0.66, (100, 116, 139)), (0.44, (148, 163, 184))):
        draw.ellipse([cx - r * rr - r * 0.10, cy - r * rr - r * 0.14,
                      cx + r * rr - r * 0.10, cy + r * rr - r * 0.14], fill=col)
    hx, hy = cx - r * 0.38, cy - r * 0.42
    draw.ellipse([hx - r * 0.20, hy - r * 0.14, hx + r * 0.20, hy + r * 0.14], fill=(255, 255, 255))

def _cover_moon(draw, cx, cy, s):
    draw.ellipse([cx - s, cy - s, cx + s, cy + s], fill=(226, 232, 240),
                 outline=(100, 116, 139), width=max(3, int(s * 0.05)))
    for ox, oy, rr in ((-0.38, -0.30, 0.24), (0.30, -0.08, 0.18),
                       (-0.05, 0.42, 0.28), (0.48, 0.48, 0.14)):
        px, py, r = cx + ox * s, cy + oy * s, rr * s
        draw.ellipse([px - r, py - r, px + r, py + r], fill=(148, 163, 184),
                     outline=(100, 116, 139), width=max(2, int(s * 0.03)))

def draw_vacuum_cover():
    probe = raw_title.lower()
    has_feather = any(k in probe for k in ("lông", "feather"))
    has_heavy = any(k in probe for k in ("búa", "hammer", "bi sắt", "bi sat", "iron ball"))
    # Plan hero pictogram (feather/iron_ball/hammer/moon) hoặc tiêu đề kiểu
    # "Rơi trong chân không" cũng phải vẽ hero thật, không cover chữ trần.
    hero_vacuum = len(set(hero_icons) & {"feather", "iron_ball", "hammer", "moon"}) >= 2
    title_vacuum = ("chân không" in probe or "vacuum" in probe) and \
        any(k in probe for k in ("rơi", "roi", "fall", "lông", "búa", "bi sắt"))
    if not ((has_feather and has_heavy) or hero_vacuum or title_vacuum):
        return False
    img = Image.new("RGB", (W, H), (186, 230, 253))
    draw = ImageDraw.Draw(img)
    for y in range(H):
        tt = y / float(H - 1)
        draw.line([(0, y), (W, y)], fill=(int(186 + 52 * tt), int(230 + 18 * tt), int(253 - 8 * tt)))
    title = shorten_title(raw_title)
    title_font = load_font(BOLD_FONTS, 96)
    lines = balanced_wrap(draw, title, title_font, W - 140, max_lines=3) or [title]
    while len(lines) > 2 and title_font.size > 64:
        title_font = load_font(BOLD_FONTS, title_font.size - 8)
        lines = balanced_wrap(draw, title, title_font, W - 140, max_lines=3) or [title]
    navy = (15, 42, 74)
    y = 84
    for line in lines[:3]:
        bb = draw.textbbox((0, 0), line, font=title_font)
        draw.text(((W - (bb[2] - bb[0])) // 2 - bb[0], y - bb[1]), line, font=title_font, fill=navy)
        y += int(title_font.size * 1.22)
    # Vật rơi theo ĐÚNG plan hero: plan lông vũ + búa thì cover chỉ hai vật
    # đó (subtitle/nhãn/cột đều theo), không tự thêm bi sắt. Hero rỗng mới
    # suy từ tiêu đề, mặc định búa kiểu Apollo khớp video.
    hero_set = set(hero_icons)
    falling = []
    if "feather" in hero_set or not hero_set:
        falling.append((_cover_feather, "Lông vũ", "LÔNG VŨ"))
    if "iron_ball" in hero_set or (not hero_set and "bi sắt" in probe and "búa" not in probe):
        falling.append((_cover_iron_ball, "bi sắt", "BI SẮT"))
    if "hammer" in hero_set or not hero_set:
        falling.append((_cover_hammer, "búa", "BÚA"))
    if len(falling) < 2:
        return False
    centers = {2: (330, 750), 3: (225, 540, 855)}[len(falling)]
    hero_size = 232 if len(falling) == 2 else 188
    sub_font = load_font(REG_FONTS, 48)
    sub = " · ".join(label for _fn, label, _pill in falling)
    sb = draw.textbbox((0, 0), sub, font=sub_font)
    draw.text(((W - (sb[2] - sb[0])) // 2 - sb[0], y + 18 - sb[1]), sub, font=sub_font, fill=(30, 90, 140))
    rel_y = y + 150
    rel_font = load_font(BOLD_FONTS, 44)
    rel = "AI CHẠM ĐẤT TRƯỚC?"
    rb = draw.textbbox((0, 0), rel, font=rel_font)
    draw.text(((W - (rb[2] - rb[0])) // 2 - rb[0], rel_y - rb[1]), rel, font=rel_font, fill=(220, 38, 38))
    draw.line([(90, rel_y + 72), (W - 90, rel_y + 72)], fill=(220, 38, 38), width=7)
    ground_y = 1560
    for gx in centers:
        for yy in range(rel_y + 80, ground_y - 10, 46):
            draw.line([(gx, yy), (gx, min(yy + 26, ground_y - 10))], fill=(125, 190, 225), width=5)
    # Hero thật đúng bộ plan, Mặt Trăng trên trời khi plan có moon.
    if "moon" in hero_set or not hero_set:
        _cover_moon(draw, 918, 430, 104)
    for (draw_fn, _label, _pill), cx in zip(falling, centers):
        draw_fn(draw, cx, 1030, hero_size)
    # Bề mặt Mặt Trăng xám hố va chạm thay cỏ xanh.
    draw.rectangle([0, ground_y, W, H], fill=(148, 163, 184))
    draw.rectangle([0, ground_y, W, ground_y + 26], fill=(100, 116, 139))
    for i in range(16):
        gx = 50 + (i * 173) % (W - 100)
        gy = ground_y + 190 + (i * 211) % 150
        rr = 26 + (i % 3) * 14
        draw.ellipse([gx - rr, gy - rr // 2, gx + rr, gy + rr // 2],
                     fill=(100, 116, 139), outline=(203, 213, 225), width=4)
    label_font = load_font(BOLD_FONTS, 50)
    for (_fn, _label, label), cx in zip(falling, centers):
        bb = draw.textbbox((0, 0), label, font=label_font)
        lw = bb[2] - bb[0]
        pill_w = lw + 64
        draw.rounded_rectangle([cx - pill_w // 2, ground_y + 64, cx + pill_w // 2, ground_y + 160],
                               radius=24, fill=navy)
        draw.text((cx - lw // 2 - bb[0], ground_y + 84 - bb[1]), label, font=label_font, fill=WHITE)
    wm_font = load_font(REG_FONTS, 38)
    wb = draw.textbbox((0, 0), brand_name, font=wm_font)
    draw.text(((W - (wb[2] - wb[0])) // 2 - wb[0], H - 96 - wb[1]), brand_name, font=wm_font, fill=WHITE)
    os.makedirs(os.path.dirname(os.path.abspath(out_path)), exist_ok=True)
    img.save(out_path, format="PNG", optimize=False)
    return True

# Cover họ goldfish-memory: hero bể cá + cá vàng LỚN + não + lịch trên
# sân khấu sáng (plan hero fish/brain), không chỉ chữ nền tối.
def _cover_goldfish(draw, cx, cy, s):
    import math as _m
    dark = (146, 64, 14)
    for side in (-1, 1):
        draw.polygon([(cx + 0.38 * s, cy), (cx + 1.02 * s, cy + side * 0.64 * s),
                      (cx + 0.88 * s, cy + side * 0.16 * s),
                      (cx + 0.62 * s, cy + side * 0.32 * s)],
                     fill=(253, 186, 116), outline=dark, width=max(3, int(s * 0.04)))
    draw.polygon([(cx - 0.10 * s, cy - 0.40 * s), (cx + 0.36 * s, cy - 0.86 * s),
                  (cx + 0.44 * s, cy - 0.28 * s)],
                 fill=(253, 186, 116), outline=dark, width=max(3, int(s * 0.04)))
    draw.polygon([(cx - 0.05 * s, cy + 0.38 * s), (cx + 0.32 * s, cy + 0.90 * s),
                  (cx + 0.46 * s, cy + 0.30 * s)],
                 fill=(253, 186, 116), outline=dark, width=max(3, int(s * 0.04)))
    draw.ellipse([cx - 0.98 * s, cy - 0.56 * s, cx + 0.60 * s, cy + 0.56 * s],
                 fill=(249, 115, 22), outline=dark, width=max(3, int(s * 0.045)))
    draw.ellipse([cx - 0.80 * s, cy + 0.02 * s, cx + 0.32 * s, cy + 0.53 * s],
                 fill=(254, 215, 170))
    for fx in (-0.28, 0.02, 0.30):
        for fy in (-0.24, 0.08):
            px, py = cx + fx * s, cy + fy * s
            draw.arc([px - 0.20 * s, py - 0.20 * s, px + 0.20 * s, py + 0.20 * s],
                     300, 70, fill=dark, width=max(3, int(s * 0.035)))
    draw.polygon([(cx - 0.30 * s, cy + 0.12 * s), (cx + 0.10 * s, cy + 0.56 * s),
                  (cx + 0.18 * s, cy + 0.10 * s)],
                 fill=(253, 186, 116), outline=dark, width=max(3, int(s * 0.04)))
    ex, ey, r = cx - 0.62 * s, cy - 0.16 * s, 0.16 * s
    draw.ellipse([ex - r, ey - r, ex + r, ey + r], fill=WHITE, outline=dark,
                 width=max(3, int(s * 0.04)))
    draw.ellipse([ex - 0.075 * s, ey - 0.075 * s, ex + 0.075 * s, ey + 0.075 * s],
                 fill=(15, 23, 42))
    draw.ellipse([ex - 0.05 * s, ey - 0.09 * s, ex, ey - 0.04 * s], fill=WHITE)
    draw.ellipse([cx - 0.64 * s, cy + 0.08 * s, cx - 0.34 * s, cy + 0.31 * s],
                 fill=(253, 164, 175))

def _cover_brain(draw, cx, cy, s):
    for fx, fy, fr in ((-0.38, -0.30, 0.42), (0.05, -0.48, 0.46),
                       (0.45, -0.25, 0.40), (-0.48, 0.18, 0.40),
                       (0.0, 0.05, 0.50), (0.48, 0.22, 0.38),
                       (-0.15, 0.48, 0.38), (0.30, 0.52, 0.34)):
        px, py, r = cx + fx * s, cy + fy * s, fr * s
        draw.ellipse([px - r, py - r, px + r, py + r],
                     fill=(244, 160, 185), outline=(190, 80, 125),
                     width=max(3, int(s * 0.04)))
    draw.line([(cx, cy - 0.72 * s), (cx, cy + 0.72 * s)],
              fill=(190, 80, 125), width=max(3, int(s * 0.055)))

def _cover_calendar(draw, cx, cy, s):
    x0, x1, y0, y1 = cx - 0.78 * s, cx + 0.78 * s, cy - 0.72 * s, cy + 0.88 * s
    draw.rounded_rectangle([x0 + 0.10 * s, y0 + 0.10 * s, x1 + 0.10 * s, y1 + 0.06 * s],
                           radius=max(4, int(s * 0.10)), fill=(203, 213, 225),
                           outline=(100, 116, 139), width=max(3, int(s * 0.04)))
    draw.rounded_rectangle([x0, y0, x1, y1], radius=max(4, int(s * 0.10)),
                           fill=(248, 250, 252), outline=(71, 85, 105),
                           width=max(3, int(s * 0.05)))
    draw.rounded_rectangle([x0, y0, x1, y0 + 0.42 * s],
                           radius=max(4, int(s * 0.10)), fill=(220, 38, 38))
    draw.rectangle([x0, y0 + 0.30 * s, x1, y0 + 0.42 * s], fill=(220, 38, 38))
    for fx in (-0.48, 0.0, 0.48):
        px = cx + fx * s
        draw.line([(px, y0 - 0.20 * s), (px, y0 + 0.16 * s)],
                  fill=(71, 85, 105), width=max(4, int(s * 0.07)))
        draw.ellipse([px - 0.07 * s, y0 - 0.27 * s, px + 0.07 * s, y0 - 0.13 * s],
                     outline=(71, 85, 105), width=max(3, int(s * 0.04)))
    for i in range(20):
        col, row = i % 5, i // 5
        px, py, r = x0 + (0.24 + col * 0.28) * s, y0 + (0.66 + row * 0.26) * s, 0.065 * s
        draw.ellipse([px - r, py - r, px + r, py + r],
                     fill=(220, 38, 38) if i == 7 else (148, 163, 184))
        if i == 7:
            draw.ellipse([px - 0.13 * s, py - 0.13 * s, px + 0.13 * s, py + 0.13 * s],
                         outline=(220, 38, 38), width=max(3, int(s * 0.045)))

def draw_goldfish_cover():
    probe = raw_title.lower()
    has_goldfish = any(k in probe for k in ("cá vàng", "ca vang", "goldfish"))
    has_memory = any(k in probe for k in ("nhớ", "nho", "3 giây", "3 giay", "memory", "trí nhớ"))
    if not (has_goldfish and has_memory):
        return False
    import math as _m
    img = Image.new("RGB", (W, H), (224, 242, 254))
    draw = ImageDraw.Draw(img)
    for y in range(H):
        tt = y / float(H - 1)
        draw.line([(0, y), (W, y)],
                  fill=(int(239 - 53 * tt), int(248 - 18 * tt), int(255 - 2 * tt)))
    for i in range(26):
        px = 40 + (i * 173) % (W - 80)
        py = 420 + (i * 211) % 980
        r = 5 + (i % 3) * 4
        draw.ellipse([px - r, py - r, px + r, py + r],
                     outline=(147, 197, 253), width=3)
    navy = (15, 42, 74)
    title = shorten_title(raw_title)
    title_font = load_font(BOLD_FONTS, 104)
    lines = balanced_wrap(draw, title, title_font, W - 120, max_lines=3) or [title]
    while len(lines) > 2 and title_font.size > 68:
        title_font = load_font(BOLD_FONTS, title_font.size - 8)
        lines = balanced_wrap(draw, title, title_font, W - 120, max_lines=3) or [title]
    y = 76
    for line in lines[:3]:
        bb = draw.textbbox((0, 0), line, font=title_font)
        draw.text(((W - (bb[2] - bb[0])) // 2 - bb[0], y - bb[1]),
                  line, font=title_font, fill=navy)
        y += int(title_font.size * 1.2)
    # Pill mốc sai dưới tiêu đề.
    pill_font = load_font(BOLD_FONTS, 52)
    pill = "3 GIÂY? SAI!"
    pb = draw.textbbox((0, 0), pill, font=pill_font)
    pw = (pb[2] - pb[0]) + 72
    draw.rounded_rectangle([(W - pw) // 2, y + 22, (W + pw) // 2, y + 122],
                           radius=50, fill=(220, 38, 38))
    draw.text(((W - (pb[2] - pb[0])) // 2 - pb[0], y + 42 - pb[1]),
              pill, font=pill_font, fill=WHITE)
    # Bể cá hero trái-trung tâm.
    bcx, bcy, brx, bry = 420, 1080, 350, 390
    draw.ellipse([bcx - brx, bcy + bry - 16, bcx + brx, bcy + bry + 48],
                 fill=(147, 197, 253))
    draw.rectangle([40, bcy + bry + 34, 800, 1560], fill=(180, 120, 60))
    draw.rectangle([40, bcy + bry + 34, 800, bcy + bry + 58], fill=(146, 90, 40))
    draw.ellipse([bcx - brx, bcy - bry, bcx + brx, bcy + bry], fill=(165, 220, 252))
    draw.pieslice([bcx - brx, bcy - bry, bcx + brx, bcy + bry], 12, 168,
                  fill=(96, 190, 245))
    for fx, hgt in ((-0.78, 0.95), (-0.60, 0.70), (0.66, 0.88), (0.82, 0.62)):
        pts = [(bcx + fx * brx + 12 * _m.sin(k + fx * 5),
                bcy + bry * 0.82 - k * hgt * bry / 4) for k in range(5)]
        draw.line(pts, fill=(22, 163, 74), width=13)
    for i in range(11):
        px = bcx - brx * 0.52 + i * brx * 0.104
        py = bcy + bry * 0.78 - (16 if i % 2 else 0)
        draw.ellipse([px - 27, py - 17, px + 27, py + 17],
                     fill=((251, 191, 36), (244, 114, 182), (148, 163, 184))[i % 3],
                     outline=(71, 85, 105), width=3)
    _cover_goldfish(draw, bcx, bcy + 10, 275)
    draw.ellipse([bcx - brx, bcy - bry, bcx + brx, bcy + bry],
                 outline=(2, 132, 199), width=8)
    draw.ellipse([bcx - brx * 0.36, bcy - bry - 18, bcx + brx * 0.36, bcy - bry + 22],
                 fill=(186, 230, 253), outline=(2, 132, 199), width=6)
    draw.arc([bcx - brx * 0.88, bcy - bry * 0.80, bcx + brx * 0.25, bcy + bry * 0.75],
             105, 172, fill=WHITE, width=10)
    # Bong bóng não (hero brain của plan) trên phải bể.
    nbx, nby = 730, 640
    for ox, oy, rr in ((-78, 22, 64), (0, -34, 84), (78, 20, 66), (0, 44, 76)):
        draw.ellipse([nbx + ox - rr, nby + oy - rr, nbx + ox + rr, nby + oy + rr],
                     fill=WHITE, outline=(147, 197, 253), width=4)
    _cover_brain(draw, nbx, nby, 82)
    for ox, oy, rr in ((-120, 128, 20), (-178, 182, 14)):
        draw.ellipse([nbx + ox - rr, nby + oy - rr, nbx + ox + rr, nby + oy + rr],
                     fill=WHITE, outline=(147, 197, 253), width=4)
    # Lịch nhiều tháng cột phải dưới não.
    _cover_calendar(draw, 872, 1080, 168)
    # Banner payoff + brand.
    draw.rounded_rectangle([56, 1600, W - 56, 1764], radius=28,
                           fill=navy, outline=(250, 204, 21), width=5)
    banner_font = load_font(BOLD_FONTS, 76)
    banner = "NHỚ NHIỀU THÁNG!"
    bb = draw.textbbox((0, 0), banner, font=banner_font)
    draw.text(((W - (bb[2] - bb[0])) // 2 - bb[0], 1646 - bb[1]),
              banner, font=banner_font, fill=WHITE)
    wm_font = load_font(REG_FONTS, 40)
    wb = draw.textbbox((0, 0), brand_name, font=wm_font)
    draw.text(((W - (wb[2] - wb[0])) // 2 - wb[0], H - 104 - wb[1]),
              brand_name, font=wm_font, fill=navy)
    os.makedirs(os.path.dirname(os.path.abspath(out_path)), exist_ok=True)
    img.save(out_path, format="PNG", optimize=False)
    return True

# Cover generic theo spec cover-render.v1 (snippet làn 10): bespoke
# goldfish/vacuum trước, generic trước fallback text-only bên dưới.
def draw_cover_render(payload):
    cr = payload.get("coverRender") or {}
    if cr.get("schemaVersion") != "cover-render.v1":
        return False
    pics = (cr.get("hero") or {}).get("pictograms") or []
    if not pics:
        return False
    import sys as _sys
    renderer_dir = str(payload.get("rendererDir") or "")
    if renderer_dir and renderer_dir not in _sys.path:
        _sys.path.insert(0, renderer_dir)
    try:
        from scene_graph_renderer import draw_pictogram
    except Exception:
        return False
    W = int(cr["canvas"]["width"]); H = int(cr["canvas"]["height"])
    img = Image.new("RGB", (W, H), (186, 230, 253))
    draw = ImageDraw.Draw(img)
    for y in range(H):
        tt = y / float(max(1, H - 1))
        draw.line([(0, y), (W, y)],
                  fill=(int(186 + 52 * tt), int(230 + 18 * tt), int(253 - 8 * tt)))
    def centered(block, candidates, fill):
        # Font thật có thể rộng hơn ước lượng TS (DejaVu > Liberation):
        # co font tới khi mọi dòng vừa bề rộng hộp, không cắt mép chữ.
        size = int(block["fontSize"])
        font = load_font(candidates, size)
        box = block["box"]
        while size > 24 and any(
                draw.textbbox((0, 0), line, font=font)[2]
                - draw.textbbox((0, 0), line, font=font)[0] > box["width"]
                for line in block["lines"]):
            size -= 4
            font = load_font(candidates, size)
        y = box["y"]
        for line in block["lines"]:
            bb = draw.textbbox((0, 0), line, font=font)
            x = box["x"] + (box["width"] - (bb[2] - bb[0])) // 2 - bb[0]
            draw.text((x, y - bb[1]), line, font=font, fill=fill)
            y += int(block.get("lineHeight") or int(block["fontSize"]) * 1.15)
    # Nền cảnh nhẹ: vòng trang trí + sóng/mặt đất phía dưới để nửa
    # dưới không trống trơn khi spec hero kết thúc sớm (làn 10: nhãn
    # y1156, hook y1620, trống 464px).
    import math as _math
    overlay = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    od = ImageDraw.Draw(overlay)
    for cx, cy, r in ((120, 560, 150), (980, 760, 190), (900, 300, 90)):
        od.ellipse([cx - r, cy - r, cx + r, cy + r],
                   outline=(56, 189, 248, 70), width=10)
    for band, (base_y, alpha) in enumerate(
            ((int(H * 0.80), 60), (int(H * 0.87), 85), (int(H * 0.94), 110))):
        pts = [(x, base_y + int(26 * _math.sin(x / 150.0 + band * 1.7)))
               for x in range(0, W + 1, 24)]
        od.polygon(pts + [(W, H), (0, H)],
                   fill=(56, 189, 248, alpha))
    img.paste(Image.alpha_composite(img.convert("RGBA"), overlay).convert("RGB"), (0, 0))
    draw = ImageDraw.Draw(img)
    centered(cr["title"], BOLD_FONTS, (15, 42, 74))
    if cr["subtitle"]["lines"]:
        centered(cr["subtitle"], REG_FONTS, (30, 90, 140))
    # Vòng 55 (làn 10): spec đã phóng hero + hook bám dưới nhãn 40px
    # và căn giữa cả cụm; payload có hero.hook thì tắt offset căn giữa
    # của renderer, tránh căn giữa hai lần/nhãn đè hook.
    hook_spec = (cr.get("hero") or {}).get("hook") or {}
    has_hook_spec = bool(hook_spec.get("lines") and hook_spec.get("box"))
    # Căn giữa dọc nhóm hero trong khoảng subtitle -> hook khi spec
    # để trống lớn; spec đã cân thì offset = 0, không phá layout.
    hero_top = min(int(p["box"]["y"]) for p in pics)
    hero_bottom = max(int(p["labelBox"]["y"] + p["labelBox"]["height"])
                      for p in pics)
    sub = cr["subtitle"]
    avail_top = int(sub["box"]["y"] + sub["box"]["height"]) + 24 \
        if sub["lines"] else int(cr["title"]["box"]["y"]
                                  + cr["title"]["box"]["height"]) + 24
    avail_bottom = H - 336  # chừa hook (H-300) + khoảng thở
    hero_h = hero_bottom - hero_top
    desired_top = avail_top + max(0, (avail_bottom - avail_top - hero_h) // 2)
    hero_offset = max(0, min(desired_top - hero_top,
                             avail_bottom - hero_bottom))
    if hero_offset < 40 or has_hook_spec:
        hero_offset = 0
    for pic in pics:
        b = pic["box"]
        x0 = int(b["x"]); y0 = int(b["y"]) + hero_offset
        x1 = int(b["x"] + b["width"])
        y1 = int(b["y"] + b["height"]) + hero_offset
        # Vòng 57/58 (làn 10): một số drawer vẽ trang trí tràn box
        # (vòng sóng satellite xuống dưới box đè nhãn; khói volcano/
        # tia nắng sky bị cắt phẳng ở mép box): vẽ lên lớp trong
        # suốt; tràn thì thu toàn bộ hình vừa box có đệm 4px rồi
        # dán căn giữa, không tràn thì cắt đúng box (đã gồm
        # hero_offset). Nhãn/hook không bị đè, trang trí không cụt.
        def draw_any(target_draw, box):
            try:
                if draw_pictogram(target_draw, pic["icon"], box, 0.0,
                                  pic.get("label") or ""):
                    return True
            except Exception:
                pass
            # Icon extra (feather/hammer/...) ở pictogram_library chưa nối
            # renderer chính: thử fallback trước khi bỏ generic cover.
            try:
                from pictogram_library import draw_extra_pictogram
                return bool(draw_extra_pictogram(
                    target_draw, pic["icon"], box, 0.0,
                    pic.get("label") or ""))
            except Exception:
                return False
        layer = Image.new("RGBA", (W, H), (0, 0, 0, 0))
        ok = draw_any(ImageDraw.Draw(layer), (x0, y0, x1, y1))
        retry = False
        if not ok:
            # Vòng 59 (làn 10): vài drawer crash ở box hero nhỏ thật
            # (computer 190px, spring 261px — rounded_rectangle toạ
            # độ float của Pillow ném ValueError). Vẽ lại box gấp đôi
            # trên lớp đệm rồi thu về đúng nửa bbox (giữ tỉ lệ gốc),
            # thay vì để exception giết cả cover; vẫn fail thì
            # fallback như cũ.
            bw = max(1, x1 - x0); bh = max(1, y1 - y0)
            layer = Image.new("RGBA", (4 * bw, 4 * bh), (0, 0, 0, 0))
            ok = draw_any(ImageDraw.Draw(layer), (bw, bh, 3 * bw, 3 * bh))
            if not ok:
                return False
            retry = True
        bbox = layer.getchannel("A").getbbox()
        if not bbox:
            return False
        if retry or bbox[0] < x0 or bbox[1] < y0 or \
                bbox[2] > x1 or bbox[3] > y1:
            art = layer.crop(bbox)
            fit = (max(1, x1 - x0 - 8), max(1, y1 - y0 - 8))
            if retry:
                fit = (max(1, min(fit[0], (bbox[2] - bbox[0] + 1) // 2)),
                       max(1, min(fit[1], (bbox[3] - bbox[1] + 1) // 2)))
            art.thumbnail(fit, Image.LANCZOS)
            img.paste(art, (x0 + (x1 - x0 - art.width) // 2,
                            y0 + (y1 - y0 - art.height) // 2), art)
        else:
            crop = layer.crop((x0, y0, x1, y1))
            img.paste(crop, (x0, y0), crop)
        lb = dict(pic["labelBox"])
        lb["y"] = int(lb["y"]) + hero_offset
        centered({"lines": pic["labelLines"],
                  "fontSize": pic["labelFontSize"],
                  "lineHeight": int(pic["labelFontSize"] * 1.2),
                  "box": lb}, BOLD_FONTS, (15, 42, 74))
    if has_hook_spec:
        # Hook theo spec (lines/box/fontSize), bám dưới nhãn hero;
        # centered tự co font nếu tràn bề rộng hộp.
        centered(hook_spec, BOLD_FONTS, (220, 38, 38))
    hook = "" if has_hook_spec else str(
        (cr.get("hero") or {}).get("hookText") or "").strip()
    if hook:
        hook_size = 44
        hook_font = load_font(BOLD_FONTS, hook_size)
        hb = draw.textbbox((0, 0), hook, font=hook_font)
        while hook_size > 24 and hb[2] - hb[0] > W - 128:
            hook_size -= 4
            hook_font = load_font(BOLD_FONTS, hook_size)
            hb = draw.textbbox((0, 0), hook, font=hook_font)
        draw.text(((W - (hb[2] - hb[0])) // 2 - hb[0],
                   H - 300 - hb[1]), hook, font=hook_font,
                  fill=(220, 38, 38))
    wm_font = load_font(REG_FONTS, 38)
    wb = draw.textbbox((0, 0), brand_name, font=wm_font)
    draw.text(((W - (wb[2] - wb[0])) // 2 - wb[0],
               H - 96 - wb[1]), brand_name, font=wm_font,
              fill=(15, 42, 74))
    os.makedirs(os.path.dirname(os.path.abspath(out_path)),
                exist_ok=True)
    img.save(out_path, format="PNG", optimize=False)
    return True

if draw_goldfish_cover() or draw_vacuum_cover() or draw_cover_render(payload):
    sys.exit(0)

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

export interface GenerateTikTokCoverOptions {
  /** Spec cover-render.v1 (buildCoverRenderPayload của postPackage, đã validate sạch). */
  coverRender?: unknown;
  /** Thư mục tuyệt đối src/m89 để Python import draw_pictogram/pictogram_library. */
  rendererDir?: string;
}

export async function generateTikTokCoverImage(
  mp4Path: string,
  coverOutPath: string,
  title?: string,
  domain?: string,
  heroPictograms?: Array<string | { icon?: string | null }>,
  options?: GenerateTikTokCoverOptions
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
        heroIcons: (heroPictograms ?? [])
          .map((h) => (typeof h === "string" ? h : h?.icon ?? ""))
          .filter(Boolean),
        coverRender: options?.coverRender ?? null,
        rendererDir: options?.rendererDir ?? "",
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
