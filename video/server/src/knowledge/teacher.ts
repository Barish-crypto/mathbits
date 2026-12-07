/**
 * AI Teacher foundation — explanations grounded in knowledge objects + provenance.
 * Offline-first: does not require LLM. Never invents execution states.
 */
import type {
  AlgorithmKnowledge,
  KnowledgeObject,
  LearnerLevel,
  LessonContract,
  TeachingPlan,
} from "./types.js";

function isAlgorithm(ko: KnowledgeObject): ko is AlgorithmKnowledge {
  return ko.kind === "algorithm";
}

export function buildTeachingPlan(
  ko: KnowledgeObject,
  level: LearnerLevel = "beginner"
): TeachingPlan {
  const sourceIds = ko.evidence.map((e) => e.id);
  const baseKnown = [
    `Kind: ${ko.kind} (explicit — not collapsed into a generic 'fact')`,
    ko.definition,
  ];
  const assumed = ko.assumptions.slice();
  const simplified =
    level === "beginner"
      ? [
          "Language is simplified for teaching; formal proofs may be omitted",
          ...ko.scientificLimitations.slice(0, 2),
        ]
      : ko.scientificLimitations.slice();
  const uncertain = ko.evidence
    .filter((e) => e.confidence !== "high")
    .map((e) => `${e.title}: confidence=${e.confidence}; ${e.limitations || "see provenance"}`);
  const outOfScope = [
    "This plan does not invent algorithm execution states",
    "External live literature search is out of scope for the offline teacher",
    ...ko.constraints.slice(0, 3),
  ];

  let explanation = ko.explanation;
  let derivationOrSteps: string[] | undefined;
  let workedExample: string | undefined;
  let analogies: string[] = [];
  let misconceptions: string[] = [];
  let applications: string[] = [];
  let exercises: string[] = [];
  let reviewQuestions: string[] = [];

  if (isAlgorithm(ko)) {
    derivationOrSteps = ko.pseudocode.split("\n").filter(Boolean);
    workedExample =
      level === "formal"
        ? `Complexity: time ${ko.complexity.time || "n/a"}; space ${ko.complexity.space || "n/a"}`
        : "Example input [3,1,2]: adjacent swaps eventually yield [1,2,3]. Use the execution engine to see each state — do not trust an LLM trace.";
    analogies =
      level === "beginner"
        ? [
            "Like bubbling the largest remaining value toward the end of a line of people ordered by height",
          ]
        : [];
    misconceptions = [
      "Bubble sort is not 'basically as fast as merge sort for large n'",
      "A natural process that 'settles' is not automatically the bubble-sort algorithm",
    ];
    applications = [
      "Teaching adjacent transposition and loop invariants",
      "Tiny nearly-sorted arrays in constrained teaching demos",
    ];
    exercises = ko.learningObjectives.map((o) => o.text);
    reviewQuestions = [
      "What are the preconditions of this algorithm?",
      "Which provenance sources support the textbook status of this algorithm?",
    ];
  } else {
    analogies = [];
    misconceptions = [
      "Do not treat this concept as an executable algorithm unless kind === 'algorithm'",
    ];
    applications = [];
    exercises = ko.learningObjectives.map((o) => o.text);
    reviewQuestions = [`Define: ${ko.title}`, `List assumptions for ${ko.title}`];
  }

  if (level === "advanced" || level === "formal") {
    explanation = `${ko.explanation}\n\nFormal notes: assumptions=${assumed.join("; ") || "none listed"}.`;
  }

  return {
    id: ko.teachingPlanId || `teach-${ko.id}`,
    knowledgeObjectId: ko.id,
    level,
    introduction: `${ko.title} — ${ko.kind.replace(/_/g, " ")} in domain ${ko.domainId}.`,
    explanation,
    derivationOrSteps,
    workedExample,
    analogies,
    misconceptions,
    applications,
    whatIsKnown: baseKnown,
    whatIsAssumed: assumed,
    whatIsSimplified: simplified,
    whatIsUncertain: uncertain.length ? uncertain : ["No medium/low-confidence provenance flags on seeded evidence"],
    outOfScope,
    exercises,
    reviewQuestions,
    sourceIds,
  };
}

export function buildLessonContract(ko: KnowledgeObject, plan: TeachingPlan): LessonContract {
  return {
    id: `lesson-${ko.id}`,
    knowledgeObjectId: ko.id,
    title: `Lesson: ${ko.title}`,
    sections: [
      { role: "introduction", contentRef: plan.id + "#introduction" },
      { role: "objectives", contentRef: "knowledge.learningObjectives" },
      { role: "explanation", contentRef: plan.id + "#explanation" },
      { role: "basis", contentRef: isAlgorithm(ko) ? "knowledge.pseudocode" : "knowledge.definition" },
      { role: "simulation", contentRef: ko.simulationSpecId || "none" },
      { role: "assessment", contentRef: ko.assessmentPlanId || "none" },
      { role: "summary", contentRef: plan.id + "#whatIsKnown" },
      { role: "related", contentRef: "knowledge.relations" },
    ],
  };
}
