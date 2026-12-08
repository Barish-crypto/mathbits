/**
 * M30.4 AI Teacher contracts.
 * Distinguishes self-reported / demonstrated / inferred knowledge.
 * Simplification ≠ scientific fact.
 */

export const TEACHER_ENGINE_VERSION = "ai-teacher-1.0.0";
export const TEACHER_SCHEMA_VERSION = "1.0";

export type ExplanationLevel = 1 | 2 | 3 | 4 | 5;

export function clampExplanationLevel(n: number): ExplanationLevel {
  const v = Number.isFinite(n) ? Math.round(n) : 2;
  if (v <= 1) return 1;
  if (v === 2) return 2;
  if (v === 3) return 3;
  if (v === 4) return 4;
  return 5;
}

export type KnowledgeSourceKind =
  | "self_reported"
  | "demonstrated"
  | "ai_inferred"
  | "unknown";

export type PedagogicalStrategyId =
  | "direct_instruction"
  | "socratic"
  | "worked_examples"
  | "problem_based"
  | "inquiry"
  | "analogical"
  | "conceptual_mapping"
  | "experimental"
  | "retrieval_practice"
  | "spaced_review"
  | "comparative"
  | "error_based";

export type SessionPhase =
  | "CREATED"
  | "DIAGNOSTIC"
  | "PLANNING"
  | "TEACHING"
  | "PRACTICE"
  | "ASSESSMENT"
  | "REMEDIATION"
  | "COMPLETED"
  | "PAUSED"
  | "ABANDONED";

export type AnswerVerdict =
  | "CORRECT"
  | "PARTIALLY_CORRECT"
  | "INCORRECT"
  | "NEEDS_REVIEW";

export type ContentOrigin =
  | "knowledge_object"
  | "knowledge_graph"
  | "research_evidence"
  | "deterministic_template"
  | "ai_enrichment"
  | "educational_simplification";

export interface LearnerConceptState {
  conceptId: string;
  conceptName: string;
  sourceKind: KnowledgeSourceKind;
  estimatedMastery: number; // 0..1 heuristic, not fake certainty
  misconceptions: string[];
  lastAssessedAt?: string;
  evidenceNote: string;
}

export interface LearnerProfile {
  learnerId: string;
  language: string;
  goals: string[];
  currentSubject?: string;
  preferredFormats: string[];
  concepts: LearnerConceptState[];
  difficultyLevel: ExplanationLevel;
  createdAt: string;
  updatedAt: string;
  lastActivityAt: string;
  schemaVersion: typeof TEACHER_SCHEMA_VERSION;
}

export interface StrategySpec {
  id: PedagogicalStrategyId;
  title: string;
  selectionConditions: string[];
  expectedOutcome: string;
  inputRequirements: string[];
  outputContract: string;
  evaluationMethod: string;
  fallback: PedagogicalStrategyId;
}

export interface LessonSection {
  key: string;
  title: string;
  body: string;
  origin: ContentOrigin;
  evidenceRefs: string[];
  estimatedMinutes: number;
}

export interface LessonQuestion {
  id: string;
  kind: "short_answer" | "true_false" | "multiple_choice" | "trace" | "explain";
  prompt: string;
  choices?: string[];
  rubric: string[];
  relatedConceptId?: string;
  /** Deterministic expected notes — not the only acceptable phrasing */
  expectedNotes: string[];
}

export interface LessonPlan {
  planId: string;
  topic: string;
  level: ExplanationLevel;
  strategy: PedagogicalStrategyId;
  objectives: string[];
  prerequisites: string[];
  sections: LessonSection[];
  questions: LessonQuestion[];
  relatedConceptIds: string[];
  estimatedTotalMinutes: number;
  nextRecommendations: string[];
  uncertaintyNotes: string[];
  evidenceStatusSummary: string[];
  createdAt: string;
}

export interface MisconceptionHit {
  id: string;
  relatedConcept: string;
  errorPattern: string;
  evidenceFromAnswer: string;
  severity: "low" | "medium" | "high";
  confidenceBasis: string;
  correctiveExplanation: string;
  remediationExercise: string;
}

export interface EvaluationResult {
  questionId: string;
  verdict: AnswerVerdict;
  scores: {
    correctness: number;
    reasoning: number;
    completeness: number;
  };
  feedback: string;
  misconceptions: MisconceptionHit[];
  rubricNotes: string[];
}

export interface SocraticTurn {
  turnId: string;
  role: "teacher" | "learner";
  text: string;
  hintLevel?: number;
  at: string;
}

export interface TeacherSession {
  sessionId: string;
  learnerId: string;
  topic: string;
  phase: SessionPhase;
  level: ExplanationLevel;
  strategy: PedagogicalStrategyId;
  plan?: LessonPlan;
  diagnosticAnswers: Array<{ questionId: string; answer: string; evaluation?: EvaluationResult }>;
  practiceAnswers: Array<{ questionId: string; answer: string; evaluation?: EvaluationResult }>;
  socratic: SocraticTurn[];
  socraticHintCount: number;
  conceptMapMarkdown?: string;
  researchSummary?: string;
  progress: {
    lessonsStarted: number;
    lessonsCompleted: number;
    conceptsStudied: string[];
    assessmentsAttempted: number;
    /** Demonstrated only — never inferred from time-on-page */
    demonstratedMasteryConcepts: string[];
  };
  createdAt: string;
  updatedAt: string;
  engineVersion: typeof TEACHER_ENGINE_VERSION;
}

export interface TeacherTurnResult {
  session: TeacherSession;
  message: string;
  plan?: LessonPlan;
  evaluation?: EvaluationResult;
  misconceptions?: MisconceptionHit[];
  sources: Array<{ label: string; ref: string; status?: string }>;
  offline: boolean;
}
