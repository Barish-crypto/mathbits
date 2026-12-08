/**
 * Deterministic Bubble Sort execution engine.
 * AI must never invent these states — only this engine emits steps.
 */
import type {
  AlgorithmExecutionEngine,
  AlgorithmExecutionResult,
  AlgorithmStepEvent,
  IoSchemaField,
} from "../types.js";

export const BUBBLE_SORT_ALGORITHM_ID = "algo-bubble-sort";
export const BUBBLE_SORT_ENGINE_ID = "exec-bubble-sort-v1";

const INPUT_SCHEMA: IoSchemaField[] = [
  {
    name: "array",
    type: "array",
    description: "Finite list of finite numbers to sort ascending",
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

export function executeBubbleSort(input: unknown): AlgorithmExecutionResult {
  const started = Date.now();
  const values = assertNumberArray(input);
  const a = values.slice();
  const steps: AlgorithmStepEvent[] = [
    {
      stepIndex: 0,
      label: "initial",
      state: { array: a.slice(), i: null, j: null, swapped: false },
    },
  ];
  let stepIndex = 1;
  const n = a.length;
  for (let i = 0; i < n; i++) {
    let swapped = false;
    for (let j = 0; j < n - 1 - i; j++) {
      const comparing = { left: j, right: j + 1, leftValue: a[j], rightValue: a[j + 1] };
      if (a[j]! > a[j + 1]!) {
        const tmp = a[j]!;
        a[j] = a[j + 1]!;
        a[j + 1] = tmp;
        swapped = true;
        steps.push({
          stepIndex: stepIndex++,
          label: "swap",
          state: { array: a.slice(), i, j, swapped: true },
          highlight: comparing,
        });
      } else {
        steps.push({
          stepIndex: stepIndex++,
          label: "compare",
          state: { array: a.slice(), i, j, swapped: false },
          highlight: comparing,
        });
      }
    }
    if (!swapped) {
      steps.push({
        stepIndex: stepIndex++,
        label: "early_exit",
        state: { array: a.slice(), i, j: null, swapped: false },
      });
      break;
    }
  }
  steps.push({
    stepIndex: stepIndex++,
    label: "done",
    state: { array: a.slice(), i: null, j: null, swapped: false },
  });

  const expected = values.slice().sort((x, y) => x - y);
  const fixturePass = expected.every((v, idx) => v === a[idx]);

  return {
    algorithmId: BUBBLE_SORT_ALGORITHM_ID,
    engineId: BUBBLE_SORT_ENGINE_ID,
    deterministic: true,
    input: { array: values },
    output: { array: a },
    steps,
    invariantsChecked: [
      "output is a permutation of input",
      "output is non-decreasing",
      "only adjacent swaps",
    ],
    fixturePass,
    durationMs: Math.max(0, Date.now() - started),
  };
}

export const bubbleSortEngine: AlgorithmExecutionEngine = {
  id: BUBBLE_SORT_ENGINE_ID,
  algorithmId: BUBBLE_SORT_ALGORITHM_ID,
  inputSchema: INPUT_SCHEMA,
  execute: executeBubbleSort,
};

/** @deprecated Prefer knowledge/algorithms/registry.getAlgorithmEngine */
export function getAlgorithmEngine(algorithmId: string): AlgorithmExecutionEngine | null {
  if (algorithmId === BUBBLE_SORT_ALGORITHM_ID) return bubbleSortEngine;
  return null;
}
