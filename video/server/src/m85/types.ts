/**
 * M8.5 — Interactive Science Lab Canonical Types & Contracts
 * Schema version: m8.5.v1
 *
 * Extends M8.1–M8.4 additively with scientifically valid computational experiments
 * across Physics, Chemistry, Biology, and Earth & Space Science.
 */
import type { M81SemanticContext } from "../m81/types.js";

export const M85_SCHEMA_VERSION = "m8.5.v1" as const;

export type M85ScienceDomain = "physics" | "chemistry" | "biology" | "earth_space";

export type M85ModelKind =
  | "analytical"
  | "numerical"
  | "discrete"
  | "continuous"
  | "stochastic";

export type M85MeasurementOrigin =
  | "exact_analytical"
  | "numerical_approximation"
  | "simulated_measurement";

export interface M85ParameterSpec {
  name: string;
  label: string;
  unit: string;
  min: number;
  max: number;
  step: number;
  defaultValue: number | string;
  description: string;
  scientificMeaning: string;
  conceptId: string;
}

export interface M85ScientificModelDefinition {
  modelId: string;
  name: string;
  domain: M85ScienceDomain;
  subdomain: string;
  modelKind: M85ModelKind;
  scientificPrinciple: string;
  equations: string[];
  variables: Record<string, string>;
  parameters: M85ParameterSpec[];
  initialConditions: string[];
  boundaryConditions: string[];
  units: Record<string, string>;
  assumptions: string[];
  validityRange: string;
  numericalMethod: string;
  outputMeasurements: string[];
  limitations: string[];
  validationReferences: string[];
  conceptIds: string[];
  recommendedRenderMode: "2d" | "3d" | "hybrid";
  nonScaleDisclaimer?: string;
}

export interface M85DomainCatalogEntry {
  domain: M85ScienceDomain;
  label: string;
  subdomains: string[];
  implementedModelIds: string[];
  visualizationStrategy: string;
}

export interface M85DimensionalCheck {
  equation: string;
  lhsDimension: string;
  rhsDimension: string;
  consistent: boolean;
  note: string;
}

export interface M85UncertaintyReport {
  isIdealizedModel: boolean;
  numericalMethodError?: number;
  relativeErrorPct?: number;
  parameterSensitivity?: Record<string, string>;
  uncertaintyNote: string;
}

export interface M85TimeSeriesPoint {
  step: number;
  t: number;
  values: Record<string, number>;
}

export interface M85MeasurementSummary {
  origin: M85MeasurementOrigin;
  values: Record<string, number | string | boolean>;
  units: Record<string, string>;
  stats?: Record<string, { min: number; max: number; mean: number; variance: number }>;
  syntheticDataNotice: string;
}

export interface M85ValidationVerdict {
  passed: boolean;
  domainVerified: boolean;
  dimensionalChecks: M85DimensionalCheck[];
  issues: string[];
  checksPassed: string[];
}

export interface M85ExperimentResult {
  schemaVersion: typeof M85_SCHEMA_VERSION;
  runId: string;
  modelId: string;
  name: string;
  domain: M85ScienceDomain;
  subdomain: string;
  equations: string[];
  parametersUsed: Record<string, number | string>;
  timeSeries: M85TimeSeriesPoint[];
  measurements: M85MeasurementSummary;
  uncertainty: M85UncertaintyReport;
  validation: M85ValidationVerdict;
  visualization: {
    mode: "2d" | "3d" | "hybrid";
    chartType: "trajectory" | "time_series" | "bar" | "circuit" | "molecule" | "dna" | "orbit" | "energy_balance" | "cell";
    xLabel?: string;
    yLabel?: string;
    points?: Array<{ x: number; y: number; y2?: number; label?: string }>;
    annotations?: Record<string, unknown>;
  };
  explanation: string;
  assumptions: string[];
  limitations: string[];
  semanticContext: M81SemanticContext;
  durationMs: number;
  reusedModules: string[];
}

export interface M85ExperimentComparison {
  schemaVersion: typeof M85_SCHEMA_VERSION;
  comparisonId: string;
  modelId: string;
  leftRunId: string;
  rightRunId: string;
  parameterDeltas: Record<string, { left: number | string; right: number | string }>;
  measurementDeltas: Record<string, { left: number | string | boolean; right: number | string | boolean; numericDiff?: number }>;
  scientificInterpretation: string;
}

export interface M85SavedScienceExperiment {
  experimentId: string;
  name: string;
  modelId: string;
  domain: M85ScienceDomain;
  parameters: Record<string, number | string>;
  summaryValues: Record<string, number | string | boolean>;
  validationPassed: boolean;
  createdAt: string;
}
