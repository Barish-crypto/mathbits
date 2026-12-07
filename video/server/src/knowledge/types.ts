/**
 * M30.1 Knowledge Architecture — shared contracts.
 * Distinguishes algorithms, models, laws, mechanisms, etc.
 * Simulation state must come from deterministic engines, never from LLM invention.
 */

export const KNOWLEDGE_ENGINE_VERSION = "knowledge-architecture-1.0.0";
export const KNOWLEDGE_PACKAGE_VERSION = "1.0";

/** Explicit knowledge kinds — do not collapse into one inaccurate type. */
export type KnowledgeKind =
  | "algorithm"
  | "mathematical_model"
  | "physical_law"
  | "scientific_theory"
  | "biological_mechanism"
  | "computational_simulation"
  | "empirical_observation"
  | "hypothesis"
  | "concept"
  | "equation"
  | "process";

export type VerificationStatus =
  | "verified"
  | "partially_verified"
  | "established_textbook"
  | "active_research"
  | "competing_hypotheses"
  | "simplified_teaching_model"
  | "approximation"
  | "speculation"
  | "unverified"
  | "insufficient_evidence";

export type EvidenceConfidence = "high" | "medium" | "low" | "unknown";

export interface SourceProvenance {
  id: string;
  title: string;
  authorsOrOrg?: string;
  publicationDate?: string;
  urlOrIdentifier?: string;
  retrievedAt: string;
  relevantPassage?: string;
  claimSupported: string;
  verificationStatus: VerificationStatus;
  confidence: EvidenceConfidence;
  limitations?: string;
  /** Never treat AI text as independent scientific evidence. */
  isAiGenerated: false;
}

export interface KnowledgeRelation {
  targetId: string;
  relation:
    | "prerequisite"
    | "related"
    | "specializes"
    | "implements"
    | "approximates"
    | "contradicts"
    | "extends";
  note?: string;
}

export interface LearningObjective {
  id: string;
  text: string;
  bloomLevel?: "remember" | "understand" | "apply" | "analyze" | "evaluate" | "create";
}

export interface VariableSpec {
  name: string;
  meaning: string;
  unit?: string;
  domain?: string;
  defaultValue?: string | number | boolean;
}

export interface IoSchemaField {
  name: string;
  type: "number" | "string" | "boolean" | "array" | "object";
  description: string;
  required?: boolean;
}

/** Shared metadata every knowledge object carries. */
export interface KnowledgeObjectBase {
  id: string;
  title: string;
  domainId: string;
  subdomainId?: string;
  kind: KnowledgeKind;
  definition: string;
  explanation: string;
  prerequisites: string[];
  learningObjectives: LearningObjective[];
  assumptions: string[];
  constraints: string[];
  scientificLimitations: string[];
  evidence: SourceProvenance[];
  relations: KnowledgeRelation[];
  visualizationSpecId?: string;
  simulationSpecId?: string;
  teachingPlanId?: string;
  assessmentPlanId?: string;
  version: string;
  verificationStatus: VerificationStatus;
  tags: string[];
  createdAt: string;
  updatedAt: string;
}

export interface AlgorithmKnowledge extends KnowledgeObjectBase {
  kind: "algorithm";
  pseudocode: string;
  inputSchema: IoSchemaField[];
  outputSchema: IoSchemaField[];
  preconditions: string[];
  postconditions: string[];
  invariants: string[];
  complexity: { time?: string; space?: string; notes?: string };
  testFixtures: AlgorithmTestFixture[];
}

export interface AlgorithmTestFixture {
  id: string;
  input: unknown;
  expectedOutput: unknown;
  note?: string;
}

export interface MathematicalModelKnowledge extends KnowledgeObjectBase {
  kind: "mathematical_model";
  mathematicalFormulation: string;
  variables: VariableSpec[];
  parameters: VariableSpec[];
  validityDomain: string;
  approximationNotes?: string;
}

export interface PhysicalLawKnowledge extends KnowledgeObjectBase {
  kind: "physical_law";
  mathematicalFormulation: string;
  variables: VariableSpec[];
  validityDomain: string;
}

export interface ScientificTheoryKnowledge extends KnowledgeObjectBase {
  kind: "scientific_theory";
  coreClaims: string[];
  competingAlternatives?: string[];
}

export interface BiologicalMechanismKnowledge extends KnowledgeObjectBase {
  kind: "biological_mechanism";
  stages: string[];
  moleculesOrActors?: string[];
  scale?: string;
}

export interface ComputationalSimulationKnowledge extends KnowledgeObjectBase {
  kind: "computational_simulation";
  underlyingModelIds: string[];
  numericalMethod?: string;
  stochastic: boolean;
}

export interface EmpiricalObservationKnowledge extends KnowledgeObjectBase {
  kind: "empirical_observation";
  observedQuantity: string;
  measurementNotes?: string;
}

export interface HypothesisKnowledge extends KnowledgeObjectBase {
  kind: "hypothesis";
  testablePrediction: string;
  statusNote: string;
}

export interface ConceptKnowledge extends KnowledgeObjectBase {
  kind: "concept";
}

export interface EquationKnowledge extends KnowledgeObjectBase {
  kind: "equation";
  mathematicalFormulation: string;
  variables: VariableSpec[];
}

export interface ProcessKnowledge extends KnowledgeObjectBase {
  kind: "process";
  stages: string[];
}

export type KnowledgeObject =
  | AlgorithmKnowledge
  | MathematicalModelKnowledge
  | PhysicalLawKnowledge
  | ScientificTheoryKnowledge
  | BiologicalMechanismKnowledge
  | ComputationalSimulationKnowledge
  | EmpiricalObservationKnowledge
  | HypothesisKnowledge
  | ConceptKnowledge
  | EquationKnowledge
  | ProcessKnowledge;

/** Taxonomy nodes are data-driven — not hardcoded into FE components. */
export interface TaxonomyDomain {
  id: string;
  number: string;
  title: string;
  summary: string;
  subdomains: TaxonomySubdomain[];
}

export interface TaxonomySubdomain {
  id: string;
  title: string;
  topics: TaxonomyTopic[];
}

export interface TaxonomyTopic {
  id: string;
  title: string;
  conceptIds: string[];
  /** Seeded knowledge object ids under this topic. */
  knowledgeObjectIds: string[];
  simulationCapable: boolean;
}

export interface TaxonomyDocument {
  version: string;
  updatedAt: string;
  disclaimer: string;
  domains: TaxonomyDomain[];
}

/** Algorithm execution — separate from AI explanation. */
export interface AlgorithmStepEvent {
  stepIndex: number;
  label: string;
  state: Record<string, unknown>;
  highlight?: Record<string, unknown>;
}

export interface AlgorithmExecutionResult {
  algorithmId: string;
  engineId: string;
  deterministic: true;
  seed?: string | number;
  input: unknown;
  output: unknown;
  steps: AlgorithmStepEvent[];
  invariantsChecked: string[];
  fixturePass?: boolean;
  durationMs: number;
}

export interface AlgorithmExecutionEngine {
  id: string;
  algorithmId: string;
  inputSchema: IoSchemaField[];
  execute(input: unknown): AlgorithmExecutionResult;
}

/** Scientific / general simulation contract (engines land in later milestones). */
export type SimulationSystemClass =
  | "deterministic"
  | "stochastic"
  | "discrete"
  | "continuous"
  | "hybrid";

export interface SimulationSpec {
  id: string;
  knowledgeObjectId: string;
  systemClass: SimulationSystemClass[];
  variables: VariableSpec[];
  parameters: VariableSpec[];
  equations?: string[];
  initialConditions?: Record<string, unknown>;
  boundaryConditions?: string[];
  timeStep?: { value: number; unit: string };
  numericalMethod?: string;
  approximationNotes?: string;
  errorNotes?: string;
  stabilityNotes?: string;
  validityDomain: string;
  limitations: string[];
  /** false until equations + implementation validated. */
  scientificallyValidated: false;
}

export type VisualizationKind =
  | "chart_2d"
  | "graph_network"
  | "timeline"
  | "state_diagram"
  | "math_plot"
  | "particle_system"
  | "scene_2_5d"
  | "scene_3d"
  | "animated_simulation"
  | "virtual_camera";

export interface VisualizationSpec {
  id: string;
  knowledgeObjectId: string;
  kind: VisualizationKind;
  /** Must bind to real simulation/knowledge state — not decorative-only. */
  bindsToStateKeys: string[];
  rendererHint: string;
  cameraHints?: string[];
  decorativeOnly: false;
}

export type LearnerLevel = "beginner" | "intermediate" | "advanced" | "formal";

export interface TeachingPlan {
  id: string;
  knowledgeObjectId: string;
  level: LearnerLevel;
  introduction: string;
  explanation: string;
  derivationOrSteps?: string[];
  workedExample?: string;
  analogies: string[];
  misconceptions: string[];
  applications: string[];
  whatIsKnown: string[];
  whatIsAssumed: string[];
  whatIsSimplified: string[];
  whatIsUncertain: string[];
  outOfScope: string[];
  exercises: string[];
  reviewQuestions: string[];
  sourceIds: string[];
}

export interface AssessmentPlan {
  id: string;
  knowledgeObjectId: string;
  items: Array<{
    id: string;
    prompt: string;
    kind: "short_answer" | "multiple_choice" | "trace_algorithm" | "explain";
    expectedNotes: string;
  }>;
}

export interface LessonContract {
  id: string;
  knowledgeObjectId: string;
  title: string;
  sections: Array<{
    role:
      | "introduction"
      | "objectives"
      | "explanation"
      | "basis"
      | "simulation"
      | "experiment"
      | "comparison"
      | "assessment"
      | "summary"
      | "related";
    contentRef: string;
  }>;
}

/** Capability-based MCP registry entry — verified at runtime, never assumed. */
export type McpCapabilityStatus =
  | "verified_live"
  | "verified_mock"
  | "designed_unverified"
  | "unavailable"
  | "forbidden";

export interface McpCapability {
  id: string;
  toolName: string;
  purpose: string;
  status: McpCapabilityStatus;
  requiresKey: boolean;
  schemaValidated: boolean;
  permission: "allowlisted" | "denied" | "unknown";
  notes: string;
}

export interface EducationalKnowledgePackage {
  id: string;
  version: typeof KNOWLEDGE_PACKAGE_VERSION;
  engineVersion: typeof KNOWLEDGE_ENGINE_VERSION;
  createdAt: string;
  query: string;
  knowledgeObject: KnowledgeObject;
  teachingPlan: TeachingPlan;
  assessmentPlan: AssessmentPlan;
  lesson: LessonContract;
  simulationSpec?: SimulationSpec;
  visualizationSpec?: VisualizationSpec;
  execution?: AlgorithmExecutionResult;
  mcp: {
    requiredForBasicFlow: false;
    capabilities: McpCapability[];
  };
  videoCompat: {
    canFeedFreeProduce: true;
    topicSuggestion: string;
    notes: string[];
  };
  honesty: {
    inventoryOnlyModules: string[];
    notImplemented: string[];
  };
}
