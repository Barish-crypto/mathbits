import { randomUUID } from "node:crypto";
import { buildLevelSections } from "./explanation.js";
import { resolveTopicBundle } from "./topicBundles.js";
import { selectStrategy } from "./strategies.js";
import type {
  ExplanationLevel,
  LessonPlan,
  LessonQuestion,
  PedagogicalStrategyId,
} from "./types.js";

export function buildLessonPlan(opts: {
  topic: string;
  level: ExplanationLevel;
  strategy?: PedagogicalStrategyId;
  graphMarkdown?: string;
  researchNotes?: string[];
  relatedConceptIds?: string[];
  prerequisites?: string[];
  preferSocratic?: boolean;
}): LessonPlan {
  const bundle = resolveTopicBundle(opts.topic);
  const isAlgorithm = bundle.kind === "algorithm";
  const strategy =
    opts.strategy ||
    selectStrategy({
      level: opts.level,
      preferSocratic: opts.preferSocratic,
      hasGraph: !!opts.graphMarkdown,
      isAlgorithm,
    });

  const sections = buildLevelSections(bundle, opts.level, {
    graphMarkdown: opts.graphMarkdown,
    researchNotes: opts.researchNotes,
  });

  if (strategy === "worked_examples" && bundle.mathOrSteps) {
    sections.splice(Math.min(4, sections.length), 0, {
      key: "worked_example",
      title: "Worked example",
      body:
        bundle.kind === "algorithm"
          ? `Trace the procedure on a tiny input.\n${bundle.mathOrSteps}`
          : `Apply the update/rule on a toy instance.\n${bundle.mathOrSteps}`,
      origin: "deterministic_template",
      evidenceRefs: bundle.evidenceRefs.slice(),
      estimatedMinutes: 3,
    });
  }

  const questions = buildQuestions(bundle.topic, bundle.kind, opts.level);
  const estimatedTotalMinutes = sections.reduce((a, s) => a + s.estimatedMinutes, 0) + 5;

  return {
    planId: `lesson-${randomUUID()}`,
    topic: bundle.topic,
    level: opts.level,
    strategy,
    objectives: [
      sections.find((s) => s.key === "objectives")?.body || `Learn ${bundle.topic}`,
    ],
    prerequisites: opts.prerequisites || [],
    sections,
    questions,
    relatedConceptIds: opts.relatedConceptIds || bundle.evidenceRefs.filter((r) => r.startsWith("kg-")),
    estimatedTotalMinutes,
    nextRecommendations: suggestNext(bundle.topic),
    uncertaintyNotes: [
      "Educational simplifications are labeled in section origins.",
      "Graph UNVERIFIED edges are not taught as facts.",
      ...(bundle.limitations.slice(0, 2)),
    ],
    evidenceStatusSummary: bundle.evidenceRefs.map((r) => `ref:${r}`),
    createdAt: new Date().toISOString(),
  };
}

function buildQuestions(
  topic: string,
  kind: string,
  level: ExplanationLevel
): LessonQuestion[] {
  const qs: LessonQuestion[] = [
    {
      id: "q-define",
      kind: "explain",
      prompt: `In your own words, what is ${topic}?`,
      rubric: ["Mentions core definition", "Avoids teleology/overclaim"],
      expectedNotes: [
        topic,
        kind === "mathematical_model" ? "iterative" : "definition",
        "assumption",
      ],
      relatedConceptId: topic,
    },
    {
      id: "q-limit",
      kind: "short_answer",
      prompt: `Name one limitation or assumption of ${topic}.`,
      rubric: ["States a real limitation/assumption"],
      expectedNotes: ["limit", "assumption", "not", "convex", "nonconvex", "foresight", "Θ(n"],
    },
  ];
  if (kind === "algorithm") {
    qs.push({
      id: "q-trace",
      kind: "trace",
      prompt: "Trace one pass of the algorithm on [3,1,2] (or explain the first swaps).",
      rubric: ["Shows ordered intermediate state", "Mentions comparison/swap"],
      expectedNotes: ["3", "1", "2", "swap", "compare"],
    });
  }
  if (level >= 3) {
    qs.push({
      id: "q-compare",
      kind: "explain",
      prompt: `How does ${topic} relate to a neighboring concept? State the relationship type carefully (not causation unless warranted).`,
      rubric: ["Names a related concept", "Does not invent causation"],
      expectedNotes: ["related", "requires", "prerequisite", "applied"],
    });
  }
  return qs;
}

function suggestNext(topic: string): string[] {
  if (/gradient/i.test(topic)) return ["Learning rate schedules", "SGD vs batch GD", "Convexity"];
  if (/bubble/i.test(topic)) return ["Insertion sort", "Merge sort", "Invariants"];
  if (/evolution/i.test(topic)) return ["Genetic drift", "Population genetics", "Mutation"];
  return [`Advanced study of ${topic}`, "Related graph neighbors"];
}
