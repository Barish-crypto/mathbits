/**
 * Local scene generator — always free, never solid-color-only.
 * M15.1: skip flaky FFmpeg SVG demux on Windows (produces band garbage);
 * render multi-shape lavfi scenes instead, still write .svg sidecar for audit.
 */
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import fs from "node:fs";
import path from "node:path";
import { platform } from "node:os";
import { getFFmpegCommand } from "../../utils/platform.js";
import { logger } from "../../utils/logger.js";
import type { AssetAttribution } from "../../visual/types.js";

const execFileAsync = promisify(execFile);

const PALETTES = [
  { bg: "#0b1f33", a: "#2a9d8f", b: "#e9c46a", c: "#f4a261" },
  { bg: "#1a1423", a: "#3d348b", b: "#7678ed", c: "#f7b801" },
  { bg: "#102a43", a: "#243b53", b: "#627d98", c: "#9fb3c8" },
  { bg: "#1b4332", a: "#2d6a4f", b: "#95d5b2", c: "#d8f3dc" },
  { bg: "#3d0c11", a: "#9b2226", b: "#ee9b00", c: "#e9d8a6" },
] as const;

function hash(s: string): number {
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (h * 33 + s.charCodeAt(i)) >>> 0;
  return h;
}

function escapeXml(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .slice(0, 48);
}

function hexToFFmpeg(hex: string): string {
  return hex.replace("#", "0x");
}

export function buildSceneSvg(opts: {
  label?: string;
  intent?: string;
  width?: number;
  height?: number;
  seed?: string;
}): string {
  const wRaw = opts.width ?? 1080;
  const hRaw = opts.height ?? 1920;
  const w =
    typeof wRaw === "number" && Number.isFinite(wRaw) && wRaw > 0 ? Math.floor(wRaw) : 1080;
  const h =
    typeof hRaw === "number" && Number.isFinite(hRaw) && hRaw > 0 ? Math.floor(hRaw) : 1920;
  const seed = opts.seed || opts.label || opts.intent || "scene";
  const pal = PALETTES[hash(seed) % PALETTES.length];
  const label = escapeXml((opts.label || "AI Reel").trim() || "AI Reel");
  const intent = escapeXml((opts.intent || "").trim().slice(0, 36));
  const cx = 540 + (hash(seed + "x") % 200) - 100;
  const cy = 700 + (hash(seed + "y") % 300) - 150;
  const r1 = 180 + (hash(seed + "r") % 120);
  const r2 = 90 + (hash(seed + "r2") % 80);

  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">
  <defs>
    <linearGradient id="bg" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="${pal.bg}"/>
      <stop offset="55%" stop-color="${pal.a}"/>
      <stop offset="100%" stop-color="${pal.bg}"/>
    </linearGradient>
    <radialGradient id="glow" cx="50%" cy="40%" r="50%">
      <stop offset="0%" stop-color="${pal.b}" stop-opacity="0.85"/>
      <stop offset="100%" stop-color="${pal.b}" stop-opacity="0"/>
    </radialGradient>
  </defs>
  <rect width="${w}" height="${h}" fill="url(#bg)"/>
  <circle cx="${cx}" cy="${cy}" r="${r1}" fill="url(#glow)"/>
  <circle cx="${cx + 120}" cy="${cy + 220}" r="${r2}" fill="${pal.c}" opacity="0.35"/>
  <rect x="80" y="360" width="920" height="16" rx="8" fill="${pal.b}" opacity="0.55"/>
  <rect x="80" y="400" width="640" height="10" rx="5" fill="${pal.c}" opacity="0.4"/>
  <polygon points="200,1100 400,780 600,1100" fill="${pal.b}" opacity="0.25"/>
  <rect x="140" y="1280" width="800" height="220" rx="28" fill="#000000" opacity="0.28"/>
  <text x="540" y="1380" text-anchor="middle" font-family="Arial, Helvetica, sans-serif"
        font-size="52" font-weight="700" fill="#ffffff">${label}</text>
  ${
    intent
      ? `<text x="540" y="1455" text-anchor="middle" font-family="Arial, Helvetica, sans-serif"
        font-size="28" fill="${pal.c}">${intent}</text>`
      : ""
  }
  <rect x="0" y="0" width="${w}" height="${Math.floor(h * 0.12)}" fill="#000000" opacity="0.15"/>
  <rect x="0" y="${Math.floor(h * 0.78)}" width="${w}" height="${Math.floor(h * 0.22)}" fill="#000000" opacity="0.2"/>
</svg>`;
}

/** Rich multi-shape lavfi filter — unique layout per seed (not 3-band placeholder). */
export function buildLavfiSceneFilter(
  w: number,
  h: number,
  seed: string,
  pal: (typeof PALETTES)[number]
): string {
  const h1 = hash(seed);
  const h2 = hash(seed + "b");
  const h3 = hash(seed + "c");
  const accent = hexToFFmpeg(pal.b);
  const accent2 = hexToFFmpeg(pal.c);
  const mid = hexToFFmpeg(pal.a);
  const cx = Math.floor(w * (0.25 + (h1 % 50) / 100));
  const cy = Math.floor(h * (0.28 + (h2 % 40) / 100));
  const rw = Math.floor(w * (0.35 + (h3 % 30) / 100));
  const rh = Math.floor(h * (0.12 + (h1 % 20) / 100));
  const barY = Math.floor(h * (0.55 + (h2 % 15) / 100));
  const diagX = Math.floor(w * (0.1 + (h3 % 40) / 100));
  return [
    `drawbox=x=0:y=0:w=${w}:h=${Math.floor(h * 0.18)}:color=${mid}@0.55:t=fill`,
    `drawbox=x=${cx}:y=${cy}:w=${rw}:h=${rh}:color=${accent}@0.65:t=fill`,
    `drawbox=x=${Math.floor(w * 0.12)}:y=${barY}:w=${Math.floor(w * 0.76)}:h=18:color=${accent2}@0.7:t=fill`,
    `drawbox=x=${diagX}:y=${Math.floor(h * 0.62)}:w=${Math.floor(w * 0.28)}:h=${Math.floor(h * 0.14)}:color=${mid}@0.45:t=fill`,
    `drawbox=x=${Math.floor(w * 0.55)}:y=${Math.floor(h * 0.68)}:w=${Math.floor(w * 0.32)}:h=${Math.floor(h * 0.1)}:color=${accent}@0.4:t=fill`,
    `drawbox=x=0:y=${Math.floor(h * 0.78)}:w=${w}:h=${Math.floor(h * 0.22)}:color=black@0.28:t=fill`,
    `drawbox=x=${Math.floor(w * 0.15)}:y=${Math.floor(h * 0.82)}:w=${Math.floor(w * 0.7)}:h=${Math.floor(h * 0.1)}:color=white@0.12:t=fill`,
  ].join(",");
}

export async function localSvgHealth(): Promise<{ ok: boolean; error?: string }> {
  try {
    await execFileAsync(getFFmpegCommand(), ["-version"]);
    return { ok: true };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : String(e) };
  }
}

async function rasterizeLavfi(
  ffmpeg: string,
  outPngPath: string,
  w: number,
  h: number,
  seed: string
): Promise<void> {
  const pal = PALETTES[hash(seed) % PALETTES.length];
  const color = hexToFFmpeg(pal.bg);
  const vf = buildLavfiSceneFilter(w, h, seed, pal);
  await execFileAsync(ffmpeg, [
    "-y",
    "-f",
    "lavfi",
    "-i",
    `color=c=${color}:s=${w}x${h}:d=1`,
    "-vf",
    vf,
    "-frames:v",
    "1",
    outPngPath,
  ]);
}

/**
 * Write SVG sidecar then rasterize via lavfi (Windows-safe).
 * Never relies on FFmpeg SVG demux (broken → 3-band garbage on many Win builds).
 */
export async function localSvgGenerate(
  outPngPath: string,
  opts?: { label?: string; intent?: string; seed?: string; width?: number; height?: number }
): Promise<{ localPath: string; svgPath: string; provider: "local_svg"; attribution: AssetAttribution }> {
  const wRaw = opts?.width ?? 1080;
  const hRaw = opts?.height ?? 1920;
  const w =
    typeof wRaw === "number" && Number.isFinite(wRaw) && wRaw > 0 ? Math.floor(wRaw) : 1080;
  const h =
    typeof hRaw === "number" && Number.isFinite(hRaw) && hRaw > 0 ? Math.floor(hRaw) : 1920;
  fs.mkdirSync(path.dirname(outPngPath), { recursive: true });
  const svgPath = outPngPath.replace(/\.png$/i, ".svg");
  const seed = opts?.seed || opts?.label || opts?.intent || "scene";
  const svg = buildSceneSvg({ ...opts, width: w, height: h, seed });
  fs.writeFileSync(svgPath, svg, "utf8");

  const ffmpeg = getFFmpegCommand();
  const preferLavfi = platform() === "win32" || process.env.LOCAL_SVG_FORCE_LAVFI === "1";

  if (!preferLavfi) {
    try {
      await execFileAsync(ffmpeg, [
        "-y",
        "-width",
        String(w),
        "-height",
        String(h),
        "-i",
        svgPath,
        "-frames:v",
        "1",
        outPngPath,
      ]);
    } catch {
      await rasterizeLavfi(ffmpeg, outPngPath, w, h, seed);
    }
  } else {
    await rasterizeLavfi(ffmpeg, outPngPath, w, h, seed);
  }

  if (!fs.existsSync(outPngPath) || fs.statSync(outPngPath).size < 400) {
    throw new Error("local_svg rasterize failed");
  }

  const attribution: AssetAttribution = {
    provider: "local_svg",
    author: "AI Reel Factory",
    license: "Generated locally (project-owned)",
    fetchedAt: new Date().toISOString(),
  };

  logger.info("local SVG scene rasterized", {
    outPngPath,
    svgPath,
    bytes: fs.statSync(outPngPath).size,
    mode: preferLavfi ? "lavfi" : "svg_demux",
  });
  return { localPath: outPngPath, svgPath, provider: "local_svg", attribution };
}
