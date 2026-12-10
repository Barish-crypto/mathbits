/**
 * M7.7 — Universal Narrative & Storytelling Intelligence Engine (`m7.7.v1`)
 *
 * Strongly typed contracts for narrative planning, 15 story structures,
 * 12 storytelling styles, 10 hook types, 6 narrator personas, 11 epistemic
 * statement types, factual integrity validation, multi-duration adaptation,
 * authoritative M4 timeline pacing, 16-dimension evaluation, and variant comparison.
 */

import type { M43EducationalScript, M43Storyboard } from "../m43/timelineEngine.js";

export const M77_SCHEMA_VERSION = "m7.7.v1" as const;

export type M77CapabilityStatus = "COMPLETE" | "PARTIAL" | "BLOCKED" | "UNSUPPORTED";

export type M77NarrativeDomain =
  | "mathematics"
  | "physics"
  | "chemistry"
  | "biology"
  | "astronomy_cosmology"
  | "computer_science_ai"
  | "engineering"
  | "earth_science"
  | "economics"
  | "history_of_science"
  | "complex_systems"
  | "general_stem";

export type M77NarrativeStructureId =
  | "MYSTERY_INVESTIGATION_DISCOVERY"
  | "QUESTION_EXPLORATION_ANSWER"
  | "PROBLEM_MECHANISM_SOLUTION"
  | "OBSERVATION_HYPOTHESIS_EXPERIMENT_RESULT"
  | "HISTORICAL_DISCOVERY_JOURNEY"
  | "CAUSE_EFFECT_CONSEQUENCE"
  | "MICRO_TO_MACRO_SCALE"
  | "SIMPLE_TO_COMPLEX_SYSTEM"
  | "MYTH_EVIDENCE_CORRECTION"
  | "COMPARISON_DIFFERENCE_INSIGHT"
  | "JOURNEY_THROUGH_SYSTEM"
  | "FAILURE_DEBUGGING_UNDERSTANDING"
  | "PREDICTION_SIMULATION_VERIFICATION"
  | "DOCUMENTARY_EXPLANATION"
  | "MATHEMATICAL_DERIVATION_NARRATIVE";

export type M77HookType =
  | "INTRIGUING_QUESTION"
  | "COUNTERINTUITIVE_FACT"
  | "VISUAL_MYSTERY"
  | "REAL_WORLD_PROBLEM"
  | "SCIENTIFIC_PREDICTION"
  | "HISTORICAL_PUZZLE"
  | "MATHEMATICAL_PARADOX"
  | "SCALE_COMPARISON"
  | "EXPERIMENTAL_OBSERVATION"
  | "UNEXPECTED_CONSEQUENCE";

export type M77StatementType =
  | "VERIFIED_FACT"
  | "CONDITIONALLY_SUPPORTED"
  | "HYPOTHESIS"
  | "MODEL_OUTPUT"
  | "MATHEMATICAL_DERIVATION"
  | "APPROXIMATION"
  | "ANALOGY"
  | "HYPOTHETICAL_SCENARIO"
  | "DRAMATIZATION"
  | "HISTORICAL_RECONSTRUCTION"
  | "UNKNOWN";

export type M77StorytellingStyleId =
  | "EDUCATIONAL_EXPLAINER"
  | "SCIENTIFIC_DOCUMENTARY"
  | "CINEMATIC_SCIENCE"
  | "MYSTERY_AND_DISCOVERY"
  | "INVESTIGATIVE"
  | "HISTORICAL_SCIENCE"
  | "EXPERIMENTAL"
  | "MATHEMATICAL_JOURNEY"
  | "ENGINEERING_CASE_STUDY"
  | "TECHNICAL_DEEP_DIVE"
  | "CONCEPTUAL_VISUALIZATION"
  | "NARRATIVE_SCIENCE";

export type M77PersonaId =
  | "NEUTRAL_SCIENTIFIC_NARRATOR"
  | "CURIOUS_INVESTIGATOR"
  | "DOCUMENTARY_NARRATOR"
  | "EXPERIMENTAL_GUIDE"
  | "HISTORICAL_GUIDE"
  | "TECHNICAL_INSTRUCTOR";

export type M77DurationPreset = "30s" | "60s" | "3m" | "5m" | "10m" | "long_form";

export type M77EvalStatus =
  | "PASS"
  | "WARNING"
  | "FAIL"
  | "NOT_VERIFIED"
  | "NOT_APPLICABLE";

export type M77VisualRequestType =
  | "DIAGRAM"
  | "EQUATION"
  | "GRAPH"
  | "REAL_WORLD_EXAMPLE"
  | "2D_ANIMATION"
  | "3D_VISUALIZATION"
  | "SCIENTIFIC_SIMULATION"
  | "COMPARISON"
  | "HISTORICAL_TIMELINE"
  | "CONCEPTUAL_ILLUSTRATION";

export type M77BeatRole =
  | "OPENING"
  | "HOOK"
  | "CONTEXT"
  | "CENTRAL_QUESTION"
  | "KNOWLEDGE_GAP"
  | "INVESTIGATION"
  | "DISCOVERY"
  | "EXPLANATION"
  | "EVIDENCE"
  | "SIMULATION"
  | "CONSEQUENCES"
  | "RESOLUTION"
  | "RECAP"
  | "CONCLUSION"
  | "NEXT_QUESTION";

export interface M77NarrativeStatement {
  statementId: string;
  beatId: string;
  text: string;
  statementType: M77StatementType;
  claimIds: string[];
  evidenceRefs: string[];
  scientificVerdict:
    | "SUPPORTED"
    | "CONDITIONALLY_SUPPORTED"
    | "UNCERTAIN"
    | "CONTRADICTED"
    | "NOT_VERIFIED";
  caveats: string[];
  assumptions: string[];
  isFictionalOrDramatized: boolean;
  preservesUncertainty: boolean;
}

export interface M77HookSpec {
  hookId: string;
  hookType: M77HookType;
  text: string;
  statementType: M77StatementType;
  evidenceRefs: string[];
  resolvedInBeatId: string;
  resolutionNote: string;
  audienceFitNote: string;
  contextSafe: boolean;
}

export interface M77HookValidationResult {
  passed: boolean;
  truthful: boolean;
  relevantToTopic: boolean;
  evidenceSupported: boolean;
  resolvedByVideo: boolean;
  contextSafe: boolean;
  violations: Array<{
    code:
      | "FAKE_STATISTIC"
      | "INVENTED_QUOTATION"
      | "FABRICATED_DISCOVERY"
      | "FALSE_URGENCY"
      | "UNSUPPORTED_MYSTERY_CLAIM"
      | "UNRESOLVED_CLICKBAIT"
      | "MISSING_EVIDENCE_REF"
      | "OFF_TOPIC";
    message: string;
    severity: "CRITICAL" | "HIGH";
  }>;
}

export interface M77NarrativeBeat {
  beatId: string;
  chapterId: string;
  index: number;
  role: M77BeatRole;
  title: string;
  purpose: string;
  informationIntroduced: string[];
  prerequisitesUsed: string[];
  questionRaised: string | null;
  questionResolved: string | null;
  claimsReferenced: string[];
  evidenceReferences: string[];
  explanationObjective: string;
  visualRequirement: {
    type: M77VisualRequestType;
    description: string;
    visualPlanSceneRef: string | null;
    minComprehensionSec: number;
  };
  simulationRequirement: {
    required: boolean;
    simulationRefId: string | null;
    solverUsed: string | null;
    summaryOutput: string | null;
    isRealComputedOutput: boolean;
    m76IntegrationStatus: M77CapabilityStatus;
  };
  narrationIntention: string;
  narrationText: string;
  statements: M77NarrativeStatement[];
  requiredCaveats: string[];
  transitionToNext: string;
  estimatedDurationSec: number;
  measuredNarrationDurationSec: number | null;
}

export interface M77ChapterSpec {
  chapterId: string;
  index: number;
  title: string;
  objective: string;
  beatIds: string[];
  estimatedDurationSec: number;
}

export interface M77VisualMoment {
  momentId: string;
  beatId: string;
  requestType: M77VisualRequestType;
  narrativePurpose: string;
  visualPlanRef: string | null;
  explicitAnalogyWarning: string | null;
}

export interface M77SimulationMoment {
  momentId: string;
  beatId: string;
  topicConcept: string;
  solverUsed: string;
  m76Status: M77CapabilityStatus;
  computedSummary: Record<string, number | string>;
  outputHash: string;
  limitationNote: string;
  isObservationNotModel: false;
}

export interface M77TransitionSpec {
  fromBeatId: string;
  toBeatId: string;
  bridgeType: "CAUSAL" | "QUESTION_ANSWER" | "CONTRAST" | "SCALE_SHIFT" | "EVIDENCE_REVEAL" | "RECAP";
  cueText: string;
  transitionDurationSec: number;
}

export interface M77CallbackSpec {
  callbackId: string;
  introducedInBeatId: string;
  resolvedInBeatId: string;
  motif: string;
  resolutionSummary: string;
}

export interface M77DurationAdaptationReport {
  targetPreset: M77DurationPreset;
  targetDurationSec: number;
  adaptedEstimatedDurationSec: number;
  chapterCount: number;
  beatCount: number;
  retainedElements: string[];
  compressedElements: string[];
  removedElements: string[];
  preservationChecklist: {
    centralLearningObjectivePreserved: boolean;
    essentialDefinitionsPreserved: boolean;
    necessaryAssumptionsPreserved: boolean;
    importantLimitationsPreserved: boolean;
    scientificCaveatsPreserved: boolean;
    coreEvidencePreserved: boolean;
  };
  rationale: string;
}

export interface M77TimingDiagnostics {
  durationStatus:
    | "ESTIMATED_DURATION"
    | "MEASURED_NARRATION_DURATION"
    | "MEASURED_FINAL_VIDEO_DURATION"
    | "UNKNOWN_DURATION";
  targetDurationSec: number;
  estimatedDurationSec: number;
  measuredNarrationDurationSec: number | null;
  measuredFinalVideoDurationSec: number | null;
  withinTargetTolerance: boolean;
  detectedIssues: Array<{
    code:
      | "OVERLOADED_SEGMENT"
      | "EXCESSIVE_TRANSITION"
      | "REPEATED_EXPLANATION"
      | "RAPID_CONCEPT_SWITCHING"
      | "VISUAL_PREMATURE_EXIT"
      | "NARRATION_VISUAL_OVERRUN"
      | "DURATION_EXCEEDS_TARGET";
    beatId: string | null;
    severity: "WARNING" | "FAIL";
    message: string;
  }>;
  maxBigramRepetition: number;
  authoritativeTimelineRef: string | null;
}

export interface M77FactualIntegrityIssue {
  issueId: string;
  ruleNumber: 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10;
  code:
    | "HYPOTHESIS_AS_FACT"
    | "SIMULATION_AS_OBSERVATION"
    | "ANALOGY_AS_PROOF"
    | "INVENTED_HISTORICAL_QUOTE"
    | "UNSUPPORTED_CAUSALITY"
    | "MISSING_SCIENTIFIC_CAVEAT"
    | "MISSING_ASSUMPTION_OR_LIMITATION"
    | "UNCERTAINTY_ERASED"
    | "SHORTENED_CAVEAT_DROPPED"
    | "UNSUPPORTED_OR_CONTRADICTED_CLAIM"
    | "DRAMATIZATION_AS_FACT"
    | "FAKE_STATISTIC";
  beatId: string | null;
  statementId: string | null;
  severity: "CRITICAL" | "HIGH" | "MEDIUM";
  message: string;
  actionRequired: "CORRECT" | "QUALIFY" | "REMOVE" | "BLOCK";
}

export interface M77FactualIntegrityReport {
  passed: boolean;
  blocked: boolean;
  checkedStatementCount: number;
  statementTypeBreakdown: Partial<Record<M77StatementType, number>>;
  issues: M77FactualIntegrityIssue[];
  hookValidation: M77HookValidationResult;
  contradictedClaimsBlocked: string[];
  caveatPreservationOk: boolean;
}

export type M77EvalDimension =
  | "HOOK_TRUTHFULNESS"
  | "TOPIC_RELEVANCE"
  | "AUDIENCE_ALIGNMENT"
  | "NARRATIVE_COHERENCE"
  | "STORY_PROGRESSION"
  | "CENTRAL_QUESTION_CLARITY"
  | "EDUCATIONAL_USEFULNESS"
  | "EVIDENCE_INTEGRATION"
  | "SCIENTIFIC_INTEGRITY"
  | "CONCEPTUAL_CONTINUITY"
  | "VISUAL_NARRATIVE_ALIGNMENT"
  | "SIMULATION_RELEVANCE"
  | "PACING"
  | "TRANSITION_QUALITY"
  | "ENDING_AND_RESOLUTION"
  | "DURATION_COMPLIANCE";

export interface M77EvaluationDimensionResult {
  dimension: M77EvalDimension;
  status: M77EvalStatus;
  hardGate: boolean;
  evidence: string;
}

export interface M77NarrativeEvaluationReport {
  evaluationId: string;
  planId: string;
  overallStatus: "PASS" | "WARNING" | "FAIL" | "BLOCKED";
  hardGatesPassed: boolean;
  dimensions: M77EvaluationDimensionResult[];
  passCount: number;
  warningCount: number;
  failCount: number;
  notVerifiedCount: number;
  notApplicableCount: number;
  audienceEngagementMetrics: "NOT_VERIFIED_NO_REAL_VIEWER_DATA";
  evaluatedAt: string;
}

export interface M77ScriptSegmentSpec {
  segmentId: string;
  beatId: string;
  role: M77BeatRole;
  text: string;
  purpose: string;
  durationEstimateSec: number;
  narrationIntent: string;
  referencedClaims: string[];
  evidenceReferences: string[];
  explanationReferences: string[];
  visualDirectionReference: string | null;
  simulationReference: string | null;
  transitionInstruction: string;
  requiredCaveats: string[];
}

export interface M77AdaptiveScript {
  scriptId: string;
  planId: string;
  language: string;
  personaId: M77PersonaId;
  segments: M77ScriptSegmentSpec[];
  m43Script: M43EducationalScript;
  m43Storyboard: M43Storyboard;
}

export interface M77DecisionRationale {
  decisionKey: string;
  choice: string;
  reason: string;
  evidenceRef: string | null;
}

export interface NarrativePlan {
  schemaVersion: typeof M77_SCHEMA_VERSION;
  id: string;
  version: number;
  parentPlanId: string | null;
  topicId: string;
  topic: string;
  language: string;
  domain: M77NarrativeDomain;
  audience: string;
  centralQuestion: string;
  storyPremise: string;
  audiencePromise: string;
  narrativeStructure: M77NarrativeStructureId;
  narrativeStyle: M77StorytellingStyleId;
  persona: {
    personaId: M77PersonaId;
    label: string;
    isFictionalGuide: boolean;
    dramatizationBoundaryNote: string;
  };
  openingHook: M77HookSpec;
  centralConflict: string;
  investigation: string;
  discovery: string;
  climax: string;
  resolution: string;
  conclusion: string;
  chapters: M77ChapterSpec[];
  narrativeBeats: M77NarrativeBeat[];
  factualClaims: Array<{
    claimId: string;
    text: string;
    statementType: M77StatementType;
    verdict: "SUPPORTED" | "CONDITIONALLY_SUPPORTED" | "UNCERTAIN" | "CONTRADICTED" | "NOT_VERIFIED";
    evidenceRefs: string[];
    caveats: string[];
  }>;
  evidenceReferences: string[];
  explanationReferences: string[];
  visualMoments: M77VisualMoment[];
  simulationMoments: M77SimulationMoment[];
  emotionalTone: string;
  pacingPlan: M77TimingDiagnostics;
  durationAdaptation: M77DurationAdaptationReport;
  transitions: M77TransitionSpec[];
  callbacks: M77CallbackSpec[];
  estimatedDuration: number;
  confidence: number;
  limitations: string[];
  decisions: M77DecisionRationale[];
  factualIntegrity: M77FactualIntegrityReport;
  evaluation: M77NarrativeEvaluationReport;
  adaptiveScript: M77AdaptiveScript;
  validationStatus: "VALIDATED" | "WARNING" | "BLOCKED";
  integrationStatus: {
    m71TopicUnderstanding: M77CapabilityStatus;
    m72DeepResearch: M77CapabilityStatus;
    m73ScientificReasoning: M77CapabilityStatus;
    m74AdaptiveExplanation: M77CapabilityStatus;
    m75VisualDirector: M77CapabilityStatus;
    m76SimulationEngine: M77CapabilityStatus;
    m43ScriptStoryboardTimeline: M77CapabilityStatus;
    m64ArtifactRegistry: M77CapabilityStatus;
    m65KnowledgeTraceability: M77CapabilityStatus;
  };
  provenance: {
    ownerId: string;
    createdAt: string;
    m71UnderstandingId: string | null;
    m72ResearchId: string | null;
    m73ReasoningId: string | null;
    m74ExplanationId: string | null;
    m75VisualPlanId: string | null;
    m62WorkflowId: string | null;
    m64ArtifactIds: string[];
    skillsReferenced: string[];
    hostMediatedAgentReceipts: string[];
  };
}

export interface M77VariantSummary {
  variantId: string;
  label: string;
  planId: string;
  narrativeStructure: M77NarrativeStructureId;
  narrativeStyle: M77StorytellingStyleId;
  whyGenerated: string;
  strengths: string[];
  weaknesses: string[];
  unresolvedRisks: string[];
  metrics: {
    evidenceIntegrityPassed: boolean;
    scientificIntegrityStatus: M77EvalStatus;
    learningObjectiveCoverage: number;
    coherenceStatus: M77EvalStatus;
    audienceSuitability: M77EvalStatus;
    visualFeasibility: M77EvalStatus;
    estimatedDurationSec: number;
    productionResourceTier: "LOW_2D" | "MODERATE_CPU_3D" | "HIGH_MULTI_SIM";
  };
}

export interface M77VariantComparisonReport {
  comparisonId: string;
  topic: string;
  variants: M77VariantSummary[];
  selectedVariantId: string | null;
  selectionEvidence: string;
  createdAt: string;
}

export interface M77CreateNarrativeConfig {
  mode: "AUTO" | "CUSTOM";
  narrativeStyle?: M77StorytellingStyleId;
  narrativeStructure?: M77NarrativeStructureId;
  hookType?: M77HookType;
  personaId?: M77PersonaId;
  storyDepth?: "CONCISE" | "STANDARD" | "DEEP";
  pacingPreference?: "CALM" | "BALANCED" | "DYNAMIC";
  durationPreset?: M77DurationPreset;
  generateVariants?: boolean;
}
