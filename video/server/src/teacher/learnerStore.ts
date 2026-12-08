import { randomUUID } from "node:crypto";
import { getDb } from "../db/index.js";
import { ensureTeacherSchema } from "./migrate.js";
import type { ExplanationLevel, LearnerProfile, TeacherSession } from "./types.js";
import { TEACHER_SCHEMA_VERSION } from "./types.js";

function db() {
  const d = getDb();
  ensureTeacherSchema(d);
  return d;
}

export function createLearner(opts?: {
  learnerId?: string;
  language?: string;
  goals?: string[];
}): LearnerProfile {
  const now = new Date().toISOString();
  const profile: LearnerProfile = {
    learnerId: opts?.learnerId || `learner-${randomUUID()}`,
    language: opts?.language || "vi",
    goals: opts?.goals || [],
    preferredFormats: ["step_by_step", "examples"],
    concepts: [],
    difficultyLevel: 2,
    createdAt: now,
    updatedAt: now,
    lastActivityAt: now,
    schemaVersion: TEACHER_SCHEMA_VERSION,
  };
  saveLearner(profile);
  return profile;
}

export function saveLearner(profile: LearnerProfile): void {
  const now = new Date().toISOString();
  profile.updatedAt = now;
  profile.lastActivityAt = now;
  db()
    .prepare(
      `INSERT INTO teacher_learners (learner_id, payload_json, updated_at) VALUES (?,?,?)
       ON CONFLICT(learner_id) DO UPDATE SET payload_json=excluded.payload_json, updated_at=excluded.updated_at`
    )
    .run(profile.learnerId, JSON.stringify(profile), now);
}

export function getLearner(learnerId: string): LearnerProfile | null {
  const row = db()
    .prepare("SELECT payload_json FROM teacher_learners WHERE learner_id = ?")
    .get(learnerId) as { payload_json: string } | undefined;
  if (!row) return null;
  try {
    return JSON.parse(row.payload_json) as LearnerProfile;
  } catch {
    return null;
  }
}

export function touchDemonstrated(
  learnerId: string,
  conceptId: string,
  conceptName: string,
  masteryDelta: number,
  evidenceNote: string
): LearnerProfile {
  const learner = getLearner(learnerId) || createLearner({ learnerId });
  const existing = learner.concepts.find((c) => c.conceptId === conceptId);
  if (existing) {
    existing.sourceKind = "demonstrated";
    existing.estimatedMastery = Math.max(
      0,
      Math.min(1, existing.estimatedMastery + masteryDelta)
    );
    existing.evidenceNote = evidenceNote;
    existing.lastAssessedAt = new Date().toISOString();
  } else {
    learner.concepts.push({
      conceptId,
      conceptName,
      sourceKind: "demonstrated",
      estimatedMastery: Math.max(0, Math.min(1, 0.35 + masteryDelta)),
      misconceptions: [],
      lastAssessedAt: new Date().toISOString(),
      evidenceNote,
    });
  }
  // One correct answer must not imply mastery
  const c = learner.concepts.find((x) => x.conceptId === conceptId)!;
  if (!/multiple|repeated/i.test(evidenceNote)) {
    if (c.estimatedMastery > 0.75) {
      c.estimatedMastery = Math.min(c.estimatedMastery, 0.7);
    }
    if (!/single demonstration/i.test(c.evidenceNote)) {
      c.evidenceNote = `${c.evidenceNote} (capped: single demonstration ≠ mastery)`.trim();
    }
  }
  saveLearner(learner);
  return learner;
}

export function setSelfReportedLevel(
  learnerId: string,
  level: ExplanationLevel,
  goal?: string
): LearnerProfile {
  const learner = getLearner(learnerId) || createLearner({ learnerId });
  learner.difficultyLevel = level;
  if (goal) learner.goals = [...new Set([...learner.goals, goal])];
  saveLearner(learner);
  return learner;
}

export function saveSession(session: TeacherSession): void {
  const now = new Date().toISOString();
  session.updatedAt = now;
  db()
    .prepare(
      `INSERT INTO teacher_sessions (session_id, learner_id, phase, topic, payload_json, updated_at)
       VALUES (?,?,?,?,?,?)
       ON CONFLICT(session_id) DO UPDATE SET
         learner_id=excluded.learner_id,
         phase=excluded.phase,
         topic=excluded.topic,
         payload_json=excluded.payload_json,
         updated_at=excluded.updated_at`
    )
    .run(
      session.sessionId,
      session.learnerId,
      session.phase,
      session.topic,
      JSON.stringify(session),
      now
    );
  const learner = getLearner(session.learnerId);
  if (learner) {
    learner.currentSubject = session.topic;
    saveLearner(learner);
  }
}

export function getSession(sessionId: string): TeacherSession | null {
  const row = db()
    .prepare("SELECT payload_json FROM teacher_sessions WHERE session_id = ?")
    .get(sessionId) as { payload_json: string } | undefined;
  if (!row) return null;
  try {
    return JSON.parse(row.payload_json) as TeacherSession;
  } catch {
    return null;
  }
}

export function listSessionsForLearner(learnerId: string): TeacherSession[] {
  const rows = db()
    .prepare(
      "SELECT payload_json FROM teacher_sessions WHERE learner_id = ? ORDER BY updated_at DESC LIMIT 50"
    )
    .all(learnerId) as Array<{ payload_json: string }>;
  return rows
    .map((r) => {
      try {
        return JSON.parse(r.payload_json) as TeacherSession;
      } catch {
        return null;
      }
    })
    .filter((x): x is TeacherSession => !!x);
}

export function deleteLearnerData(learnerId: string): { ok: true } {
  db().prepare("DELETE FROM teacher_sessions WHERE learner_id = ?").run(learnerId);
  db().prepare("DELETE FROM teacher_learners WHERE learner_id = ?").run(learnerId);
  return { ok: true };
}

export function exportLearnerData(learnerId: string): {
  learner: LearnerProfile | null;
  sessions: TeacherSession[];
} {
  return { learner: getLearner(learnerId), sessions: listSessionsForLearner(learnerId) };
}
