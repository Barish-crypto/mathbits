export * from "./types.js";
export { STRATEGY_REGISTRY, getStrategy, selectStrategy } from "./strategies.js";
export {
  createLearner,
  getLearner,
  saveLearner,
  setSelfReportedLevel,
  touchDemonstrated,
  getSession,
  saveSession,
  listSessionsForLearner,
  deleteLearnerData,
  exportLearnerData,
} from "./learnerStore.js";
export { buildLessonPlan } from "./lessonPlanner.js";
export { evaluateAnswer } from "./evaluator.js";
export { detectMisconceptions } from "./misconceptions.js";
export { resolveTopicBundle } from "./topicBundles.js";
export {
  startSession,
  planSession,
  teachOrSocratic,
  submitPracticeAnswer,
  pauseSession,
  resumeSession,
  runDiagnosticToCompletion,
} from "./orchestrator.js";
export { ensureTeacherSchema, TEACHER_MIGRATION_ID } from "./migrate.js";
