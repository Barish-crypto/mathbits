/**
 * Deterministic Merge Sort execution engine.
 * Emits divide / conquer / merge states — never invents comparison counts.
 */
import type {
  AlgorithmExecutionEngine,
  AlgorithmExecutionResult,
  AlgorithmStepEvent,
  IoSchemaField,
} from "../types.js";

export const MERGE_SORT_ALGORITHM_ID = "algo-merge-sort";
export const MERGE_SORT_ENGINE_ID = "exec-merge-sort-v1";
export const MERGE_SORT_DEMO_ARRAY = [38, 27, 43, 3, 9, 82, 10] as const;

const INPUT_SCHEMA: IoSchemaField[] = [
  {
    name: "array",
    type: "array",
    description: "Finite list of finite numbers to sort ascending (stable ≤ merge)",
    required: true,
  },
];

const MAX_LEN = 64;

function assertNumberArray(input: unknown): number[] {
  if (!input || typeof input !== "object") {
    throw new Error("input must be an object with array: number[]");
  }
  const arr = (input as { array?: unknown }).array;
  if (!Array.isArray(arr)) throw new Error("input.array must be an array");
  if (arr.length > MAX_LEN) throw new Error(`array length must be ≤ ${MAX_LEN}`);
  const out: number[] = [];
  for (const v of arr) {
    if (typeof v !== "number" || !Number.isFinite(v)) {
      throw new Error("array elements must be finite numbers");
    }
    out.push(v);
  }
  return out;
}

/** Independent two-pointer stable merge — used for validation and step emission. */
export function stableMergeCount(
  left: number[],
  right: number[]
): { result: number[]; comparisons: number } {
  const out: number[] = [];
  let i = 0;
  let j = 0;
  let comparisons = 0;
  while (i < left.length && j < right.length) {
    comparisons += 1;
    if (left[i]! <= right[j]!) out.push(left[i++]!);
    else out.push(right[j++]!);
  }
  while (i < left.length) out.push(left[i++]!);
  while (j < right.length) out.push(right[j++]!);
  return { result: out, comparisons };
}

export function executeMergeSort(input: unknown): AlgorithmExecutionResult {
  const started = Date.now();
  const values = assertNumberArray(input);
  const steps: AlgorithmStepEvent[] = [];
  let stepIndex = 0;
  let totalComparisons = 0;

  const push = (
    label: string,
    state: Record<string, unknown>,
    highlight?: Record<string, unknown>
  ) => {
    steps.push({
      stepIndex: stepIndex++,
      label,
      state,
      highlight,
    });
  };

  push("initial", {
    array: values.slice(),
    lo: 0,
    hi: values.length,
    depth: 0,
    phase: "start",
  });

  function sortRange(arr: number[], lo: number, hi: number, depth: number): number[] {
    const n = hi - lo;
    if (n <= 1) {
      const slice = arr.slice(lo, hi);
      push("base_case", {
        array: arr.slice(),
        lo,
        hi,
        depth,
        phase: "base",
        segment: slice.slice(),
      });
      return slice;
    }

    const mid = lo + Math.floor(n / 2);
    push("divide", {
      array: arr.slice(),
      lo,
      hi,
      mid,
      depth,
      phase: "divide",
      leftSeg: arr.slice(lo, mid),
      rightSeg: arr.slice(mid, hi),
    });

    const left = sortRange(arr, lo, mid, depth + 1);
    const right = sortRange(arr, mid, hi, depth + 1);

    let i = 0;
    let j = 0;
    const merged: number[] = [];
    let mergeComparisons = 0;

    /** Honest board: merged prefix + remaining left + remaining right inside [lo,hi). */
    const displayDuringMerge = (): number[] => {
      const display = arr.slice();
      let p = lo;
      for (const v of merged) display[p++] = v!;
      for (let x = i; x < left.length; x++) display[p++] = left[x]!;
      for (let x = j; x < right.length; x++) display[p++] = right[x]!;
      return display;
    };

    while (i < left.length && j < right.length) {
      mergeComparisons += 1;
      totalComparisons += 1;
      const takeLeft = left[i]! <= right[j]!;
      // Heads before taking: left sits at lo+merged.length, right after remaining left
      const leftHeadIdx = lo + merged.length;
      const rightHeadIdx = lo + merged.length + (left.length - i);
      if (takeLeft) {
        merged.push(left[i]!);
        i += 1;
        push(
          "merge_compare",
          {
            array: displayDuringMerge(),
            lo,
            hi,
            mid,
            depth,
            phase: "merge",
            leftHead: left[i - 1],
            rightHead: right[j],
            took: "left",
            mergeComparisons,
          },
          { left: leftHeadIdx, right: Math.min(hi - 1, rightHeadIdx) }
        );
      } else {
        merged.push(right[j]!);
        j += 1;
        push(
          "merge_compare",
          {
            array: displayDuringMerge(),
            lo,
            hi,
            mid,
            depth,
            phase: "merge",
            leftHead: left[i],
            rightHead: right[j - 1],
            took: "right",
            mergeComparisons,
          },
          { left: leftHeadIdx, right: Math.min(hi - 1, rightHeadIdx) }
        );
      }
    }
    while (i < left.length) merged.push(left[i++]!);
    while (j < right.length) merged.push(right[j++]!);

    for (let k = 0; k < merged.length; k++) {
      arr[lo + k] = merged[k]!;
    }

    push("merge_done", {
      array: arr.slice(),
      lo,
      hi,
      mid,
      depth,
      phase: "merged",
      segment: merged.slice(),
      mergeComparisons,
    });

    return merged;
  }

  const working = values.slice();
  sortRange(working, 0, working.length, 0);

  const expected = values.slice().sort((a, b) => a - b);
  const fixturePass = expected.every((v, idx) => v === working[idx]);
  if (!fixturePass) {
    throw new Error(
      `merge sort invariant failed: got [${working}] expected [${expected}]`
    );
  }

  push("done", {
    array: working.slice(),
    lo: 0,
    hi: working.length,
    depth: 0,
    phase: "done",
    totalComparisons,
  });

  return {
    algorithmId: MERGE_SORT_ALGORITHM_ID,
    engineId: MERGE_SORT_ENGINE_ID,
    deterministic: true,
    input: { array: values },
    output: { array: working, totalComparisons },
    steps,
    invariantsChecked: [
      "output is a permutation of input",
      "output is non-decreasing",
      "stable merge uses ≤ left preference",
      "totalComparisons equals emitted merge_compare steps",
    ],
    fixturePass,
    durationMs: Math.max(0, Date.now() - started),
  };
}

export const mergeSortEngine: AlgorithmExecutionEngine = {
  id: MERGE_SORT_ENGINE_ID,
  algorithmId: MERGE_SORT_ALGORITHM_ID,
  inputSchema: INPUT_SCHEMA,
  execute: executeMergeSort,
};
