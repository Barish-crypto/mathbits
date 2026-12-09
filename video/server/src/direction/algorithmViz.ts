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
import {
  MERGE_SORT_ALGORITHM_ID,
  MERGE_SORT_DEMO_ARRAY,
  MERGE_SORT_ENGINE_ID,
  executeMergeSort,
} from "../knowledge/algorithms/mergeSort.js";
import type { AlgorithmStepEvent } from "../knowledge/types.js";
import { runSimulation, type SimKind } from "../layers/simulationEngine/sims.js";
import { foldVietnamese, isAlgorithmVisualBrief } from "./visualConcepts.js";
import type { AlignmentResult, CreativeBrief, ShotAssetRef, ShotSpec } from "./types.js";

const execFileAsync = promisify(execFile);

export type AlgorithmVizKind =
  | "bubble_sort"
  | "merge_sort"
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
const MERGE_DEMO_ARRAY = [...MERGE_SORT_DEMO_ARRAY] as number[];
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

/** Compact teaching snippet — highlight lines map via codeLineForMergeLabel. */
const MERGE_SORT_CODE = [
  "def merge_sort(a):",
  "    if len(a) <= 1: return a",
  "    mid = len(a) // 2",
  "    left = merge_sort(a[:mid])",
  "    right = merge_sort(a[mid:])",
  "    return merge(left, right)",
  "def merge(L, R):",
  "    i = j = 0; out = []",
  "    while i < len(L) and j < len(R):",
  "        if L[i] <= R[j]:  # stable",
  "            out.append(L[i]); i += 1",
  "        else:",
  "            out.append(R[j]); j += 1",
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

function codeLineForMergeLabel(label: string): number {
  switch (label) {
    case "initial":
      return 1;
    case "base_case":
      return 2;
    case "divide":
      return 3;
    case "merge_compare":
      return 10;
    case "merge_done":
      return 6;
    case "done":
      return 6;
    default:
      return 4;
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
  // Topic wins first — niche is only a fallback when the title is generic/empty.
  // (Bug: graphs-ml niche used to force Gradient/Recursion onto the BFS board.)
  if (/merge\s*sort/.test(t) && /bubble\s*sort/.test(t)) return "sorting";
  if (/merge\s*sort|sap xep tron/.test(t)) return "merge_sort";
  if (/bubble\s*sort|sap xep noi bot/.test(t)) return "bubble_sort";
  if (/binary\s*search|tim kiem nhi phan/.test(t)) return "binary_search";
  if (/linear\s*search|tim kiem tuyen tinh/.test(t)) return "linear_search";
  if (topicImpliesBigO(t)) return "big_o";
  // BFS/DFS before stack/queue — topics say "queue/stack frontier" but mean graph search.
  if (/\bbfs\b|\bdfs\b|do thi|\bgraph\b|traversal|duyet do thi/.test(t)) return "graph";
  if (/stack|queue|ngan xep|hang doi/.test(t)) return "stack_queue";
  if (/hash\s*map|hash\s*table|bang bam/.test(t)) return "hash_map";
  if (/linked\s*list|danh sach lien ket/.test(t)) return "linked_list";
  // Gradient before residual graph-ish niches like graphs-ml stealing Gradient Descent.
  if (/gradient|descent|ha gradient|dao ham/.test(t)) return "gradient";
  if (/recursion|de quy/.test(t)) return "recursion";
  if (/quick\s*sort|sorting|sap xep|\bsort\b/.test(t)) return "sorting";
  if (/mang|\barray\b/.test(t)) return "array";

  if (n === "complexity") return "big_o";
  if (n === "graphs-ml") return "graph";
  if (n === "sorting") return "sorting";
  if (n === "searching") return "binary_search";
  if (n === "data-structures") return "array";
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
  /** Equal cells (search) vs height bars (sort / big-O) vs hash buckets vs graph tree. */
  layout?: "cells" | "bars" | "buckets" | "graph";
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
  /** Fractional board cursor (Gradient Descent ball) — lerps without integer snap. */
  cursorX?: number;
  /** Continuous loss / metric for HUD during morph. */
  lossValue?: number;
  /**
   * Indexes whose `array[i]` value differs from the previous teaching frame.
   * Derived only from consecutive engine states — never invented.
   * Drawn as on-board Δ / DOI markers so learners see *where* the step changed.
   */
  changed?: number[];
  /** Graph search frontier (queue/stack ids) — soft rings during BFS/DFS. */
  frontier?: number[];
  /** Continuous normalized playback clock t ∈ [0, 1] stamped by vizFrameAt. */
  time01?: number;
  /** 0-based active discrete step index stamped by vizFrameAt. */
  stepIndex?: number;
  /** Total discrete teaching steps in the timeline. */
  totalSteps?: number;
}

/**
 * Mark indexes that learners should notice between consecutive frames:
 * 1) value diffs in `array` (swap / merge write)
 * 2) else newly highlighted indexes (pointer / compare moved) — covers Binary Search
 * Never invents indexes outside those two evidence sources.
 */
export function annotateArrayChanges(frames: VizFrame[]): VizFrame[] {
  return frames.map((f, i) => {
    if (i === 0) return { ...f, changed: [] };
    const prevF = frames[i - 1]!;
    const prev = prevF.array || [];
    const cur = f.array || [];
    const n = Math.max(prev.length, cur.length);
    const changed: number[] = [];
    for (let j = 0; j < n; j++) {
      if (prev[j] !== cur[j]) changed.push(j);
    }
    if (!changed.length) {
      const prevHi = new Set(prevF.highlight || []);
      for (const h of f.highlight || []) {
        if (typeof h === "number" && Number.isFinite(h) && !prevHi.has(h)) {
          changed.push(Math.floor(h));
        }
      }
    }
    return { ...f, changed: [...new Set(changed)].sort((a, b) => a - b) };
  });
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
  return annotateArrayChanges(steps.map((step, i) => bubbleStepToFrame(step, i)));
}

/** Evenly sample execution steps so each shot gets a real algorithm state. */
export function sampleBubbleSortFrames(shotCount: number, array: number[] = [...DEMO_ARRAY]): VizFrame[] {
  return subsampleFrames(bubbleSortSteps(array), shotCount);
}

function mergeStepToFrame(step: AlgorithmStepEvent, index: number): VizFrame {
  const arr = asNumberArray(step.state);
  const lo = typeof step.state?.lo === "number" ? Math.floor(step.state.lo) : 0;
  const hi = typeof step.state?.hi === "number" ? Math.floor(step.state.hi) : arr.length;
  const mid = typeof step.state?.mid === "number" ? Math.floor(step.state.mid) : undefined;
  const dim: number[] = [];
  for (let k = 0; k < arr.length; k++) {
    if (k < lo || k >= hi) dim.push(k);
  }
  const hiIdx: number[] = [];
  const hl = step.highlight || {};
  for (const key of ["left", "right"] as const) {
    const v = hl[key];
    if (typeof v === "number" && Number.isFinite(v) && v >= 0) hiIdx.push(Math.floor(v));
  }
  if (!hiIdx.length && mid != null) hiIdx.push(mid);
  const title =
    step.label === "done"
      ? "Đã sắp xếp xong"
      : step.label === "divide"
        ? "Chia đôi đoạn"
        : step.label === "base_case"
          ? "Đoạn 1 phần tử — đã sắp"
          : step.label === "merge_compare"
            ? "So sánh đầu hai nửa"
            : step.label === "merge_done"
              ? "Gộp hai nửa đã sắp"
              : step.label === "initial"
                ? "Mảng ban đầu"
                : step.label;
  const took = step.state?.took;
  const caption =
    step.label === "divide"
      ? "chia để trị · hai nửa"
      : step.label === "merge_compare"
        ? took === "left"
          ? "≤ → lấy phần tử trái (ổn định)"
          : "lấy phần tử phải"
        : step.label === "merge_done"
          ? "đoạn đã gộp"
          : step.label === "done"
            ? "O(n log n) · ổn định"
            : "Merge Sort";
  const statusParts = [`bước ${index + 1}`, `đoạn [${lo},${hi})`];
  if (typeof step.state?.mergeComparisons === "number") {
    statusParts.push(`so sánh ${step.state.mergeComparisons}`);
  }
  if (typeof step.state?.totalComparisons === "number") {
    statusParts.push(`tổng ${step.state.totalComparisons}`);
  }
  return {
    index,
    label: step.label,
    array: arr,
    highlight: hiIdx,
    dim,
    markers:
      mid != null
        ? { lo, mid, hi: Math.max(lo, hi - 1) }
        : hi > lo
          ? { lo, hi: Math.max(lo, hi - 1) }
          : undefined,
    title,
    caption,
    algoName: "Merge Sort",
    complexity: "O(n log n)",
    status: statusParts.join(" · "),
    layout: "bars",
    codeLine: codeLineForMergeLabel(step.label),
  };
}

/** Full Merge Sort execution trace (divide / merge compares). */
export function mergeSortSteps(array: number[] = [...MERGE_DEMO_ARRAY]): VizFrame[] {
  const result = executeMergeSort({ array });
  const steps = result.steps.length ? result.steps : [];
  return annotateArrayChanges(steps.map((step, i) => mergeStepToFrame(step, i)));
}

export function sampleMergeSortFrames(
  shotCount: number,
  array: number[] = [...MERGE_DEMO_ARRAY]
): VizFrame[] {
  return subsampleFrames(mergeSortSteps(array), shotCount);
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
  // Recompute Δ against the *sampled* sequence so markers match what the reel shows.
  return annotateArrayChanges(frames);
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
  // Keep fractional lo/mid/hi during morph so search/sort pointers glide (not hop).
  const markers =
    a.markers || b.markers
      ? {
          ...(snap.markers || {}),
          ...(lo != null ? { lo } : {}),
          ...(mid != null ? { mid } : {}),
          ...(hi != null ? { hi } : {}),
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
  const cursorX = lerpOpt(
    a.cursorX ?? a.markers?.mid,
    b.cursorX ?? b.markers?.mid,
    tt
  );
  const lossValue = lerpOpt(a.lossValue, b.lossValue, tt);
  const changed =
    tt < 0.4
      ? a.changed
      : tt > 0.55
        ? b.changed
        : [...new Set([...(a.changed || []), ...(b.changed || [])])];
  const frontier =
    tt < 0.4
      ? a.frontier
      : tt > 0.55
        ? b.frontier
        : [...new Set([...(a.frontier || []), ...(b.frontier || [])])];
  // Graph boards: always expose morph t as cursorX so the renderer can drive a
  // continuous progress scrub (freezedetect needs luma motion beyond tiny text swaps).
  const graphMorph =
    a.layout === "graph" || b.layout === "graph" || /bfs|dfs/i.test(`${a.algoName} ${b.algoName}`);
  return {
    ...snap,
    array: tt < 0.5 ? a.array : b.array,
    heights,
    highlight,
    dim: tt < 0.5 ? a.dim : b.dim,
    markers,
    changed,
    ...(frontier ? { frontier } : {}),
    ...(graphMorph ? { cursorX: tt } : cursorX != null ? { cursorX } : {}),
    ...(lossValue != null ? { lossValue } : {}),
  };
}

/**
 * Per-kind motion profile — TikTok-competitive glide across all boards, not only Gradient.
 * Hold = fraction of each segment spent frozen on keyframe (rest = eased morph).
 */
export function motionProfileFor(hint: string): {
  hold: number;
  motionFps: number;
  denseMinSteps: number;
} {
  const k = foldVietnamese(hint || "");
  if (/gradient|descent/.test(k)) return { hold: 0.08, motionFps: 24, denseMinSteps: 48 };
  // Graph boards: short hold so freezedetect does not flag ~2s static triplicate pads.
  if (/graph|bfs|dfs/.test(k)) return { hold: 0.08, motionFps: 24, denseMinSteps: 12 };
  if (/binary|linear|search|bubble|quick|merge|selection|\bsort\b/.test(k)) {
    return { hold: 0.14, motionFps: 24, denseMinSteps: 40 };
  }
  if (/hash|stack|queue|recursion|linked|big.?o|array/.test(k)) {
    return { hold: 0.12, motionFps: 24, denseMinSteps: 28 };
  }
  return { hold: 0.32, motionFps: 20, denseMinSteps: 28 };
}

function segmentHoldFor(a: VizFrame, b: VizFrame): number {
  const hint = `${a.algoName || ""} ${b.algoName || ""} ${a.layout || ""} ${a.label || ""}`;
  return motionProfileFor(hint).hold;
}

/** Pixel x for a (possibly fractional) cell/bar index — enables pointer glide. */
export function fractionalLayoutCx(
  layouts: Array<{ cx: number }>,
  idx: number | undefined
): number | null {
  if (idx == null || !Number.isFinite(idx) || layouts.length === 0) return null;
  const max = layouts.length - 1;
  const clamped = Math.max(0, Math.min(max, idx));
  const i0 = Math.floor(clamped);
  const i1 = Math.min(max, Math.ceil(clamped));
  const f = clamped - i0;
  return Math.round(layouts[i0]!.cx + (layouts[i1]!.cx - layouts[i0]!.cx) * f);
}

function easeInOutCubic(t: number): number {
  const x = Math.max(0, Math.min(1, t));
  return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
}

/** Relative screen time for a board state — endpoints linger; mid steps stay even for glide. */
export function stepPacingWeight(frame: Pick<VizFrame, "label" | "algoName">): number {
  const smoothFamily = /gradient|binary|linear|search|bubble|hash|bfs|dfs|stack|queue|recursion|linked|big\s*o/i.test(
    frame.algoName || ""
  );
  if (smoothFamily) {
    if (frame.label === "done" || frame.label === "found") return 2.0;
    if (frame.label === "initial" || frame.label === "setup") return 1.1;
    if (frame.label === "while") return 0.85; // don't stall on identical lo/hi boards
    if (frame.label === "swap") return 1.35;
    if (frame.label === "mid" || frame.label === "go_left" || frame.label === "go_right") return 1.25;
    return 1.0;
  }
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
  const stampClock = (frame: VizFrame, stepIdx: number): VizFrame => {
    const graph =
      frame.layout === "graph" ||
      /bfs|dfs/i.test(frame.algoName || "") ||
      steps.some((s) => s.layout === "graph");
    // Global t01 keeps continuous visual telemetry moving across hold pads on every board.
    return {
      ...frame,
      time01: t,
      stepIndex: stepIdx,
      totalSteps: steps.length,
      ...(graph ? { cursorX: t } : {}),
    };
  };
  for (let s = 0; s < weights.length; s++) {
    const w = weights[s]!;
    const end = acc + w;
    if (target <= end || s === weights.length - 1) {
      const local = Math.max(0, Math.min(1, (target - acc) / Math.max(1e-6, w)));
      const a = steps[s]!;
      const b = steps[s + 1]!;
      const hold = segmentHoldFor(a, b);
      if (local <= hold) return stampClock({ ...a, index: s }, s);
      const mt = easeInOutCubic((local - hold) / Math.max(1e-6, 1 - hold));
      const activeIdx = mt >= 0.5 ? Math.min(steps.length - 1, s + 1) : s;
      return stampClock({ ...lerpVizFrame(a, b, mt), index: s }, activeIdx);
    }
    acc = end;
  }
  return stampClock({ ...steps[steps.length - 1]!, index: steps.length - 1 }, steps.length - 1);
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
        ? "Còn lo <= hi?"
        : label === "mid"
          ? `mid = ${midVal}`
          : label === "found"
            ? `Tìm thấy ${target}!`
            : label === "go_right"
              ? `${midVal} < ${target}`
              : label === "go_left"
                ? `${midVal} > ${target}`
                : label;
  const caption =
    label === "setup"
      ? "Mảng đã sắp xếp · Đặt lo / hi"
      : label === "while"
        ? `lo=${lo} · hi=${hi} · Còn trong khoảng`
        : label === "mid"
          ? "mid = (lo + hi) // 2"
          : label === "found"
            ? `nums[mid] == target · return ${mid}`
            : label === "go_right"
              ? "Bỏ nửa trái · lo = mid + 1"
              : label === "go_left"
                ? "Bỏ nửa phải · hi = mid - 1"
                : label;
  const status =
    label === "found"
      ? `Đích ${target} · Tìm tại ô [${mid}]`
      : label === "setup"
        ? `Đích ${target} · ${sorted.length} ô`
        : label === "go_right"
          ? `Đích ${target} · Loại nửa trái`
          : label === "go_left"
            ? `Đích ${target} · Loại nửa phải`
            : `Đích ${target} · Còn ${leftCount(lo, hi)} ô`;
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
 * MathBits topics must not promise legacy 15s reels — strip duration bait from titles.
 * (Create/niche samples and user paste often still say "trong 15 giây".)
 */
export function sanitizeMathBitsTopic(topic: string): string {
  return String(topic || "")
    .replace(/\btrong\s*1[05]\s*giây\b/gi, "")
    .replace(/\b1[05]\s*giây\b/gi, "")
    .replace(/\bin\s*1[05]\s*s(ec(onds?)?)?\b/gi, "")
    .replace(/\b1[05]\s*s\b/gi, "")
    .replace(/\s{2,}/g, " ")
    .replace(/\s+([,.!?])/g, "$1")
    .trim();
}

/** Rewrite spoken/script duration claims to the live MathBits window (20–25s). */
export function sanitizeMathBitsDurationClaims(text: string): string {
  return String(text || "")
    .replace(/\btrong\s*1[05]\s*giây\b/gi, "trong 20–25 giây")
    .replace(/\b1[05]\s*giây\b/gi, "20–25 giây")
    .replace(/\bin\s*1[05]\s*s(ec(onds?)?)?\b/gi, "in 20–25 seconds")
    .replace(/\b1[05]-second\b/gi, "20–25 second");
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
  return annotateArrayChanges(result.steps.map((step, i) => binaryStepToFrame(step, i)));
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
  const dense = motionProfileFor(kind).denseMinSteps;
  if (kind === "bubble_sort") return bubbleSortSteps([...DEMO_ARRAY]);
  if (kind === "merge_sort") return mergeSortSteps([...MERGE_DEMO_ARRAY]);
  if (kind === "binary_search") return binarySearchSteps([...BINARY_SEARCH_ARRAY], BINARY_SEARCH_TARGET);
  // Computational Simulation Engine owns all other kinds (incl. hash_map).
  return conceptualFrames(kind, dense, topic);
}

export function conceptualFrames(kind: AlgorithmVizKind, shotCount: number, topic = ""): VizFrame[] {
  const n = Math.max(1, Math.floor(shotCount) || 1);
  if (kind === "binary_search") {
    return sampleBinarySearchFrames(n, [...BINARY_SEARCH_ARRAY], BINARY_SEARCH_TARGET);
  }
  if (kind === "bubble_sort") {
    return sampleBubbleSortFrames(n, [...DEMO_ARRAY]);
  }
  if (kind === "merge_sort") {
    return sampleMergeSortFrames(n, [...MERGE_DEMO_ARRAY]);
  }
  const profile = motionProfileFor(kind);
  const count = Math.max(n, profile.denseMinSteps);
  const sim = runSimulation(kind as SimKind, { shotCount: count, topic });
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
  if (kind === "merge_sort") {
    return {
      kind,
      frames: sampleMergeSortFrames(shotCount, [...MERGE_DEMO_ARRAY]),
      engineId: MERGE_SORT_ENGINE_ID,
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
    return `drawtext=fontfile=${ff}:textfile=${file}:expansion=none:${rest}`;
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
  | "cursorX"
  | "lossValue"
  | "changed"
  | "frontier"
  | "time01"
  | "stepIndex"
  | "totalSteps"
>;

function fontArg(fontFile: string): string {
  return fontFile.includes(":") || fontFile.includes("/") || fontFile.includes("\\")
    ? fontFile.replace(/\\/g, "/").replace(/^([A-Za-z]):/, "$1\\:")
    : fontFile;
}

export interface CodeSnippetLine {
  /** 1-based original line number in the full file. */
  ln: number;
  text: string;
}

/**
 * Compact code window for 9:16 reels — at most 3 lines centered on the active step.
 * Full 8–10 line IDE dumps are unreadable on phone with music_only.
 */
export function compactCodeWindow(
  lines: readonly string[],
  highlight1: number,
  maxLines = 3
): { lines: CodeSnippetLine[]; focusIndex: number } {
  const n = lines.length;
  if (n === 0) return { lines: [], focusIndex: 0 };
  const win = Math.max(1, Math.min(maxLines, n));
  const hi = Math.max(1, Math.min(n, Math.floor(Number(highlight1)) || 1));
  let start = Math.max(1, hi - Math.floor((win - 1) / 2));
  let end = start + win - 1;
  if (end > n) {
    end = n;
    start = Math.max(1, end - win + 1);
  }
  const out: CodeSnippetLine[] = [];
  for (let ln = start; ln <= end; ln++) {
    out.push({ ln, text: lines[ln - 1]! });
  }
  const focusIndex = Math.max(
    0,
    out.findIndex((l) => l.ln === hi)
  );
  return { lines: out, focusIndex };
}

/** Shared compact editor chrome + 1–3 line snippet (lavfi drawbox/drawtext). */
function appendCompactCodePanel(
  parts: string[],
  opts: {
    w: number;
    h: number;
    codeTop: number;
    codeH: number;
    fileName: string;
    lines: readonly string[];
    highlight1: number;
    monoFont: string;
    textWriter?: DrawTextWriter;
    accent?: string;
    maxLines?: number;
    fontSize?: number;
  }
): void {
  const {
    w,
    codeTop,
    codeH,
    fileName,
    lines,
    highlight1,
    monoFont,
    textWriter,
  } = opts;
  const accent = opts.accent || hex("#38bdf8");
  const maxLines = opts.maxLines ?? 3;
  const fontSize = opts.fontSize ?? 32;
  const codeX = Math.floor(w * 0.06);
  const codeW = Math.floor(w * 0.88);
  const snippet = compactCodeWindow(lines, highlight1, maxLines);
  const lineH = Math.max(44, Math.floor(fontSize * 1.45));
  const headerH = 52;
  const startY = codeTop + headerH + 8;
  const indentPx = Math.max(10, Math.floor(fontSize * 0.4));

  parts.push(
    `drawbox=x=${codeX}:y=${codeTop}:w=${codeW}:h=${codeH}:color=${hex("#020617")}@0.96:t=fill`
  );
  parts.push(`drawbox=x=${codeX}:y=${codeTop}:w=${codeW}:h=3:color=${accent}@0.5:t=fill`);
  parts.push(`drawbox=x=${codeX + 22}:y=${codeTop + 22}:w=12:h=12:color=0xef4444@1:t=fill`);
  parts.push(`drawbox=x=${codeX + 42}:y=${codeTop + 22}:w=12:h=12:color=0xeab308@1:t=fill`);
  parts.push(`drawbox=x=${codeX + 62}:y=${codeTop + 22}:w=12:h=12:color=0x22c55e@1:t=fill`);
  parts.push(
    drawTextSpec(
      monoFont,
      fileName,
      `x=${codeX + 88}:y=${codeTop + 16}:fontsize=${Math.max(22, fontSize - 8)}:fontcolor=0x94a3b8`,
      textWriter,
      "pyname"
    )
  );

  snippet.lines.forEach((row, i) => {
    const y = startY + i * lineH;
    if (y + lineH > codeTop + codeH - 8) return;
    const lead = row.text.match(/^( *)/)?.[1]?.length ?? 0;
    const body = row.text.slice(lead);
    const active = i === snippet.focusIndex;
    if (active) {
      parts.push(
        `drawbox=x=${codeX + 8}:y=${y - 6}:w=${codeW - 16}:h=${lineH}:color=${hex("#1e3a8a")}@0.65:t=fill`
      );
      parts.push(
        `drawbox=x=${codeX}:y=${y - 6}:w=6:h=${lineH}:color=${accent}@1:t=fill`
      );
    }
    parts.push(
      `drawtext=fontfile=${monoFont}:text=${row.ln}:x=${codeX + 20}:y=${y}:fontsize=${Math.max(20, fontSize - 8)}:fontcolor=${active ? "0x93c5fd" : "0x64748b"}`
    );
    parts.push(
      drawTextSpec(
        monoFont,
        body,
        `x=${codeX + 58 + lead * indentPx}:y=${y}:fontsize=${fontSize}:fontcolor=${active ? "0xf8fafc" : "0xcbd5e1"}`,
        textWriter,
        `code${row.ln}`
      )
    );
  });
}

/**
 * Equal-size cells + live shrinking bracket + speed-duel arena + code tracer.
 * MathBits signature "Cyber-Lab Tactical HUD" — continuous motion via time01
 * eliminates dead black void and frozen-slideshow frames (REGRESSION job-free-1796812556715).
 */
export function buildSearchBoardLavfi(
  w: number,
  h: number,
  frame: BoardFrame,
  fontFile?: string | null,
  textWriter?: DrawTextWriter,
  uiFontFile?: string | null
): string {
  const arr = frame.array.length ? frame.array : [...BINARY_SEARCH_ARRAY];
  const n = arr.length;
  const t01 = Math.max(0, Math.min(1, frame.time01 ?? 0));
  const pulse = 0.5 + 0.5 * Math.sin(t01 * Math.PI * 16);
  const slowWave = 0.5 + 0.5 * Math.sin(t01 * Math.PI * 6);
  const isFound = frame.label === "found";
  const isCut = frame.label === "go_left" || frame.label === "go_right";
  const isLinear = frame.algoName === "Linear Search";

  // Keep side margins generous so lo/hi on edge cells never clip in 9:16.
  const marginX = Math.floor(w * 0.052);
  const boardY = Math.floor(h * 0.168); // ~322px
  const cellH = Math.max(108, Math.min(132, Math.floor(h * 0.068))); // ~130px
  const gap = Math.max(6, Math.floor(w * 0.01));
  const usable = w - marginX * 2 - gap * (n - 1);
  const cellW = Math.max(52, Math.floor(usable / n));
  const hiSet = new Set(frame.highlight || []);
  const dim = new Set(frame.dim || []);
  const changed = new Set(frame.changed || []);
  const monoFont = fontFile || resolveDrawFont();
  const uiFont = uiFontFile || resolveUiFont() || monoFont;
  const m = frame.markers || {};

  const layouts: Array<{ i: number; x: number; cx: number }> = [];
  for (let i = 0; i < n; i++) {
    const x = marginX + i * (cellW + gap);
    layouts.push({ i, x, cx: x + Math.floor(cellW / 2) });
  }

  // Layer 0: Deep obsidian cyber-lab backdrop + architectural blueprint grid + continuous ambient light
  const parts: string[] = [
    `drawbox=x=0:y=0:w=${w}:h=${h}:color=${hex("#030816")}@1:t=fill`,
  ];

  // Subtle blueprint grid (6 vertical rails + horizontal guides) for depth
  for (let col = 1; col <= 5; col++) {
    const gx = Math.floor((w * col) / 6);
    parts.push(`drawbox=x=${gx}:y=0:w=1:h=${h}:color=${hex("#0f274a")}@0.38:t=fill`);
  }
  for (let row = 1; row <= 8; row++) {
    const gy = Math.floor((h * row) / 9);
    parts.push(`drawbox=x=0:y=${gy}:w=${w}:h=1:color=${hex("#0f274a")}@0.28:t=fill`);
  }

  // Continuous drifting horizon light band across the arena (alive every frame, prevents freeze warnings)
  const scanBandH = Math.floor(h * 0.11);
  const scanBandY = Math.floor(h * 0.14 + t01 * (h * 0.68));
  parts.push(
    `drawbox=x=0:y=${scanBandY}:w=${w}:h=${scanBandH}:color=${isFound ? hex("#065f46") : hex("#0c4a6e")}@0.13:t=fill`
  );
  parts.push(
    `drawbox=x=0:y=${scanBandY + Math.floor(scanBandH / 2)}:w=${w}:h=3:color=${isFound ? hex("#34d399") : hex("#38bdf8")}@0.28:t=fill`
  );

  // Smooth vertical spotlight beam tracking mid (or center of [lo..hi])
  const focusIdx =
    m.mid != null && Number.isFinite(m.mid)
      ? m.mid
      : m.lo != null && m.hi != null
        ? (m.lo + m.hi) / 2
        : (n - 1) / 2;
  const beamCx = fractionalLayoutCx(layouts, focusIdx) ?? Math.floor(w / 2);
  const beamW = Math.floor(cellW * (1.7 + 0.35 * pulse));
  parts.push(
    `drawbox=x=${Math.max(0, beamCx - Math.floor(beamW / 2))}:y=${Math.floor(h * 0.11)}:w=${beamW}:h=${Math.floor(h * 0.78)}:color=${isFound ? hex("#10b981") : hex("#0ea5e9")}@${(0.06 + 0.04 * pulse).toFixed(3)}:t=fill`
  );

  // Zone 1 backdrop: Top frosted header + neon progress ribbon
  const headerH = Math.floor(h * 0.118); // ~226px
  parts.push(`drawbox=x=0:y=0:w=${w}:h=${headerH}:color=${hex("#071226")}@0.95:t=fill`);
  parts.push(`drawbox=x=0:y=${headerH - 2}:w=${w}:h=2:color=${hex("#38bdf8")}@0.55:t=fill`);
  // Top continuous progress ribbon
  parts.push(`drawbox=x=0:y=0:w=${w}:h=10:color=${hex("#0f172a")}@1:t=fill`);
  const topProgW = Math.max(12, Math.floor(w * Math.max(0.02, t01)));
  parts.push(
    `drawbox=x=0:y=0:w=${topProgW}:h=10:color=${isFound ? hex("#10b981") : hex("#22d3ee")}@0.95:t=fill`
  );
  parts.push(
    `drawbox=x=${Math.max(0, topProgW - 16)}:y=0:w=16:h=10:color=${hex("#fde047")}@1:t=fill`
  );

  const codeLines = isLinear
    ? ([
        "def linear_search(nums, target):",
        "    for i, x in enumerate(nums):",
        "        if x == target:",
        "            return i",
        "    return -1",
      ] as const)
    : BINARY_SEARCH_CODE;

  // Zone 2: Hero Array Cells (active range glow, crimson cut slash on eliminated cells, pulsing halo on mid)
  arr.forEach((_v, i) => {
    const L = layouts[i]!;
    const x = L.x;
    const isActive = hiSet.has(i);
    const isDim = dim.has(i);
    const fill = isActive
      ? isFound
        ? hex("#059669")
        : isCut
          ? hex("#dc2626")
          : hex("#2563eb")
      : isDim
        ? hex("#0f172a")
        : hex("#1e293b");
    const alpha = isDim ? "0.62" : "0.97";
    parts.push(`drawbox=x=${x}:y=${boardY}:w=${cellW}:h=${cellH}:color=${fill}@${alpha}:t=fill`);

    if (isDim) {
      // Eliminated crimson top cap + mid strike bar so viewers FEEL half the array cut off
      parts.push(`drawbox=x=${x}:y=${boardY}:w=${cellW}:h=5:color=${hex("#ef4444")}@0.55:t=fill`);
      parts.push(
        `drawbox=x=${x + 10}:y=${boardY + Math.floor(cellH / 2) - 2}:w=${cellW - 20}:h=4:color=${hex("#ef4444")}@0.42:t=fill`
      );
      parts.push(`drawbox=x=${x}:y=${boardY}:w=${cellW}:h=${cellH}:color=${hex("#334155")}@0.45:t=2`);
    } else if (!isActive) {
      // Active candidate inside [lo..hi]
      parts.push(`drawbox=x=${x}:y=${boardY}:w=${cellW}:h=${cellH}:color=${hex("#38bdf8")}@0.55:t=2`);
      parts.push(`drawbox=x=${x}:y=${boardY}:w=${cellW}:h=4:color=${hex("#38bdf8")}@0.7:t=fill`);
    }

    if (isActive) {
      const pad = 4 + Math.round(3 * pulse);
      const glowColor = isFound ? hex("#34d399") : isCut ? hex("#fb7185") : hex("#38bdf8");
      parts.push(
        `drawbox=x=${x - pad}:y=${boardY - pad}:w=${cellW + pad * 2}:h=${cellH + pad * 2}:color=${glowColor}@${(0.24 + 0.16 * pulse).toFixed(3)}:t=fill`
      );
      parts.push(
        `drawbox=x=${x}:y=${boardY}:w=${cellW}:h=${cellH}:color=${isFound ? hex("#6ee7b7") : hex("#93c5fd")}@1:t=4`
      );
    }

    if (changed.has(i)) {
      parts.push(
        `drawbox=x=${x - 6}:y=${boardY - 6}:w=${cellW + 12}:h=${cellH + 12}:color=${hex("#22d3ee")}@0.95:t=4`
      );
    }
  });

  // Dynamic shrinking active search-range bracket [ lo ===== hi ] directly below cell indices
  const loClamped = m.lo != null && Number.isFinite(m.lo) ? Math.max(0, Math.min(n - 1, m.lo)) : 0;
  const hiClamped =
    m.hi != null && Number.isFinite(m.hi) ? Math.max(loClamped, Math.min(n - 1, m.hi)) : n - 1;
  const bx1 = fractionalLayoutCx(layouts, loClamped) ?? layouts[0]!.cx;
  const bx2 = fractionalLayoutCx(layouts, hiClamped) ?? layouts[n - 1]!.cx;
  const brLeft = Math.max(marginX, Math.min(bx1, bx2) - Math.floor(cellW * 0.46));
  const brRight = Math.min(w - marginX, Math.max(bx1, bx2) + Math.floor(cellW * 0.46));
  const brW = Math.max(24, brRight - brLeft);
  const brY = boardY + cellH + 54;
  const brColor = isFound ? hex("#10b981") : hex("#38bdf8");
  parts.push(`drawbox=x=${brLeft}:y=${brY}:w=${brW}:h=5:color=${brColor}@0.95:t=fill`);
  parts.push(`drawbox=x=${brLeft}:y=${brY - 12}:w=5:h=22:color=${brColor}@0.95:t=fill`);
  parts.push(`drawbox=x=${brLeft + brW - 5}:y=${brY - 12}:w=5:h=22:color=${brColor}@0.95:t=fill`);

  if (monoFont && uiFont) {
    const ffUi = fontArg(uiFont);
    const ffMono = fontArg(monoFont);

    // Zone 1 Header text: Brand kicker + Title + Complexity + Step Pill
    parts.push(
      drawTextSpec(
        ffUi,
        "MATHBITS LAB · MÔ PHỎNG TRỰC TIẾP",
        `x=${marginX}:y=${Math.floor(h * 0.022)}:fontsize=24:fontcolor=0x38bdf8`,
        textWriter,
        "kicker"
      )
    );
    parts.push(
      drawTextSpec(
        ffUi,
        frame.algoName || "Binary Search",
        `x=${marginX}:y=${Math.floor(h * 0.044)}:fontsize=56:fontcolor=0xffffff`,
        textWriter,
        "algo"
      )
    );
    const stepNum = Math.min(
      frame.totalSteps || 10,
      Math.max(1, (frame.stepIndex ?? 0) + 1)
    );
    const stepTot = frame.totalSteps || 10;
    const badgeW = 210;
    const badgeX = w - marginX - badgeW;
    const badgeY = Math.floor(h * 0.028);
    parts.push(`drawbox=x=${badgeX}:y=${badgeY}:w=${badgeW}:h=54:color=${hex("#1d4ed8")}@0.48:t=fill`);
    parts.push(`drawbox=x=${badgeX}:y=${badgeY}:w=${badgeW}:h=54:color=${hex("#60a5fa")}@0.85:t=2`);
    parts.push(
      drawTextSpec(
        ffUi,
        frame.complexity || "O(log n)",
        `x=${badgeX + Math.floor(badgeW / 2)}-text_w/2:y=${badgeY + 10}:fontsize=32:fontcolor=0xbfdbfe`,
        textWriter,
        "bigO"
      )
    );
    const stepPillY = badgeY + 64;
    parts.push(`drawbox=x=${badgeX}:y=${stepPillY}:w=${badgeW}:h=38:color=${hex("#0f172a")}@0.95:t=fill`);
    parts.push(`drawbox=x=${badgeX}:y=${stepPillY}:w=${badgeW}:h=38:color=${hex("#334155")}@0.9:t=2`);
    parts.push(
      drawTextSpec(
        ffMono,
        `STEP ${String(stepNum).padStart(2, "0")}/${String(stepTot).padStart(2, "0")}`,
        `x=${badgeX + Math.floor(badgeW / 2)}-text_w/2:y=${stepPillY + 7}:fontsize=22:fontcolor=0x94a3b8`,
        textWriter,
        "stepChip"
      )
    );

    // Cell values, indices & change markers
    for (const L of layouts) {
      const v = arr[L.i]!;
      const muted = dim.has(L.i);
      parts.push(
        drawTextSpec(
          ffUi,
          String(v),
          `x=${L.cx}-text_w/2:y=${boardY + Math.floor(cellH / 2) - 22}:fontsize=40:fontcolor=${muted ? "0x475569" : "0xf8fafc"}`,
          textWriter,
          `v${L.i}`
        )
      );
      parts.push(
        `drawtext=fontfile=${ffMono}:text=${L.i}:x=${L.cx}-text_w/2:y=${boardY + cellH + 14}:fontsize=24:fontcolor=${muted ? "0x475569" : "0x94a3b8"}`
      );
      if (changed.has(L.i)) {
        parts.push(
          drawTextSpec(
            ffMono,
            "DOI",
            `x=${L.cx}-text_w/2:y=${boardY - 88}:fontsize=19:fontcolor=0x22d3ee:borderw=2:bordercolor=0x020617`,
            textWriter,
            `chg${L.i}`
          )
        );
      }
    }

    // Gliding pointers lo / hi / mid with automatic collision separation when lo == mid == hi
    const pointerY = boardY - 54;
    const rawPtrs: Array<{ name: string; cx: number; color: string; thick: number }> = [];
    const pushPtr = (idx: number | undefined, name: string, color: string, thick = 3) => {
      const cx = fractionalLayoutCx(layouts, idx);
      if (cx != null) rawPtrs.push({ name, cx, color, thick });
    };
    pushPtr(m.lo, "lo", "0x38bdf8", 3);
    pushPtr(m.mid, "mid", isFound ? "0x34d399" : "0xfacc15", 4);
    pushPtr(m.hi, "hi", "0xa78bfa", 3);

    // Offset label x cleanly when multiple pointers land on the same cell (e.g. lo=mid=hi=2)
    rawPtrs.forEach((p, idx) => {
      const peers = rawPtrs.filter((q) => Math.abs(q.cx - p.cx) < 48);
      const rank = peers.indexOf(p);
      const labelOffsetX =
        peers.length === 1
          ? 0
          : peers.length === 2
            ? rank === 0
              ? -30
              : 30
            : (rank - 1) * 44;
      const lx = Math.max(marginX + 20, Math.min(w - marginX - 20, p.cx + labelOffsetX));
      parts.push(
        `drawtext=fontfile=${ffMono}:text=${p.name}:x=${lx}-text_w/2:y=${pointerY}:fontsize=26:fontcolor=${p.color}:borderw=2:bordercolor=0x030816`
      );
      if (idx === rawPtrs.findIndex((q) => Math.abs(q.cx - p.cx) < 6)) {
        parts.push(
          `drawbox=x=${p.cx - Math.floor(p.thick / 2)}:y=${pointerY + 32}:w=${p.thick}:h=${boardY - (pointerY + 32)}:color=${p.color}@0.95:t=fill`
        );
        parts.push(`drawbox=x=${p.cx - 6}:y=${boardY - 10}:w=12:h=10:color=${p.color}@1:t=fill`);
      }
    });

    // Zone 3: High-Contrast Decision Hero Card + Live Variable Pills (y = 542..704)
    const cardX = marginX;
    const cardW = w - marginX * 2;
    const decisionY = Math.floor(h * 0.285); // ~547px
    const decisionH = 104;
    const accentColor = isFound
      ? hex("#10b981")
      : isCut
        ? hex("#f43f5e")
        : frame.label === "mid"
          ? hex("#f59e0b")
          : hex("#38bdf8");
    parts.push(
      `drawbox=x=${cardX}:y=${decisionY}:w=${cardW}:h=${decisionH}:color=${hex("#0a162c")}@0.95:t=fill`
    );
    parts.push(`drawbox=x=${cardX}:y=${decisionY}:w=8:h=${decisionH}:color=${accentColor}@1:t=fill`);
    parts.push(`drawbox=x=${cardX}:y=${decisionY}:w=${cardW}:h=${decisionH}:color=${accentColor}@0.4:t=2`);
    parts.push(
      drawTextSpec(
        ffUi,
        frame.title || "Binary Search",
        `x=${cardX + 26}:y=${decisionY + 12}:fontsize=40:fontcolor=${accentColor}`,
        textWriter,
        "decisionTitle"
      )
    );
    if (frame.caption) {
      parts.push(
        drawTextSpec(
          ffUi,
          frame.caption,
          `x=${cardX + 26}:y=${decisionY + 60}:fontsize=26:fontcolor=0xe2e8f0`,
          textWriter,
          "caption"
        )
      );
    }
    if (frame.status) {
      parts.push(
        drawTextSpec(
          ffUi,
          frame.status,
          `x=${cardX + cardW - 24}-text_w:y=${decisionY + 20}:fontsize=24:fontcolor=0x94a3b8`,
          textWriter,
          "status"
        )
      );
    }

    // 4 Live Variable Pills row (lo, mid, hi, target)
    const fmtIdx = (v: number) =>
      Math.abs(v - Math.round(v)) < 0.05 ? String(Math.round(v)) : v.toFixed(1);
    const pillY = decisionY + decisionH + 14; // ~665px
    const pillH = 48;
    const pillGap = 12;
    const pillW = Math.floor((cardW - pillGap * 3) / 4);
    const pillSpecs: Array<{ label: string; color: string; id: string }> = [
      { label: `lo = ${m.lo != null ? fmtIdx(m.lo) : "-"}`, color: "0x38bdf8", id: "pillLo" },
      { label: `mid = ${m.mid != null ? fmtIdx(m.mid) : "-"}`, color: "0xfacc15", id: "pillMid" },
      { label: `hi = ${m.hi != null ? fmtIdx(m.hi) : "-"}`, color: "0xa78bfa", id: "pillHi" },
      { label: `đích = ${m.target ?? BINARY_SEARCH_TARGET}`, color: "0x34d399", id: "pillTgt" },
    ];
    pillSpecs.forEach((p, idx) => {
      const px = cardX + idx * (pillW + pillGap);
      parts.push(`drawbox=x=${px}:y=${pillY}:w=${pillW}:h=${pillH}:color=${hex("#0b1930")}@0.95:t=fill`);
      parts.push(`drawbox=x=${px}:y=${pillY}:w=${pillW}:h=${pillH}:color=${p.color}@0.55:t=2`);
      parts.push(
        drawTextSpec(
          ffMono,
          p.label,
          `x=${px + Math.floor(pillW / 2)}-text_w/2:y=${pillY + 11}:fontsize=24:fontcolor=${p.color}`,
          textWriter,
          p.id
        )
      );
    });

    // Zone 4 — THE VIRAL DIFFERENTIATOR: LIVE SEARCH-SPACE COLLAPSE & O(n) vs O(log n) SPEED DUEL
    const arenaY = pillY + pillH + 22; // ~735px
    const arenaH = 486; // y = 735..1221
    parts.push(`drawbox=x=${cardX}:y=${arenaY}:w=${cardW}:h=${arenaH}:color=${hex("#061124")}@0.96:t=fill`);
    parts.push(`drawbox=x=${cardX}:y=${arenaY}:w=${cardW}:h=50:color=${hex("#0c1f3d")}@1:t=fill`);
    parts.push(`drawbox=x=${cardX}:y=${arenaY}:w=${cardW}:h=${arenaH}:color=${hex("#22d3ee")}@0.4:t=2`);
    parts.push(`drawbox=x=${cardX}:y=${arenaY}:w=${cardW}:h=3:color=${hex("#22d3ee")}@0.9:t=fill`);
    parts.push(
      drawTextSpec(
        ffUi,
        isLinear
          ? "SO SÁNH TRỰC TIẾP · LINEAR SCAN O(n)"
          : "KHÁC BIỆT TỐC ĐỘ · VÌ SAO CHIA ĐÔI THẮNG TUYỆT ĐỐI?",
        `x=${cardX + 20}:y=${arenaY + 12}:fontsize=25:fontcolor=0x67e8f9`,
        textWriter,
        "arenaHdr"
      )
    );

    // Sub-panel A: Live Search-Space Collapse Visualizer
    const remainingCount = Math.max(1, Math.round(hiClamped - loClamped + 1));
    const elimPct = Math.round(((n - remainingCount) / Math.max(1, n)) * 100);
    const spY = arenaY + 68;
    parts.push(
      drawTextSpec(
        ffUi,
        `KHÔNG GIAN TÌM KIẾM: CÒN ${remainingCount}/${n} Ô  ·  ĐÃ LOẠI BỎ ${elimPct}%`,
        `x=${cardX + 22}:y=${spY}:fontsize=24:fontcolor=0xf8fafc`,
        textWriter,
        "spaceLbl"
      )
    );
    const barX = cardX + 22;
    const barW = cardW - 44;
    const barY = spY + 38;
    const barH = 34;
    // Full red-tinted eliminated background
    parts.push(`drawbox=x=${barX}:y=${barY}:w=${barW}:h=${barH}:color=${hex("#7f1d1d")}@0.58:t=fill`);
    parts.push(`drawbox=x=${barX}:y=${barY}:w=${barW}:h=${barH}:color=${hex("#ef4444")}@0.45:t=2`);
    // Surviving active slice [lo..hi] physically collapsing smoothly
    const sliceX = barX + Math.floor((loClamped / n) * barW);
    const sliceW = Math.max(18, Math.floor(((hiClamped - loClamped + 1) / n) * barW));
    parts.push(
      `drawbox=x=${sliceX}:y=${barY}:w=${Math.min(barW - (sliceX - barX), sliceW)}:h=${barH}:color=${isFound ? hex("#10b981") : hex("#06b6d4")}@0.95:t=fill`
    );
    parts.push(
      `drawbox=x=${sliceX}:y=${barY}:w=${Math.min(barW - (sliceX - barX), sliceW)}:h=${barH}:color=0xffffff@0.75:t=2`
    );
    parts.push(
      drawTextSpec(
        ffUi,
        "Mỗi bước so sánh cắt phăng 50% dữ liệu thừa — tốc độ tăng theo hàm logarit!",
        `x=${cardX + 22}:y=${barY + barH + 12}:fontsize=22:fontcolor=0x94a3b8`,
        textWriter,
        "spaceSub"
      )
    );

    // Divider line
    const divY = barY + barH + 54;
    parts.push(`drawbox=x=${cardX + 20}:y=${divY}:w=${cardW - 40}:h=2:color=${hex("#1e3a5f")}@0.8:t=fill`);

    // Sub-panel B: Live Head-to-Head Race on N = 1,000,000 elements (100% mathematically accurate)
    const raceY = divY + 18;
    parts.push(
      drawTextSpec(
        ffUi,
        "CUỘC ĐUA TRÊN 1,000,000 PHẦN TỬ (BƯỚC SO SÁNH)",
        `x=${cardX + 22}:y=${raceY}:fontsize=24:fontcolor=0xfde047`,
        textWriter,
        "raceHdr"
      )
    );
    const raceEase = easeInOutCubic(Math.min(1, t01 * 1.15));
    const linearChecks = Math.max(1200, Math.round(500_000 * (0.04 + 0.96 * t01)));
    const binaryStepsLive = Math.max(1, Math.min(20, Math.round(1 + 19 * raceEase)));

    // Track 1: Linear O(n) — creeping slowly
    const tr1Y = raceY + 38;
    parts.push(
      drawTextSpec(
        ffMono,
        `Linear O(n): ${linearChecks.toLocaleString("en-US")} / 500,000 bước TB...`,
        `x=${barX}:y=${tr1Y}:fontsize=23:fontcolor=0xfca5a5`,
        textWriter,
        "linLbl"
      )
    );
    parts.push(`drawbox=x=${barX}:y=${tr1Y + 30}:w=${barW}:h=22:color=${hex("#1e293b")}@0.95:t=fill`);
    const linFillW = Math.max(16, Math.floor(barW * (0.04 + 0.24 * t01)));
    parts.push(`drawbox=x=${barX}:y=${tr1Y + 30}:w=${linFillW}:h=22:color=${hex("#ef4444")}@0.92:t=fill`);

    // Track 2: Binary O(log n) — blazing fast to ≤ 20 steps
    const tr2Y = tr1Y + 66;
    parts.push(
      drawTextSpec(
        ffMono,
        `Binary O(log n): ${binaryStepsLive} / 20 bước TỐI ĐA (log2 1M ≈ 20)`,
        `x=${barX}:y=${tr2Y}:fontsize=23:fontcolor=0x6ee7b7`,
        textWriter,
        "binLbl"
      )
    );
    parts.push(`drawbox=x=${barX}:y=${tr2Y + 30}:w=${barW}:h=22:color=${hex("#1e293b")}@0.95:t=fill`);
    const binFillW = Math.max(24, Math.floor(barW * (0.14 + 0.86 * raceEase)));
    parts.push(
      `drawbox=x=${barX}:y=${tr2Y + 30}:w=${binFillW}:h=22:color=${isFound ? hex("#10b981") : hex("#22d3ee")}@0.98:t=fill`
    );

    // Punchy Viral Callout Strip inside Arena footer
    const callY = arenaY + arenaH - 64;
    const callColor = isFound ? hex("#065f46") : hex("#1e3a8a");
    const callBorder = isFound ? hex("#34d399") : hex("#38bdf8");
    parts.push(`drawbox=x=${barX}:y=${callY}:w=${barW}:h=48:color=${callColor}@0.75:t=fill`);
    parts.push(`drawbox=x=${barX}:y=${callY}:w=${barW}:h=48:color=${callBorder}@0.9:t=2`);
    parts.push(
      drawTextSpec(
        ffUi,
        isFound
          ? `CHỐT ĐÍCH ${m.target ?? BINARY_SEARCH_TARGET} SAU 3 LẦN CHIA ĐÔI · NHANH HƠN 25,000x!`
          : "NHANH HƠN 25,000x SO VỚI QUÉT TUẦN TỰ KHI N = 1,000,000",
        `x=${barX + Math.floor(barW / 2)}-text_w/2:y=${callY + 11}:fontsize=22:fontcolor=0xffffff`,
        textWriter,
        "speedBadge"
      )
    );

    // Zone 5: Sleek 5-line Python Code Tracer (y = 1244..1632)
    const codeFile = isLinear ? "linear_search.py" : "binary_search.py";
    appendCompactCodePanel(parts, {
      w,
      h,
      codeTop: Math.floor(h * 0.65), // ~1248px
      codeH: Math.floor(h * 0.2), // ~384px -> ends at ~1632px
      fileName: codeFile,
      lines: codeLines,
      highlight1: frame.codeLine || 3,
      monoFont: ffMono,
      textWriter,
      accent: isFound ? hex("#34d399") : hex("#38bdf8"),
      maxLines: 5,
      fontSize: 34,
    });

    // Zone 6: Kinetic Bottom Telemetry Scrubber & Equalizer (y = 1656..1738, leaves y >= 1755 clear for @xnct.official)
    const scrubY = Math.floor(h * 0.865); // ~1660px
    parts.push(`drawbox=x=${cardX}:y=${scrubY}:w=${cardW}:h=66:color=${hex("#061124")}@0.92:t=fill`);
    parts.push(`drawbox=x=${cardX}:y=${scrubY}:w=${cardW}:h=66:color=${hex("#1e3a5f")}@0.75:t=2`);
    const eqBars = 20;
    const eqW = 14;
    const eqGap = 8;
    const eqStartX = cardX + 20;
    for (let b = 0; b < eqBars; b++) {
      const phase = t01 * Math.PI * 14 + b * 0.65;
      const amp = 0.25 + 0.75 * Math.abs(Math.sin(phase)) * (0.65 + 0.35 * slowWave);
      const bh = Math.max(8, Math.floor(42 * amp));
      const bx = eqStartX + b * (eqW + eqGap);
      const by = scrubY + 54 - bh;
      const barCol = b % 3 === 0 ? hex("#22d3ee") : b % 3 === 1 ? hex("#38bdf8") : hex("#818cf8");
      parts.push(`drawbox=x=${bx}:y=${by}:w=${eqW}:h=${bh}:color=${barCol}@0.9:t=fill`);
    }
    const pctText = `TIẾN ĐỘ ${String(Math.round(t01 * 100)).padStart(2, "0")}% · ${isFound ? "HOÀN TẤT" : "ĐANG CHẠY"}`;
    parts.push(
      drawTextSpec(
        ffMono,
        pctText,
        `x=${cardX + cardW - 22}-text_w:y=${scrubY + 19}:fontsize=24:fontcolor=0x93c5fd`,
        textWriter,
        "scrubPct"
      )
    );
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
  const codeTop = Math.floor(h * 0.68);
  const codeH = Math.floor(h * 0.24);
  const codeX = Math.floor(w * 0.06);
  const codeW = Math.floor(w * 0.88);
  const snippet = compactCodeWindow(BINARY_SEARCH_CODE, frame.codeLine || 3, 3);
  const codeLines = snippet.lines
    .map((row, i) => {
      const y = codeTop + 70 + i * 48;
      const active = i === snippet.focusIndex;
      const bg = active
        ? `<rect x="${codeX + 8}" y="${y - 30}" width="${codeW - 16}" height="46" rx="6" fill="#1e3a8a" opacity="0.65"/>
  <rect x="${codeX}" y="${y - 30}" width="6" height="46" fill="#38bdf8"/>`
        : "";
      const lead = row.text.match(/^( *)/)?.[1]?.length ?? 0;
      const body = row.text.slice(lead);
      return `${bg}
  <text x="${codeX + 28}" y="${y}" fill="${active ? "#93c5fd" : "#64748b"}" font-size="24" font-family="Consolas, monospace">${row.ln}</text>
  <text x="${codeX + 70 + lead * 12}" y="${y}" fill="${active ? "#f8fafc" : "#cbd5e1"}" font-size="32" font-family="Consolas, monospace">${escXml(body)}</text>`;
    })
    .join("\n  ");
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
  <rect x="${codeX}" y="${codeTop}" width="${codeW}" height="${codeH}" rx="18" fill="#020617" opacity="0.96"/>
  <rect x="${codeX}" y="${codeTop}" width="${codeW}" height="3" fill="#38bdf8" opacity="0.5"/>
  <circle cx="${codeX + 28}" cy="${codeTop + 28}" r="6" fill="#ef4444"/>
  <circle cx="${codeX + 48}" cy="${codeTop + 28}" r="6" fill="#eab308"/>
  <circle cx="${codeX + 68}" cy="${codeTop + 28}" r="6" fill="#22c55e"/>
  <text x="${codeX + 92}" y="${codeTop + 34}" fill="#94a3b8" font-size="24" font-family="Arial">binary_search.py</text>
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
    `drawbox=x=0:y=${Math.floor(h * 0.12) - 2}:w=${w}:h=2:color=${hex("#38bdf8")}@0.45:t=fill`,
  ];
  buckets.forEach((b, i) => {
    const x = marginX + i * (bw + gap);
    const fill = hi.has(i) ? hex("#1d4ed8") : hex("#111827");
    parts.push(`drawbox=x=${x}:y=${top}:w=${bw}:h=${bh}:color=${fill}@0.95:t=fill`);
    if (hi.has(i)) {
      parts.push(
        `drawbox=x=${x - 4}:y=${top - 4}:w=${bw + 8}:h=${bh + 8}:color=${hex("#38bdf8")}@0.2:t=fill`
      );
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

function isSearchBoardAlgo(algoName?: string): boolean {
  return /^(binary search|linear search)$/i.test(String(algoName || "").trim());
}

function conceptCodeFor(frame: BoardFrame): { file: string; lines: readonly string[] } {
  const name = String(frame.algoName || "").toLowerCase();
  const label = String(frame.label || "").toLowerCase();
  if (name.includes("stack") || label === "stack") {
    return {
      file: "stack.py",
      lines: [
        "stack = []",
        "stack.append(x)  # push",
        "top = stack[-1]",
        "x = stack.pop()  # LIFO",
      ],
    };
  }
  if (name.includes("queue") || label === "queue") {
    return {
      file: "queue.py",
      lines: [
        "from collections import deque",
        "q = deque()",
        "q.append(x)     # enqueue",
        "x = q.popleft()  # FIFO",
      ],
    };
  }
  if (name.includes("linked")) {
    return {
      file: "linked_list.py",
      lines: [
        "cur = head",
        "while cur:",
        "    visit(cur.val)",
        "    cur = cur.next",
      ],
    };
  }
  if (name.includes("recursion")) {
    return {
      file: "recursion.py",
      lines: [
        "def fact(n):",
        "    if n <= 1:",
        "        return 1",
        "    return n * fact(n - 1)",
      ],
    };
  }
  if (name === "array") {
    return {
      file: "array.py",
      lines: [
        "a = [5, 2, 8, 1, 4]",
        "x = a[i]      # O(1)",
        "a[i] = y",
        "# index trực tiếp, không duyệt",
      ],
    };
  }
  if (name.includes("big o")) {
    return {
      file: "big_o.py",
      lines: [
        "# O(1)  — 1 bước, không phụ thuộc n",
        "# O(log n) — chia đôi",
        "# O(n)  — tuyến tính",
        "# O(n²) — vòng lồng vòng",
      ],
    };
  }
  if (name.includes("gradient")) {
    return {
      file: "gradient_descent.py",
      lines: [
        "def gd(f, x, lr, steps):",
        "    for _ in range(steps):",
        "        g = grad(f, x)   # dao ham",
        "        x = x - lr * g   # nguoc grad",
        "        if abs(g) < eps:",
        "            break",
        "    return x",
      ],
    };
  }
  return {
    file: "concept.py",
    lines: [
      "# trạng thái thuật toán",
      "state = f(t)",
      "highlight = active",
      "# xem board phía trên",
    ],
  };
}

/** Equal cells for Stack/List/Recursion/Array/BigO — never Binary Search chrome. */
export function buildConceptCellsLavfi(
  w: number,
  h: number,
  frame: BoardFrame,
  fontFile?: string | null,
  textWriter?: DrawTextWriter
): string {
  const arr = frame.array.length ? frame.array : [...DEMO_ARRAY];
  const marginX = Math.floor(w * 0.06);
  const boardY = Math.floor(h * 0.18);
  const cellH = Math.max(80, Math.min(112, Math.floor(h * 0.058)));
  const gap = Math.max(6, Math.floor(w * 0.012));
  const usable = w - marginX * 2 - gap * Math.max(0, arr.length - 1);
  const cellW = Math.max(48, Math.floor(usable / Math.max(1, arr.length)));
  const hi = new Set(frame.highlight || []);
  const dim = new Set(frame.dim || []);
  const font = fontFile || resolveDrawFont();
  const parts: string[] = [
    `drawbox=x=0:y=0:w=${w}:h=${Math.floor(h * 0.12)}:color=${hex("#020617")}@0.5:t=fill`,
    `drawbox=x=0:y=${Math.floor(h * 0.12) - 2}:w=${w}:h=2:color=${hex("#38bdf8")}@0.45:t=fill`,
  ];
  const code = conceptCodeFor(frame);
  const layouts: Array<{ cx: number }> = [];

  arr.forEach((v, i) => {
    const x = marginX + i * (cellW + gap);
    const cx = x + Math.floor(cellW / 2);
    layouts.push({ cx });
    const fill = hi.has(i) ? hex("#3b82f6") : dim.has(i) ? hex("#1f2937") : hex("#374151");
    const alpha = dim.has(i) && !hi.has(i) ? "0.45" : "0.95";
    parts.push(`drawbox=x=${x}:y=${boardY}:w=${cellW}:h=${cellH}:color=${fill}@${alpha}:t=fill`);
    if (hi.has(i)) {
      parts.push(
        `drawbox=x=${x - 3}:y=${boardY - 3}:w=${cellW + 6}:h=${cellH + 6}:color=${hex("#38bdf8")}@0.22:t=fill`
      );
      parts.push(
        `drawbox=x=${x}:y=${boardY}:w=${cellW}:h=${cellH}:color=${hex("#93c5fd")}@1:t=4`
      );
    }
  });
  // Glide tip under active cursor when markers.mid / cursorX is fractional.
  {
    const tip = fractionalLayoutCx(layouts, frame.cursorX ?? frame.markers?.mid);
    if (tip != null) {
      parts.push(`drawbox=x=${tip - 5}:y=${boardY + cellH + 4}:w=10:h=10:color=${hex("#38bdf8")}@1:t=fill`);
      parts.push(
        `drawbox=x=${tip - 1}:y=${boardY - 28}:w=3:h=28:color=${hex("#38bdf8")}@0.75:t=fill`
      );
    }
  }

  if (font) {
    const ff = fontArg(font);
    parts.push(
      drawTextSpec(
        ff,
        frame.algoName || "Concept",
        `x=${marginX}:y=${Math.floor(h * 0.04)}:fontsize=48:fontcolor=0xffffff`,
        textWriter,
        "algo"
      )
    );
    const badgeW = 200;
    const badgeX = w - marginX - badgeW;
    const badgeY = Math.floor(h * 0.035);
    parts.push(`drawbox=x=${badgeX}:y=${badgeY}:w=${badgeW}:h=52:color=${hex("#1d4ed8")}@0.35:t=fill`);
    parts.push(
      drawTextSpec(
        ff,
        frame.complexity || "—",
        `x=${badgeX + 100}-text_w/2:y=${badgeY + 12}:fontsize=26:fontcolor=0x93c5fd`,
        textWriter,
        "bigO"
      )
    );
    arr.forEach((v, i) => {
      const x = marginX + i * (cellW + gap);
      const cx = x + Math.floor(cellW / 2);
      const muted = dim.has(i) && !hi.has(i);
      parts.push(
        drawTextSpec(
          ff,
          String(v),
          `x=${cx}-text_w/2:y=${boardY + Math.floor(cellH / 2) - 16}:fontsize=32:fontcolor=${muted ? "0x6b7280" : "0xf9fafb"}`,
          textWriter,
          `v${i}`
        )
      );
      parts.push(
        `drawtext=fontfile=${ff}:text=${i}:x=${cx}-text_w/2:y=${boardY + cellH + 12}:fontsize=22:fontcolor=0x6b7280`
      );
    });
    if (frame.status) {
      parts.push(
        drawTextSpec(
          ff,
          frame.status,
          `x=(w-text_w)/2:y=${boardY + cellH + 56}:fontsize=30:fontcolor=0x38bdf8`,
          textWriter,
          "status"
        )
      );
    }
    if (frame.caption) {
      parts.push(
        drawTextSpec(
          ff,
          frame.caption.slice(0, 64),
          `x=(w-text_w)/2:y=${boardY + cellH + 100}:fontsize=26:fontcolor=0xcbd5e1`,
          textWriter,
          "caption"
        )
      );
    }
    appendCompactCodePanel(parts, {
      w,
      h,
      codeTop: Math.floor(h * 0.68),
      codeH: Math.floor(h * 0.24),
      fileName: code.file,
      lines: code.lines,
      highlight1: typeof frame.codeLine === "number" ? frame.codeLine : 2,
      monoFont: ff,
      textWriter,
      fontSize: 32,
    });
  }
  return parts.join(",");
}

export function buildConceptCellsSvg(w: number, h: number, frame: VizFrame): string {
  const arr = frame.array.length ? frame.array : [...DEMO_ARRAY];
  const marginX = Math.floor(w * 0.06);
  const boardY = Math.floor(h * 0.18);
  const cellH = Math.max(80, Math.min(112, Math.floor(h * 0.058)));
  const gap = Math.max(6, Math.floor(w * 0.012));
  const usable = w - marginX * 2 - gap * Math.max(0, arr.length - 1);
  const cellW = Math.max(48, Math.floor(usable / Math.max(1, arr.length)));
  const hi = new Set(frame.highlight || []);
  const dim = new Set(frame.dim || []);
  const code = conceptCodeFor(frame);
  const cells = arr
    .map((v, i) => {
      const x = marginX + i * (cellW + gap);
      const fill = hi.has(i) ? "#3b82f6" : dim.has(i) ? "#1f2937" : "#374151";
      return `<rect x="${x}" y="${boardY}" width="${cellW}" height="${cellH}" rx="8" fill="${fill}"/>
  <text x="${x + cellW / 2}" y="${boardY + cellH / 2 + 10}" text-anchor="middle" fill="#f9fafb" font-size="30" font-family="Arial">${v}</text>
  <text x="${x + cellW / 2}" y="${boardY + cellH + 24}" text-anchor="middle" fill="#6b7280" font-size="20" font-family="Arial">${i}</text>`;
    })
    .join("\n");
  const codeTop = Math.floor(h * 0.68);
  const snippet = compactCodeWindow(
    code.lines,
    typeof frame.codeLine === "number" ? frame.codeLine : 2,
    3
  );
  const codeBlock = snippet.lines
    .map((row, i) => {
      const y = codeTop + 70 + i * 48;
      const active = i === snippet.focusIndex;
      const lead = row.text.match(/^( *)/)?.[1]?.length ?? 0;
      const body = row.text.slice(lead);
      const bg = active
        ? `<rect x="${marginX + 8}" y="${y - 30}" width="${w - marginX * 2 - 16}" height="46" rx="6" fill="#1e3a8a" opacity="0.65"/>`
        : "";
      return `${bg}
  <text x="${marginX + 28}" y="${y}" fill="${active ? "#93c5fd" : "#64748b"}" font-size="22" font-family="Consolas,monospace">${row.ln}</text>
  <text x="${marginX + 70 + lead * 12}" y="${y}" fill="${active ? "#f8fafc" : "#cbd5e1"}" font-size="30" font-family="Consolas,monospace">${body
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")}</text>`;
    })
    .join("\n");
  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">
  <rect width="${w}" height="${h}" fill="#000000"/>
  <text x="${marginX}" y="64" fill="#ffffff" font-size="44" font-family="Arial" font-weight="700">${frame.algoName || "Concept"}</text>
  <text x="${w - marginX - 100}" y="60" text-anchor="middle" fill="#93c5fd" font-size="24" font-family="Arial">${frame.complexity || "—"}</text>
  ${cells}
  <text x="${w / 2}" y="${boardY + cellH + 56}" text-anchor="middle" fill="#38bdf8" font-size="28" font-family="Arial">${frame.status || ""}</text>
  <text x="${w / 2}" y="${boardY + cellH + 96}" text-anchor="middle" fill="#cbd5e1" font-size="22" font-family="Arial">${(frame.caption || "").slice(0, 64)}</text>
  <rect x="${marginX}" y="${codeTop}" width="${w - marginX * 2}" height="${Math.floor(h * 0.24)}" rx="12" fill="#020617" opacity="0.96"/>
  <text x="${marginX + 24}" y="${codeTop + 32}" fill="#94a3b8" font-size="22" font-family="Arial">${code.file}</text>
  ${codeBlock}
</svg>`;
}

const GRAPH_NODE_POS: Array<{ x: number; y: number; label: string }> = [
  { x: 0.5, y: 0.2, label: "A" },
  { x: 0.28, y: 0.32, label: "B" },
  { x: 0.72, y: 0.32, label: "C" },
  { x: 0.16, y: 0.44, label: "D" },
  { x: 0.4, y: 0.44, label: "E" },
];
const GRAPH_EDGES: Array<[number, number]> = [
  [0, 1],
  [0, 2],
  [1, 3],
  [1, 4],
];

const BFS_CODE = [
  "def bfs(start):",
  "    q = deque([start])",
  "    seen = {start}",
  "    while q:",
  "        u = q.popleft()",
  "        for v in nbrs(u):",
  "            if v not in seen:",
  "                seen.add(v)",
  "                q.append(v)",
] as const;

const DFS_CODE = [
  "def dfs(start):",
  "    st = [start]",
  "    seen = {start}",
  "    while st:",
  "        u = st.pop()",
  "        for v in nbrs(u):",
  "            if v not in seen:",
  "                seen.add(v)",
  "                st.append(v)",
] as const;

function drawEdgeBoxes(
  parts: string[],
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  color: string
): void {
  // Orthogonal connector (HV) — lavfi has no diagonal line primitive.
  const mx = Math.round((x1 + x2) / 2);
  const yTop = Math.min(y1, y2);
  const yBot = Math.max(y1, y2);
  const xLeft = Math.min(x1, mx);
  const xRight = Math.max(x1, mx);
  parts.push(
    `drawbox=x=${xLeft}:y=${y1 - 1}:w=${Math.max(2, xRight - xLeft)}:h=3:color=${color}@0.55:t=fill`
  );
  parts.push(
    `drawbox=x=${mx - 1}:y=${yTop}:w=3:h=${Math.max(2, yBot - yTop)}:color=${color}@0.55:t=fill`
  );
  const x2Left = Math.min(mx, x2);
  const x2Right = Math.max(mx, x2);
  parts.push(
    `drawbox=x=${x2Left}:y=${y2 - 1}:w=${Math.max(2, x2Right - x2Left)}:h=3:color=${color}@0.55:t=fill`
  );
}

/** Visit strength for graph nodes — prefers continuous `heights` during morph. */
function graphVisitStrength(frame: BoardFrame, i: number): number {
  const h = frame.heights?.[i];
  if (h != null && Number.isFinite(h)) return Math.max(0, h);
  return Math.max(0, frame.array[i] ?? 0);
}

/** How far the board is mid-morph (0 at keyframes) — drives pulse rings for freezedetect. */
function graphMorphEnergy(frame: BoardFrame): number {
  if (!frame.heights || frame.heights.length !== frame.array.length) return 0;
  let e = 0;
  for (let i = 0; i < frame.array.length; i++) {
    e += Math.abs((frame.heights[i] ?? 0) - (frame.array[i] ?? 0));
  }
  return Math.min(1, e);
}

/** Tree board + queue/stack strip + BFS/DFS code (not Binary Search cells). */
export function buildGraphBoardLavfi(
  w: number,
  h: number,
  frame: BoardFrame,
  fontFile?: string | null,
  textWriter?: DrawTextWriter
): string {
  const font = fontFile || resolveDrawFont();
  const parts: string[] = [
    `drawbox=x=0:y=0:w=${w}:h=${Math.floor(h * 0.11)}:color=${hex("#020617")}@0.55:t=fill`,
    `drawbox=x=0:y=${Math.floor(h * 0.11) - 2}:w=${w}:h=2:color=${hex("#38bdf8")}@0.5:t=fill`,
  ];
  const hi = new Set(frame.highlight || []);
  const dim = new Set(frame.dim || []);
  const frontier = new Set(frame.frontier || []);
  const morph = Math.max(
    graphMorphEnergy(frame),
    frame.cursorX != null && Number.isFinite(frame.cursorX) ? Number(frame.cursorX) : 0
  );
  const isDfs = /dfs/i.test(frame.algoName || "") || frame.label === "dfs";
  const codeLines = isDfs ? DFS_CODE : BFS_CODE;
  const nodeR = Math.max(36, Math.floor(w * 0.048));
  // Frontier strip (queue FIFO / stack LIFO) — derived from frame.frontier only.
  const frontierIds = [...frontier];
  const stripY = Math.floor(h * 0.575);
  const stripLabel = isDfs ? "STACK LIFO" : "QUEUE FIFO";
  const cellW = Math.max(56, Math.floor(w * 0.07));
  const cellH = Math.max(44, Math.floor(h * 0.028));
  const stripX0 = Math.floor(w * 0.08);
  if (font) {
    const ffStrip = fontArg(font);
    parts.push(
      drawTextSpec(
        ffStrip,
        stripLabel,
        `x=${stripX0}:y=${stripY - 36}:fontsize=26:fontcolor=0x94a3b8`,
        textWriter,
        "fstrip"
      )
    );
  }
  for (let fi = 0; fi < Math.max(frontierIds.length, 1); fi++) {
    const id = frontierIds[fi];
    const x = stripX0 + fi * (cellW + 10);
    const fill =
      id == null
        ? hex("#0f172a")
        : hi.has(id)
          ? hex("#2563eb")
          : hex("#1e3a5f");
    parts.push(
      `drawbox=x=${x}:y=${stripY}:w=${cellW}:h=${cellH}:color=${fill}@0.95:t=fill`
    );
    if (id != null && font) {
      const ffCell = fontArg(font);
      const lab = GRAPH_NODE_POS[id]?.label || String(id);
      parts.push(
        drawTextSpec(
          ffCell,
          lab,
          `x=${x + Math.floor(cellW / 2)}-text_w/2:y=${stripY + Math.floor(cellH / 2) - 12}:fontsize=28:fontcolor=0xf8fafc`,
          textWriter,
          `fc${fi}`
        )
      );
    }
  }

  // Fat scrub under the tree — must stay visible after freezedetect's 270×480 downscale.
  const scrubTrackY = Math.floor(h * 0.625);
  const scrubX0 = Math.floor(w * 0.08);
  const scrubW = Math.floor(w * 0.84);
  const scrubH = 28;
  const scrubT = Math.max(0, Math.min(1, frame.cursorX ?? morph));
  const scrubFill = Math.max(scrubH, Math.floor(scrubW * scrubT));
  const thumbW = 36;
  const thumbX = Math.min(scrubX0 + scrubW - thumbW, Math.max(scrubX0, scrubX0 + scrubFill - Math.floor(thumbW / 2)));
  parts.push(
    `drawbox=x=${scrubX0}:y=${scrubTrackY}:w=${scrubW}:h=${scrubH}:color=${hex("#1e293b")}@0.95:t=fill`
  );
  parts.push(
    `drawbox=x=${scrubX0}:y=${scrubTrackY}:w=${scrubFill}:h=${scrubH}:color=${hex("#38bdf8")}@0.9:t=fill`
  );
  parts.push(
    `drawbox=x=${thumbX}:y=${scrubTrackY - 10}:w=${thumbW}:h=${scrubH + 20}:color=${hex("#e0f2fe")}@1:t=fill`
  );

  const centers = GRAPH_NODE_POS.map((p) => ({
    cx: Math.floor(w * p.x),
    cy: Math.floor(h * p.y),
    label: p.label,
  }));

  for (const [a, b] of GRAPH_EDGES) {
    const A = centers[a]!;
    const B = centers[b]!;
    const lit =
      hi.has(a) ||
      hi.has(b) ||
      frontier.has(a) ||
      frontier.has(b) ||
      (dim.has(a) && dim.has(b));
    // Morph brightens traversal edges so consecutive frames differ in luma.
    const edgeColor = lit
      ? morph > 0.05
        ? hex("#7dd3fc")
        : hex("#64748b")
      : hex("#334155");
    drawEdgeBoxes(parts, A.cx, A.cy, B.cx, B.cy, edgeColor);
  }

  centers.forEach((c, i) => {
    const active = hi.has(i);
    const strength = graphVisitStrength(frame, i);
    const visited = dim.has(i) || strength > 0.02;
    const fill = active ? hex("#3b82f6") : visited ? hex("#1e3a5f") : hex("#1f2937");
    const alpha =
      active || strength > 0.02
        ? (0.55 + 0.4 * Math.min(1, strength > 1 ? 1 : Math.max(strength, 0.2))).toFixed(2)
        : dim.has(i)
          ? "0.55"
          : "0.95";
    // Pulse ring grows during height morph so freezedetect sees continuous motion.
    const ringPad = active
      ? Math.floor(6 + 22 * morph + 10 * Math.min(1, Math.abs(strength - Math.round(strength)) * 2))
      : frontier.has(i)
        ? Math.floor(4 + 10 * morph)
        : 0;
    const x = c.cx - nodeR;
    const y = c.cy - nodeR;
    const d = nodeR * 2;
    parts.push(`drawbox=x=${x}:y=${y}:w=${d}:h=${d}:color=${fill}@${alpha}:t=fill`);
    if (ringPad > 0) {
      const glow = active ? hex("#38bdf8") : hex("#22d3ee");
      parts.push(
        `drawbox=x=${x - ringPad}:y=${y - ringPad}:w=${d + ringPad * 2}:h=${d + ringPad * 2}:color=${glow}@0.22:t=fill`
      );
      parts.push(
        `drawbox=x=${x}:y=${y}:w=${d}:h=${d}:color=${active ? hex("#93c5fd") : hex("#67e8f9")}@1:t=${active ? 4 : 3}`
      );
    }
  });

  if (font) {
    const ff = fontArg(font);
    parts.push(
      drawTextSpec(
        ff,
        frame.algoName || (isDfs ? "DFS" : "BFS"),
        `x=${Math.floor(w * 0.06)}:y=${Math.floor(h * 0.032)}:fontsize=56:fontcolor=0xffffff`,
        textWriter,
        "algo"
      )
    );
    const badgeW = 200;
    const badgeX = w - Math.floor(w * 0.06) - badgeW;
    const badgeY = Math.floor(h * 0.03);
    parts.push(`drawbox=x=${badgeX}:y=${badgeY}:w=${badgeW}:h=56:color=${hex("#1d4ed8")}@0.35:t=fill`);
    parts.push(
      drawTextSpec(
        ff,
        frame.complexity || "O(V+E)",
        `x=${badgeX + 100}-text_w/2:y=${badgeY + 14}:fontsize=30:fontcolor=0x93c5fd`,
        textWriter,
        "bigO"
      )
    );

    centers.forEach((c, i) => {
      const muted = dim.has(i) && !hi.has(i);
      parts.push(
        drawTextSpec(
          ff,
          c.label,
          `x=${c.cx}-text_w/2:y=${c.cy - 14}:fontsize=34:fontcolor=${muted ? "0x94a3b8" : "0xf8fafc"}`,
          textWriter,
          `gn${i}`
        )
      );
      const ord = Math.round(graphVisitStrength(frame, i));
      if (ord > 0) {
        parts.push(
          drawTextSpec(
            ff,
            String(ord),
            `x=${c.cx}-text_w/2:y=${c.cy + nodeR + 8}:fontsize=22:fontcolor=0x38bdf8`,
            textWriter,
            `go${i}`
          )
        );
      }
    });

    if (frame.status) {
      parts.push(
        drawTextSpec(
          ff,
          frame.status,
          `x=(w-text_w)/2:y=${Math.floor(h * 0.505)}:fontsize=34:fontcolor=0x38bdf8`,
          textWriter,
          "status"
        )
      );
    }
    if (frame.caption) {
      parts.push(
        drawTextSpec(
          ff,
          frame.caption.slice(0, 58),
          `x=(w-text_w)/2:y=${Math.floor(h * 0.538)}:fontsize=26:fontcolor=0xcbd5e1`,
          textWriter,
          "caption"
        )
      );
    }

    appendCompactCodePanel(parts, {
      w,
      h,
      codeTop: Math.floor(h * 0.68),
      codeH: Math.floor(h * 0.24),
      fileName: isDfs ? "dfs.py" : "bfs.py",
      lines: codeLines,
      highlight1:
        typeof frame.codeLine === "number" && Number.isFinite(frame.codeLine)
          ? frame.codeLine
          : 4,
      monoFont: ff,
      textWriter,
      fontSize: 34,
    });
  }
  return parts.join(",");
}

export function buildGraphBoardSvg(w: number, h: number, frame: VizFrame): string {
  const hi = new Set(frame.highlight || []);
  const dim = new Set(frame.dim || []);
  const frontier = new Set(frame.frontier || []);
  const morph = graphMorphEnergy(frame);
  const isDfs = /dfs/i.test(frame.algoName || "") || frame.label === "dfs";
  const codeLines = isDfs ? DFS_CODE : BFS_CODE;
  const nodeR = Math.max(36, Math.floor(w * 0.048));
  const centers = GRAPH_NODE_POS.map((p) => ({
    cx: Math.floor(w * p.x),
    cy: Math.floor(h * p.y),
    label: p.label,
  }));
  // Frontier strip (queue FIFO / stack LIFO) — parity with lavfi board; from frame.frontier only.
  const frontierIds = [...frontier];
  const stripY = Math.floor(h * 0.575);
  const stripLabel = isDfs ? "STACK LIFO" : "QUEUE FIFO";
  const cellW = Math.max(56, Math.floor(w * 0.07));
  const cellH = Math.max(44, Math.floor(h * 0.028));
  const stripX0 = Math.floor(w * 0.08);
  const stripCells = Array.from({ length: Math.max(frontierIds.length, 1) }, (_, fi) => {
    const id = frontierIds[fi];
    const x = stripX0 + fi * (cellW + 10);
    const fill = id == null ? "#0f172a" : hi.has(id) ? "#2563eb" : "#1e3a5f";
    const lab =
      id != null ? GRAPH_NODE_POS[id]?.label || String(id) : "";
    return `<rect x="${x}" y="${stripY}" width="${cellW}" height="${cellH}" rx="8" fill="${fill}" opacity="0.95"/>${
      lab
        ? `<text x="${x + cellW / 2}" y="${stripY + Math.floor(cellH * 0.72)}" text-anchor="middle" fill="#f8fafc" font-size="28" font-family="Arial">${lab}</text>`
        : ""
    }`;
  }).join("");
  const frontierStrip = `<text x="${stripX0}" y="${stripY - 16}" fill="#94a3b8" font-size="26" font-family="Arial">${stripLabel}</text>${stripCells}`;
  const scrubTrackY = Math.floor(h * 0.625);
  const scrubX0 = Math.floor(w * 0.08);
  const scrubW = Math.floor(w * 0.84);
  const scrubH = 28;
  const scrubT = Math.max(0, Math.min(1, frame.cursorX ?? morph));
  const scrubFill = Math.max(scrubH, Math.floor(scrubW * scrubT));
  const thumbW = 36;
  const thumbX = Math.min(scrubX0 + scrubW - thumbW, Math.max(scrubX0, scrubX0 + scrubFill - Math.floor(thumbW / 2)));
  const scrub = `<rect x="${scrubX0}" y="${scrubTrackY}" width="${scrubW}" height="${scrubH}" fill="#1e293b" opacity="0.95"/>
  <rect x="${scrubX0}" y="${scrubTrackY}" width="${scrubFill}" height="${scrubH}" fill="#38bdf8" opacity="0.9"/>
  <rect x="${thumbX}" y="${scrubTrackY - 10}" width="${thumbW}" height="${scrubH + 20}" fill="#e0f2fe" opacity="1"/>`;
  const edges = GRAPH_EDGES.map(([a, b]) => {
    const A = centers[a]!;
    const B = centers[b]!;
    const lit = hi.has(a) || hi.has(b) || frontier.has(a) || frontier.has(b);
    const stroke = lit ? (morph > 0.05 ? "#7dd3fc" : "#64748b") : "#334155";
    return `<path d="M${A.cx} ${A.cy} H${Math.round((A.cx + B.cx) / 2)} V${B.cy} H${B.cx}" fill="none" stroke="${stroke}" stroke-width="${lit ? 4 : 3}"/>`;
  }).join("\n");
  const nodes = centers
    .map((c, i) => {
      const active = hi.has(i);
      const strength = graphVisitStrength(frame, i);
      const visited = dim.has(i) || strength > 0.02;
      const fill = active ? "#3b82f6" : visited ? "#1e3a5f" : "#1f2937";
      const ord = Math.round(strength);
      const ringPad = active
        ? Math.floor(6 + 22 * morph)
        : frontier.has(i)
          ? Math.floor(4 + 10 * morph)
          : 0;
      const glow =
        ringPad > 0
          ? `<rect x="${c.cx - nodeR - ringPad}" y="${c.cy - nodeR - ringPad}" width="${nodeR * 2 + ringPad * 2}" height="${nodeR * 2 + ringPad * 2}" rx="18" fill="${active ? "#38bdf8" : "#22d3ee"}" opacity="0.22"/>`
          : "";
      return `${glow}<rect x="${c.cx - nodeR}" y="${c.cy - nodeR}" width="${nodeR * 2}" height="${nodeR * 2}" rx="16" fill="${fill}" ${active || frontier.has(i) ? `stroke="${active ? "#93c5fd" : "#67e8f9"}" stroke-width="${active ? 4 : 3}"` : ""}/>
  <text x="${c.cx}" y="${c.cy + 10}" text-anchor="middle" fill="#f8fafc" font-size="32" font-family="Consolas,monospace">${c.label}</text>
  ${ord > 0 ? `<text x="${c.cx}" y="${c.cy + nodeR + 22}" text-anchor="middle" fill="#38bdf8" font-size="20" font-family="Arial">${ord}</text>` : ""}`;
    })
    .join("\n");
  const panelX = Math.floor(w * 0.06);
  const panelY = Math.floor(h * 0.68);
  const panelW = w - panelX * 2;
  const panelH = Math.floor(h * 0.24);
  const snippet = compactCodeWindow(
    codeLines,
    typeof frame.codeLine === "number" && Number.isFinite(frame.codeLine) ? frame.codeLine : 4,
    3
  );
  const code = snippet.lines
    .map((row, i) => {
      const y = panelY + 70 + i * 48;
      const active = i === snippet.focusIndex;
      const lead = row.text.match(/^( *)/)?.[1]?.length ?? 0;
      const body = row.text.slice(lead);
      const bg = active
        ? `<rect x="${panelX + 8}" y="${y - 30}" width="${panelW - 16}" height="46" fill="#1e3a8a" opacity="0.65"/>`
        : "";
      return `${bg}<text x="${panelX + 28}" y="${y}" fill="${active ? "#93c5fd" : "#64748b"}" font-size="22" font-family="Consolas,monospace">${row.ln}</text>
  <text x="${panelX + 70 + lead * 12}" y="${y}" fill="${active ? "#f8fafc" : "#cbd5e1"}" font-size="30" font-family="Consolas,monospace">${body
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")}</text>`;
    })
    .join("\n");
  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">
  <rect width="${w}" height="${h}" fill="#000000"/>
  <text x="${Math.floor(w * 0.06)}" y="70" fill="#ffffff" font-size="48" font-family="Arial" font-weight="700">${frame.algoName || (isDfs ? "DFS" : "BFS")}</text>
  <text x="${w - Math.floor(w * 0.06) - 90}" y="66" text-anchor="middle" fill="#93c5fd" font-size="26" font-family="Arial">${frame.complexity || "O(V+E)"}</text>
  ${edges}
  ${nodes}
  <text x="${w / 2}" y="${Math.floor(h * 0.52)}" text-anchor="middle" fill="#38bdf8" font-size="28" font-family="Arial">${frame.status || ""}</text>
  <text x="${w / 2}" y="${Math.floor(h * 0.555)}" text-anchor="middle" fill="#cbd5e1" font-size="22" font-family="Arial">${(frame.caption || "").slice(0, 64)}</text>
  ${frontierStrip}
  ${scrub}
  <rect x="${panelX}" y="${panelY}" width="${panelW}" height="${panelH}" rx="12" fill="#0f172a" opacity="0.92"/>
  <text x="${panelX + 24}" y="${panelY + 36}" fill="#94a3b8" font-size="24" font-family="Arial">${isDfs ? "dfs.py" : "bfs.py"}</text>
  ${code}
</svg>`;
}

/**
 * Signature Gradient Descent board — continuous ball on a loss valley (not hop-bar teaching).
 * Built for TikTok pacing: glow cursor, live loss HUD, direction cue, code that matches.
 */
export function buildGradientBoardLavfi(
  w: number,
  h: number,
  frame: BoardFrame,
  fontFile?: string | null,
  textWriter?: DrawTextWriter,
  uiFontFile?: string | null
): string {
  const arr = frame.array.length ? frame.array : [10, 5, 2, 1, 2, 5, 10, 17, 26];
  const max = Math.max(...arr.map((v) => Math.abs(v)), 1);
  const marginX = Math.floor(w * 0.07);
  const marginTop = Math.floor(h * 0.18);
  const marginBottom = Math.floor(h * 0.36);
  const areaH = Math.max(80, h - marginTop - marginBottom);
  const gap = Math.max(6, Math.floor(w * 0.012));
  const usable = w - marginX * 2 - gap * (arr.length - 1);
  const barW = Math.max(12, Math.floor(usable / arr.length));
  const font = fontFile || resolveDrawFont();
  const uiFont = uiFontFile || font;
  const parts: string[] = [
    `drawbox=x=0:y=0:w=${w}:h=${h}:color=${hex("#020617")}@1:t=fill`,
    `drawbox=x=0:y=0:w=${w}:h=${Math.floor(h * 0.14)}:color=${hex("#0f172a")}@0.98:t=fill`,
    `drawbox=x=0:y=${Math.floor(h * 0.14) - 3}:w=${w}:h=3:color=${hex("#22d3ee")}@0.55:t=fill`,
  ];

  const layouts: Array<{ i: number; x: number; y: number; bh: number; cx: number; top: number }> = [];
  arr.forEach((v, i) => {
    const bh = Math.max(16, Math.floor((Math.abs(v) / max) * areaH));
    const x = marginX + i * (barW + gap);
    const y = marginTop + areaH - bh;
    const dist = Math.abs(i - 3);
    const cool = dist <= 1 ? hex("#0ea5e9") : dist <= 3 ? hex("#1e3a5f") : hex("#1e293b");
    parts.push(`drawbox=x=${x}:y=${y}:w=${barW}:h=${bh}:color=${cool}@0.92:t=fill`);
    // Soft top cap — reads as a continuous ridge, not raw spreadsheet bars.
    parts.push(
      `drawbox=x=${x}:y=${y}:w=${barW}:h=${Math.max(4, Math.floor(barW * 0.22))}:color=${hex("#38bdf8")}@0.35:t=fill`
    );
    layouts.push({ i, x, y, bh, cx: x + Math.floor(barW / 2), top: y });
  });

  const cursor =
    frame.cursorX != null && Number.isFinite(frame.cursorX)
      ? frame.cursorX
      : frame.markers?.mid != null
        ? frame.markers.mid
        : 0;
  const clamped = Math.max(0, Math.min(arr.length - 1, cursor));
  const i0 = Math.floor(clamped);
  const i1 = Math.min(arr.length - 1, i0 + 1);
  const frac = clamped - i0;
  const L0 = layouts[i0]!;
  const L1 = layouts[i1]!;
  const ballCx = Math.round(L0.cx + (L1.cx - L0.cx) * frac);
  const ballTop = Math.round(L0.top + (L1.top - L0.top) * frac);
  const lossLive =
    frame.lossValue != null && Number.isFinite(frame.lossValue)
      ? frame.lossValue
      : arr[Math.round(clamped)] ?? 1;
  const gradLive = 2 * (clamped - 3);

  // Ground line under valley.
  parts.push(
    `drawbox=x=${marginX}:y=${marginTop + areaH + 2}:w=${w - marginX * 2}:h=3:color=${hex("#334155")}@0.9:t=fill`
  );

  // Descent trail — ghost discs behind the ball (signature motion cue).
  for (const back of [0.55, 0.3, 0.12]) {
    const tx = Math.max(0, clamped + back * Math.sign(gradLive || 1));
    const ti0 = Math.floor(Math.min(arr.length - 1, Math.max(0, tx)));
    const ti1 = Math.min(arr.length - 1, ti0 + 1);
    const tf = Math.min(arr.length - 1, Math.max(0, tx)) - ti0;
    const tcx = Math.round(layouts[ti0]!.cx + (layouts[ti1]!.cx - layouts[ti0]!.cx) * tf);
    const tty = Math.round(layouts[ti0]!.top + (layouts[ti1]!.top - layouts[ti0]!.top) * tf);
    const r = Math.max(6, Math.floor(barW * 0.28));
    parts.push(
      `drawbox=x=${tcx - r}:y=${tty - r * 2 - 8}:w=${r * 2}:h=${r * 2}:color=${hex("#22d3ee")}@${0.12 + back * 0.15}:t=fill`
    );
  }

  // Glow + ball on the ridge.
  const br = Math.max(14, Math.floor(barW * 0.55));
  const by = ballTop - br * 2 - 6;
  parts.push(
    `drawbox=x=${ballCx - br - 10}:y=${by - 10}:w=${(br + 10) * 2}:h=${(br + 10) * 2}:color=${hex("#22d3ee")}@0.18:t=fill`
  );
  parts.push(
    `drawbox=x=${ballCx - br}:y=${by}:w=${br * 2}:h=${br * 2}:color=${hex("#67e8f9")}@0.95:t=fill`
  );
  parts.push(
    `drawbox=x=${ballCx - Math.floor(br * 0.45)}:y=${by + Math.floor(br * 0.25)}:w=${Math.floor(br * 0.7)}:h=${Math.floor(br * 0.55)}:color=${hex("#ecfeff")}@0.55:t=fill`
  );
  // Stem to axis.
  parts.push(
    `drawbox=x=${ballCx - 2}:y=${ballTop}:w=4:h=${marginTop + areaH - ballTop}:color=${hex("#22d3ee")}@0.55:t=fill`
  );

  if (font) {
    const ff = fontArg(uiFont || font);
    const mono = fontArg(font);
    const hx = Math.floor(w * 0.06);
    parts.push(
      drawTextSpec(
        ff,
        "Gradient Descent",
        `x=${hx}:y=${Math.floor(h * 0.028)}:fontsize=46:fontcolor=0xffffff`,
        textWriter,
        "algo"
      )
    );
    parts.push(`drawbox=x=${w - hx - 170}:y=${Math.floor(h * 0.025)}:w=170:h=44:color=${hex("#083344")}@0.9:t=fill`);
    parts.push(
      drawTextSpec(
        ff,
        "iterative",
        `x=${w - hx - 85}-text_w/2:y=${Math.floor(h * 0.034)}:fontsize=24:fontcolor=0x67e8f9`,
        textWriter,
        "bigO"
      )
    );
    parts.push(
      drawTextSpec(
        ff,
        frame.title || "Truot theo -grad",
        `x=(w-text_w)/2:y=${Math.floor(h * 0.085)}:fontsize=34:fontcolor=0x67e8f9`,
        textWriter,
        "title"
      )
    );
    if (frame.caption) {
      parts.push(
        drawTextSpec(
          ff,
          frame.caption,
          `x=(w-text_w)/2:y=${Math.floor(h * 0.125)}:fontsize=26:fontcolor=0x94a3b8`,
          textWriter,
          "caption"
        )
      );
    }
    // Live HUD — big loss number (the “hook” without Create hook UI).
    const hudY = marginTop + areaH + 28;
    parts.push(
      drawTextSpec(
        ff,
        `LOSS  ${lossLive.toFixed(1)}`,
        `x=(w-text_w)/2:y=${hudY}:fontsize=52:fontcolor=0xf0f9ff:borderw=2:bordercolor=0x0ea5e9`,
        textWriter,
        "status"
      )
    );
    const dir = Math.abs(gradLive) < 0.15 ? "dung" : gradLive > 0 ? "<<  xuong day" : "xuong day  >>";
    parts.push(
      drawTextSpec(
        ff,
        dir,
        `x=(w-text_w)/2:y=${hudY + 58}:fontsize=28:fontcolor=0x38bdf8`,
        textWriter,
        "dir"
      )
    );

    const code = conceptCodeFor(frame);
    appendCompactCodePanel(parts, {
      w,
      h,
      codeTop: Math.floor(h * 0.66),
      codeH: Math.floor(h * 0.26),
      fileName: code.file,
      lines: code.lines,
      highlight1: frame.codeLine || 4,
      monoFont: mono,
      textWriter,
      accent: hex("#22d3ee"),
      fontSize: 32,
    });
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
  if (/gradient/i.test(frame.algoName || "")) {
    return buildGradientBoardLavfi(w, h, frame, fontFile, textWriter, uiFontFile);
  }
  if (frame.layout === "graph") return buildGraphBoardLavfi(w, h, frame, fontFile, textWriter);
  if (frame.layout === "buckets") return buildHashMapBoardLavfi(w, h, frame, fontFile, textWriter);
  if (frame.layout === "cells") {
    // Binary/Linear Search own the lo/mid/hi board. Everything else with equal cells
    // must NOT inherit binary_search.py (Stack, Linked List, Recursion, Big O, …).
    if (isSearchBoardAlgo(frame.algoName)) {
      return buildSearchBoardLavfi(w, h, frame, fontFile, textWriter, uiFontFile);
    }
    return buildConceptCellsLavfi(w, h, frame, fontFile, textWriter);
  }
  const arr = frame.array.length ? frame.array : [...DEMO_ARRAY];
  const heights =
    frame.heights && frame.heights.length === arr.length ? frame.heights : arr;
  const max = Math.max(...heights.map((v) => Math.abs(v)), ...arr.map((v) => Math.abs(v)), 1);
  const isBubble = /bubble/i.test(frame.algoName || "") || frame.label === "swap" || frame.label === "compare";
  const isMerge = /merge\s*sort/i.test(frame.algoName || "");
  const isGradient = /gradient/i.test(frame.algoName || "");
  const isSwap = frame.label === "swap";
  const useCodePanel = isBubble || isMerge || isGradient;
  const landscapeBoard = w > h;
  const marginX = Math.floor(w * 0.08);
  // Bars dominate; compact 3-line code snippet sits in lower band (not a full IDE dump).
  // Landscape educational: keep markers above a ~160px subtitle safe band.
  const marginTop = Math.floor(h * (useCodePanel ? 0.17 : landscapeBoard ? 0.16 : 0.22));
  const marginBottom = Math.floor(
    h * (useCodePanel ? 0.38 : landscapeBoard ? 0.28 : 0.2)
  );
  const areaH = Math.max(40, h - marginTop - marginBottom);
  const gap = Math.max(10, Math.floor(w * 0.022));
  const usable = w - marginX * 2 - gap * (arr.length - 1);
  const barW = Math.max(14, Math.floor(usable / arr.length));
  const hi = new Set(frame.highlight || []);
  const dim = new Set(frame.dim || []);
  const changed = new Set(frame.changed || []);
  const font = fontFile || resolveDrawFont();
  const uiFont = uiFontFile || font;
  const activeColor = isSwap ? hex("#e76f51") : isGradient ? hex("#38bdf8") : hex("#e9c46a");
  const sortedColor = hex("#52b788");
  const idleColor = isGradient ? hex("#334155") : hex("#2a9d8f");
  const changeColor = hex("#22d3ee");
  const t01 = Math.max(0, Math.min(1, frame.time01 ?? 0));
  const scanY = Math.floor(h * 0.16 + t01 * h * 0.56);
  const parts: string[] = [
    `drawbox=x=0:y=0:w=${w}:h=${Math.floor(h * 0.15)}:color=${hex("#102a43")}@0.95:t=fill`,
    `drawbox=x=0:y=${scanY}:w=${w}:h=${Math.floor(h * 0.08)}:color=${hex("#0ea5e9")}@0.09:t=fill`,
    `drawbox=x=0:y=0:w=${w}:h=8:color=${hex("#0f172a")}@1:t=fill`,
    `drawbox=x=0:y=0:w=${Math.max(12, Math.floor(w * Math.max(0.02, t01)))}:h=8:color=${hex("#22d3ee")}@0.95:t=fill`,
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
        `drawbox=x=${x}:y=${y}:w=${barW}:h=${bh}:color=${
          isSwap ? hex("#ffb4a2") : isGradient ? hex("#7dd3fc") : hex("#f4d35e")
        }@1:t=4`
      );
    }
    // Explicit change marker: cyan outer ring on indexes whose value just changed.
    if (changed.has(i)) {
      parts.push(
        `drawbox=x=${Math.max(0, x - 4)}:y=${Math.max(0, y - 4)}:w=${barW + 8}:h=${bh + 8}:color=${changeColor}@1:t=5`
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
        `x=(w-text_w)/2:y=${Math.floor(h * 0.08)}:fontsize=${isGradient ? 34 : 40}:fontcolor=${
          isSwap ? "0xe76f51" : isGradient ? "0x38bdf8" : "0xe9c46a"
        }:borderw=2:bordercolor=0x0b1f33`,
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
    const landscape = w > h;
    const valueFs = landscape ? 52 : 38;
    const indexFs = landscape ? 40 : 26;
    const markerFs = landscape ? 42 : 28;
    for (const L of layouts) {
      const v = Math.round(arr[L.i]!); // discrete label — never mid-morph floats
      parts.push(
        drawTextSpec(
          ff,
          String(v),
          `x=${L.cx}-text_w/2:y=${L.y - 44}:fontsize=${valueFs}:fontcolor=0xf8fafc:borderw=2:bordercolor=0x0b1f33`,
          textWriter,
          `v${L.i}`
        )
      );
      parts.push(
        `drawtext=fontfile=${ff}:text=${L.i}:x=${L.cx}-text_w/2:y=${marginTop + areaH + 14}:fontsize=${indexFs}:fontcolor=0x9fb3c8`
      );
      // On-board "DOI" flag exactly above bars whose value changed this step.
      if (changed.has(L.i)) {
        parts.push(
          drawTextSpec(
            ff,
            "DOI",
            `x=${L.cx}-text_w/2:y=${Math.max(8, L.y - 78)}:fontsize=${landscape ? 28 : 22}:fontcolor=0x22d3ee:borderw=2:bordercolor=0x0b1f33`,
            textWriter,
            `chg${L.i}`
          )
        );
      }
    }
    const m = frame.markers || {};
    const tag = (idx: number | undefined, name: string, color: string) => {
      const cx = fractionalLayoutCx(layouts, idx);
      if (cx == null) return;
      parts.push(
        `drawtext=fontfile=${ff}:text=${name}:x=${cx}-text_w/2:y=${marginTop + areaH + 48}:fontsize=${markerFs}:fontcolor=${color}:borderw=1:bordercolor=0x0b1f33`
      );
    };
    if (isGradient) {
      tag(m.mid, "x", "0x38bdf8");
    } else if (isBubble) {
      tag(m.lo, "j", isSwap ? "0xe76f51" : "0xe9c46a");
      tag(m.hi, "j+1", isSwap ? "0xe76f51" : "0xe9c46a");
    } else if (isMerge) {
      tag(m.lo, "lo", "0x9fb3c8");
      tag(m.mid, "mid", "0xe9c46a");
      tag(m.hi, "hi", "0x9fb3c8");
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
      const x1 = fractionalLayoutCx(layouts, m.lo) ?? layouts[Math.floor(m.lo)]!.cx;
      const x2 = fractionalLayoutCx(layouts, m.hi) ?? layouts[Math.floor(m.hi)]!.cx;
      const by = marginTop + areaH + 84;
      const left = Math.min(x1, x2) - 24;
      const width = Math.abs(x2 - x1) + 48;
      const bracket = isSwap ? "0xe76f51" : "0x627d98";
      parts.push(`drawbox=x=${left}:y=${by}:w=${width}:h=4:color=${bracket}@0.85:t=fill`);
      parts.push(`drawbox=x=${left}:y=${by - 10}:w=4:h=24:color=${bracket}@0.85:t=fill`);
      parts.push(`drawbox=x=${left + width - 4}:y=${by - 10}:w=4:h=24:color=${bracket}@0.85:t=fill`);
    }

    // Progress: bubble locks from the right; gradient fills as x nears the min.
    const locked = dim.size;
    const progressY = useCodePanel ? Math.floor(h * 0.58) : marginTop + areaH + 100;
    const progX = marginX;
    const progW = w - marginX * 2;
    const progH = 14;
    parts.push(`drawbox=x=${progX}:y=${progressY}:w=${progW}:h=${progH}:color=${hex("#1f2937")}@0.9:t=fill`);
    if (isGradient && arr.length > 1 && m.mid != null && Number.isFinite(m.mid)) {
      const startX = arr.length - 1;
      const minX = 3;
      const progressed = Math.max(0, Math.min(1, (startX - Number(m.mid)) / Math.max(1, startX - minX)));
      const fillW = Math.max(4, Math.floor(progW * progressed));
      parts.push(
        `drawbox=x=${progX}:y=${progressY}:w=${fillW}:h=${progH}:color=${hex("#38bdf8")}@0.95:t=fill`
      );
    } else if (arr.length > 0 && locked > 0) {
      const fillW = Math.max(4, Math.floor((progW * locked) / arr.length));
      parts.push(
        `drawbox=x=${progX + progW - fillW}:y=${progressY}:w=${fillW}:h=${progH}:color=${sortedColor}@0.95:t=fill`
      );
    } else if (frame.label === "done" || frame.label === "early_exit") {
      parts.push(`drawbox=x=${progX}:y=${progressY}:w=${progW}:h=${progH}:color=${sortedColor}@0.95:t=fill`);
    }

    if (useCodePanel) {
      const legY = Math.floor(h * 0.605);
      const sw = 22;
      const items: Array<{ color: string; label: string; id: string }> = isGradient
        ? [
            { color: hex("#38bdf8"), label: "x hien tai", id: "leg1" },
            { color: hex("#334155"), label: "loss L(x)", id: "leg2" },
            { color: hex("#52b788"), label: "gan min", id: "leg3" },
          ]
        : isMerge
          ? [
              { color: hex("#e9c46a"), label: "so sanh", id: "leg1" },
              { color: hex("#2a9d8f"), label: "trong doan", id: "leg2" },
              { color: hex("#52b788"), label: "ngoai doan", id: "leg3" },
            ]
          : [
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

      const concept = isGradient ? conceptCodeFor(frame) : null;
      const codeLines = concept ? concept.lines : isMerge ? MERGE_SORT_CODE : BUBBLE_SORT_CODE;
      const codeFile = concept ? concept.file : isMerge ? "merge_sort.py" : "bubble_sort.py";
      appendCompactCodePanel(parts, {
        w,
        h,
        codeTop: Math.floor(h * 0.64),
        codeH: Math.floor(h * 0.24),
        fileName: codeFile,
        lines: codeLines,
        highlight1: frame.codeLine || (isGradient ? 4 : isMerge ? 3 : 5),
        monoFont: mono,
        textWriter,
        accent: isGradient ? hex("#22d3ee") : hex("#38bdf8"),
        fontSize: 34,
      });
      {
        const chg =
          changed.size > 0 ? ` · doi ${[...changed].sort((a, b) => a - b).join(",")}` : "";
        const statusLine = `${frame.status || ""}${chg}`.trim();
        if (statusLine) {
          parts.push(
            drawTextSpec(
              ff,
              statusLine,
              `x=(w-text_w)/2:y=${Math.floor(h * 0.945)}:fontsize=28:fontcolor=${
                changed.size ? "0x67e8f9" : "0x60a5fa"
              }`,
              textWriter,
              "status"
            )
          );
        }
      }
    } else {
      {
        const chg =
          changed.size > 0 ? ` · doi ${[...changed].sort((a, b) => a - b).join(",")}` : "";
        const statusLine = `${frame.status || ""}${chg}`.trim();
        if (statusLine) {
          parts.push(
            drawTextSpec(
              ff,
              statusLine,
              `x=(w-text_w)/2:y=${Math.floor(h * 0.87)}:fontsize=32:fontcolor=${
                changed.size ? "0x67e8f9" : "0x60a5fa"
              }`,
              textWriter,
              "status"
            )
          );
        }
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
  if (frame.layout === "graph") return buildGraphBoardSvg(w, h, frame);
  if (frame.layout === "buckets") return buildHashMapBoardSvg(w, h, frame);
  if (frame.layout === "cells") {
    if (isSearchBoardAlgo(frame.algoName)) return buildSearchBoardSvg(w, h, frame);
    return buildConceptCellsSvg(w, h, frame);
  }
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
      if (idx == null || !Number.isFinite(Number(idx))) return "";
      const i = Math.max(0, Math.min(layouts.length - 1, Math.floor(Number(idx))));
      const L = layouts[i];
      if (!L) return "";
      const color = isSwap ? "#e76f51" : name === "mid" ? "#e9c46a" : "#e9c46a";
      return `<text x="${L.cx}" y="${marginTop + areaH + 72}" text-anchor="middle" fill="${color}" font-size="30" font-family="Arial" font-weight="700">${name}</text>`;
    })
    .join("\n  ");
  let rangeBracket = "";
  if (
    m.lo != null &&
    m.hi != null &&
    Number.isFinite(Number(m.lo)) &&
    Number.isFinite(Number(m.hi)) &&
    Number(m.hi) >= Number(m.lo)
  ) {
    const i1 = Math.max(0, Math.min(layouts.length - 1, Math.floor(Number(m.lo))));
    const i2 = Math.max(0, Math.min(layouts.length - 1, Math.floor(Number(m.hi))));
    const x1 = layouts[i1]!.cx;
    const x2 = layouts[i2]!.cx;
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
  const bg = /gradient/i.test(frame.algoName || "")
    ? "0x020617"
    : frame.layout === "cells" || frame.layout === "buckets" || frame.layout === "graph"
      ? "0x000000"
      : "0x0b1f33";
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
/** Higher sample rate for continuous-cursor boards (Gradient Descent glide). */
export const ALGO_MOTION_FPS_SMOOTH = 24;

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
  const profileFps = motionProfileFor(String(tl.kind || "")).motionFps;
  const r = await renderAlgorithmClipMp4(outMp4Path, tl.steps, {
    durationSec: opts?.durationSec ?? tl.durationSec,
    outFps: opts?.outFps,
    // Never fall back to the legacy 15fps default for MathBits boards.
    motionFps: opts?.motionFps ?? profileFps,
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
    note: engineId
      ? `algorithm viz from ${engineId} step "${frame.label}"`
      : `conceptual algorithm viz "${frame.title}"`,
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
    frame.layout === "graph" ||
    steps.some((s) => s.layout === "cells" || s.layout === "buckets" || s.layout === "graph");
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
    transitionIn: "hard_cut",
    // Preserve lavfi board colors (match improve-* / final_improved look).
    renderingInstructions: ["grade_intensity:0", "mathbits_algo_board"],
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
        motionFps: motionProfileFor(kind).motionFps,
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
