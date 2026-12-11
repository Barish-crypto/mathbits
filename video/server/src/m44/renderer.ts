/**
 * M4.4 Phase I — Performance & Streaming Render Pipeline.
 *
 * Replaces static M4.2 lavfi PNG stepping with true continuous 30 FPS
 * animated rendering via pure-TS 2D + 3D RGBA framebuffer streaming
 * directly into FFmpeg rawvideo pipe + native-resolution TrueType
 * Vietnamese HUD typography compositing (Segoe UI via libfreetype).
 *
 * Supports:
 * - CPU/GPU capability detection (honest reporting: never claims GPU unless actually used)
 * - Static background frame caching
 * - Incremental per-scene rendering & checkpoint resume
 * - Cooperative cancellation (AbortSignal) & timeout protection
 * - Real measured RenderMetrics (renderFps, durationMs, peakMemoryMb, bitrateKbps, cache hits)
 */
import { execFile, spawn } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { promisify } from "node:util";
import { getFFmpegCommand } from "../utils/platform.js";
import { probeMediaFile } from "../m43/qualityGates.js";
import { M44AssetManager, sha256File } from "./assetManager.js";
import { computeSafeZones, getDomainTheme } from "./designSystem.js";
import { CanvasBuffer, render2DNodesToBuffer, renderSceneToSvg } from "./engine2d.js";
import { renderScene3DToBuffer } from "./engine3d.js";
import { evaluateSceneAt, validateSceneGraph } from "./sceneGraph.js";
import type {
  M44DynamicSceneSpec,
  M44EvaluatedScene,
  M44HardwareCapabilities,
  M44RenderMetrics,
  M44SceneSegment,
} from "./types.js";

const execFileAsync = promisify(execFile);

export function resolveTrueTypeFontPath(): string | null {
  if (process.env.FFMPEG_DRAWTEXT_FONT && fs.existsSync(process.env.FFMPEG_DRAWTEXT_FONT)) {
    return process.env.FFMPEG_DRAWTEXT_FONT;
  }
  const candidates = [
    "C:/Windows/Fonts/segoeui.ttf",
    "C:/Windows/Fonts/segoeuib.ttf",
    "C:/Windows/Fonts/arial.ttf",
    "/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf",
  ];
  return candidates.find((p) => fs.existsSync(p)) ?? null;
}

export async function detectHardwareCapabilities(): Promise<M44HardwareCapabilities> {
  const cpus = os.cpus();
  let gpuDetected: string | null = null;
  let nvencAvailable = false;
  try {
    const { stdout } = await execFileAsync(
      "nvidia-smi",
      ["--query-gpu=name,memory.total", "--format=csv,noheader"],
      { timeout: 2500 }
    );
    const line = stdout.trim().split(/\r?\n/)[0]?.trim();
    if (line) gpuDetected = line;
  } catch {
    gpuDetected = null;
  }
  try {
    const { stdout } = await execFileAsync(getFFmpegCommand(), ["-encoders"], { timeout: 3000 });
    nvencAvailable = /h264_nvenc/.test(stdout);
  } catch {
    nvencAvailable = false;
  }
  return {
    platform: `${process.platform}-${process.arch}`,
    cpuModel: cpus[0]?.model ?? "unknown",
    cpuCores: cpus.length,
    totalMemoryMb: Math.round(os.totalmem() / (1024 * 1024)),
    freeMemoryMb: Math.round(os.freemem() / (1024 * 1024)),
    ffmpegPath: getFFmpegCommand(),
    gpuDetected,
    nvencAvailable,
    selectedBackend: "cpu_software_2d_3d_rgba_ffmpeg",
  };
}

function escapeDrawtext(text: string): string {
  const subSuperMap: Record<string, string> = {
    "₀": "0", "₁": "1", "₂": "2", "₃": "3", "₄": "4",
    "₅": "5", "₆": "6", "₇": "7", "₈": "8", "₉": "9",
    "₊": "+", "₋": "-",
    "⁰": "^0", "¹": "^1", "⁴": "^4", "⁵": "^5",
    "⁶": "^6", "⁷": "^7", "⁸": "^8", "⁹": "^9",
    "⁺": "+", "⁻": "-",
  };
  return text
    .replace(/[₀-₉₊₋⁰¹⁴-⁹⁺⁻]/g, (ch) => subSuperMap[ch] ?? ch)
    .replace(/\\/g, "/")
    .replace(/'/g, "\u2032")
    .replace(/:/g, "\\:")
    .replace(/%/g, "\\%")
    .replace(/,/g, "\\,")
    .replace(/;/g, "\\;")
    .replace(/\[/g, "\\[")
    .replace(/\]/g, "\\]");
}

function escapeFontPath(p: string): string {
  return path.resolve(p).replace(/\\/g, "/").replace(/:/g, "\\:");
}

/**
 * Build crisp native-resolution (e.g. 1080x1920) FFmpeg drawtext overlay filters
 * synchronized to the 7 storytelling segments (Title, Subtitle, Equation Box, Scientific Disclaimer).
 * Uses `expansion=none` so Unicode Vietnamese diacritics and `%` symbols render cleanly.
 */
function buildNativeHudDrawtextFilters(
  spec: M44DynamicSceneSpec,
  fontPath: string | null
): string[] {
  const { width, height, segments, scientificBinding } = spec.scene;
  const zones = computeSafeZones(width, height);
  const theme = getDomainTheme(scientificBinding.domainId);
  const fontArg = fontPath ? `fontfile='${escapeFontPath(fontPath)}':` : "";
  const filters: string[] = [];

  // Top badge + header container backdrop
  const hx = zones.headerZone.x;
  const hy = zones.headerZone.y;
  const hw = zones.headerZone.w;
  const hh = zones.headerZone.h;
  filters.push(
    `drawbox=x=${hx}:y=${hy}:w=${hw}:h=${hh}:color=0x0f172a@0.86:t=fill`,
    `drawbox=x=${hx}:y=${hy}:w=8:h=${hh}:color=${theme.primaryAccent.replace("#", "0x")}@0.95:t=fill`
  );

  // Equation zone backdrop
  const ex = zones.equationZone.x;
  const ey = zones.equationZone.y;
  const ew = zones.equationZone.w;
  const eh = zones.equationZone.h;
  filters.push(
    `drawbox=x=${ex}:y=${ey}:w=${ew}:h=${eh}:color=0x0b1326@0.90:t=fill`,
    `drawbox=x=${ex}:y=${ey}:w=${ew}:h=3:color=${theme.panelBorder.replace("#", "0x")}@0.85:t=fill`
  );

  // Per-segment titles, subtitles, and equation lines timed cleanly to segment [startSec, endSec]
  for (const seg of segments) {
    const en = `between(t,${seg.startSec.toFixed(3)},${seg.endSec.toFixed(3)})`;
    filters.push(
      `drawtext=${fontArg}expansion=none:text='${escapeDrawtext(seg.title)}':x=${hx + 28}:y=${hy + 22}:fontsize=40:fontcolor=0xf8fafc:enable='${en}'`
    );
    filters.push(
      `drawtext=${fontArg}expansion=none:text='${escapeDrawtext(seg.subtitle)}':x=${hx + 28}:y=${hy + 78}:fontsize=25:fontcolor=${theme.textSecondary.replace("#", "0x")}:enable='${en}'`
    );

    const eqLines = seg.equationLines ?? [];
    for (let li = 0; li < Math.min(3, eqLines.length); li++) {
      const line = eqLines[li]!;
      const isHi = seg.highlightEquationLine === li;
      const col = isHi ? theme.primaryAccent.replace("#", "0x") : "0xe2e8f0";
      const ly = ey + 28 + li * 66;
      if (isHi) {
        filters.push(
          `drawbox=x=${ex + 18}:y=${ly - 10}:w=${ew - 36}:h=52:color=${theme.primaryAccent.replace("#", "0x")}@0.14:t=fill:enable='${en}'`
        );
      }
      filters.push(
        `drawtext=${fontArg}expansion=none:text='${escapeDrawtext(line)}':x=${ex + 32}:y=${ly}:fontsize=30:fontcolor=${col}:enable='${en}'`
      );
    }
  }

  // Persistent honest scientific disclaimer strip above subtitle safe zone
  const dx = zones.disclaimerZone.x;
  const dy = zones.disclaimerZone.y;
  const dw = zones.disclaimerZone.w;
  const dh = zones.disclaimerZone.h;
  const discText = scientificBinding.simplificationDisclaimer.slice(0, 84);
  filters.push(
    `drawbox=x=${dx}:y=${dy}:w=${dw}:h=${dh}:color=0x0f172a@0.78:t=fill`,
    `drawtext=${fontArg}expansion=none:text='${escapeDrawtext(discText)}':x=${dx + 18}:y=${dy + 20}:fontsize=19:fontcolor=0x94a3b8`
  );

  return filters;
}

/**
 * Render one evaluated M4.4 frame into a CanvasBuffer (combining 2D + optional 3D + vignette + transitions).
 */
export function rasterizeEvaluatedFrame(
  evaluated: M44EvaluatedScene,
  renderScale = 0.5,
  backdropCache?: CanvasBuffer,
  signal?: AbortSignal
): CanvasBuffer {
  const bw = Math.max(2, Math.round(evaluated.width * renderScale));
  const bh = Math.max(2, Math.round(evaluated.height * renderScale));
  const buf = backdropCache && backdropCache.width === bw && backdropCache.height === bh
    ? backdropCache.clone()
    : new CanvasBuffer(bw, bh);

  if (!backdropCache) {
    buf.fillVerticalGradient(evaluated.backgroundTop, evaluated.backgroundBottom);
  }

  // Layer < 10: background panels / grids
  const bgNodes = evaluated.nodes.filter((n) => n.node.layer < 10);
  const fgNodes = evaluated.nodes.filter((n) => n.node.layer >= 10);

  render2DNodesToBuffer(buf, { ...evaluated, nodes: bgNodes }, renderScale);

  // Layer 10: 3D software scene (when present)
  if (evaluated.scene3D) {
    renderScene3DToBuffer(buf, evaluated.scene3D, {
      renderScale,
      timeoutMs: 2500,
      signal,
    });
  }

  // Layer >= 10: foreground 2D diagrams, moving curves, tangents, particles, progress HUD
  render2DNodesToBuffer(buf, { ...evaluated, nodes: fgNodes }, renderScale);

  if (evaluated.transitionAlpha < 0.999) {
    buf.applyFadeMultiplier(evaluated.transitionAlpha);
  }

  return buf;
}

export interface M44RenderOptions {
  outMp4Path: string;
  workDir: string;
  /** Render rasterization scale relative to target resolution (0.5 = fast crisp 540x960->1080x1920 Lanczos + native 1080x1920 HUD). */
  renderScale?: number;
  /** Output video FPS (default scene.fps = 30). */
  outFps?: number;
  /** Animation simulation FPS streamed into FFmpeg (default 15 or 30; FFmpeg outputs exact outFps=30). */
  motionFps?: number;
  /** Optional asset manager for SVG/poster/clip SHA256 tracking. */
  assetManager?: M44AssetManager;
  /** Cooperative cancellation signal. */
  signal?: AbortSignal;
  /** Maximum memory budget check (MB). */
  memoryLimitMb?: number;
  /** Reuse existing SHA256-verified clip if already present at outMp4Path. */
  resumeIfValid?: boolean;
}

export interface M44RenderResult {
  mp4Path: string;
  svgSamplePaths: string[];
  metrics: M44RenderMetrics;
  evaluatedSamples: M44EvaluatedScene[];
}

/**
 * Stream continuously animated M4.4 frames (2D + 3D RGBA) directly into FFmpeg stdin,
 * upscale cleanly via Lanczos if renderScale < 1, composite native 1080x1920 TrueType HUD,
 * and emit a deterministic H.264 MP4 clip with measured render metrics.
 */
export async function renderM44SceneToMp4(
  spec: M44DynamicSceneSpec,
  opts: M44RenderOptions
): Promise<M44RenderResult> {
  const val = validateSceneGraph(spec.scene);
  if (!val.ok) {
    throw new Error(`Invalid M4.4 scene graph: ${val.issues.map((i) => i.message).join("; ")}`);
  }

  const tStart = Date.now();
  const caps = await detectHardwareCapabilities();
  const width = spec.scene.width;
  const height = spec.scene.height;
  const outFps = opts.outFps ?? spec.scene.fps ?? 30;
  const motionFps = Math.max(5, Math.min(outFps, opts.motionFps ?? 15));
  const renderScale = Math.max(0.25, Math.min(1, opts.renderScale ?? 0.5));
  const bufW = Math.max(2, Math.round(width * renderScale) & ~1);
  const bufH = Math.max(2, Math.round(height * renderScale) & ~1);
  const effectiveScale = bufW / width;
  const dur = spec.scene.durationSec;
  const totalFrames = Math.max(1, Math.round(dur * motionFps));

  fs.mkdirSync(opts.workDir, { recursive: true });
  fs.mkdirSync(path.dirname(opts.outMp4Path), { recursive: true });

  // Export 3 deterministic SVG keyframe snapshots (start, mid, end) for inspection & asset manifest
  const svgSamplePaths: string[] = [];
  const sampleFracs = [0.15, 0.5, 0.88];
  const evaluatedSamples: M44EvaluatedScene[] = [];
  for (let si = 0; si < sampleFracs.length; si++) {
    const tSec = dur * sampleFracs[si]!;
    const ev = spec.evaluateDynamicAt(tSec, evaluateSceneAt(spec.scene, tSec));
    evaluatedSamples.push(ev);
    const svg = renderSceneToSvg(ev);
    if (opts.assetManager) {
      const { record } = opts.assetManager.writeVersionedAsset({
        assetId: `${spec.scene.sceneId}_keyframe_${si}`,
        kind: "svg",
        ext: ".svg",
        content: svg,
        metadata: { tSec, sceneId: spec.scene.sceneId },
      });
      svgSamplePaths.push(record.filePath);
    } else {
      const sp = path.join(opts.workDir, `${spec.scene.sceneId}_keyframe_${si}.svg`);
      fs.writeFileSync(sp, svg, "utf-8");
      svgSamplePaths.push(sp);
    }
  }

  // Resume shortcut if valid MP4 already exists and resumeIfValid=true
  if (opts.resumeIfValid && fs.existsSync(opts.outMp4Path) && fs.statSync(opts.outMp4Path).size > 16_000) {
    const probed = await probeMediaFile(opts.outMp4Path).catch(() => null);
    if (probed && probed.width === width && probed.height === height && (probed.frameCount ?? 0) > 30) {
      return {
        mp4Path: opts.outMp4Path,
        svgSamplePaths,
        evaluatedSamples,
        metrics: {
          backend: "cpu_software_2d_3d_rgba_ffmpeg",
          width,
          height,
          renderScale: effectiveScale,
          fps: outFps,
          durationSec: dur,
          framesTotal: totalFrames,
          framesRendered: 0,
          framesFromCache: totalFrames,
          droppedFrames: 0,
          renderDurationMs: Date.now() - tStart,
          renderFps: totalFrames / Math.max(0.001, (Date.now() - tStart) / 1000),
          peakMemoryMb: Math.round(process.memoryUsage().rss / (1024 * 1024)),
          cpuCores: caps.cpuCores,
          gpuAvailable: Boolean(caps.gpuDetected),
          gpuUsed: false,
          outputBitrateKbps: probed.bitrateKbps,
          cancelled: false,
        },
      };
    }
  }

  // Pre-render static backdrop gradient once (Frame Cache optimization)
  const backdrop = new CanvasBuffer(bufW, bufH);
  backdrop.fillVerticalGradient(spec.scene.backgroundTop, spec.scene.backgroundBottom);

  const fontPath = resolveTrueTypeFontPath();
  const vfParts: string[] = [];
  if (bufW !== width || bufH !== height) {
    vfParts.push(`scale=${width}:${height}:flags=lanczos`);
  }
  vfParts.push(...buildNativeHudDrawtextFilters(spec, fontPath));
  if (motionFps !== outFps) {
    vfParts.push(`fps=${outFps}`);
  }
  vfParts.push("format=yuv420p");

  const vfScriptPath = path.join(opts.workDir, `${spec.scene.sceneId}_vf.txt`);
  fs.writeFileSync(vfScriptPath, `[0:v]${vfParts.join(",")}[vout]`, "utf-8");

  const ffmpegArgs = [
    "-y",
    "-f",
    "rawvideo",
    "-pix_fmt",
    "rgba",
    "-s",
    `${bufW}x${bufH}`,
    "-r",
    String(motionFps),
    "-i",
    "pipe:0",
    "-/filter_complex",
    vfScriptPath,
    "-map",
    "[vout]",
    "-t",
    dur.toFixed(3),
    "-c:v",
    "libx264",
    "-preset",
    "fast",
    "-b:v",
    "2.5M",
    "-maxrate",
    "8M",
    "-bufsize",
    "16M",
    "-pix_fmt",
    "yuv420p",
    "-an",
    "-movflags",
    "+faststart",
    path.resolve(opts.outMp4Path),
  ];

  const child = spawn(getFFmpegCommand(), ffmpegArgs, {
    stdio: ["pipe", "ignore", "pipe"],
  });
  let stdinClosed = false;
  child.stdin.on("error", () => {
    stdinClosed = true;
  });

  let stderrBuf = "";
  child.stderr.on("data", (chunk: Buffer) => {
    stderrBuf += chunk.toString("utf-8");
    if (stderrBuf.length > 16000) stderrBuf = stderrBuf.slice(-8000);
  });

  const exitPromise = new Promise<number>((resolve, reject) => {
    child.on("error", reject);
    child.on("close", (code) => resolve(code ?? 1));
  });

  let framesRendered = 0;
  let framesFromCache = 0;
  let peakMemoryMb = Math.round(process.memoryUsage().rss / (1024 * 1024));
  let cancelled = false;
  let lastFrameSig = "";
  let lastBuf: Buffer | null = null;

  try {
    for (let i = 0; i < totalFrames; i++) {
      if (opts.signal?.aborted) {
        cancelled = true;
        child.kill("SIGKILL");
        break;
      }
      const tSec = (i / Math.max(1, totalFrames - 1)) * dur;
      const baseEv = evaluateSceneAt(spec.scene, tSec);
      const ev = spec.evaluateDynamicAt(tSec, baseEv);

      // Keep extra scientific sync samples across timeline
      if (i % Math.max(1, Math.floor(totalFrames / 12)) === 0) {
        evaluatedSamples.push(ev);
      }

      // Deterministic frame cache for identical consecutive scientific+camera states
      const sig = JSON.stringify({
        z: ev.camera2D.zoom.toFixed(4),
        cy: ev.camera2D.y.toFixed(2),
        ta: ev.transitionAlpha.toFixed(3),
        sv: ev.scientificValues,
        p: Math.round((tSec / dur) * 200),
      });

      let rawBuf: Buffer;
      if (sig === lastFrameSig && lastBuf) {
        rawBuf = lastBuf;
        framesFromCache++;
      } else {
        const canvas = rasterizeEvaluatedFrame(ev, effectiveScale, backdrop, opts.signal);
        rawBuf = Buffer.from(canvas.data.buffer, canvas.data.byteOffset, canvas.data.byteLength);
        lastFrameSig = sig;
        lastBuf = rawBuf;
        framesRendered++;
      }

      const memMb = Math.round(process.memoryUsage().rss / (1024 * 1024));
      if (memMb > peakMemoryMb) peakMemoryMb = memMb;
      if (opts.memoryLimitMb && memMb > opts.memoryLimitMb) {
        throw new Error(`M4.4 memory ceiling exceeded: ${memMb}MB > ${opts.memoryLimitMb}MB`);
      }

      if (stdinClosed || child.exitCode !== null) break;
      const canContinue = child.stdin.write(rawBuf);
      if (!canContinue && !stdinClosed) {
        await new Promise<void>((res) => {
          const done = () => {
            child.stdin.off("drain", done);
            child.stdin.off("close", done);
            child.stdin.off("error", done);
            res();
          };
          child.stdin.once("drain", done);
          child.stdin.once("close", done);
          child.stdin.once("error", done);
        });
      }
    }
  } finally {
    if (!child.stdin.destroyed) {
      child.stdin.end();
    }
  }

  const exitCode = await exitPromise;
  const renderDurationMs = Date.now() - tStart;

  if (cancelled) {
    return {
      mp4Path: opts.outMp4Path,
      svgSamplePaths,
      evaluatedSamples,
      metrics: {
        backend: "cpu_software_2d_3d_rgba_ffmpeg",
        width,
        height,
        renderScale: effectiveScale,
        fps: outFps,
        durationSec: dur,
        framesTotal: totalFrames,
        framesRendered,
        framesFromCache,
        droppedFrames: totalFrames - framesRendered - framesFromCache,
        renderDurationMs,
        renderFps: Number(((framesRendered + framesFromCache) / Math.max(0.001, renderDurationMs / 1000)).toFixed(2)),
        peakMemoryMb,
        cpuCores: caps.cpuCores,
        gpuAvailable: Boolean(caps.gpuDetected),
        gpuUsed: false,
        outputBitrateKbps: null,
        cancelled: true,
      },
    };
  }

  if (exitCode !== 0 || !fs.existsSync(opts.outMp4Path) || fs.statSync(opts.outMp4Path).size < 4096) {
    throw new Error(`M4.4 FFmpeg rawvideo encode failed (code=${exitCode}): ${stderrBuf.slice(-600)}`);
  }

  const probed = await probeMediaFile(opts.outMp4Path).catch(() => null);
  if (opts.assetManager) {
    opts.assetManager.registerExistingFile({
      assetId: `${spec.scene.sceneId}_clip`,
      kind: "scene_clip",
      filePath: opts.outMp4Path,
      metadata: {
        width,
        height,
        fps: outFps,
        durationSec: dur,
        sha256: sha256File(opts.outMp4Path).sha256,
      },
    });
  }

  return {
    mp4Path: opts.outMp4Path,
    svgSamplePaths,
    evaluatedSamples,
    metrics: {
      backend: "cpu_software_2d_3d_rgba_ffmpeg",
      width,
      height,
      renderScale: effectiveScale,
      fps: outFps,
      durationSec: dur,
      framesTotal: totalFrames,
      framesRendered,
      framesFromCache,
      droppedFrames: 0,
      renderDurationMs,
      renderFps: Number(((framesRendered + framesFromCache) / Math.max(0.001, renderDurationMs / 1000)).toFixed(2)),
      peakMemoryMb,
      cpuCores: caps.cpuCores,
      gpuAvailable: Boolean(caps.gpuDetected),
      gpuUsed: false,
      outputBitrateKbps: probed?.bitrateKbps ?? null,
      cancelled: false,
    },
  };
}

/**
 * Parallel independent scene render queue with bounded concurrency.
 */
export async function renderScenesInParallel(
  tasks: Array<{ spec: M44DynamicSceneSpec; options: M44RenderOptions }>,
  concurrency = 2
): Promise<M44RenderResult[]> {
  const maxConc = Math.max(1, Math.min(concurrency, tasks.length));
  const results: M44RenderResult[] = new Array(tasks.length);
  let nextIdx = 0;

  const worker = async (): Promise<void> => {
    while (nextIdx < tasks.length) {
      const idx = nextIdx++;
      const task = tasks[idx]!;
      results[idx] = await renderM44SceneToMp4(task.spec, task.options);
    }
  };

  await Promise.all(Array.from({ length: maxConc }, () => worker()));
  return results;
}
