/**
 * Teacher Orchestrator — wires learner, plan, teach, practice, evaluate, remediate.
 */
import { randomUUID } from "node:crypto";
import { seedGradientDescentSubgraph } from "../knowledgeGraph/seed/gradientDescent.js";
import { buildTeacherGraphContext } from "../knowledgeGraph/teacherBridge.js";
import { resolveConcept } from "../knowledgeGraph/resolve.js";
import { runResearchJob } from "../research/workflow.js";
import { evaluateAnswer } from "./evaluator.js";
import {
  createLearner,
  getLearner,
  getSession,
  saveSession,
  setSelfReportedLevel,
  touchDemonstrated,
} from "./learnerStore.js";
import { buildLessonPlan } from "./lessonPlanner.js";
import { nextSocraticPrompt, recordLearnerTurn } from "./socratic.js";
import { maybeEnrichExplanation } from "./providerRouter.js";
import type {
  ExplanationLevel,
  PedagogicalStrategyId,
  TeacherSession,
  TeacherTurnResult,
} from "./types.js";
import { TEACHER_ENGINE_VERSION } from "./types.js";

function emptyProgress(): TeacherSession["progress"] {
  return {
    lessonsStarted: 0,
    lessonsCompleted: 0,
    conceptsStudied: [],
    assessmentsAttempted: 0,
    demonstratedMasteryConcepts: [],
  };
}

export function startSession(opts: {
  learnerId?: string;
  topic: string;
  level?: ExplanationLevel;
  language?: string;
  preferSocratic?: boolean;
}): TeacherSession {
  const learner =
    (opts.learnerId && getLearner(opts.learnerId)) ||
    createLearner({ learnerId: opts.learnerId, language: opts.language });
  const level = opts.level || learner.difficultyLevel || 2;
  setSelfReportedLevel(learner.learnerId, level, `Learn: ${opts.topic}`);

  const session: TeacherSession = {
    sessionId: `tsess-${randomUUID()}`,
    learnerId: learner.learnerId,
    topic: opts.topic.trim(),
    phase: "DIAGNOSTIC",
    level,
    strategy: opts.preferSocratic ? "socratic" : "direct_instruction",
    diagnosticAnswers: [],
    practiceAnswers: [],
    socratic: [],
    socraticHintCount: 0,
    progress: emptyProgress(),
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    engineVersion: TEACHER_ENGINE_VERSION,
  };
  session.progress.lessonsStarted = 1;
  saveSession(session);
  return session;
}

async function gatherContext(topic: string): Promise<{
  graphMarkdown?: string;
  prerequisites: string[];
  relatedConceptIds: string[];
  researchNotes: string[];
  sources: TeacherTurnResult["sources"];
}> {
  const sources: TeacherTurnResult["sources"] = [];
  let graphMarkdown: string | undefined;
  let prerequisites: string[] = [];
  let relatedConceptIds: string[] = [];
  try {
    seedGradientDescentSubgraph();
    const resolved = resolveConcept(topic);
    const node = resolved.candidates[0]?.node;
    if (node) {
      const ctx = buildTeacherGraphContext(node.id);
      if (ctx) {
        graphMarkdown = ctx.conceptMapMarkdown;
        prerequisites = ctx.prerequisites.map((p) => p.name);
        relatedConceptIds = ctx.related.map((r) => r.id);
        sources.push({ label: "Knowledge Graph", ref: node.id, status: "graph" });
      }
    }
  } catch {
    /* graph optional */
  }

  const researchNotes: string[] = [];
  try {
    const job = await runResearchJob({
      query: topic,
      preferLocalOnly: true,
      persist: false,
    });
    if (job.teacherContext) {
      researchNotes.push(
        ...job.teacherContext.limitations.slice(0, 3),
        `Evidence statuses: ${job.teacherContext.evidenceStatuses.join(", ") || "none"}`
      );
      for (const s of job.teacherContext.supportingSources.slice(0, 4)) {
        sources.push({
          label: s.title,
          ref: s.urlOrIdentifier || s.sourceId,
          status: "research",
        });
      }
    }
  } catch {
    researchNotes.push("Research offline/local path unavailable for this topic.");
  }

  return { graphMarkdown, prerequisites, relatedConceptIds, researchNotes, sources };
}

export async function planSession(
  sessionId: string,
  opts?: { strategy?: PedagogicalStrategyId; allowLive?: boolean }
): Promise<TeacherTurnResult> {
  const session = getSession(sessionId);
  if (!session) throw new Error("session_not_found");
  session.phase = "PLANNING";
  const ctx = await gatherContext(session.topic);
  const plan = buildLessonPlan({
    topic: session.topic,
    level: session.level,
    strategy: opts?.strategy || session.strategy,
    graphMarkdown: ctx.graphMarkdown,
    researchNotes: ctx.researchNotes,
    relatedConceptIds: ctx.relatedConceptIds,
    prerequisites: ctx.prerequisites,
    preferSocratic: session.strategy === "socratic",
  });
  session.plan = plan;
  session.strategy = plan.strategy;
  session.conceptMapMarkdown = ctx.graphMarkdown;
  session.researchSummary = ctx.researchNotes.join(" | ");
  session.phase = "TEACHING";
  session.progress.conceptsStudied = [
    ...new Set([...session.progress.conceptsStudied, plan.topic]),
  ];
  saveSession(session);

  const base = plan.sections.map((s) => `## ${s.title}\n${s.body}`).join("\n\n");
  const enriched = await maybeEnrichExplanation({
    topic: plan.topic,
    level: plan.level,
    baseText: base,
    allowLive: opts?.allowLive,
  });

  return {
    session,
    message: enriched.text,
    plan,
    sources: ctx.sources,
    offline: enriched.offline,
  };
}

export async function teachOrSocratic(
  sessionId: string,
  opts?: { learnerReply?: string; allowLive?: boolean }
): Promise<TeacherTurnResult> {
  const session = getSession(sessionId);
  if (!session) throw new Error("session_not_found");
  if (!session.plan) {
    return planSession(sessionId, { allowLive: opts?.allowLive });
  }

  if (session.strategy === "socratic" && session.phase === "TEACHING") {
    if (opts?.learnerReply) {
      session.socratic.push(recordLearnerTurn(opts.learnerReply));
    }
    const nxt = nextSocraticPrompt({
      topic: session.topic,
      hintCount: session.socraticHintCount,
      lastLearnerAnswer: opts?.learnerReply,
    });
    session.socratic.push(nxt.turn);
    session.socraticHintCount = nxt.nextHintCount;
    if (nxt.forceDirect) {
      session.strategy = "direct_instruction";
      saveSession(session);
      return planSession(sessionId, { strategy: "direct_instruction", allowLive: opts?.allowLive });
    }
    saveSession(session);
    return {
      session,
      message: nxt.turn.text,
      plan: session.plan,
      sources: [{ label: "Socratic engine", ref: "teacher/socratic", status: "deterministic" }],
      offline: true,
    };
  }

  // Direct teaching message from plan
  const msg = session.plan.sections.map((s) => `### ${s.title}\n${s.body}`).join("\n\n");
  const enriched = await maybeEnrichExplanation({
    topic: session.topic,
    level: session.level,
    baseText: msg,
    allowLive: opts?.allowLive,
  });
  session.phase = "PRACTICE";
  saveSession(session);
  return {
    session,
    message: enriched.text,
    plan: session.plan,
    sources: session.plan.evidenceStatusSummary.map((r) => ({
      label: r,
      ref: r,
      status: "plan_ref",
    })),
    offline: enriched.offline,
  };
}

export function submitPracticeAnswer(
  sessionId: string,
  questionId: string,
  answer: string
): TeacherTurnResult {
  const session = getSession(sessionId);
  if (!session?.plan) throw new Error("session_or_plan_missing");
  const q = session.plan.questions.find((x) => x.id === questionId);
  if (!q) throw new Error("question_not_found");

  session.phase = "ASSESSMENT";
  const evaluation = evaluateAnswer(q, answer, session.topic);
  session.practiceAnswers.push({ questionId, answer, evaluation });
  session.progress.assessmentsAttempted += 1;

  if (evaluation.misconceptions.length) {
    session.phase = "REMEDIATION";
  }

  if (evaluation.verdict === "CORRECT" || evaluation.verdict === "PARTIALLY_CORRECT") {
    touchDemonstrated(
      session.learnerId,
      session.plan.relatedConceptIds[0] || session.topic,
      session.plan.topic,
      evaluation.verdict === "CORRECT" ? 0.15 : 0.08,
      `session=${session.sessionId} question=${questionId} verdict=${evaluation.verdict}`
    );
    if (evaluation.verdict === "CORRECT") {
      // Still require repeated evidence for mastery list
      const prior = session.practiceAnswers.filter(
        (a) => a.evaluation?.verdict === "CORRECT"
      ).length;
      if (prior >= 2) {
        session.progress.demonstratedMasteryConcepts = [
          ...new Set([...session.progress.demonstratedMasteryConcepts, session.plan.topic]),
        ];
      }
    }
  }

  const allAnswered = session.plan.questions.every((qq) =>
    session.practiceAnswers.some((a) => a.questionId === qq.id)
  );
  if (allAnswered && session.phase !== "REMEDIATION") {
    session.phase = "COMPLETED";
    session.progress.lessonsCompleted += 1;
  }

  saveSession(session);
  return {
    session,
    message: evaluation.feedback,
    plan: session.plan,
    evaluation,
    misconceptions: evaluation.misconceptions,
    sources: [{ label: "Answer evaluator", ref: "teacher/evaluator", status: "deterministic" }],
    offline: true,
  };
}

export function pauseSession(sessionId: string): TeacherSession {
  const session = getSession(sessionId);
  if (!session) throw new Error("session_not_found");
  session.phase = "PAUSED";
  saveSession(session);
  return session;
}

export function resumeSession(sessionId: string): TeacherSession {
  const session = getSession(sessionId);
  if (!session) throw new Error("session_not_found");
  if (session.phase === "PAUSED" || session.phase === "ABANDONED") {
    session.phase = session.plan ? "TEACHING" : "DIAGNOSTIC";
  }
  saveSession(session);
  return session;
}

/** Full offline E2E helper used by tests and API. */
export async function runDiagnosticToCompletion(opts: {
  topic: string;
  level?: ExplanationLevel;
  answers?: Record<string, string>;
  learnerId?: string;
}): Promise<TeacherTurnResult> {
  const session = startSession({
    topic: opts.topic,
    level: opts.level || 2,
    learnerId: opts.learnerId,
  });
  const planned = await planSession(session.sessionId);
  let last = planned;
  last = await teachOrSocratic(session.sessionId);
  const plan = last.session.plan!;
  for (const q of plan.questions) {
    const ans =
      opts.answers?.[q.id] ||
      `${plan.topic} definition with assumptions and limits; iterative method; related concepts.`;
    last = submitPracticeAnswer(session.sessionId, q.id, ans);
  }
  return last;
}
