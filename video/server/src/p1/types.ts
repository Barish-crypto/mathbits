/**
 * P1 — AI Creative Director & Semantic Intelligence: shared typed contracts.
 *
 * These types are intentionally local/deterministic. P1 does not call a paid API and
 * does not claim host-native agent execution; the 17 Skills remain specifications that
 * the existing local orchestrator routes to real M8 engines.
 */
export const P1_SEMANTIC_SCHEMA_VERSION = "p1.semantic.v1" as const;
export const P1_CREATIVE_SCHEMA_VERSION = "p1.creative.v1" as const;

export type P1Language = "vi" | "en" | "other";
export type P1ConceptRole = "core" | "supporting" | "misconception";
export type P1VisualMedium =
  | "scientific_simulation"
  | "mathematical_visualization"
  | "algorithm_animation"
  | "abstract_conceptual"
  | "cinematic_explainer"
  | "historical_documentary";

export interface P1Concept {
  id: string;
  name: string;
  definition: string;
  role: P1ConceptRole;
}

export interface P1Dependency {
  from: string;
  to: string;
  relation: string;
}

export interface P1Mechanism {
  id: string;
  title: string;
  description: string;
  conceptIds: string[];
  causalChain: string[];
}

export interface P1Equation {
  id: string;
  expression: string;
  meaning: string;
  variables: string[];
}

export interface P1SemanticUnderstanding {
  schemaVersion: typeof P1_SEMANTIC_SCHEMA_VERSION;
  originalTopic: string;
  normalizedTopic: string;
  language: P1Language;
  primarySubject: string;
  domain: string;
  subdomain: string;
  coreConcepts: P1Concept[];
  relatedConcepts: string[];
  conceptDependencies: P1Dependency[];
  mechanisms: P1Mechanism[];
  equationsOrAlgorithms: P1Equation[];
  learningObjective: string;
  commonMisconceptions: string[];
  visualizableProcesses: string[];
  accuracyConstraints: string[];
  excludedConcepts: string[];
  unresolvedAmbiguities: string[];
  confidence: number;
  needsClarification: boolean;
  clarificationQuestion?: string;
  source: "curated" | "legacy_m810_not_covered";
}

export interface P1SceneDirection {
  sceneIndex: number;
  objective: string;
  visualMedium: P1VisualMedium;
  visualMetaphor: string;
  camera: string;
  lightingColor: string;
  transition: string;
  pacing: string;
  rationale: string;
}

export interface P1CreativeDirection {
  schemaVersion: typeof P1_CREATIVE_SCHEMA_VERSION;
  originalTopic: string;
  creativeApproach: string;
  visualIdentity: {
    palette: string[];
    typography: string;
    motif: string;
  };
  medium: string;
  cameraMovement: string;
  lighting: string;
  colorGrade: string;
  transitions: string;
  pacing: string;
  sceneDirections: P1SceneDirection[];
  visualMetaphors: string[];
  accuracyNotes: string[];
  confidence: number;
  rationaleSummary: string;
}

export interface P1SemanticValidation {
  valid: boolean;
  errors: string[];
  warnings: string[];
}

export interface P1CreativeValidation {
  valid: boolean;
  errors: string[];
  warnings: string[];
}

export interface P1BenchmarkCase {
  topic: string;
  expectedDomain: string;
  expectedSubdomain: string;
  requiredConceptIds: string[];
  forbiddenConceptIds: string[];
  requiredVisualMediums: P1VisualMedium[];
}

export interface P1BenchmarkResult {
  topic: string;
  semantic: P1SemanticUnderstanding | null;
  creative: P1CreativeDirection | null;
  semanticValidation: P1SemanticValidation;
  creativeValidation: P1CreativeValidation;
  domainOk: boolean;
  requiredConceptsOk: boolean;
  dependenciesOk: boolean;
  sceneRelevanceOk: boolean;
  crossDomainClean: boolean;
  failures: string[];
  pass: boolean;
}