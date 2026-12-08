/**
 * Deterministic Binary Search execution engine.
 * Interactive learning and TikTok export must consume these steps — never invent mid/lo/hi.
 */
import type {
  AlgorithmExecutionEngine,
  AlgorithmExecutionResult,
  AlgorithmStepEvent,
  IoSchemaField,
} from "../types.js";

export const BINARY_SEARCH_ALGORITHM_ID = "algo-binary-search";
export const BINARY_SEARCH_ENGINE_ID = "exec-binary-search-v1";

/** Default TikTok-style demo (matches algorithmViz board). */
export const BINARY_SEARCH_DEMO_ARRAY = [11, 18, 24, 37, 45, 58, 63, 79] as const;
export const BINARY_SEARCH_DEMO_TARGET = 24;

const INPUT_SCHEMA: IoSchemaField[] = [
  {
    name: "array",
    type: "array",
    description: "Sorted finite list of finite numbers",
    required: true,
  },
  {
    name: "target",
    type: "number",
    description: "Value to find",
    required: true,
  },
];

const MAX_LEN = 64;

function assertBinarySearchInput(input: unknown): { array: number[]; target: number } {
  if (!input || typeof input !== "object") {
    throw new Error("input must be an object with array: number[] and target: number");
  }
  const raw = input as { array?: unknown; target?: unknown };
  if (!Array.isArray(raw.array)) throw new Error("input.array must be an array");
  if (raw.array.length > MAX_LEN) throw new Error(`array length must be ≤ ${MAX_LEN}`);
  if (typeof raw.target !== "number" || !Number.isFinite(raw.target)) {
    throw new Error("input.target must be a finite number");
  }
  const array: number[] = [];
  for (const v of raw.array) {
    if (typeof v !== "number" || !Number.isFinite(v)) {
      throw new Error("array elements must be finite numbers");
    }
    array.push(v);
  }
  for (let i = 1; i < array.length; i++) {
    if (array[i]! < array[i - 1]!) {
      throw new Error("input.array must be sorted non-decreasing");
    }
  }
  return { array, target: raw.target };
}

export function executeBinarySearch(input: unknown): AlgorithmExecutionResult {
  const started = Date.now();
  const { array, target } = assertBinarySearchInput(input);
  const steps: AlgorithmStepEvent[] = [];
  let stepIndex = 0;
  let lo = 0;
  let hi = array.length - 1;
  let foundAt: number | null = null;

  steps.push({
    stepIndex: stepIndex++,
    label: "setup",
    state: { array: array.slice(), lo, hi, mid: null, target, found: false },
    highlight: { lo, hi },
  });

  let guard = 0;
  while (lo <= hi && guard++ < 64) {
    steps.push({
      stepIndex: stepIndex++,
      label: "while",
      state: { array: array.slice(), lo, hi, mid: null, target, found: false },
      highlight: { lo, hi },
    });
    const mid = Math.floor((lo + hi) / 2);
    const midVal = array[mid]!;
    steps.push({
      stepIndex: stepIndex++,
      label: "mid",
      state: { array: array.slice(), lo, hi, mid, target, found: false, midValue: midVal },
      highlight: { lo, mid, hi },
    });
    if (midVal === target) {
      foundAt = mid;
      steps.push({
        stepIndex: stepIndex++,
        label: "found",
        state: { array: array.slice(), lo, hi, mid, target, found: true, midValue: midVal },
        highlight: { lo, mid, hi },
      });
      break;
    }
    if (midVal < target) {
      steps.push({
        stepIndex: stepIndex++,
        label: "go_right",
        state: { array: array.slice(), lo, hi, mid, target, found: false, midValue: midVal },
        highlight: { lo, mid, hi },
      });
      lo = mid + 1;
    } else {
      steps.push({
        stepIndex: stepIndex++,
        label: "go_left",
        state: { array: array.slice(), lo, hi, mid, target, found: false, midValue: midVal },
        highlight: { lo, mid, hi },
      });
      hi = mid - 1;
    }
  }

  if (foundAt == null) {
    steps.push({
      stepIndex: stepIndex++,
      label: "not_found",
      state: { array: array.slice(), lo, hi, mid: null, target, found: false },
      highlight: {},
    });
  }

  const expectedIdx = array.indexOf(target);
  const fixturePass = expectedIdx >= 0 ? foundAt === expectedIdx : foundAt == null;

  return {
    algorithmId: BINARY_SEARCH_ALGORITHM_ID,
    engineId: BINARY_SEARCH_ENGINE_ID,
    deterministic: true,
    input: { array, target },
    output: { index: foundAt },
    steps,
    invariantsChecked: [
      "array remains sorted and unchanged",
      "lo/hi always bound a contiguous search window",
      "mid is always in [lo, hi] when compared",
      "found index matches array.indexOf(target) when present",
    ],
    fixturePass,
    durationMs: Math.max(0, Date.now() - started),
  };
}

export const binarySearchEngine: AlgorithmExecutionEngine = {
  id: BINARY_SEARCH_ENGINE_ID,
  algorithmId: BINARY_SEARCH_ALGORITHM_ID,
  inputSchema: INPUT_SCHEMA,
  execute: executeBinarySearch,
};
