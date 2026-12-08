/**
 * Algorithm Engine registry — single lookup for interactive learning + video export.
 */
import type { AlgorithmExecutionEngine } from "../types.js";
import { BUBBLE_SORT_ALGORITHM_ID, bubbleSortEngine } from "./bubbleSort.js";
import { BINARY_SEARCH_ALGORITHM_ID, binarySearchEngine } from "./binarySearch.js";
import { MERGE_SORT_ALGORITHM_ID, mergeSortEngine } from "./mergeSort.js";

const ENGINES: AlgorithmExecutionEngine[] = [
  bubbleSortEngine,
  binarySearchEngine,
  mergeSortEngine,
];

export function listAlgorithmEngines(): AlgorithmExecutionEngine[] {
  return ENGINES.slice();
}

export function getAlgorithmEngine(algorithmId: string): AlgorithmExecutionEngine | null {
  const id = String(algorithmId || "");
  return ENGINES.find((e) => e.algorithmId === id) ?? null;
}

export function resolveAlgorithmIdFromTopic(topic: string): string | null {
  const t = String(topic || "").toLowerCase();
  if (/merge\s*sort|sap xep tron|sắp xếp trộn/.test(t)) return MERGE_SORT_ALGORITHM_ID;
  if (/bubble\s*sort|sap xep noi bot|sắp xếp nổi bọt/.test(t)) return BUBBLE_SORT_ALGORITHM_ID;
  if (/binary\s*search|tim kiem nhi phan|tìm kiếm nhị phân/.test(t)) return BINARY_SEARCH_ALGORITHM_ID;
  return null;
}
