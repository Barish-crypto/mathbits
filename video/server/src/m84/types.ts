/**
 * M8.4 — Interactive Algorithm & Mathematics Lab Types
 * Integrates M8.1 (Visualization), M8.2 (Simulation), M8.3 (2D/3D), M7.9 (Semantic), and M7.6 (Numerical Methods).
 */
import type { M81SemanticContext } from "../m81/types.js";

export const M84_SCHEMA_VERSION = "m8.4.v1" as const;

export type M84AlgorithmCategory =
  | "sorting"
  | "searching"
  | "graph"
  | "data_structures"
  | "cryptography"
  | "optimization";

export interface M84ComplexityProfile {
  timeBest: string;
  timeAverage: string;
  timeWorst: string;
  space: string;
  notes: string;
}

export interface M84TraceStep {
  stepIndex: number;
  operation: string;
  variables: Record<string, unknown>;
  comparisons: number;
  assignments: number;
  mutations: number;
  state: Record<string, unknown>;
  explanation: string;
  conceptId: string;
}

export interface M84AlgorithmDefinition {
  algorithmId: string;
  name: string;
  category: M84AlgorithmCategory;
  domain: string;
  description: string;
  inputSchema: Record<string, string>;
  outputSchema: Record<string, string>;
  preconditions: string[];
  stateSchema: Record<string, string>;
  complexity: M84ComplexityProfile;
  correctnessInvariants: string[];
  relatedConcepts: string[];
  educationalExplanation: string;
  advantages: string[];
  limitations: string[];
}

export interface M84ExecutionResult {
  schemaVersion: typeof M84_SCHEMA_VERSION;
  executionId: string;
  algorithmId: string;
  name: string;
  category: M84AlgorithmCategory;
  input: Record<string, unknown>;
  output: unknown;
  verified: boolean;
  verificationNotes: string[];
  trace: M84TraceStep[];
  traceTruncated: boolean;
  totalSteps: number;
  comparisons: number;
  assignments: number;
  mutations: number;
  durationMs: number;
  complexity: M84ComplexityProfile;
  semanticContext: M81SemanticContext;
  reusedModules: string[];
}

export interface M84MathResult {
  schemaVersion: typeof M84_SCHEMA_VERSION;
  moduleId: string;
  category: "number_theory" | "algebra" | "calculus" | "probability_statistics" | "geometry";
  definition: string;
  formula: string;
  variableExplanations: Record<string, string>;
  validInputRange: string;
  inputs: Record<string, unknown>;
  steps: Array<{ step: number; title: string; expression: string; value: string }>;
  result: Record<string, unknown>;
  numericalVerification: { verified: boolean; note: string; maxError?: number };
  plotData?: {
    kind: "cartesian" | "bar" | "derivative" | "integral" | "vector_transform" | "polar";
    xLabel: string;
    yLabel: string;
    points: Array<{ x: number; y: number; y2?: number; label?: string }>;
    highlights?: Array<{ x: number; y: number; label: string }>;
  };
  durationMs: number;
}

export interface M84AlgorithmComparison {
  schemaVersion: typeof M84_SCHEMA_VERSION;
  comparisonId: string;
  input: Record<string, unknown>;
  runs: Array<{
    algorithmId: string;
    name: string;
    verified: boolean;
    output: unknown;
    totalSteps: number;
    comparisons: number;
    assignments: number;
    mutations: number;
    durationMs: number;
    complexity: M84ComplexityProfile;
    advantages: string[];
    limitations: string[];
  }>;
  outputsMatch: boolean;
  winnerByComparisons: string;
  empiricalVsAsymptoticNote: string;
}

export interface M84ComplexityBenchmarkResult {
  schemaVersion: typeof M84_SCHEMA_VERSION;
  datasetSeed: number;
  sizes: number[];
  series: Array<{
    algorithmId: string;
    name: string;
    theoreticalComplexity: M84ComplexityProfile;
    points: Array<{
      inputSize: number;
      comparisons: number;
      assignments: number;
      mutations: number;
      durationMs: number;
      verified: boolean;
    }>;
  }>;
  methodologyNote: string;
}

export interface M84LabExperiment {
  experimentId: string;
  name: string;
  kind: "algorithm" | "comparison" | "math" | "crypto";
  algorithmIds: string[];
  input: Record<string, unknown>;
  resultSummary: Record<string, unknown>;
  createdAt: string;
}
