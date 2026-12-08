import type { PedagogicalStrategyId, StrategySpec } from "./types.js";

export const STRATEGY_REGISTRY: readonly StrategySpec[] = [
  {
    id: "direct_instruction",
    title: "Direct Instruction",
    selectionConditions: ["Beginner needs clear structure", "Time-limited lesson"],
    expectedOutcome: "Clear definition + mechanism + summary",
    inputRequirements: ["topic", "level"],
    outputContract: "Structured explanation sections",
    evaluationMethod: "Short comprehension check",
    fallback: "worked_examples",
  },
  {
    id: "socratic",
    title: "Socratic Method",
    selectionConditions: ["Intermediate+", "Learner wants guided thinking"],
    expectedOutcome: "Guided questions before full answer",
    inputRequirements: ["topic", "dialogue state"],
    outputContract: "Question turns with hint ladder",
    evaluationMethod: "Answer quality + misconception scan",
    fallback: "direct_instruction",
  },
  {
    id: "worked_examples",
    title: "Worked Examples",
    selectionConditions: ["Algorithms / math / procedures"],
    expectedOutcome: "Step-by-step worked sample",
    inputRequirements: ["topic with steps"],
    outputContract: "Ordered steps + edge cases",
    evaluationMethod: "Trace / derivation check",
    fallback: "direct_instruction",
  },
  {
    id: "problem_based",
    title: "Problem-Based Learning",
    selectionConditions: ["Applied goals", "Practice phase"],
    expectedOutcome: "Learn via a concrete problem",
    inputRequirements: ["problem prompt"],
    outputContract: "Problem → scaffold → solution notes",
    evaluationMethod: "Solution rubric",
    fallback: "worked_examples",
  },
  {
    id: "inquiry",
    title: "Inquiry-Based Learning",
    selectionConditions: ["Exploration goals"],
    expectedOutcome: "Learner investigates before formalization",
    inputRequirements: ["safe inquiry prompts"],
    outputContract: "Questions + evidence lookup",
    evaluationMethod: "Reflection short answer",
    fallback: "direct_instruction",
  },
  {
    id: "analogical",
    title: "Analogical Teaching",
    selectionConditions: ["Beginner intuition", "Cross-domain mapping"],
    expectedOutcome: "Analogy with explicit breakdown limits",
    inputRequirements: ["analogy mapping"],
    outputContract: "Valid mapping + where analogy fails",
    evaluationMethod: "Identify analogy breakdown",
    fallback: "direct_instruction",
  },
  {
    id: "conceptual_mapping",
    title: "Conceptual Mapping",
    selectionConditions: ["Graph prerequisites available"],
    expectedOutcome: "Concept map from Knowledge Graph",
    inputRequirements: ["graph context"],
    outputContract: "Markdown concept map + edge statuses",
    evaluationMethod: "Prerequisite checklist",
    fallback: "direct_instruction",
  },
  {
    id: "experimental",
    title: "Experimental Learning",
    selectionConditions: ["Simulation available later milestones"],
    expectedOutcome: "Learn via experiment/sim when present",
    inputRequirements: ["simulation or fixture experiment"],
    outputContract: "Hypothesis → observe → interpret",
    evaluationMethod: "Interpretation rubric",
    fallback: "worked_examples",
  },
  {
    id: "retrieval_practice",
    title: "Retrieval Practice",
    selectionConditions: ["After initial teaching", "Review"],
    expectedOutcome: "Active recall questions",
    inputRequirements: ["prior lesson"],
    outputContract: "Question set without immediate answers",
    evaluationMethod: "Answer evaluator",
    fallback: "direct_instruction",
  },
  {
    id: "spaced_review",
    title: "Spaced Review",
    selectionConditions: ["Returning learner", "Due review"],
    expectedOutcome: "Brief revisit of weak concepts",
    inputRequirements: ["learner history"],
    outputContract: "Short review + one check",
    evaluationMethod: "Quick check",
    fallback: "retrieval_practice",
  },
  {
    id: "comparative",
    title: "Comparative Learning",
    selectionConditions: ["Two related concepts"],
    expectedOutcome: "Contrast definitions/assumptions",
    inputRequirements: ["concept A/B"],
    outputContract: "Comparison table narrative",
    evaluationMethod: "Discriminate concepts",
    fallback: "direct_instruction",
  },
  {
    id: "error_based",
    title: "Error-Based Learning",
    selectionConditions: ["Misconception detected"],
    expectedOutcome: "Correct via error analysis",
    inputRequirements: ["misconception hit"],
    outputContract: "Error locus + remediation exercise",
    evaluationMethod: "Remediation answer",
    fallback: "direct_instruction",
  },
] as const;

export function getStrategy(id: PedagogicalStrategyId): StrategySpec {
  const s = STRATEGY_REGISTRY.find((x) => x.id === id);
  if (!s) throw new Error(`unknown strategy ${id}`);
  return s;
}

export function selectStrategy(opts: {
  level: number;
  preferSocratic?: boolean;
  hasGraph?: boolean;
  hasMisconception?: boolean;
  isAlgorithm?: boolean;
}): PedagogicalStrategyId {
  if (opts.hasMisconception) return "error_based";
  if (opts.preferSocratic && opts.level >= 2) return "socratic";
  if (opts.hasGraph && opts.level <= 2) return "conceptual_mapping";
  if (opts.isAlgorithm) return "worked_examples";
  if (opts.level <= 2) return "direct_instruction";
  if (opts.level >= 4) return "comparative";
  return "direct_instruction";
}
