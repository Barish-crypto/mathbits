/**
 * Algorithm visualization for MathBits free-produce.
 *
 * Motion model (Manim-like): board state is a function of time — vizFrameAt(steps, t).
 * Timelines are attached to shots; frames are sampled at encode time (not prebaked filmstrips).
 * Browser stacks (Canvas / Three.js / WebGL) or Manim remain valid for interactive preview later;
 * this pipeline packages f(t) samples into vertical MP4 for TikTok.
 *
 * Algorithm steps come from the Algorithm Engine (knowledge/algorithms) —
 * never invent swap / lo-mid-hi states. Simulation samples f(t); rendering packages MP4.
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
import {
  BINARY_SEARCH_ALGORITHM_ID,
  BINARY_SEARCH_DEMO_ARRAY,
  BINARY_SEARCH_DEMO_TARGET,
  BINARY_SEARCH_ENGINE_ID,
  executeBinarySearch,
} from "../knowledge/algorithms/binarySearch.js";
import type { AlgorithmStepEvent } from "../knowledge/types.js";
import { runSimulation, type SimKind } from "../layers/simulationEngine/sims.js";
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
/** TikTok-style Binary Search demo (equal cells, not bar heights). */
const BINARY_SEARCH_ARRAY = BINARY_SEARCH_DEMO_ARRAY;
const BINARY_SEARCH_TARGET = BINARY_SEARCH_DEMO_TARGET;
const BINARY_SEARCH_CODE = [
  "def binary_search(nums, target):",
  "    lo, hi = 0, len(nums) - 1",
  "    while lo <= hi:",
  "        mid = (lo + hi) // 2",
  "        if nums[mid] == target:",
  "            return mid",
  "        if nums[mid] < target:",
  "            lo = mid + 1",
  "        else:",
  "            hi = mid - 1",
] as const;

const BUBBLE_SORT_CODE = [
  "def bubble_sort(a):",
  "    n = len(a)",
  "    for i in range(n):",
  "        swapped = False",
  "        for j in range(n - 1 - i):",
  "            if a[j] > a[j + 1]:",
  "                a[j], a[j + 1] = a[j + 1], a[j]",
  "                swapped = True",
  "        if not swapped:",
  "            break",
] as const;

function codeLineForBubbleLabel(label: string): number {
  switch (label) {
    case "initial":
      return 1;
    case "compare":
      return 6;
    case "swap":
      return 7;
    case "early_exit":
      return 9;
    case "done":
      return 10;
    default:
      return 5;
  }
}

/** Topic is about time complexity (O(1), Big-O, …) — must win over misleading sorting niche. */
export function topicImpliesBigO(tFolded: string): boolean {
  return (
    /big\s*o/.test(tFolded) ||
    /do phuc tap|complexity|thoi gian hang|constant time/.test(tFolded) ||
    /o\(1\)|o\(log|o\(n²\)|o\(n\^2\)|o\(n2\)|o\(n\s*log|\bo\(n\)/.test(tFolded)
  );
}

export function detectAlgorithmVizKind(topic: string, nicheId?: string): AlgorithmVizKind {
  const t = foldVietnamese(topic || "");
  const n = String(nicheId || "").toLowerCase();
  // Comparisons (Merge vs Bubble) are conceptual sorting — not a single bubble-sort trace.
  if (/merge\s*sort/.test(t) && /bubble\s*sort/.test(t)) return "sorting";
  if (/bubble\s*sort|sap xep noi bot/.test(t)) return "bubble_sort";
  if (/binary\s*search|tim kiem nhi phan/.test(t)) return "binary_search";
  if (/linear\s*search|tim kiem tuyen tinh/.test(t)) return "linear_search";
  if (topicImpliesBigO(t) || n === "complexity") return "big_o";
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
  /** Active indexes (compare / mid / scan). */
  highlight: number[];
  /** Indexes outside the active search range (dimmed). */
  dim?: number[];
  /** Optional pointer labels under bars / cells. */
  markers?: { lo?: number; mid?: number; hi?: number; target?: number };
  title: string;
  caption?: string;
  /** Equal cells (search) vs height bars (sort / big-O) vs hash buckets. */
  layout?: "cells" | "bars" | "buckets";
  /** Hash-map bucket table (when layout === "buckets"). */
  buckets?: Array<{ slot: number; entries: Array<{ key: string; value: string }> }>;
  /** e.g. Binary Search */
  algoName?: string;
  /** e.g. O(log n) */
  complexity?: string;
  /** Status line under the board, e.g. target 24 · 3 left */
  status?: string;
  /** 1-based code line to highlight in the editor panel. */
  codeLine?: number;
  /** Continuous bar heights during morph; labels always use `array`. */
  heights?: number[];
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

/** During pass i (0-based), the last `i` slots are already locked from prior passes. */
function bubbleSortedDim(step: AlgorithmStepEvent, n: number): number[] {
  if (step.label === "done" || step.label === "early_exit") {
    return Array.from({ length: n }, (_, k) => k);
  }
  const i = step.state?.i;
  if (typeof i !== "number" || !Number.isFinite(i) || i <= 0) return [];
  const sortedFrom = Math.max(0, n - Math.floor(i));
  const dim: number[] = [];
  for (let k = sortedFrom; k < n; k++) dim.push(k);
  return dim;
}

function bubbleStepToFrame(step: AlgorithmStepEvent, index: number): VizFrame {
  const arr = asNumberArray(step.state);
  const hi = highlightIndexes(step);
  const dim = bubbleSortedDim(step, arr.length);
  const j =
    typeof step.state?.j === "number" && Number.isFinite(step.state.j)
      ? Math.floor(step.state.j)
      : hi.length >= 2
        ? hi[0]
        : undefined;
  const pass =
    typeof step.state?.i === "number" && Number.isFinite(step.state.i)
      ? Math.floor(step.state.i) + 1
      : undefined;
  const locked = dim.length;
  const title =
    step.label === "done"
      ? "Đã sắp xếp xong"
      : step.label === "swap"
        ? "Đổi chỗ hai phần tử kề"
        : step.label === "compare"
          ? "So sánh hai phần tử kề"
          : step.label === "early_exit"
            ? "Không còn swap — dừng sớm"
            : step.label === "initial"
              ? "Mảng ban đầu"
              : step.label;
  const caption =
    step.label === "swap"
      ? "sai thứ tự → đổi chỗ"
      : step.label === "compare"
        ? "đúng thứ tự → giữ nguyên"
        : step.label === "done"
          ? "mảng tăng dần · mọi phần tử đã chốt"
          : step.label === "early_exit"
            ? "tối ưu: thoát sớm"
            : "lớn dần nổi lên cuối mảng";
  const statusParts: string[] = [];
  if (pass != null) statusParts.push(`pass ${pass}`);
  statusParts.push(`bước ${index + 1}`);
  if (locked > 0 && step.label !== "done" && step.label !== "early_exit") {
    statusParts.push(`chốt ${locked}`);
  }
  return {
    index,
    label: step.label,
    array: arr,
    highlight: hi,
    dim,
    markers:
      j != null && j >= 0
        ? { lo: j, hi: Math.min(arr.length - 1, j + 1) }
        : undefined,
    title,
    caption,
    algoName: "Bubble Sort",
    complexity: "O(n^2)",
    status: statusParts.join(" · "),
    codeLine: codeLineForBubbleLabel(step.label),
  };
}

/** Full Bubble Sort execution trace (every compare/swap). */
export function bubbleSortSteps(array: number[] = [...DEMO_ARRAY]): VizFrame[] {
  const result = executeBubbleSort({ array });
  const steps = result.steps.length ? result.steps : [];
  return steps.map((step, i) => bubbleStepToFrame(step, i));
}

/** Evenly sample execution steps so each shot gets a real algorithm state. */
export function sampleBubbleSortFrames(shotCount: number, array: number[] = [...DEMO_ARRAY]): VizFrame[] {
  return subsampleFrames(bubbleSortSteps(array), shotCount);
}

function subsampleFrames(steps: VizFrame[], shotCount: number): VizFrame[] {
  const n = Math.max(1, Math.floor(shotCount) || 1);
  if (!steps.length) return [];
  const frames: VizFrame[] = [];
  for (let i = 0; i < n; i++) {
    const t = n === 1 ? 0 : i / (n - 1);
    const idx = Math.min(steps.length - 1, Math.round(t * (steps.length - 1)));
    frames.push({ ...steps[idx]!, index: i });
  }
  return frames;
}

/** Contiguous step window for one shot (always ≥1, prefers ≥2 for motion). */
export function sliceStepsForShot(steps: VizFrame[], shotIndex: number, shotCount: number): VizFrame[] {
  if (!steps.length) return [];
  const n = Math.max(1, Math.floor(shotCount) || 1);
  const i = Math.max(0, Math.min(n - 1, Math.floor(shotIndex)));
  if (n === 1 || steps.length === 1) return steps.map((s, k) => ({ ...s, index: k }));
  const start = Math.floor((i / n) * steps.length);
  const endExclusive = Math.max(start + 1, Math.floor(((i + 1) / n) * steps.length));
  let slice = steps.slice(start, Math.min(steps.length, endExclusive));
  if (slice.length < 2 && start + 1 < steps.length) {
    slice = steps.slice(start, start + 2);
  }
  if (slice.length < 2 && start > 0) {
    slice = steps.slice(Math.max(0, start - 1), start + 1);
  }
  return slice.map((s, k) => ({ ...s, index: k }));
}

function lerpOpt(a: number | undefined, b: number | undefined, t: number): number | undefined {
  if (a == null && b == null) return undefined;
  if (a == null) return b;
  if (b == null) return a;
  return a + (b - a) * t;
}

/** Interpolate pointer positions between two algorithm boards (discrete fields snap at 0.5). */
export function lerpVizFrame(a: VizFrame, b: VizFrame, t: number): VizFrame {
  const tt = Math.max(0, Math.min(1, t));
  const snap = tt >= 0.5 ? b : a;
  const lo = lerpOpt(a.markers?.lo, b.markers?.lo, tt);
  const mid = lerpOpt(a.markers?.mid, b.markers?.mid, tt);
  const hi = lerpOpt(a.markers?.hi, b.markers?.hi, tt);
  const markers =
    a.markers || b.markers
      ? {
          ...(snap.markers || {}),
          ...(lo != null ? { lo: Math.round(lo) } : {}),
          ...(mid != null ? { mid: Math.round(mid) } : {}),
          ...(hi != null ? { hi: Math.round(hi) } : {}),
          target: b.markers?.target ?? a.markers?.target,
        }
      : undefined;
  const highlight =
    tt < 0.35 ? a.highlight : tt > 0.65 ? b.highlight : [...new Set([...a.highlight, ...b.highlight])];
  // Smooth bar-height morph on swaps; keep discrete `array` for labels (no 3.5 / twin ints).
  const heights =
    a.array.length === b.array.length
      ? a.array.map((v, i) => {
          const bv = b.array[i] ?? v;
          return v + (bv - v) * tt;
        })
      : undefined;
  return {
    ...snap,
    array: tt < 0.5 ? a.array : b.array,
    heights,
    highlight,
    dim: tt < 0.5 ? a.dim : b.dim,
    markers,
  };
}

/**
 * Hold fraction inside each step→step segment (rest is pointer/bar lerp).
 * High hold = readable teaching pace; morph is a short beat between states.
 */
const SEG_HOLD = 0.78;

function easeInOutCubic(t: number): number {
  const x = Math.max(0, Math.min(1, t));
  return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
}

/** Relative screen time for a board state — swaps / endpoints linger longer. */
export function stepPacingWeight(frame: Pick<VizFrame, "label">): number {
  switch (frame.label) {
    case "initial":
      return 2.4;
    case "swap":
      return 2.6;
    case "compare":
      return 1.35;
    case "early_exit":
      return 2.2;
    case "done":
    case "found":
      return 3.0;
    case "mid":
      return 1.8;
    default:
      return 1.4;
  }
}

function segmentWeights(steps: VizFrame[]): number[] {
  const n = steps.length - 1;
  const out: number[] = [];
  for (let i = 0; i < n; i++) {
    const a = steps[i]!;
    const b = steps[i + 1]!;
    // Time on `a`, then a short morph into `b`. Dest swaps get extra linger via next seg.
    let w = stepPacingWeight(a);
    if (i === n - 1) w += stepPacingWeight(b); // final board readable
    if (b.label === "swap") w *= 1.15;
    out.push(w);
  }
  return out;
}

/**
 * Board state as a function of normalized time — Manim-style, not a prebaked clip.
 * t01 ∈ [0,1] over the shot; pointers lerp between key algorithm steps.
 * Segment lengths are weighted so swap/initial/done are not rushed.
 */
export function vizFrameAt(steps: VizFrame[], t01: number): VizFrame {
  if (!steps.length) {
    throw new Error("vizFrameAt: empty steps");
  }
  if (steps.length === 1) return { ...steps[0]! };
  const t = Math.max(0, Math.min(1, t01));
  const weights = segmentWeights(steps);
  const total = weights.reduce((acc, w) => acc + w, 0) || 1;
  let acc = 0;
  const target = t * total;
  for (let s = 0; s < weights.length; s++) {
    const w = weights[s]!;
    const end = acc + w;
    if (target <= end || s === weights.length - 1) {
      const local = Math.max(0, Math.min(1, (target - acc) / Math.max(1e-6, w)));
      const a = steps[s]!;
      const b = steps[s + 1]!;
      if (local <= SEG_HOLD) return { ...a, index: s };
      const mt = easeInOutCubic((local - SEG_HOLD) / Math.max(1e-6, 1 - SEG_HOLD));
      return { ...lerpVizFrame(a, b, mt), index: s };
    }
    acc = end;
  }
  return { ...steps[steps.length - 1]!, index: steps.length - 1 };
}

/**
 * Sample f(t) at a clock rate (for tests / optional disk probes).
 * Prefer encoding from vizFrameAt directly rather than treating this as the asset.
 */
export function expandMotionFrames(
  steps: VizFrame[],
  durationSec: number,
  motionFps = 12
): VizFrame[] {
  const fps = Math.max(6, Math.min(30, Math.floor(motionFps) || 12));
  const total = Math.max(1, Math.round(Math.max(0.2, durationSec) * fps));
  if (!steps.length) return [];
  return Array.from({ length: total }, (_, i) => {
    const t01 = total === 1 ? 0 : i / (total - 1);
    return { ...vizFrameAt(steps, t01), index: i };
  });
}

export interface AlgorithmTimeline {
  version: 1;
  kind: AlgorithmVizKind;
  engineId?: string | null;
  durationSec: number;
  steps: VizFrame[];
  /** Poster / fallback still. */
  posterPng?: string;
}

export function timelinePathForPoster(posterPng: string): string {
  return posterPng.replace(/\.png$/i, ".timeline.json");
}

export function readAlgorithmTimeline(file: string): AlgorithmTimeline {
  const raw = JSON.parse(fs.readFileSync(file, "utf8")) as AlgorithmTimeline;
  if (!raw || raw.version !== 1 || !Array.isArray(raw.steps) || !raw.steps.length) {
    throw new Error(`invalid algorithm timeline: ${file}`);
  }
  return raw;
}

export function writeAlgorithmTimeline(file: string, tl: AlgorithmTimeline): void {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, JSON.stringify(tl, null, 2), "utf8");
}

function dimOutside(lo: number, hi: number, n: number): number[] {
  const out: number[] = [];
  for (let i = 0; i < n; i++) if (i < lo || i > hi) out.push(i);
  return out;
}

function leftCount(lo: number, hi: number): number {
  return Math.max(0, hi - lo + 1);
}

function bsBase(
  sorted: number[],
  target: number,
  partial: Omit<VizFrame, "array" | "algoName" | "complexity" | "layout" | "markers"> & {
    markers: NonNullable<VizFrame["markers"]>;
  }
): VizFrame {
  const lo = partial.markers.lo ?? 0;
  const hi = partial.markers.hi ?? sorted.length - 1;
  return {
    ...partial,
    array: sorted,
    layout: "cells",
    algoName: "Binary Search",
    complexity: "O(log n)",
    markers: { ...partial.markers, target },
    status:
      partial.status ||
      `target ${target} - ${leftCount(lo, hi)} left`,
  };
}

function codeLineForBinaryLabel(label: string): number {
  switch (label) {
    case "setup":
      return 2;
    case "while":
      return 3;
    case "mid":
      return 4;
    case "found":
      return 6;
    case "go_right":
      return 8;
    case "go_left":
      return 10;
    default:
      return 3;
  }
}

function binaryStepToFrame(step: AlgorithmStepEvent, index: number): VizFrame {
  const arrRaw = step.state?.array;
  const sorted = Array.isArray(arrRaw)
    ? arrRaw.filter((v): v is number => typeof v === "number" && Number.isFinite(v))
    : [...BINARY_SEARCH_ARRAY];
  const lo = typeof step.state?.lo === "number" ? Math.floor(step.state.lo) : 0;
  const hi = typeof step.state?.hi === "number" ? Math.floor(step.state.hi) : sorted.length - 1;
  const mid = typeof step.state?.mid === "number" ? Math.floor(step.state.mid) : undefined;
  const target =
    typeof step.state?.target === "number" ? step.state.target : BINARY_SEARCH_TARGET;
  const midVal =
    typeof step.state?.midValue === "number"
      ? step.state.midValue
      : mid != null
        ? sorted[mid]
        : undefined;
  const label = step.label;
  const title =
    label === "setup"
      ? "Binary Search"
      : label === "while"
        ? "while lo <= hi"
        : label === "mid"
          ? `mid = ${midVal}`
          : label === "found"
            ? `found ${target}`
            : label === "go_right"
              ? `${midVal} < ${target}`
              : label === "go_left"
                ? `${midVal} > ${target}`
                : label;
  const caption =
    label === "setup"
      ? "sorted array - init lo hi"
      : label === "while"
        ? `${lo} <= ${hi}`
        : label === "mid"
          ? "mid = (lo + hi) // 2"
          : label === "found"
            ? `nums[mid] == target - return ${mid}`
            : label === "go_right"
              ? "search right - lo = mid + 1"
              : label === "go_left"
                ? "search left - hi = mid - 1"
                : label;
  const status =
    label === "found"
      ? `target ${target} - found at ${mid}`
      : label === "setup"
        ? `target ${target} - ${sorted.length} left`
        : label === "go_right"
          ? `target ${target} - drop left`
          : label === "go_left"
            ? `target ${target} - drop right`
            : `target ${target} - ${leftCount(lo, hi)} left`;
  return bsBase(sorted, target, {
    index,
    label,
    highlight: mid != null ? [mid] : [],
    dim: dimOutside(lo, hi, sorted.length),
    markers: { lo, ...(mid != null ? { mid } : {}), hi, target },
    title,
    caption,
    status,
    codeLine: codeLineForBinaryLabel(label),
  });
}

/**
 * Full Binary Search pointer trace from Algorithm Engine (TikTok cells + code sync).
 * Same steps as interactive learning — no forked lo/mid/hi logic.
 */
export function binarySearchSteps(
  array: number[] = [...BINARY_SEARCH_ARRAY],
  target = BINARY_SEARCH_TARGET
): VizFrame[] {
  const sorted = array.slice().sort((a, b) => a - b);
  const result = executeBinarySearch({ array: sorted, target });
  return result.steps.map((step, i) => binaryStepToFrame(step, i));
}

/** Real binary-search pointer steps sampled one board per shot. */
export function sampleBinarySearchFrames(
  shotCount: number,
  array: number[] = [...BINARY_SEARCH_ARRAY],
  target = BINARY_SEARCH_TARGET
): VizFrame[] {
  return subsampleFrames(binarySearchSteps(array, target), shotCount);
}

/** Dense step list for animated clips (no shot subsampling). */
export function denseFramesForKind(kind: AlgorithmVizKind, topic?: string): VizFrame[] {
  if (kind === "bubble_sort") return bubbleSortSteps([...DEMO_ARRAY]);
  if (kind === "binary_search") return binarySearchSteps([...BINARY_SEARCH_ARRAY], BINARY_SEARCH_TARGET);
  // Computational Simulation Engine owns all other kinds (incl. hash_map).
  return conceptualFrames(kind, 24, topic);
}

export function conceptualFrames(kind: AlgorithmVizKind, shotCount: number, topic = ""): VizFrame[] {
  const n = Math.max(1, Math.floor(shotCount) || 1);
  if (kind === "binary_search") {
    return sampleBinarySearchFrames(n, [...BINARY_SEARCH_ARRAY], BINARY_SEARCH_TARGET);
  }
  if (kind === "bubble_sort") {
    return sampleBubbleSortFrames(n, [...DEMO_ARRAY]);
  }
  const sim = runSimulation(kind as SimKind, { shotCount: n, topic });
  return sim.frames as VizFrame[];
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
  if (kind === "binary_search") {
    return {
      kind,
      frames: sampleBinarySearchFrames(shotCount, [...BINARY_SEARCH_ARRAY], BINARY_SEARCH_TARGET),
      engineId: BINARY_SEARCH_ENGINE_ID,
    };
  }
  return { kind, frames: conceptualFrames(kind, shotCount, topic) };
}

function hex(c: string): string {
  return c.replace("#", "0x");
}

function resolveDrawFont(): string | null {
  const candidates = [
    process.env.FFMPEG_DRAWTEXT_FONT,
    // Prefer monospace so Python indent reads correctly in the code panel.
    "C:/Windows/Fonts/consola.ttf",
    "C:/Windows/Fonts/cour.ttf",
    "C:/Windows/Fonts/arial.ttf",
    "C:/Windows/Fonts/segoeui.ttf",
    "/usr/share/fonts/truetype/dejavu/DejaVuSansMono.ttf",
    "/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf",
    "/System/Library/Fonts/Supplemental/Courier New.ttf",
    "/System/Library/Fonts/Supplemental/Arial.ttf",
  ].filter(Boolean) as string[];
  for (const p of candidates) {
    try {
      if (fs.existsSync(p)) return p.replace(/\\/g, "/");
    } catch {
      /* ignore */
    }
  }
  return null;
}

/** UI/sans font — better Vietnamese diacritics than Consolas for titles. */
function resolveUiFont(): string | null {
  const candidates = [
    process.env.FFMPEG_UI_FONT,
    "C:/Windows/Fonts/segoeui.ttf",
    "C:/Windows/Fonts/arial.ttf",
    "C:/Windows/Fonts/tahoma.ttf",
    "/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf",
    "/System/Library/Fonts/Supplemental/Arial.ttf",
    resolveDrawFont(),
  ].filter(Boolean) as string[];
  for (const p of candidates) {
    try {
      if (fs.existsSync(p)) return p.replace(/\\/g, "/");
    } catch {
      /* ignore */
    }
  }
  return null;
}

function escDraw(s: string): string {
  // Safe inline drawtext (no filter-breaking punctuation). Prefer textFile() for code.
  return String(s ?? "")
    .replace(/\\/g, "")
    .replace(/'/g, "")
    .replace(/%/g, "")
    .replace(/·/g, "-")
    .replace(/,/g, " ")
    .replace(/:/g, "-")
    .replace(/;/g, " ")
    .replace(/\[/g, "")
    .replace(/\]/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 80)
    .replace(/ /g, "\\ ");
}

export type DrawTextWriter = (id: string, text: string) => string;

/** Write UTF-8 sidecar for drawtext=textfile= (preserves // == [] :). */
export function makeDrawTextWriter(workDir: string): DrawTextWriter {
  let n = 0;
  return (id: string, text: string) => {
    const safe = String(id || "t").replace(/[^a-zA-Z0-9_-]/g, "_").slice(0, 40);
    const name = `_dt_${safe}_${n++}.txt`;
    fs.writeFileSync(path.join(workDir, name), String(text ?? ""), "utf8");
    return name;
  };
}

function drawTextSpec(
  ff: string,
  content: string,
  rest: string,
  writer?: DrawTextWriter,
  id = "t"
): string {
  // Prefer textfile whenever a writer is available — preserves Python punct and
  // plain lines like `return mid` that otherwise fall back to sanitized text=.
  if (writer) {
    const file = writer(id, content);
    return `drawtext=fontfile=${ff}:textfile=${file}:${rest}`;
  }
  return `drawtext=fontfile=${ff}:text=${escDraw(content)}:${rest}`;
}

function escXml(s: string): string {
  return String(s ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

/** Unlabeled lavfi PNGs (bars only) at 1080×1920 are ~35–40 KiB; labeled frames are larger. */
export const LABELED_ALGO_PNG_MIN_BYTES = 48_000;

function labeledMinBytesFor(w: number, h: number): number {
  const area = Math.max(1, Math.floor(w) * Math.floor(h));
  const ref = 1080 * 1920;
  return Math.max(6_000, Math.floor((LABELED_ALGO_PNG_MIN_BYTES * area) / ref));
}

function ensureLocalFont(workDir: string): string | null {
  const src = resolveDrawFont();
  if (!src) return null;
  const dest = path.join(workDir, "_drawfont.ttf");
  try {
    // Always refresh so font preference changes (e.g. Consolas) take effect.
    fs.copyFileSync(src, dest);
    return "_drawfont.ttf"; // relative — avoids C: colon breaking -vf on Windows
  } catch {
    return null;
  }
}

function ensureLocalUiFont(workDir: string): string | null {
  const src = resolveUiFont();
  if (!src) return ensureLocalFont(workDir);
  const dest = path.join(workDir, "_drawfont_ui.ttf");
  try {
    fs.copyFileSync(src, dest);
    return "_drawfont_ui.ttf";
  } catch {
    return ensureLocalFont(workDir);
  }
}

type BoardFrame = Pick<
  VizFrame,
  | "array"
  | "highlight"
  | "dim"
  | "markers"
  | "title"
  | "caption"
  | "label"
  | "layout"
  | "algoName"
  | "complexity"
  | "status"
  | "codeLine"
  | "buckets"
  | "heights"
>;

function fontArg(fontFile: string): string {
  return fontFile.includes(":") || fontFile.includes("/") || fontFile.includes("\\")
    ? fontFile.replace(/\\/g, "/").replace(/^([A-Za-z]):/, "$1\\:")
    : fontFile;
}

/** Equal-size cells + lo/mid/hi pointers + code panel (TikTok Binary Search style). */
export function buildSearchBoardLavfi(
  w: number,
  h: number,
  frame: BoardFrame,
  fontFile?: string | null,
  textWriter?: DrawTextWriter
): string {
  const arr = frame.array.length ? frame.array : [...BINARY_SEARCH_ARRAY];
  const marginX = Math.floor(w * 0.06);
  const boardY = Math.floor(h * 0.2);
  const cellH = Math.max(88, Math.min(120, Math.floor(h * 0.062)));
  const gap = Math.max(6, Math.floor(w * 0.012));
  const usable = w - marginX * 2 - gap * (arr.length - 1);
  const cellW = Math.max(48, Math.floor(usable / arr.length));
  const hi = new Set(frame.highlight || []);
  const dim = new Set(frame.dim || []);
  const font = fontFile || resolveDrawFont();
  const parts: string[] = [];
  const layouts: Array<{ i: number; x: number; cx: number }> = [];
  const codeLines =
    frame.algoName === "Linear Search"
      ? ([
          "def linear_search(nums, target):",
          "    for i, x in enumerate(nums):",
          "        if x == target:",
          "            return i",
          "    return -1",
        ] as const)
      : BINARY_SEARCH_CODE;

  arr.forEach((v, i) => {
    const x = marginX + i * (cellW + gap);
    const cx = x + Math.floor(cellW / 2);
    layouts.push({ i, x, cx });
    const fill = hi.has(i) ? hex("#3b82f6") : dim.has(i) ? hex("#1f2937") : hex("#374151");
    const alpha = dim.has(i) ? "0.4" : "0.95";
    parts.push(`drawbox=x=${x}:y=${boardY}:w=${cellW}:h=${cellH}:color=${fill}@${alpha}:t=fill`);
    if (hi.has(i)) {
      parts.push(
        `drawbox=x=${x}:y=${boardY}:w=${cellW}:h=${cellH}:color=${hex("#60a5fa")}@1:t=4`
      );
    }
  });

  if (font) {
    const ff = fontArg(font);
    parts.push(
      drawTextSpec(
        ff,
        frame.algoName || "Binary Search",
        `x=${marginX}:y=${Math.floor(h * 0.05)}:fontsize=56:fontcolor=0xffffff:borderw=0`,
        textWriter,
        "algo"
      )
    );
    const badgeW = 180;
    const badgeX = w - marginX - badgeW;
    const badgeY = Math.floor(h * 0.045);
    parts.push(`drawbox=x=${badgeX}:y=${badgeY}:w=${badgeW}:h=56:color=${hex("#1d4ed8")}@0.35:t=fill`);
    parts.push(
      drawTextSpec(
        ff,
        frame.complexity || "O(log n)",
        `x=${badgeX + 90}-text_w/2:y=${badgeY + 12}:fontsize=32:fontcolor=0x93c5fd`,
        textWriter,
        "bigO"
      )
    );

    for (const L of layouts) {
      const v = arr[L.i]!;
      const muted = dim.has(L.i);
      parts.push(
        drawTextSpec(
          ff,
          String(v),
          `x=${L.cx}-text_w/2:y=${boardY + Math.floor(cellH / 2) - 18}:fontsize=36:fontcolor=${muted ? "0x6b7280" : "0xf9fafb"}`,
          textWriter,
          `v${L.i}`
        )
      );
      parts.push(
        `drawtext=fontfile=${ff}:text=${L.i}:x=${L.cx}-text_w/2:y=${boardY + cellH + 16}:fontsize=26:fontcolor=0x6b7280`
      );
    }

    const m = frame.markers || {};
    const pointerY = boardY - 52;
    const tag = (idx: number | undefined, name: string, color: string) => {
      if (idx == null || !Number.isFinite(idx) || idx < 0 || idx >= layouts.length) return;
      const L = layouts[idx]!;
      parts.push(
        `drawtext=fontfile=${ff}:text=${name}:x=${L.cx}-text_w/2:y=${pointerY}:fontsize=30:fontcolor=${color}`
      );
      parts.push(`drawbox=x=${L.cx - 1}:y=${pointerY + 36}:w=3:h=${boardY - (pointerY + 36)}:color=${color}@0.9:t=fill`);
      parts.push(`drawbox=x=${L.cx - 5}:y=${boardY - 8}:w=10:h=10:color=${color}@1:t=fill`);
    };
    tag(m.lo, "lo", "0x60a5fa");
    tag(m.hi, "hi", "0x60a5fa");
    tag(m.mid, "mid", "0xfbbf24");

    if (frame.status || frame.caption) {
      parts.push(
        drawTextSpec(
          ff,
          frame.status || frame.caption || "",
          `x=(w-text_w)/2:y=${boardY + cellH + 70}:fontsize=34:fontcolor=0x60a5fa`,
          textWriter,
          "status"
        )
      );
    }
    const vars: string[] = [];
    if (m.lo != null) vars.push(`lo = ${m.lo}`);
    if (m.mid != null) vars.push(`mid = ${m.mid}`);
    if (m.hi != null) vars.push(`hi = ${m.hi}`);
    if (vars.length) {
      parts.push(
        drawTextSpec(
          ff,
          vars.join("  "),
          `x=(w-text_w)/2:y=${boardY + cellH + 118}:fontsize=30:fontcolor=0x9ca3af`,
          textWriter,
          "vars"
        )
      );
    }
    if (frame.caption) {
      parts.push(
        drawTextSpec(
          ff,
          frame.caption,
          `x=(w-text_w)/2:y=${boardY + cellH + 166}:fontsize=28:fontcolor=0x9ca3af`,
          textWriter,
          "caption"
        )
      );
    }

    const codeTop = Math.floor(h * 0.52);
    const codeH = Math.floor(h * 0.42);
    const codeX = Math.floor(w * 0.06);
    const codeW = Math.floor(w * 0.88);
    const codeFile =
      frame.algoName === "Linear Search" ? "linear_search.py" : "binary_search.py";
    parts.push(`drawbox=x=${codeX}:y=${codeTop}:w=${codeW}:h=${codeH}:color=${hex("#111827")}@0.92:t=fill`);
    parts.push(
      drawTextSpec(
        ff,
        codeFile,
        `x=${codeX + 90}:y=${codeTop + 22}:fontsize=26:fontcolor=0x9ca3af`,
        textWriter,
        "pyname"
      )
    );
    parts.push(`drawbox=x=${codeX + 24}:y=${codeTop + 30}:w=14:h=14:color=0xef4444@1:t=fill`);
    parts.push(`drawbox=x=${codeX + 46}:y=${codeTop + 30}:w=14:h=14:color=0xeab308@1:t=fill`);
    parts.push(`drawbox=x=${codeX + 68}:y=${codeTop + 30}:w=14:h=14:color=0x22c55e@1:t=fill`);
    const lineH = 42;
    const startY = codeTop + 70;
    const highlight = Math.max(1, Math.min(codeLines.length, frame.codeLine || 3));
    const indentPx = 14; // visual step per space (Arial collapses; Consolas ~fixed)
    for (let i = 0; i < codeLines.length; i++) {
      const y = startY + i * lineH;
      if (y + lineH > codeTop + codeH - 20) break;
      const ln = i + 1;
      const raw = codeLines[i]!;
      const lead = raw.match(/^( *)/)?.[1]?.length ?? 0;
      const body = raw.slice(lead);
      if (ln === highlight) {
        parts.push(
          `drawbox=x=${codeX + 8}:y=${y - 6}:w=${codeW - 16}:h=${lineH}:color=${hex("#1e3a8a")}@0.55:t=fill`
        );
      }
      parts.push(
        `drawtext=fontfile=${ff}:text=${ln}:x=${codeX + 24}:y=${y}:fontsize=24:fontcolor=0x6b7280`
      );
      parts.push(
        drawTextSpec(
          ff,
          body,
          `x=${codeX + 70 + lead * indentPx}:y=${y}:fontsize=24:fontcolor=0xe5e7eb`,
          textWriter,
          `code${ln}`
        )
      );
    }
  }
  return parts.join(",");
}

export function buildSearchBoardSvg(w: number, h: number, frame: VizFrame): string {
  const arr = frame.array.length ? frame.array : [...BINARY_SEARCH_ARRAY];
  const marginX = Math.floor(w * 0.06);
  const boardY = Math.floor(h * 0.2);
  const cellH = Math.max(88, Math.min(120, Math.floor(h * 0.062)));
  const gap = Math.max(6, Math.floor(w * 0.012));
  const usable = w - marginX * 2 - gap * (arr.length - 1);
  const cellW = Math.max(48, Math.floor(usable / arr.length));
  const hi = new Set(frame.highlight || []);
  const dim = new Set(frame.dim || []);
  const m = frame.markers || {};
  const cells = arr
    .map((v, i) => {
      const x = marginX + i * (cellW + gap);
      const cx = x + cellW / 2;
      const fill = hi.has(i) ? "#3b82f6" : dim.has(i) ? "#1f2937" : "#374151";
      const opacity = dim.has(i) ? "0.4" : "1";
      const stroke = hi.has(i) ? `stroke="#60a5fa" stroke-width="4"` : "";
      return `<rect x="${x}" y="${boardY}" width="${cellW}" height="${cellH}" rx="14" fill="${fill}" opacity="${opacity}" ${stroke}/>
  <text x="${cx}" y="${boardY + cellH / 2 + 12}" text-anchor="middle" fill="${dim.has(i) ? "#6b7280" : "#f9fafb"}" font-size="34" font-family="Arial" font-weight="600">${v}</text>
  <text x="${cx}" y="${boardY + cellH + 34}" text-anchor="middle" fill="#6b7280" font-size="24" font-family="Arial">${i}</text>`;
    })
    .join("\n  ");
  const pointer = (idx: number | undefined, name: string, color: string) => {
    if (idx == null || idx < 0 || idx >= arr.length) return "";
    const cx = marginX + idx * (cellW + gap) + cellW / 2;
    const py = boardY - 40;
    return `<text x="${cx}" y="${py}" text-anchor="middle" fill="${color}" font-size="28" font-family="Arial" font-weight="700">${name}</text>
  <line x1="${cx}" y1="${py + 8}" x2="${cx}" y2="${boardY - 4}" stroke="${color}" stroke-width="3"/>
  <circle cx="${cx}" cy="${boardY - 4}" r="5" fill="${color}"/>`;
  };
  const status = escXml(frame.status || "");
  const caption = escXml(frame.caption || "");
  const vars = [
    m.lo != null ? `lo = ${m.lo}` : "",
    m.mid != null ? `mid = ${m.mid}` : "",
    m.hi != null ? `hi = ${m.hi}` : "",
  ]
    .filter(Boolean)
    .join(", ");
  const codeTop = Math.floor(h * 0.52);
  const codeH = Math.floor(h * 0.42);
  const codeX = Math.floor(w * 0.06);
  const codeW = Math.floor(w * 0.88);
  const highlight = Math.max(1, Math.min(BINARY_SEARCH_CODE.length, frame.codeLine || 3));
  const codeLines = BINARY_SEARCH_CODE.map((line, i) => {
    const ln = i + 1;
    const y = codeTop + 88 + i * 42;
    const bg =
      ln === highlight
        ? `<rect x="${codeX + 8}" y="${y - 28}" width="${codeW - 16}" height="40" rx="6" fill="#1e3a8a" opacity="0.55"/>`
        : "";
    return `${bg}
  <text x="${codeX + 28}" y="${y}" fill="#6b7280" font-size="22" font-family="Consolas, monospace">${ln}</text>
  <text x="${codeX + 70}" y="${y}" fill="#e5e7eb" font-size="22" font-family="Consolas, monospace">${escXml(line)}</text>`;
  }).join("\n  ");
  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">
  <rect width="${w}" height="${h}" fill="#000000"/>
  <text x="${marginX}" y="${Math.floor(h * 0.08)}" fill="#ffffff" font-size="56" font-family="Arial" font-weight="700">${escXml(frame.algoName || "Binary Search")}</text>
  <rect x="${w - marginX - 180}" y="${Math.floor(h * 0.045)}" width="180" height="56" rx="28" fill="#1d4ed8" opacity="0.35"/>
  <text x="${w - marginX - 90}" y="${Math.floor(h * 0.075)}" text-anchor="middle" fill="#93c5fd" font-size="28" font-family="Arial">${escXml(frame.complexity || "O(log n)")}</text>
  ${cells}
  ${pointer(m.lo, "lo", "#60a5fa")}
  ${pointer(m.hi, "hi", "#60a5fa")}
  ${pointer(m.mid, "mid", "#fbbf24")}
  <text x="${w / 2}" y="${boardY + cellH + 78}" text-anchor="middle" fill="#60a5fa" font-size="32" font-family="Arial">${status}</text>
  <text x="${w / 2}" y="${boardY + cellH + 122}" text-anchor="middle" fill="#9ca3af" font-size="28" font-family="Arial">${escXml(vars)}</text>
  <text x="${w / 2}" y="${boardY + cellH + 166}" text-anchor="middle" fill="#9ca3af" font-size="26" font-family="Arial">${caption}</text>
  <rect x="${codeX}" y="${codeTop}" width="${codeW}" height="${codeH}" rx="24" fill="#111827" opacity="0.95"/>
  <circle cx="${codeX + 32}" cy="${codeTop + 36}" r="8" fill="#ef4444"/>
  <circle cx="${codeX + 56}" cy="${codeTop + 36}" r="8" fill="#eab308"/>
  <circle cx="${codeX + 80}" cy="${codeTop + 36}" r="8" fill="#22c55e"/>
  <text x="${codeX + 110}" y="${codeTop + 42}" fill="#9ca3af" font-size="24" font-family="Arial">binary_search.py</text>
  ${codeLines}
</svg>`;
}

/** Hash-map buckets board (key→slot teaching). */
export function buildHashMapBoardSvg(w: number, h: number, frame: VizFrame): string {
  const buckets =
    frame.buckets && frame.buckets.length
      ? frame.buckets
      : (frame.array.length ? frame.array : [...DEMO_ARRAY]).map((occ, slot) => ({
          slot,
          entries: Array.from({ length: Math.max(0, occ) }, (_, i) => ({
            key: `k${i}`,
            value: String(occ),
          })),
        }));
  const hi = new Set(frame.highlight || []);
  const marginX = Math.floor(w * 0.06);
  const top = Math.floor(h * 0.16);
  const gap = 14;
  const usable = w - marginX * 2 - gap * (buckets.length - 1);
  const bw = Math.max(72, Math.floor(usable / Math.max(1, buckets.length)));
  const bh = Math.floor(h * 0.42);
  const cols = buckets
    .map((b, i) => {
      const x = marginX + i * (bw + gap);
      const active = hi.has(i);
      const fill = active ? "#1d4ed8" : "#111827";
      const stroke = active ? `stroke="#93c5fd" stroke-width="4"` : `stroke="#374151" stroke-width="2"`;
      const entries = (b.entries || [])
        .slice(0, 4)
        .map((e, j) => {
          const ey = top + 56 + j * 52;
          return `<rect x="${x + 8}" y="${ey}" width="${bw - 16}" height="44" rx="8" fill="#0f172a"/>
  <text x="${x + bw / 2}" y="${ey + 30}" text-anchor="middle" fill="#e2e8f0" font-size="20" font-family="Arial">${escXml(`${e.key}:${e.value}`)}</text>`;
        })
        .join("\n  ");
      return `<rect x="${x}" y="${top}" width="${bw}" height="${bh}" rx="16" fill="${fill}" ${stroke}/>
  <text x="${x + bw / 2}" y="${top + 36}" text-anchor="middle" fill="#93c5fd" font-size="24" font-family="Arial">[${b.slot}]</text>
  ${entries}
  <text x="${x + bw / 2}" y="${top + bh + 36}" text-anchor="middle" fill="#64748b" font-size="22" font-family="Arial">${b.entries?.length || 0}</text>`;
    })
    .join("\n  ");
  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">
  <rect width="${w}" height="${h}" fill="#020617"/>
  <text x="${w / 2}" y="${Math.floor(h * 0.07)}" text-anchor="middle" fill="#f8fafc" font-size="48" font-family="Arial" font-weight="700">${escXml(frame.title || "Hash Map")}</text>
  <text x="${w / 2}" y="${Math.floor(h * 0.11)}" text-anchor="middle" fill="#94a3b8" font-size="28" font-family="Arial">${escXml(frame.caption || "")}</text>
  <text x="${w - marginX}" y="${Math.floor(h * 0.07)}" text-anchor="end" fill="#60a5fa" font-size="26" font-family="Arial">${escXml(frame.complexity || "O(1) avg")}</text>
  ${cols}
  <text x="${w / 2}" y="${Math.floor(h * 0.72)}" text-anchor="middle" fill="#38bdf8" font-size="30" font-family="Arial">${escXml(frame.status || "")}</text>
  <text x="${w / 2}" y="${Math.floor(h * 0.78)}" text-anchor="middle" fill="#64748b" font-size="26" font-family="Arial">${escXml(frame.algoName || "Hash Map")}</text>
</svg>`;
}

export function buildHashMapBoardLavfi(
  w: number,
  h: number,
  frame: BoardFrame,
  fontFile?: string | null,
  textWriter?: DrawTextWriter
): string {
  const buckets =
    frame.buckets && frame.buckets.length
      ? frame.buckets
      : (frame.array.length ? frame.array : [...DEMO_ARRAY]).map((occ, slot) => ({
          slot,
          entries: Array.from({ length: Math.max(0, Math.min(3, occ)) }, (_, i) => ({
            key: `k${i}`,
            value: "·",
          })),
        }));
  const hi = new Set(frame.highlight || []);
  const marginX = Math.floor(w * 0.06);
  const top = Math.floor(h * 0.16);
  const gap = 14;
  const usable = w - marginX * 2 - gap * (buckets.length - 1);
  const bw = Math.max(72, Math.floor(usable / Math.max(1, buckets.length)));
  const bh = Math.floor(h * 0.42);
  const font = fontFile || resolveDrawFont();
  const parts: string[] = [
    `drawbox=x=0:y=0:w=${w}:h=${h}:color=${hex("#020617")}@1:t=fill`,
  ];
  buckets.forEach((b, i) => {
    const x = marginX + i * (bw + gap);
    const fill = hi.has(i) ? hex("#1d4ed8") : hex("#111827");
    parts.push(`drawbox=x=${x}:y=${top}:w=${bw}:h=${bh}:color=${fill}@0.95:t=fill`);
    if (hi.has(i)) {
      parts.push(`drawbox=x=${x}:y=${top}:w=${bw}:h=${bh}:color=${hex("#93c5fd")}@1:t=4`);
    }
    (b.entries || []).slice(0, 4).forEach((e, j) => {
      const ey = top + 56 + j * 52;
      parts.push(
        `drawbox=x=${x + 8}:y=${ey}:w=${bw - 16}:h=44:color=${hex("#0f172a")}@0.95:t=fill`
      );
    });
  });
  if (font) {
    const ff = fontArg(font);
    parts.push(
      drawTextSpec(
        ff,
        frame.title || "Hash Map",
        `x=(w-text_w)/2:y=${Math.floor(h * 0.05)}:fontsize=48:fontcolor=0xf8fafc`,
        textWriter,
        "hm_title"
      )
    );
    if (frame.caption) {
      parts.push(
        drawTextSpec(
          ff,
          frame.caption,
          `x=(w-text_w)/2:y=${Math.floor(h * 0.1)}:fontsize=28:fontcolor=0x94a3b8`,
          textWriter,
          "hm_cap"
        )
      );
    }
    buckets.forEach((b, i) => {
      const x = marginX + i * (bw + gap);
      const cx = x + Math.floor(bw / 2);
      parts.push(
        drawTextSpec(
          ff,
          `[${b.slot}]`,
          `x=${cx}-text_w/2:y=${top + 18}:fontsize=24:fontcolor=0x93c5fd`,
          textWriter,
          `hm_slot${i}`
        )
      );
      (b.entries || []).slice(0, 4).forEach((e, j) => {
        const ey = top + 56 + j * 52;
        parts.push(
          drawTextSpec(
            ff,
            `${e.key}:${e.value}`,
            `x=${cx}-text_w/2:y=${ey + 12}:fontsize=20:fontcolor=0xe2e8f0`,
            textWriter,
            `hm_e${i}_${j}`
          )
        );
      });
      parts.push(
        drawTextSpec(
          ff,
          String(b.entries?.length || 0),
          `x=${cx}-text_w/2:y=${top + bh + 16}:fontsize=22:fontcolor=0x64748b`,
          textWriter,
          `hm_n${i}`
        )
      );
    });
    if (frame.status) {
      parts.push(
        drawTextSpec(
          ff,
          frame.status,
          `x=(w-text_w)/2:y=${Math.floor(h * 0.7)}:fontsize=30:fontcolor=0x38bdf8`,
          textWriter,
          "hm_status"
        )
      );
    }
  }
  return parts.join(",");
}

/** Build lavfi drawbox(+drawtext) chain for labeled vertical array bars. */
export function buildArrayBarsLavfi(
  w: number,
  h: number,
  frame: BoardFrame,
  fontFile?: string | null,
  textWriter?: DrawTextWriter,
  uiFontFile?: string | null
): string {
  if (frame.layout === "buckets") return buildHashMapBoardLavfi(w, h, frame, fontFile, textWriter);
  if (frame.layout === "cells") return buildSearchBoardLavfi(w, h, frame, fontFile, textWriter);
  const arr = frame.array.length ? frame.array : [...DEMO_ARRAY];
  const heights =
    frame.heights && frame.heights.length === arr.length ? frame.heights : arr;
  const max = Math.max(...heights.map((v) => Math.abs(v)), ...arr.map((v) => Math.abs(v)), 1);
  const isBubble = /bubble/i.test(frame.algoName || "") || frame.label === "swap" || frame.label === "compare";
  const isSwap = frame.label === "swap";
  const marginX = Math.floor(w * 0.08);
  // Bars in upper half; progress/legend then code panel below (no overlap).
  const marginTop = Math.floor(h * (isBubble ? 0.19 : 0.22));
  const marginBottom = Math.floor(h * (isBubble ? 0.5 : 0.2));
  const areaH = Math.max(40, h - marginTop - marginBottom);
  const gap = Math.max(10, Math.floor(w * 0.022));
  const usable = w - marginX * 2 - gap * (arr.length - 1);
  const barW = Math.max(14, Math.floor(usable / arr.length));
  const hi = new Set(frame.highlight || []);
  const dim = new Set(frame.dim || []);
  const font = fontFile || resolveDrawFont();
  const uiFont = uiFontFile || font;
  const activeColor = isSwap ? hex("#e76f51") : hex("#e9c46a");
  const sortedColor = hex("#52b788");
  const idleColor = hex("#2a9d8f");
  const parts: string[] = [
    `drawbox=x=0:y=0:w=${w}:h=${Math.floor(h * 0.15)}:color=${hex("#102a43")}@0.95:t=fill`,
  ];
  const layouts: Array<{ i: number; x: number; y: number; bh: number; cx: number }> = [];
  heights.forEach((v, i) => {
    const bh = Math.max(14, Math.floor((Math.abs(v) / max) * areaH));
    const x = marginX + i * (barW + gap);
    const y = marginTop + areaH - bh;
    const color = hi.has(i) ? activeColor : dim.has(i) ? sortedColor : idleColor;
    const alpha = dim.has(i) && !hi.has(i) ? "0.55" : "0.95";
    parts.push(`drawbox=x=${x}:y=${y}:w=${barW}:h=${bh}:color=${color}@${alpha}:t=fill`);
    if (hi.has(i)) {
      parts.push(
        `drawbox=x=${x}:y=${y}:w=${barW}:h=${bh}:color=${isSwap ? hex("#ffb4a2") : hex("#f4d35e")}@1:t=4`
      );
    }
    layouts.push({ i, x, y, bh, cx: x + Math.floor(barW / 2) });
  });
  if (font) {
    const ff = fontArg(uiFont || font);
    const mono = fontArg(font);
    const marginXHeader = Math.floor(w * 0.07);
    parts.push(
      drawTextSpec(
        ff,
        frame.algoName || "Bubble Sort",
        `x=${marginXHeader}:y=${Math.floor(h * 0.028)}:fontsize=48:fontcolor=0xffffff:borderw=0`,
        textWriter,
        "algo"
      )
    );
    const badgeW = 160;
    const badgeX = w - marginXHeader - badgeW;
    const badgeY = Math.floor(h * 0.022);
    parts.push(`drawbox=x=${badgeX}:y=${badgeY}:w=${badgeW}:h=48:color=${hex("#1d4ed8")}@0.35:t=fill`);
    parts.push(
      drawTextSpec(
        ff,
        frame.complexity || "O(n^2)",
        `x=${badgeX + badgeW / 2}-text_w/2:y=${badgeY + 10}:fontsize=28:fontcolor=0x93c5fd`,
        textWriter,
        "bigO"
      )
    );
    parts.push(
      drawTextSpec(
        ff,
        frame.title || "algorithm",
        `x=(w-text_w)/2:y=${Math.floor(h * 0.08)}:fontsize=40:fontcolor=${isSwap ? "0xe76f51" : "0xe9c46a"}:borderw=2:bordercolor=0x0b1f33`,
        textWriter,
        "title"
      )
    );
    if (frame.caption) {
      parts.push(
        drawTextSpec(
          ff,
          frame.caption,
          `x=(w-text_w)/2:y=${Math.floor(h * 0.12)}:fontsize=28:fontcolor=0x9fb3c8`,
          textWriter,
          "caption"
        )
      );
    }
    for (const L of layouts) {
      const v = Math.round(arr[L.i]!); // discrete label — never mid-morph floats
      parts.push(
        drawTextSpec(
          ff,
          String(v),
          `x=${L.cx}-text_w/2:y=${L.y - 44}:fontsize=38:fontcolor=0xf8fafc:borderw=2:bordercolor=0x0b1f33`,
          textWriter,
          `v${L.i}`
        )
      );
      parts.push(
        `drawtext=fontfile=${ff}:text=${L.i}:x=${L.cx}-text_w/2:y=${marginTop + areaH + 14}:fontsize=26:fontcolor=0x627d98`
      );
    }
    const m = frame.markers || {};
    const tag = (idx: number | undefined, name: string, color: string) => {
      if (idx == null || !Number.isFinite(idx) || idx < 0 || idx >= layouts.length) return;
      const L = layouts[idx]!;
      parts.push(
        `drawtext=fontfile=${ff}:text=${name}:x=${L.cx}-text_w/2:y=${marginTop + areaH + 48}:fontsize=28:fontcolor=${color}:borderw=1:bordercolor=0x0b1f33`
      );
    };
    if (isBubble) {
      tag(m.lo, "j", isSwap ? "0xe76f51" : "0xe9c46a");
      tag(m.hi, "j+1", isSwap ? "0xe76f51" : "0xe9c46a");
    } else {
      tag(m.lo, "lo", "0x9fb3c8");
      tag(m.mid, "mid", "0xe9c46a");
      tag(m.hi, "hi", "0x9fb3c8");
    }
    if (
      m.lo != null &&
      m.hi != null &&
      Number.isFinite(m.lo) &&
      Number.isFinite(m.hi) &&
      m.lo >= 0 &&
      m.hi >= m.lo &&
      m.lo < layouts.length &&
      m.hi < layouts.length
    ) {
      const x1 = layouts[m.lo]!.cx;
      const x2 = layouts[m.hi]!.cx;
      const by = marginTop + areaH + 84;
      const left = Math.min(x1, x2) - 24;
      const width = Math.abs(x2 - x1) + 48;
      const bracket = isSwap ? "0xe76f51" : "0x627d98";
      parts.push(`drawbox=x=${left}:y=${by}:w=${width}:h=4:color=${bracket}@0.85:t=fill`);
      parts.push(`drawbox=x=${left}:y=${by - 10}:w=4:h=24:color=${bracket}@0.85:t=fill`);
      parts.push(`drawbox=x=${left + width - 4}:y=${by - 10}:w=4:h=24:color=${bracket}@0.85:t=fill`);
    }

    // Progress: locked suffix grows from the right (bubble settles at the end).
    const locked = dim.size;
    const progressY = isBubble ? Math.floor(h * 0.515) : marginTop + areaH + 100;
    const progX = marginX;
    const progW = w - marginX * 2;
    const progH = 14;
    parts.push(`drawbox=x=${progX}:y=${progressY}:w=${progW}:h=${progH}:color=${hex("#1f2937")}@0.9:t=fill`);
    if (arr.length > 0 && locked > 0) {
      const fillW = Math.max(4, Math.floor((progW * locked) / arr.length));
      parts.push(
        `drawbox=x=${progX + progW - fillW}:y=${progressY}:w=${fillW}:h=${progH}:color=${sortedColor}@0.95:t=fill`
      );
    } else if (frame.label === "done" || frame.label === "early_exit") {
      parts.push(`drawbox=x=${progX}:y=${progressY}:w=${progW}:h=${progH}:color=${sortedColor}@0.95:t=fill`);
    }

    if (isBubble) {
      // Color swatches (legend) — readable without relying on VI glyphs in mono fonts.
      const legY = Math.floor(h * 0.535);
      const sw = 22;
      const items: Array<{ color: string; label: string; id: string }> = [
        { color: hex("#e9c46a"), label: "so sanh", id: "leg1" },
        { color: hex("#e76f51"), label: "doi cho", id: "leg2" },
        { color: hex("#52b788"), label: "da chot", id: "leg3" },
      ];
      let lx = marginX;
      for (const it of items) {
        parts.push(`drawbox=x=${lx}:y=${legY}:w=${sw}:h=${sw}:color=${it.color}@1:t=fill`);
        parts.push(
          drawTextSpec(
            ff,
            it.label,
            `x=${lx + sw + 10}:y=${legY}:fontsize=24:fontcolor=0x9fb3c8`,
            textWriter,
            it.id
          )
        );
        lx += 210;
      }

      // Code panel (TikTok Binary Search style).
      const codeTop = Math.floor(h * 0.57);
      const codeH = Math.floor(h * 0.35);
      const codeX = Math.floor(w * 0.06);
      const codeW = Math.floor(w * 0.88);
      parts.push(`drawbox=x=${codeX}:y=${codeTop}:w=${codeW}:h=${codeH}:color=${hex("#111827")}@0.94:t=fill`);
      parts.push(`drawbox=x=${codeX + 24}:y=${codeTop + 28}:w=14:h=14:color=0xef4444@1:t=fill`);
      parts.push(`drawbox=x=${codeX + 46}:y=${codeTop + 28}:w=14:h=14:color=0xeab308@1:t=fill`);
      parts.push(`drawbox=x=${codeX + 68}:y=${codeTop + 28}:w=14:h=14:color=0x22c55e@1:t=fill`);
      parts.push(
        drawTextSpec(
          mono,
          "bubble_sort.py",
          `x=${codeX + 96}:y=${codeTop + 20}:fontsize=26:fontcolor=0x9ca3af`,
          textWriter,
          "pyname"
        )
      );
      const lineH = 36;
      const startY = codeTop + 58;
      const highlight = Math.max(1, Math.min(BUBBLE_SORT_CODE.length, frame.codeLine || 5));
      const indentPx = 12;
      for (let i = 0; i < BUBBLE_SORT_CODE.length; i++) {
        const y = startY + i * lineH;
        if (y + lineH > codeTop + codeH - 12) break;
        const ln = i + 1;
        const raw = BUBBLE_SORT_CODE[i]!;
        const lead = raw.match(/^( *)/)?.[1]?.length ?? 0;
        const body = raw.slice(lead);
        if (ln === highlight) {
          parts.push(
            `drawbox=x=${codeX + 8}:y=${y - 4}:w=${codeW - 16}:h=${lineH}:color=${hex("#1e3a8a")}@0.55:t=fill`
          );
        }
        parts.push(
          `drawtext=fontfile=${mono}:text=${ln}:x=${codeX + 20}:y=${y}:fontsize=22:fontcolor=0x6b7280`
        );
        parts.push(
          drawTextSpec(
            mono,
            body,
            `x=${codeX + 58 + lead * indentPx}:y=${y}:fontsize=22:fontcolor=0xe5e7eb`,
            textWriter,
            `bcode${ln}`
          )
        );
      }
      if (frame.status) {
        parts.push(
          drawTextSpec(
            ff,
            frame.status,
            `x=(w-text_w)/2:y=${Math.floor(h * 0.945)}:fontsize=28:fontcolor=0x60a5fa`,
            textWriter,
            "status"
          )
        );
      }
    } else {
      if (frame.status) {
        parts.push(
          drawTextSpec(
            ff,
            frame.status,
            `x=(w-text_w)/2:y=${Math.floor(h * 0.87)}:fontsize=32:fontcolor=0x60a5fa`,
            textWriter,
            "status"
          )
        );
      }
      if (m.target != null && Number.isFinite(m.target)) {
        parts.push(
          drawTextSpec(
            ff,
            `target ${m.target}`,
            `x=(w-text_w)/2:y=${Math.floor(h * 0.925)}:fontsize=34:fontcolor=0xe9c46a`,
            textWriter,
            "target"
          )
        );
      }
    }
  }
  return parts.join(",");
}

export function buildArrayBarsSvg(
  w: number,
  h: number,
  frame: VizFrame,
  meta?: { kind: string; engineId?: string }
): string {
  if (frame.layout === "buckets") return buildHashMapBoardSvg(w, h, frame);
  if (frame.layout === "cells") return buildSearchBoardSvg(w, h, frame);
  const arr = frame.array.length ? frame.array : [...DEMO_ARRAY];
  const max = Math.max(...arr.map((v) => Math.abs(v)), 1);
  const isBubble = /bubble/i.test(frame.algoName || "");
  const isSwap = frame.label === "swap";
  const marginX = Math.floor(w * 0.08);
  const marginTop = Math.floor(h * 0.22);
  const marginBottom = Math.floor(h * 0.2);
  const areaH = Math.max(40, h - marginTop - marginBottom);
  const gap = Math.max(10, Math.floor(w * 0.022));
  const usable = w - marginX * 2 - gap * (arr.length - 1);
  const barW = Math.max(14, Math.floor(usable / arr.length));
  const hi = new Set(frame.highlight || []);
  const dim = new Set(frame.dim || []);
  const layouts: Array<{ i: number; x: number; y: number; bh: number; cx: number }> = [];
  const bars = arr
    .map((v, i) => {
      const bh = Math.max(14, Math.floor((Math.abs(v) / max) * areaH));
      const x = marginX + i * (barW + gap);
      const y = marginTop + areaH - bh;
      const fill = hi.has(i) ? (isSwap ? "#e76f51" : "#e9c46a") : dim.has(i) ? "#52b788" : "#2a9d8f";
      const opacity = dim.has(i) && !hi.has(i) ? "0.55" : "1";
      layouts.push({ i, x, y, bh, cx: x + barW / 2 });
      return `<rect x="${x}" y="${y}" width="${barW}" height="${bh}" rx="8" fill="${fill}" opacity="${opacity}"/>
  <text x="${x + barW / 2}" y="${y - 16}" text-anchor="middle" fill="#f8fafc" font-size="36" font-family="Arial">${Math.round(v)}</text>
  <text x="${x + barW / 2}" y="${marginTop + areaH + 36}" text-anchor="middle" fill="#627d98" font-size="28" font-family="Arial">${i}</text>`;
    })
    .join("\n  ");
  const algoName = escXml(String(frame.algoName || "Bubble Sort").slice(0, 32));
  const complexity = escXml(String(frame.complexity || "O(n^2)").slice(0, 16));
  const title = escXml(String(frame.title || frame.label || "algorithm").slice(0, 48));
  const caption = escXml(String(frame.caption || meta?.kind || "algorithm").slice(0, 64));
  const status = escXml(String(frame.status || "").slice(0, 56));
  const m = frame.markers || {};
  const pointerNames = isBubble
    ? ([
        ["lo", "j"],
        ["hi", "j+1"],
      ] as const)
    : ([
        ["lo", "lo"],
        ["mid", "mid"],
        ["hi", "hi"],
      ] as const);
  const pointerLabels = pointerNames
    .map(([key, name]) => {
      const idx = m[key];
      if (idx == null || idx < 0 || idx >= layouts.length) return "";
      const L = layouts[idx]!;
      const color = isSwap ? "#e76f51" : name === "mid" ? "#e9c46a" : "#e9c46a";
      return `<text x="${L.cx}" y="${marginTop + areaH + 72}" text-anchor="middle" fill="${color}" font-size="30" font-family="Arial" font-weight="700">${name}</text>`;
    })
    .join("\n  ");
  let rangeBracket = "";
  if (
    m.lo != null &&
    m.hi != null &&
    m.lo >= 0 &&
    m.hi >= m.lo &&
    m.lo < layouts.length &&
    m.hi < layouts.length
  ) {
    const x1 = layouts[m.lo]!.cx;
    const x2 = layouts[m.hi]!.cx;
    const by = marginTop + areaH + 96;
    const stroke = isSwap ? "#e76f51" : "#627d98";
    rangeBracket = `<line x1="${x1}" y1="${by}" x2="${x2}" y2="${by}" stroke="${stroke}" stroke-width="4"/>
  <line x1="${x1}" y1="${by - 12}" x2="${x1}" y2="${by + 8}" stroke="${stroke}" stroke-width="4"/>
  <line x1="${x2}" y1="${by - 12}" x2="${x2}" y2="${by + 8}" stroke="${stroke}" stroke-width="4"/>`;
  }
  const targetLine =
    !isBubble && m.target != null && Number.isFinite(m.target)
      ? `<text x="${w / 2}" y="${Math.floor(h * 0.925)}" text-anchor="middle" fill="#e9c46a" font-size="32" font-family="Arial">target ${m.target}</text>`
      : isBubble
        ? `<text x="${w / 2}" y="${Math.floor(h * 0.925)}" text-anchor="middle" fill="#627d98" font-size="22" font-family="Arial">vang=so sanh · do=doi cho · xanh nhat=da chot</text>`
        : "";
  const statusLine = status
    ? `<text x="${w / 2}" y="${Math.floor(h * 0.87)}" text-anchor="middle" fill="#60a5fa" font-size="30" font-family="Arial">${status}</text>`
    : "";
  const badgeX = w - Math.floor(w * 0.07) - 160;
  const titleFill = isSwap ? "#e76f51" : "#e9c46a";
  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">
  <rect width="${w}" height="${h}" fill="#0b1f33"/>
  <rect width="${w}" height="${Math.floor(h * 0.16)}" fill="#102a43" opacity="0.95"/>
  <rect y="${Math.floor(h * 0.84)}" width="${w}" height="${Math.floor(h * 0.16)}" fill="black" opacity="0.45"/>
  <text x="${Math.floor(w * 0.07)}" y="64" fill="#ffffff" font-size="44" font-family="Arial" font-weight="700">${algoName}</text>
  <rect x="${badgeX}" y="34" width="160" height="48" rx="8" fill="#1d4ed8" opacity="0.35"/>
  <text x="${badgeX + 80}" y="66" text-anchor="middle" fill="#93c5fd" font-size="26" font-family="Arial">${complexity}</text>
  <text x="${w / 2}" y="118" text-anchor="middle" fill="${titleFill}" font-size="40" font-family="Arial" font-weight="700">${title}</text>
  <text x="${w / 2}" y="160" text-anchor="middle" fill="#9fb3c8" font-size="26" font-family="Arial">${caption}</text>
  ${bars}
  ${pointerLabels}
  ${rangeBracket}
  ${statusLine}
  ${targetLine}
</svg>`;
}

async function renderArrayBarsPngLavfi(
  outPngPath: string,
  w: number,
  h: number,
  frame: VizFrame,
  workDir: string
): Promise<boolean> {
  const localFont = ensureLocalFont(workDir);
  if (!localFont) return false;
  const uiFont = ensureLocalUiFont(workDir);
  const writer = makeDrawTextWriter(workDir);
  const vf = buildArrayBarsLavfi(w, h, frame, localFont, writer, uiFont);
  if (!/drawtext/.test(vf)) return false;
  const base = path.basename(outPngPath);
  const bg =
    frame.layout === "cells" || frame.layout === "buckets" ? "0x000000" : "0x0b1f33";
  // textfile= sidecars keep real Python (`//`, `==`, `[]`); pass -vf via argv (no shell).
  await execFileAsync(
    getFFmpegCommand(),
    ["-y", "-f", "lavfi", "-i", `color=c=${bg}:s=${w}x${h}:d=1`, "-vf", vf, "-frames:v", "1", base],
    { cwd: workDir }
  );
  if (!fs.existsSync(outPngPath)) return false;
  const size = fs.statSync(outPngPath).size;
  return size >= labeledMinBytesFor(w, h);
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
  const workDir = path.dirname(outPngPath);
  const labeled = await renderArrayBarsPngLavfi(outPngPath, w, h, frame, workDir);
  if (!labeled) {
    try {
      if (fs.existsSync(outPngPath)) fs.unlinkSync(outPngPath);
    } catch {
      /* ignore */
    }
    throw new Error(
      "algorithm viz PNG missing text labels (install a system font or set FFMPEG_DRAWTEXT_FONT)"
    );
  }
  return { pngPath: outPngPath, svgPath };
}

/** Sample clock for lavfi rasters during encode (upsample to outFps). */
export const ALGO_MOTION_FPS = 15;

/**
 * MathBits teaching clips: slow enough to read each compare/swap.
 * Floor ~20s so a 13-step bubble pass is not a blur; cap keeps raster cost bounded.
 */
export const ALGORITHM_FREE_DURATION_MIN_SEC = 20;
export const ALGORITHM_FREE_DURATION_MAX_SEC = 25;
/** Default when the request omitted / invalid. */
export const ALGORITHM_FREE_DURATION_DEFAULT_SEC = 22;

export function clampAlgorithmDurationSec(sec: number): number {
  const n = Number(sec);
  if (!Number.isFinite(n) || n <= 0) return ALGORITHM_FREE_DURATION_DEFAULT_SEC;
  return Math.min(
    ALGORITHM_FREE_DURATION_MAX_SEC,
    Math.max(ALGORITHM_FREE_DURATION_MIN_SEC, n)
  );
}

/** Prefer ~1.7s per execution beat, clamped into the algo free window. */
export function preferredAlgorithmDurationSec(stepCount: number, requestedSec?: number): number {
  const steps = Math.max(1, Math.floor(stepCount) || 1);
  const paced = Math.round(steps * 1.7 + 4); // intro + outro breathing room
  const base =
    requestedSec != null && Number.isFinite(requestedSec) && requestedSec > 0
      ? Math.max(requestedSec, paced)
      : paced;
  return clampAlgorithmDurationSec(base);
}

/**
 * Rasterize timeline by evaluating vizFrameAt(t) at encode time (not a prebaked filmstrip).
 * Same idea as Manim/Canvas: scene = f(t); ffmpeg only packages the samples.
 */
export async function renderAlgorithmClipMp4(
  outMp4Path: string,
  steps: VizFrame[],
  opts?: {
    width?: number;
    height?: number;
    durationSec?: number;
    motionFps?: number;
    outFps?: number;
    kind?: string;
    engineId?: string;
  }
): Promise<{ mp4Path: string; frameCount: number; posterPng: string }> {
  const w = opts?.width && opts.width > 0 ? Math.floor(opts.width) : 1080;
  const h = opts?.height && opts.height > 0 ? Math.floor(opts.height) : 1920;
  const durationSec = Math.max(0.4, opts?.durationSec ?? 2);
  const motionFps = opts?.motionFps ?? ALGO_MOTION_FPS;
  const outFps = Math.max(motionFps, Math.floor(opts?.outFps ?? 30) || 30);
  if (!steps.length) throw new Error("renderAlgorithmClipMp4: empty steps");

  const workDir = path.dirname(outMp4Path);
  fs.mkdirSync(workDir, { recursive: true });
  const seqDir = path.join(
    workDir,
    `_algo_seq_${path.basename(outMp4Path, path.extname(outMp4Path)).replace(/[^a-zA-Z0-9_-]/g, "_")}`
  );
  fs.mkdirSync(seqDir, { recursive: true });

  const sampleCount = Math.max(1, Math.round(durationSec * motionFps));
  for (let i = 0; i < sampleCount; i++) {
    const t01 = sampleCount === 1 ? 0 : i / (sampleCount - 1);
    const board = vizFrameAt(steps, t01);
    const png = path.join(seqDir, `f_${String(i).padStart(5, "0")}.png`);
    const ok = await renderArrayBarsPngLavfi(png, w, h, board, seqDir);
    if (!ok) {
      throw new Error(`algorithm motion frame ${i} missing labels (set FFMPEG_DRAWTEXT_FONT)`);
    }
  }
  const posterPng = outMp4Path.replace(/\.mp4$/i, "_poster.png");
  fs.copyFileSync(path.join(seqDir, "f_00000.png"), posterPng);

  const pattern = "f_%05d.png";
  await execFileAsync(
    getFFmpegCommand(),
    [
      "-y",
      "-framerate",
      String(motionFps),
      "-i",
      pattern,
      "-vf",
      `fps=${outFps},format=yuv420p`,
      "-t",
      durationSec.toFixed(3),
      "-c:v",
      "libx264",
      "-preset",
      "veryfast",
      "-crf",
      "20",
      "-an",
      "-movflags",
      "+faststart",
      path.resolve(outMp4Path),
    ],
    { cwd: seqDir }
  );
  if (!fs.existsSync(outMp4Path) || fs.statSync(outMp4Path).size < 8_000) {
    throw new Error(`algorithm motion mp4 missing/too small: ${outMp4Path}`);
  }
  try {
    fs.rmSync(seqDir, { recursive: true, force: true });
  } catch {
    /* keep seq on cleanup failure for debug */
  }
  return { mp4Path: outMp4Path, frameCount: sampleCount, posterPng };
}

/** Encode from a timeline file at the caller's exact duration/fps (shotRenderer prepare). */
export async function renderAlgorithmTimelineMp4(
  outMp4Path: string,
  timelineFile: string,
  opts?: { durationSec?: number; outFps?: number; motionFps?: number; width?: number; height?: number }
): Promise<{ mp4Path: string; frameCount: number }> {
  const tl = readAlgorithmTimeline(timelineFile);
  const r = await renderAlgorithmClipMp4(outMp4Path, tl.steps, {
    durationSec: opts?.durationSec ?? tl.durationSec,
    outFps: opts?.outFps,
    motionFps: opts?.motionFps ?? ALGO_MOTION_FPS,
    width: opts?.width,
    height: opts?.height,
    kind: tl.kind,
    engineId: tl.engineId || undefined,
  });
  return { mp4Path: r.mp4Path, frameCount: r.frameCount };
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
 * Attach algorithm timelines (state = f(t)) to every shot — not prebaked MP4s.
 * shotRenderer evaluates vizFrameAt during encode for the exact clip duration.
 */
/**
 * MathBits algorithm topics: ONE board surface for the whole video.
 * Full simulation steps drive continuous f(t) animation — no multi-cut still collage.
 */
export async function attachAlgorithmVisuals(
  shots: ShotSpec[],
  workDir: string,
  brief: Pick<CreativeBrief, "topic" | "brandId" | "nicheId">
): Promise<{ shots: ShotSpec[]; kind: AlgorithmVizKind; engineId?: string } | null> {
  if (!isAlgorithmVisualBrief(brief) || !shots.length) return null;
  const requestedDur = Math.max(
    1,
    shots.reduce((acc, s) => acc + Math.max(0.6, Number(s.durationSec) || 2), 0)
  );
  const { kind, frames, engineId } = framesForTopic(brief.topic || "", 24, brief.nicheId);
  const dense = denseFramesForKind(kind, brief.topic || "");
  const steps = (dense.length ? dense : frames).map((s, i) => ({ ...s, index: i }));
  // Stretch short requests so each compare/swap is readable on TikTok.
  const totalDur = preferredAlgorithmDurationSec(steps.length, requestedDur);
  const frame = steps[0]!;
  const dir = path.join(workDir, "shots");
  fs.mkdirSync(dir, { recursive: true });
  const png = path.join(dir, "algo_board.png");
  await renderArrayBarsPng(png, vizFrameAt(steps, 0), { kind, engineId });
  const timelineFile = timelinePathForPoster(png);
  writeAlgorithmTimeline(timelineFile, {
    version: 1,
    kind,
    engineId: engineId || null,
    durationSec: totalDur,
    steps,
    posterPng: png,
  });
  const cellBoard =
    frame.layout === "cells" ||
    frame.layout === "buckets" ||
    steps.some((s) => s.layout === "cells" || s.layout === "buckets");
  const asset: ShotAssetRef = {
    assetId: `algorithm_viz:${kind}:single_board:timeline`,
    localPath: png,
    provider: "algorithm_viz",
    // Poster still for QA; realtime motion from sibling .timeline.json in shotRenderer.
    kind: "ai_image",
    width: 1080,
    height: 1920,
    metadataText: `${kind} single-board continuous sim ${frame.algoName || ""} steps=${steps.length} durationSec=${totalDur} timeline=${path.basename(timelineFile)}`,
    query: cellBoard
      ? `${kind} single continuous search board animation`
      : `${kind} single continuous array board animation`,
    attribution: { algorithmTimeline: timelineFile, realtime: true, singleBoard: true },
  };
  const seed = shots[0]!;
  const single: ShotSpec = {
    ...seed,
    shotId: seed.shotId || "shot-1",
    index: 0,
    startSec: 0,
    durationSec: totalDur,
    narrativePurpose: "explanation",
    shotType: "wide",
    cameraMovement: "static",
    subject: `${kind} visualization`,
    subjectAction: frame.title,
    environment: cellBoard ? "algorithm search board with code" : "algorithm diagram board",
    composition: "centered",
    transitionIn: "cut",
    visualConcept: {
      key: kind === "bubble_sort" ? "bubble_sort" : kind,
      subject: cellBoard ? `${kind} equal cells board` : `${kind} array bars`,
      action: "continuous simulation",
      environment: cellBoard ? "dark code board binary search" : "algorithm diagram board",
      negativeTerms: ["person", "face", "portrait", "lifestyle", "collage", "multi shot"],
      queries: cellBoard
        ? [`${kind} continuous lo mid hi cells`]
        : [`${kind} continuous array bars visualization`],
      literal: true,
      confidence: 0.95,
      source: engineId ? "lexicon" : "symbolic_fallback",
    },
    visualAssets: [asset],
    continuityReferences: [],
    alignment: vizAlignment(frame, engineId),
    productionMode: "stock_composite",
  };
  fs.writeFileSync(
    path.join(workDir, "algorithm_viz.json"),
    JSON.stringify(
      {
        kind,
        engineId: engineId || null,
        algorithmId:
          kind === "bubble_sort"
            ? BUBBLE_SORT_ALGORITHM_ID
            : kind === "binary_search"
              ? BINARY_SEARCH_ALGORITHM_ID
              : null,
        demoArray: kind === "binary_search" ? [...BINARY_SEARCH_ARRAY] : [...DEMO_ARRAY],
        searchTarget: kind === "binary_search" ? BINARY_SEARCH_TARGET : null,
        animated: true,
        realtime: true,
        singleBoard: true,
        model: "state_f_t",
        motionFps: ALGO_MOTION_FPS,
        durationSec: totalDur,
        frames: steps,
        denseStepCount: steps.length,
        motion: [
          {
            shotId: single.shotId,
            steps: steps.length,
            timeline: timelineFile,
            poster: png,
            singleBoard: true,
          },
        ],
      },
      null,
      2
    ),
    "utf8"
  );
  return { shots: [single], kind, engineId };
}
