/**
 * M8.4 — Complexity Analyzer, Side-by-Side Algorithm Comparison Lab & Persistent Experiment Manager
 *
 * - Seeded reproducible datasets (Mulberry32) across multiple input sizes.
 * - Real measured operation counts & execution times (never fabricated).
 * - Explicit distinction between empirical measurements and asymptotic Big-O analysis.
 * - Local JSON persistence (`data/m84_experiments.json`) with JSON & CSV export.
 */
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { executeM84Algorithm, M84_ALGORITHM_REGISTRY } from "./algorithms.js";
import {
  M84_SCHEMA_VERSION,
  type M84AlgorithmComparison,
  type M84ComplexityBenchmarkResult,
  type M84LabExperiment,
} from "./types.js";

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function generateReproducibleDataset(size: number, seed = 2026): number[] {
  const rng = mulberry32(seed + size * 31);
  return Array.from({ length: size }, () => Math.floor(rng() * 1000) - 200);
}

/**
 * Side-by-side comparison of 2+ algorithms on identical input.
 */
export function compareM84Algorithms(params: {
  algorithmIds: string[];
  input: Record<string, unknown>;
}): M84AlgorithmComparison {
  if (!Array.isArray(params.algorithmIds) || params.algorithmIds.length < 2) {
    throw new Error("Algorithm comparison requires at least 2 algorithmIds.");
  }

  const runs = params.algorithmIds.map((id) => {
    const def = M84_ALGORITHM_REGISTRY[id];
    if (!def) throw new Error(`Unknown algorithmId "${id}" in comparison.`);
    const res = executeM84Algorithm(id, params.input);
    return {
      algorithmId: id,
      name: def.name,
      verified: res.verified,
      output: res.output,
      comparisons: res.comparisons,
      assignments: res.assignments,
      mutations: res.mutations,
      totalSteps: res.totalSteps,
      durationMs: res.durationMs,
      complexity: def.complexity,
      advantages: def.advantages,
      limitations: def.limitations,
    };
  });

  const sortedByOps = [...runs].sort((a, b) => a.comparisons - b.comparisons);
  const outputsMatch = runs.every((r) => JSON.stringify(r.output) === JSON.stringify(runs[0]!.output));

  return {
    schemaVersion: M84_SCHEMA_VERSION,
    comparisonId: `m84-cmp-${crypto.randomBytes(5).toString("hex")}`,
    input: params.input,
    runs,
    outputsMatch,
    winnerByComparisons: sortedByOps[0]!.algorithmId,
    empiricalVsAsymptoticNote:
      "Measured operation counts and millisecond runtimes reflect this specific input and JavaScript runtime; they illustrate practical scaling trends but do NOT constitute a formal asymptotic Big-O proof for all inputs.",
  };
}

/**
 * Multi-size reproducible complexity benchmark (e.g., Bubble Sort vs Merge Sort vs Quick Sort).
 */
export function benchmarkM84Algorithms(params: {
  algorithmIds?: string[];
  sizes?: number[];
  seed?: number;
}): M84ComplexityBenchmarkResult {
  const algorithmIds = params.algorithmIds?.length
    ? params.algorithmIds
    : ["bubble_sort", "merge_sort", "quick_sort"];
  const sizes = (params.sizes?.length ? params.sizes : [10, 25, 50, 100]).map((s) =>
    Math.max(2, Math.min(250, Math.round(s)))
  );
  const seed = params.seed ?? 2026;

  const series = algorithmIds.map((id) => {
    const def = M84_ALGORITHM_REGISTRY[id];
    if (!def) throw new Error(`Unknown algorithmId "${id}" in benchmark.`);
    const points = sizes.map((size) => {
      const dataset = generateReproducibleDataset(size, seed);
      const isSearch = id === "linear_search" || id === "binary_search";
      const input = isSearch
        ? { array: [...dataset].sort((a, b) => a - b), target: dataset[Math.floor(size * 0.75)]! }
        : { array: dataset };
      const res = executeM84Algorithm(id, input);
      return {
        inputSize: size,
        comparisons: res.comparisons,
        assignments: res.assignments,
        mutations: res.mutations,
        durationMs: res.durationMs,
        verified: res.verified,
      };
    });
    return {
      algorithmId: id,
      name: def.name,
      theoreticalComplexity: def.complexity,
      points,
    };
  });

  return {
    schemaVersion: M84_SCHEMA_VERSION,
    datasetSeed: seed,
    sizes,
    series,
    methodologyNote:
      "Every algorithm executed on identical Mulberry32-seeded datasets per size n. Empirical wall-clock time depends on hardware/JIT; comparison counts reflect structural algorithmic work. Asymptotic Big-O remains the theoretical upper/lower bound characterization.",
  };
}

// ── PERSISTENT EXPERIMENT MANAGER ────────────────────────────────────────────────────────────

export class M84ExperimentStore {
  private readonly filePath: string;
  private experiments: M84LabExperiment[] = [];

  constructor(persistPath?: string) {
    this.filePath = persistPath ?? path.resolve(process.cwd(), "data", "m84_experiments.json");
    this.load();
  }

  private load() {
    try {
      if (fs.existsSync(this.filePath)) {
        const parsed = JSON.parse(fs.readFileSync(this.filePath, "utf8"));
        if (Array.isArray(parsed)) this.experiments = parsed;
      }
    } catch {
      this.experiments = [];
    }
  }

  private save() {
    try {
      fs.mkdirSync(path.dirname(this.filePath), { recursive: true });
      fs.writeFileSync(this.filePath, JSON.stringify(this.experiments.slice(0, 100), null, 2), "utf8");
    } catch {
      // Non-fatal persistence safeguard
    }
  }

  public create(params: {
    name: string;
    kind: M84LabExperiment["kind"];
    algorithmIds: string[];
    input: Record<string, unknown>;
    resultSummary: Record<string, unknown>;
  }): M84LabExperiment {
    const exp: M84LabExperiment = {
      experimentId: `m84-exp-${crypto.randomBytes(5).toString("hex")}`,
      name: params.name.trim() || "M8.4 Experiment",
      kind: params.kind,
      algorithmIds: params.algorithmIds,
      input: params.input,
      resultSummary: params.resultSummary,
      createdAt: new Date().toISOString(),
    };
    this.experiments.unshift(exp);
    this.save();
    return exp;
  }

  public list(): M84LabExperiment[] {
    return [...this.experiments];
  }

  public get(experimentId: string): M84LabExperiment | undefined {
    return this.experiments.find((e) => e.experimentId === experimentId);
  }

  public reset(): void {
    this.experiments = [];
    this.save();
  }

  public exportExperiment(experimentId: string, format: "json" | "csv"): { contentType: string; filename: string; body: string } {
    const exp = this.get(experimentId);
    if (!exp) throw new Error(`Experiment "${experimentId}" not found.`);
    if (format === "csv") {
      const rows = [
        ["field", "value"],
        ["experimentId", exp.experimentId],
        ["name", exp.name],
        ["kind", exp.kind],
        ["algorithmIds", exp.algorithmIds.join("|")],
        ["createdAt", exp.createdAt],
        ...Object.entries(exp.resultSummary).map(([k, v]) => [k, typeof v === "object" ? JSON.stringify(v) : String(v)]),
      ];
      const csv = rows.map((r) => r.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(",")).join("\n");
      return { contentType: "text/csv; charset=utf-8", filename: `${exp.experimentId}.csv`, body: csv };
    }
    return {
      contentType: "application/json; charset=utf-8",
      filename: `${exp.experimentId}.json`,
      body: JSON.stringify(exp, null, 2),
    };
  }
}

export const defaultM84ExperimentStore = new M84ExperimentStore();
