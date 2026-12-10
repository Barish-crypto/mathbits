/**
 * M8.2 — Interactive Simulation Engine Types
 * Builds additively on M8.1 Interactive Visualization Engine, M7.9 Semantic Intelligence,
 * and M7.10 Autonomous Production Intelligence.
 */
import type { M81SceneGraph, M81SemanticContext, M81ValidationIssue } from "../m81/types.js";

export const M82_SCHEMA_VERSION = "m8.2.v1" as const;

export const M82_SIMULATION_TYPES = [
  "algorithm",
  "cryptographic",
  "blockchain",
  "data_structure",
  "mathematical",
  "neural_network",
  "genetic_algorithm",
  "physics",
  "chemistry",
  "biological",
  "mechanical",
  "economic",
  "network_protocol",
  "probability",
  "system_dynamics",
] as const;

export type M82SimulationType = (typeof M82_SIMULATION_TYPES)[number];

export type M82SimulationStatus =
  | "IDLE"
  | "RUNNING"
  | "PAUSED"
  | "COMPLETED"
  | "ERROR"
  | "CANCELLED";

export interface M82ParameterDefinition {
  key: string;
  name: string;
  description: string;
  dataType: "number" | "integer" | "string" | "boolean" | "select";
  defaultValue: number | string | boolean;
  min?: number;
  max?: number;
  step?: number;
  options?: string[];
  effectOnSimulation: string;
  conceptId: string;
}

export interface M82SimulationDefinition {
  simulationId: string;
  simulationType: M82SimulationType;
  displayName: string;
  domain: string;
  conceptIds: string[];
  executableEngineKey: "bitcoin_pow" | "neural_network" | "genetic_algorithm" | "a_star_pathfinding" | "kinematics_fallback";
  initialState: Record<string, unknown>;
  parameters: M82ParameterDefinition[];
  stateSchema: Record<string, string>;
  transitionRules: string[];
  observableOutputs: string[];
  constraints: string[];
  validationRules: string[];
  educationalExplanations: string[];
  simplifiedEducationalNotice?: string;
}

export interface M82StateTransition {
  transitionIndex: number;
  stepIndex: number;
  timestampMs: number;
  phase: string;
  title: string;
  conceptId: string;
  description: string;
  changedObjectIds: string[];
  beforeSummary: Record<string, string | number | boolean>;
  afterSummary: Record<string, string | number | boolean>;
  stateSnapshot: Record<string, unknown>;
}

export interface M82ValidationReport {
  schemaVersion: typeof M82_SCHEMA_VERSION;
  passed: boolean;
  status: "VALID" | "VALID_WITH_WARNINGS" | "REJECTED";
  reusedM79AndM81Gates: boolean;
  checkedDimensions: string[];
  issues: M81ValidationIssue[];
  summary: string;
}

export interface M82SimulationSession {
  schemaVersion: typeof M82_SCHEMA_VERSION;
  sessionId: string;
  simulationId: string;
  simulationType: M82SimulationType;
  topic: string;
  semanticContext: M81SemanticContext;
  status: M82SimulationStatus;
  stepIndex: number;
  maxSteps: number;
  speedMs: number;
  seed: number;
  parameters: Record<string, number | string | boolean>;
  parameterDefinitions: M82ParameterDefinition[];
  currentState: Record<string, unknown>;
  previousState: Record<string, unknown> | null;
  nextStatePreview: string;
  observableOutputs: Record<string, string | number | boolean>;
  transitions: M82StateTransition[];
  visualScene: M81SceneGraph;
  validation: M82ValidationReport;
  durationMs: number;
  simplifiedEducationalNotice?: string;
  errorMessage?: string;
  reusedModules: string[];
}

export interface M82ControlCommand {
  action:
    | "step_forward"
    | "step_backward"
    | "run_steps"
    | "pause"
    | "resume"
    | "cancel"
    | "reset"
    | "replay"
    | "update_parameters"
    | "set_speed";
  steps?: number;
  replayToStep?: number;
  parameters?: Record<string, number | string | boolean>;
  speedMs?: number;
}

export interface M82ExperimentRecord {
  schemaVersion: typeof M82_SCHEMA_VERSION;
  experimentId: string;
  name: string;
  topic: string;
  simulationId: string;
  simulationType: M82SimulationType;
  seed: number;
  stepsRequested: number;
  stepsExecuted: number;
  parameters: Record<string, number | string | boolean>;
  observableOutputs: Record<string, string | number | boolean>;
  validationStatus: M82ValidationReport["status"];
  durationMs: number;
  createdAt: string;
  transitionsCount: number;
  summary: string;
}

export interface M82ExperimentComparison {
  schemaVersion: typeof M82_SCHEMA_VERSION;
  left: M82ExperimentRecord;
  right: M82ExperimentRecord;
  sameSimulationType: boolean;
  parameterDiffs: Array<{
    key: string;
    leftValue: number | string | boolean | undefined;
    rightValue: number | string | boolean | undefined;
  }>;
  outputDiffs: Array<{
    key: string;
    leftValue: string | number | boolean | undefined;
    rightValue: string | number | boolean | undefined;
    numericDelta?: number;
  }>;
  summary: string;
}
