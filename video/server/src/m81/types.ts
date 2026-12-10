/**
 * M8.1 — Interactive Visualization Engine (Universal Semantic-Driven Visualization Architecture)
 * Canonical types integrating M7.9 Semantic Validation & M7.10 Production Intelligence.
 */

export const M81_SCHEMA_VERSION = "m8.1.v1" as const;

export const M81_VISUALIZATION_TYPES = [
  "algorithm",
  "mathematical",
  "data_structure",
  "blockchain",
  "cryptographic",
  "neural_network",
  "biological",
  "physics",
  "chemistry",
  "mechanical",
  "geographic",
  "historical",
  "system_architecture",
  "process",
  "abstract_conceptual",
] as const;

export type M81VisualizationType = (typeof M81_VISUALIZATION_TYPES)[number];

export const M81_INTERACTION_KINDS = [
  "click_inspect",
  "hover_explain",
  "drag_manipulate",
  "zoom_pan",
  "step_execute",
  "play_pause",
  "reset",
  "parameter_adjust",
  "concept_highlight",
  "before_after_compare",
] as const;

export type M81InteractionKind = (typeof M81_INTERACTION_KINDS)[number];

export const M81_ANIMATION_KINDS = [
  "sequential_execution",
  "state_transition",
  "data_flow",
  "object_movement",
  "transformation",
  "relationship_highlight",
  "progressive_construction",
  "time_based_playback",
] as const;

export type M81AnimationKind = (typeof M81_ANIMATION_KINDS)[number];

export interface M81SemanticContext {
  schemaVersion: string;
  sourceEngine: "m7.9_m7.10_canonical" | "caller_supplied";
  originalTopic: string;
  normalizedConceptId: string;
  primaryDomain: string;
  secondaryDomains: string[];
  educationalObjective: string;
  knowledgeConcepts: string[];
  conceptDependencies: Array<{ from: string; to: string; relation: string }>;
  scientificMechanisms: string[];
  requiredObjects: string[];
  objectRelationships: Array<{ from: string; to: string; relationship: string; mechanism: string }>;
  accuracyConstraints: string[];
  excludedConcepts: string[];
  supportingEvidence: string[];
  semanticConfidence: number;
  visualizationType: M81VisualizationType;
  needsSemanticCorrection?: boolean;
  correctionReason?: string;
}

export interface M81VisualizationTypeSpec {
  type: M81VisualizationType;
  displayName: string;
  description: string;
  objectKinds: string[];
  allowedRelationshipKinds: string[];
  supportedInteractions: M81InteractionKind[];
  supportedAnimations: M81AnimationKind[];
  defaultCamera: { x: number; y: number; zoom: number; projection: "2d" | "2.5d" };
}

export interface M81SceneObject {
  id: string;
  kind: string;
  label: string;
  subtitle?: string;
  x: number;
  y: number;
  width: number;
  height: number;
  color: string;
  highlighted?: boolean;
  draggable?: boolean;
  properties: Record<string, string | number | boolean>;
  explanation: string;
  conceptRef: string;
}

export interface M81ObjectRelationship {
  id: string;
  fromObjectId: string;
  toObjectId: string;
  relationshipKind: string;
  label: string;
  mechanism: string;
  active?: boolean;
}

export interface M81AnimationStep {
  stepIndex: number;
  id: string;
  title: string;
  animationKind: M81AnimationKind;
  durationMs: number;
  highlightedObjectIds: string[];
  highlightedRelationshipIds: string[];
  explanation: string;
  stateDelta: Record<string, string | number | boolean>;
}

export interface M81AnimationTimeline {
  totalDurationMs: number;
  currentStepIndex: number;
  playing: boolean;
  steps: M81AnimationStep[];
}

export interface M81ParameterSpec {
  key: string;
  label: string;
  type: "number" | "string" | "select" | "boolean";
  value: number | string | boolean;
  min?: number;
  max?: number;
  step?: number;
  options?: string[];
  educationalPurpose: string;
}

export interface M81SceneGraph {
  sceneId: string;
  conceptId: string;
  visualizationType: M81VisualizationType;
  title: string;
  summary: string;
  width: number;
  height: number;
  camera: { x: number; y: number; zoom: number; projection: "2d" | "2.5d" };
  objects: M81SceneObject[];
  relationships: M81ObjectRelationship[];
  animations: M81AnimationTimeline;
  interactions: M81InteractionKind[];
  parameters: M81ParameterSpec[];
  educationalExplanations: string[];
  semanticConstraints: string[];
  beforeSnapshot?: Record<string, string | number | boolean>;
  afterSnapshot?: Record<string, string | number | boolean>;
  engineState: Record<string, unknown>;
}

export interface M81ValidationIssue {
  code: string;
  severity: "CRITICAL" | "MAJOR" | "MINOR";
  dimension:
    | "domain"
    | "concept"
    | "objects"
    | "relationships"
    | "mechanism"
    | "terminology"
    | "interaction"
    | "semantic_consistency";
  message: string;
  evidence?: string;
}

export interface M81SemanticValidationReport {
  schemaVersion: typeof M81_SCHEMA_VERSION;
  passed: boolean;
  status: "VALID" | "VALID_WITH_WARNINGS" | "REJECTED";
  reusedM79GateRules: boolean;
  checkedDimensions: string[];
  issues: M81ValidationIssue[];
  summary: string;
}

export interface M81VisualizationExperience {
  schemaVersion: typeof M81_SCHEMA_VERSION;
  experienceId: string;
  semanticContext: M81SemanticContext;
  scene: M81SceneGraph;
  validation: M81SemanticValidationReport;
  cacheHit: boolean;
  computeDurationMs: number;
  reusedModules: string[];
}

export interface M81InteractionCommand {
  action:
    | "step_next"
    | "step_prev"
    | "play"
    | "pause"
    | "reset"
    | "inspect_object"
    | "highlight_concept"
    | "update_parameter"
    | "mine_next_valid_nonce"
    | "run_next_generation"
    | "zoom_pan";
  objectId?: string;
  concept?: string;
  parameterKey?: string;
  parameterValue?: number | string | boolean;
  camera?: { x?: number; y?: number; zoom?: number };
}
