import { detectMisconceptions } from "./misconceptions.js";
import type { EvaluationResult, LessonQuestion } from "./types.js";

function tokenize(s: string): Set<string> {
  return new Set(
    s
      .toLowerCase()
      .split(/[^a-z0-9à-ỹ]+/i)
      .filter((t) => t.length > 2)
  );
}

function overlap(a: Set<string>, b: Set<string>): number {
  let n = 0;
  for (const x of a) if (b.has(x)) n += 1;
  return b.size ? n / b.size : 0;
}

export function evaluateAnswer(
  question: LessonQuestion,
  answerRaw: string,
  topic: string
): EvaluationResult {
  const answer = String(answerRaw || "").trim();
  const misconceptions = detectMisconceptions(answer, topic);
  if (!answer) {
    return {
      questionId: question.id,
      verdict: "INCORRECT",
      scores: { correctness: 0, reasoning: 0, completeness: 0 },
      feedback: "Empty answer.",
      misconceptions,
      rubricNotes: question.rubric,
    };
  }

  if (question.kind === "true_false" || question.kind === "multiple_choice") {
    const expected = (question.expectedNotes[0] || "").trim().toLowerCase();
    const got = answer.trim().toLowerCase();
    const ok = expected && (got === expected || got.includes(expected));
    return {
      questionId: question.id,
      verdict: ok ? "CORRECT" : "INCORRECT",
      scores: {
        correctness: ok ? 1 : 0,
        reasoning: ok ? 0.5 : 0.2,
        completeness: ok ? 1 : 0.2,
      },
      feedback: ok ? "Matches expected choice." : `Expected something like: ${question.expectedNotes[0]}`,
      misconceptions,
      rubricNotes: question.rubric,
    };
  }

  const ansTok = tokenize(answer);
  let best = 0;
  for (const note of question.expectedNotes) {
    best = Math.max(best, overlap(ansTok, tokenize(note)));
  }
  const hasMisc = misconceptions.length > 0;
  let correctness = best;
  if (hasMisc) correctness = Math.min(correctness, 0.45);

  let verdict: EvaluationResult["verdict"] = "INCORRECT";
  if (correctness >= 0.75 && !hasMisc) verdict = "CORRECT";
  else if (correctness >= 0.35) verdict = "PARTIALLY_CORRECT";
  else if (answer.length > 120 && best < 0.2) verdict = "NEEDS_REVIEW";

  const feedbackParts = [
    `Overlap with expected notes ≈ ${(best * 100).toFixed(0)}% (lexical heuristic, not semantic certainty).`,
  ];
  if (hasMisc) {
    feedbackParts.push(
      `Possible misconception: ${misconceptions.map((m) => m.errorPattern).join("; ")}`
    );
  }
  if (verdict === "PARTIALLY_CORRECT") {
    feedbackParts.push("Some expected ideas present; strengthen missing pieces from the rubric.");
  }

  return {
    questionId: question.id,
    verdict,
    scores: {
      correctness,
      reasoning: hasMisc ? Math.min(best, 0.4) : best,
      completeness: Math.min(1, answer.length / 180),
    },
    feedback: feedbackParts.join(" "),
    misconceptions,
    rubricNotes: question.rubric,
  };
}
