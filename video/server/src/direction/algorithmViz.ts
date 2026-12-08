/**
 * Algorithm visualization for MathBits free-produce.
 * Bubble Sort frames come from the deterministic knowledge execution engine —
 * never invent swap states. Other CS topics get honest conceptual bar/board frames.
 */
import fs from "node:fs";
import path from "node:path";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { getFFmpegCommand } from "../utils/platform.js";
import {
  BUBBLE_SORT_ALGORITHM_ID,
  executeBubbleSort,
} from "../knowledge/algorithms/bubbleSort.js";
import type { AlgorithmStepEvent } from "../knowledge/types.js";
import { foldVietnamese, isAlgorithmVisualBrief } from "./visualConcepts.js";
import type { AlignmentResult, CreativeBrief, ShotAssetRef, ShotSpec } from "./types.js";

const execFileAsync = promisify(execFile);

export type AlgorithmVizKind =
  | "bubble_sort"
  | "sorting"
  | "binary_search"
  | "linear_search"
  | "big_o"
  | "stack_queue"
  | "hash_map"
  | "linked_list"
  | "graph"
  | "gradient"
  | "recursion"
  | "array"
  | "generic";

const DEMO_ARRAY = [5, 2, 8, 1, 4] as const;

export function detectAlgorithmVizKind(topic: string, nicheId?: string): AlgorithmVizKind {
  const t = foldVietnamese(topic || "");
  const n = String(nicheId || "").toLowerCase();
  // Comparisons (Merge vs Bubble) are conceptual sorting — not a single bubble-sort trace.
  if (/merge\s*sort/.test(t) && /bubble\s*sort/.test(t)) return "sorting";
  if (/bubble\s*sort|sap xep noi bot/.test(t)) return "bubble_sort";
  if (/binary\s*search|tim kiem nhi phan/.test(t)) return "binary_search";
  if (/linear\s*search|tim kiem tuyen tinh/.test(t)) return "linear_search";
  if (/big\s*o|do phuc tap|o\(n|complexity/.test(t) || n === "complexity") return "big_o";
  if (/stack|queue|ngan xep|hang doi/.test(t)) return "stack_queue";
  if (/hash\s*map|hash\s*table|bang bam/.test(t)) return "hash_map";
  if (/linked\s*list|danh sach lien ket/.test(t)) return "linked_list";
  if (/\bbfs\b|\bdfs\b|do thi|graph/.test(t) || n === "graphs-ml") return "graph";
  if (/gradient|ha gradient/.test(t)) return "gradient";
  if (/recursion|de quy/.test(t)) return "recursion";
  if (/quick\s*sort|merge\s*sort|sorting|sap xep|sort/.test(t) || n === "sorting") return "sorting";
  if (/mang|array/.test(t) || n === "data-structures") return "array";
  return "generic";
}

export interface VizFrame {
  index: number;
  label: string;
  array: number[];
  highlight: number[];
  title: string;
}

function asNumberArray(state: Record<string, unknown> | undefined): number[] {
  const raw = state?.array;
  if (!Array.isArray(raw)) return [...DEMO_ARRAY];
  return raw.filter((v): v is number => typeof v === "number" && Number.isFinite(v));
}

function highlightIndexes(step: AlgorithmStepEvent): number[] {
  const h = step.highlight || {};
  const out: number[] = [];
  for (const k of ["left", "right", "j", "mid", "i"] as const) {
    const v = h[k];
    if (typeof v === "number" && Number.isFinite(v) && v >= 0) out.push(Math.floor(v));
  }
  const j = step.state?.j;
  if (typeof j === "number" && Number.isFinite(j) && j >= 0) {
    out.push(Math.floor(j), Math.floor(j) + 1);
  }
  return [...new Set(out)].filter((i) => i >= 0);
}

/** Evenly sample execution steps so each shot gets a real algorithm state. */
export function sampleBubbleSortFrames(shotCount: number, array: number[] = [...DEMO_ARRAY]): VizFrame[] {
  const n = Math.max(1, Math.floor(shotCount) || 1);
  const result = executeBubbleSort({ array });
  const steps = result.steps.length ? result.steps : [];
  const frames: VizFrame[] = [];
  for (let i = 0; i < n; i++) {
    const t = n === 1 ? 0 : i / (n - 1);
    const idx = Math.min(steps.length - 1, Math.round(t * (steps.length - 1)));
    const step = steps[idx]!;
    const arr = asNumberArray(step.state);
    frames.push({
      index: i,
      label: step.label,
      array: arr,
      highlight: highlightIndexes(step),
      title:
        step.label === "done"
          ? "sorted"
          : step.label === "swap"
            ? "swap"
            : step.label === "compare"
              ? "compare"
              : step.label === "initial"
                ? "start"
                : step.label,
    });
  }
  return frames;
}

export function conceptualFrames(kind: AlgorithmVizKind, shotCount: number): VizFrame[] {
  const n = Math.max(1, Math.floor(shotCount) || 1);
  const base = [...DEMO_ARRAY];
  const sorted = [...base].sort((a, b) => a - b);
  const frames: VizFrame[] = [];
  for (let i = 0; i < n; i++) {
    const t = n === 1 ? 0 : i / (n - 1);
    if (kind === "binary_search") {
      const mid = Math.floor((sorted.length - 1) * t);
      frames.push({
        index: i,
        label: "binary_search",
        array: sorted,
        highlight: [mid],
        title: t < 0.3 ? "sorted array" : t < 0.7 ? "check mid" : "halve range",
      });
      continue;
    }
    if (kind === "linear_search") {
      const j = Math.min(base.length - 1, Math.floor(t * base.length));
      frames.push({
        index: i,
        label: "linear_search",
        array: base,
        highlight: [j],
        title: t < 0.85 ? "scan next" : "found / end",
      });
      continue;
    }
    if (kind === "big_o") {
      // Heights encode relative growth — not a plotted proof, just a visual metaphor.
      const growth = [1, 2, 3, 5, 8].map((v) => Math.max(1, Math.round(v * (0.6 + t))));
      frames.push({
        index: i,
        label: "big_o",
        array: growth,
        highlight: t > 0.5 ? [4] : [1],
        title: t < 0.5 ? "O(n)" : "O(n²) grows faster",
      });
      continue;
    }
    if (kind === "stack_queue") {
      const take = Math.max(1, Math.min(base.length, 1 + Math.floor(t * base.length)));
      frames.push({
        index: i,
        label: "stack_queue",
        array: base.slice(0, take),
        highlight: [take - 1],
        title: t < 0.5 ? "push / enqueue" : "pop / dequeue",
      });
      continue;
    }
    // sorting / array / generic: start shuffled → end sorted
    const arr = t < 0.55 ? base : sorted;
    frames.push({
      index: i,
      label: kind,
      array: arr,
      highlight: t < 0.55 ? [0, 1] : [arr.length - 1],
      title: t < 0.55 ? "unordered" : "ordered",
    });
  }
  return frames;
}

export function framesForTopic(
  topic: string,
  shotCount: number,
  nicheId?: string
): { kind: AlgorithmVizKind; frames: VizFrame[]; engineId?: string } {
  const kind = detectAlgorithmVizKind(topic, nicheId);
  if (kind === "bubble_sort") {
    return {
      kind,
      frames: sampleBubbleSortFrames(shotCount, [...DEMO_ARRAY]),
      engineId: "exec-bubble-sort-v1",
    };
  }
  return { kind, frames: conceptualFrames(kind, shotCount) };
}

function hex(c: string): string {
  return c.replace("#", "0x");
}

/** Build lavfi drawbox chain for vertical array bars (Windows-safe, no SVG demux). */
export function buildArrayBarsLavfi(
  w: number,
  h: number,
  frame: Pick<VizFrame, "array" | "highlight" | "title">
): string {
  const arr = frame.array.length ? frame.array : [...DEMO_ARRAY];
  const max = Math.max(...arr.map((v) => Math.abs(v)), 1);
  const marginX = Math.floor(w * 0.1);
  const marginTop = Math.floor(h * 0.22);
  const marginBottom = Math.floor(h * 0.28);
  const areaH = Math.max(40, h - marginTop - marginBottom);
  const gap = Math.max(8, Math.floor(w * 0.02));
  const usable = w - marginX * 2 - gap * (arr.length - 1);
  const barW = Math.max(12, Math.floor(usable / arr.length));
  const hi = new Set(frame.highlight);
  const parts: string[] = [
    `drawbox=x=0:y=0:w=${w}:h=${Math.floor(h * 0.14)}:color=${hex("#102a43")}@0.9:t=fill`,
    `drawbox=x=0:y=${Math.floor(h * 0.78)}:w=${w}:h=${Math.floor(h * 0.22)}:color=black@0.35:t=fill`,
  ];
  arr.forEach((v, i) => {
    const bh = Math.max(12, Math.floor((Math.abs(v) / max) * areaH));
    const x = marginX + i * (barW + gap);
    const y = marginTop + areaH - bh;
    const color = hi.has(i) ? hex("#e9c46a") : hex("#2a9d8f");
    parts.push(`drawbox=x=${x}:y=${y}:w=${barW}:h=${bh}:color=${color}@0.95:t=fill`);
  });
  return parts.join(",");
}

export function buildArrayBarsSvg(
  w: number,
  h: number,
  frame: VizFrame,
  meta?: { kind: string; engineId?: string }
): string {
  const arr = frame.array.length ? frame.array : [...DEMO_ARRAY];
  const max = Math.max(...arr.map((v) => Math.abs(v)), 1);
  const marginX = Math.floor(w * 0.1);
  const marginTop = Math.floor(h * 0.22);
  const marginBottom = Math.floor(h * 0.28);
  const areaH = Math.max(40, h - marginTop - marginBottom);
  const gap = Math.max(8, Math.floor(w * 0.02));
  const usable = w - marginX * 2 - gap * (arr.length - 1);
  const barW = Math.max(12, Math.floor(usable / arr.length));
  const hi = new Set(frame.highlight);
  const bars = arr
    .map((v, i) => {
      const bh = Math.max(12, Math.floor((Math.abs(v) / max) * areaH));
      const x = marginX + i * (barW + gap);
      const y = marginTop + areaH - bh;
      const fill = hi.has(i) ? "#e9c46a" : "#2a9d8f";
      return `<rect x="${x}" y="${y}" width="${barW}" height="${bh}" rx="8" fill="${fill}"/>
  <text x="${x + barW / 2}" y="${y - 16}" text-anchor="middle" fill="#f8fafc" font-size="36" font-family="Arial">${v}</text>`;
    })
    .join("\n  ");
  const title = String(frame.title || frame.label || "algorithm").slice(0, 48);
  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">
  <rect width="${w}" height="${h}" fill="#0b1f33"/>
  <text x="${w / 2}" y="120" text-anchor="middle" fill="#e9c46a" font-size="48" font-family="Arial" font-weight="700">${title}</text>
  <text x="${w / 2}" y="180" text-anchor="middle" fill="#9fb3c8" font-size="28" font-family="Arial">${meta?.kind || "algorithm"}${meta?.engineId ? ` · ${meta.engineId}` : ""}</text>
  ${bars}
</svg>`;
}

export async function renderArrayBarsPng(
  outPngPath: string,
  frame: VizFrame,
  opts?: { width?: number; height?: number; kind?: string; engineId?: string }
): Promise<{ pngPath: string; svgPath: string }> {
  const w = opts?.width && opts.width > 0 ? Math.floor(opts.width) : 1080;
  const h = opts?.height && opts.height > 0 ? Math.floor(opts.height) : 1920;
  fs.mkdirSync(path.dirname(outPngPath), { recursive: true });
  const svgPath = outPngPath.replace(/\.png$/i, ".svg");
  fs.writeFileSync(
    svgPath,
    buildArrayBarsSvg(w, h, frame, { kind: opts?.kind || "algorithm", engineId: opts?.engineId }),
    "utf8"
  );
  const vf = buildArrayBarsLavfi(w, h, frame);
  await execFileAsync(getFFmpegCommand(), [
    "-y",
    "-f",
    "lavfi",
    "-i",
    `color=c=0x0b1f33:s=${w}x${h}:d=1`,
    "-vf",
    vf,
    "-frames:v",
    "1",
    outPngPath,
  ]);
  return { pngPath: outPngPath, svgPath };
}

function vizAlignment(frame: VizFrame, engineId?: string): AlignmentResult {
  return {
    score: 0.95,
    confidence: "high",
    method: "procedural_by_construction",
    matchedTerms: [frame.label, frame.title, "array", "bars"].filter(Boolean),
    contradictions: [],
    notes: [
      engineId
        ? `algorithm viz from ${engineId} step "${frame.label}"`
        : `conceptual algorithm viz "${frame.title}"`,
    ],
  };
}

/**
 * Attach real algorithm-visualization stills to every shot (skips stock lifestyle).
 * Returns null when the brief is not an algorithm / MathBits topic.
 */
export async function attachAlgorithmVisuals(
  shots: ShotSpec[],
  workDir: string,
  brief: Pick<CreativeBrief, "topic" | "brandId" | "nicheId">
): Promise<{ shots: ShotSpec[]; kind: AlgorithmVizKind; engineId?: string } | null> {
  if (!isAlgorithmVisualBrief(brief) || !shots.length) return null;
  const { kind, frames, engineId } = framesForTopic(brief.topic || "", shots.length, brief.nicheId);
  const dir = path.join(workDir, "shots");
  fs.mkdirSync(dir, { recursive: true });
  const out: ShotSpec[] = [];
  for (let i = 0; i < shots.length; i++) {
    const shot = shots[i]!;
    const frame = frames[Math.min(i, frames.length - 1)]!;
    const png = path.join(dir, `${shot.shotId}_algo.png`);
    await renderArrayBarsPng(png, frame, { kind, engineId });
    const asset: ShotAssetRef = {
      assetId: `algorithm_viz:${kind}:${frame.label}:${i}`,
      localPath: png,
      provider: "algorithm_viz",
      kind: "svg",
      metadataText: `${kind} ${frame.title} array=[${frame.array.join(",")}] highlight=[${frame.highlight.join(",")}]`,
      query: `${kind} array bars visualization`,
    };
    out.push({
      ...shot,
      subject: `${kind} visualization`,
      subjectAction: frame.title,
      environment: "algorithm diagram board",
      visualConcept: {
        key: kind === "bubble_sort" ? "bubble_sort" : kind,
        subject: `${kind} array bars`,
        action: frame.title,
        environment: "algorithm diagram board",
        negativeTerms: ["person", "face", "portrait", "lifestyle"],
        queries: [`${kind} array bars visualization teal`],
        literal: true,
        confidence: 0.95,
        source: engineId ? "lexicon" : "symbolic_fallback",
      },
      visualAssets: [asset],
      alignment: vizAlignment(frame, engineId),
      productionMode: "2d_composition",
    });
  }
  fs.writeFileSync(
    path.join(workDir, "algorithm_viz.json"),
    JSON.stringify(
      {
        kind,
        engineId: engineId || null,
        algorithmId: kind === "bubble_sort" ? BUBBLE_SORT_ALGORITHM_ID : null,
        demoArray: [...DEMO_ARRAY],
        frames,
      },
      null,
      2
    ),
    "utf8"
  );
  return { shots: out, kind, engineId };
}
