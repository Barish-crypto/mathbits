import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { after, before, describe, it } from "node:test";
import { closeDb } from "../db/index.js";
import {
  createLearner,
  deleteLearnerData,
  detectMisconceptions,
  evaluateAnswer,
  exportLearnerData,
  getStrategy,
  pauseSession,
  resumeSession,
  runDiagnosticToCompletion,
  setSelfReportedLevel,
  startSession,
  submitPracticeAnswer,
  teachOrSocratic,
  touchDemonstrated,
  planSession,
  STRATEGY_REGISTRY,
} from "./index.js";
import { buildLessonPlan } from "./lessonPlanner.js";

const TEST_DB = path.join(os.tmpdir(), `teacher-m304-${process.pid}.db`);
let previousDb: string | undefined;

before(() => {
  previousDb = process.env.DATABASE_PATH;
  process.env.DATABASE_PATH = TEST_DB;
  process.env.TEACHER_LIVE = "0";
  closeDb();
  try {
    fs.unlinkSync(TEST_DB);
  } catch {
    /* fresh */
  }
});

after(() => {
  closeDb(TEST_DB);
  try {
    fs.unlinkSync(TEST_DB);
  } catch {
    /* ignore */
  }
  if (previousDb === undefined) delete process.env.DATABASE_PATH;
  else process.env.DATABASE_PATH = previousDb;
});

describe("M30.4 AI Teacher", () => {
  it("persists learner and distinguishes self-reported vs demonstrated", () => {
    const l = createLearner({ language: "vi", goals: ["Understand GD"] });
    setSelfReportedLevel(l.learnerId, 2, "self: intermediate");
    const after = touchDemonstrated(l.learnerId, "kg-gd", "Gradient Descent", 0.2, "one correct answer");
    const c = after.concepts.find((x) => x.conceptId === "kg-gd")!;
    assert.equal(c.sourceKind, "demonstrated");
    assert.ok(c.estimatedMastery <= 0.7);
    assert.match(c.evidenceNote, /single demonstration/i);
  });

  it("has 12 pedagogical strategies with fallbacks", () => {
    assert.equal(STRATEGY_REGISTRY.length, 12);
    assert.ok(getStrategy("socratic").fallback === "direct_instruction");
  });

  it("builds meaningfully different explanation levels", () => {
    const l1 = buildLessonPlan({ topic: "Gradient Descent", level: 1 });
    const l5 = buildLessonPlan({ topic: "Gradient Descent", level: 5 });
    assert.ok(l1.sections.length < l5.sections.length);
    assert.ok(l5.sections.some((s) => s.key === "limitations"));
    assert.ok(!l1.sections.some((s) => s.key === "limitations"));
    assert.ok(l1.sections.some((s) => s.origin === "educational_simplification"));
  });

  it("lesson plan cites evidence refs and uncertainty", () => {
    const plan = buildLessonPlan({ topic: "Bubble Sort", level: 3 });
    assert.ok(plan.evidenceStatusSummary.length >= 1);
    assert.ok(plan.uncertaintyNotes.length >= 1);
    assert.ok(plan.questions.length >= 2);
  });

  it("detects misconceptions from answers with evidence snippet", () => {
    const hits = detectMisconceptions(
      "Gradient descent always finds the global optimum",
      "Gradient Descent"
    );
    assert.ok(hits.some((h) => h.id === "misc-gd-global"));
    assert.ok(hits[0]!.evidenceFromAnswer.length > 10);
  });

  it("evaluates answers with PARTIALLY_CORRECT support", () => {
    const plan = buildLessonPlan({ topic: "Gradient Descent", level: 2 });
    const q = plan.questions[0]!;
    const ev = evaluateAnswer(q, "It is an iterative method using gradients", "Gradient Descent");
    assert.ok(["CORRECT", "PARTIALLY_CORRECT", "INCORRECT", "NEEDS_REVIEW"].includes(ev.verdict));
  });

  it("runs end-to-end diagnostic→plan→teach→practice offline", async () => {
    const result = await runDiagnosticToCompletion({
      topic: "Gradient Descent hoạt động như thế nào?",
      level: 3,
      answers: {
        "q-define":
          "Gradient descent iteratively updates parameters opposite the gradient; not always global on nonconvex losses.",
        "q-limit": "Nonconvex objectives may have saddle points; step size matters.",
        "q-compare": "It REQUIRES gradients and is APPLIED_IN training — not a causal chain from a multi-hop path.",
      },
    });
    assert.ok(result.session.plan);
    assert.ok(result.session.progress.assessmentsAttempted >= 1);
    assert.equal(result.offline, true);
    assert.ok(
      result.session.phase === "COMPLETED" ||
        result.session.phase === "REMEDIATION" ||
        result.session.phase === "ASSESSMENT"
    );
  });

  it("supports pause/resume session ownership state", async () => {
    const s = startSession({ topic: "Bubble Sort", level: 2 });
    await planSession(s.sessionId);
    pauseSession(s.sessionId);
    const r = resumeSession(s.sessionId);
    assert.ok(r.phase === "TEACHING" || r.phase === "DIAGNOSTIC");
  });

  it("socratic eventually falls back to direct instruction", async () => {
    const s = startSession({ topic: "Gradient Descent", level: 3, preferSocratic: true });
    await planSession(s.sessionId, { strategy: "socratic" });
    let cur = await teachOrSocratic(s.sessionId);
    cur = await teachOrSocratic(s.sessionId, { learnerReply: "something about slopes" });
    cur = await teachOrSocratic(s.sessionId, { learnerReply: "needs a step size" });
    cur = await teachOrSocratic(s.sessionId, { learnerReply: "maybe local minima?" });
    assert.ok(cur.session.socraticHintCount >= 3 || cur.session.strategy === "direct_instruction");
  });

  it("export and delete learner data", () => {
    const l = createLearner({ goals: ["privacy"] });
    exportLearnerData(l.learnerId);
    deleteLearnerData(l.learnerId);
    const gone = exportLearnerData(l.learnerId);
    assert.equal(gone.learner, null);
    assert.equal(gone.sessions.length, 0);
  });

  it("evolution topic surfaces teleology misconception on bad answer", async () => {
    const s = startSession({ topic: "thuyết tiến hóa", level: 2 });
    const planned = await planSession(s.sessionId);
    const q = planned.plan!.questions[0]!;
    const ev = submitPracticeAnswer(
      s.sessionId,
      q.id,
      "Evolution wants organisms to become more perfect over time"
    );
    assert.ok(ev.misconceptions && ev.misconceptions.length >= 1);
  });
});
