import { getKnowledgeObject } from "../knowledge/seed/catalog.js";
import type { TopicBundle } from "./explanation.js";

export function resolveTopicBundle(topicRaw: string): TopicBundle {
  const topic = topicRaw.trim();
  const lower = topic.toLowerCase();

  if (/gradient\s*descent|hạ\s*gradient|gradient/i.test(lower)) {
    const ko = getKnowledgeObject("model-gradient-descent");
    return {
      topic: "Gradient Descent",
      kind: "mathematical_model",
      formalDefinition:
        ko?.definition ||
        "Iterative first-order update θ ← θ − η∇J(θ) for a differentiable objective J.",
      mechanism:
        ko?.explanation ||
        "Each step moves parameters opposite the gradient to locally decrease J when η is suitable.",
      mathOrSteps: ko && "mathematicalFormulation" in ko ? ko.mathematicalFormulation : "θ_{t+1}=θ_t-η∇J(θ_t)",
      limitations: ko?.scientificLimitations || [
        "Global optimality not guaranteed for general nonconvex objectives",
      ],
      analogy: {
        text: "Like walking downhill by always taking a small step in the steepest local downhill direction.",
        breaksDown:
          "Terrain analogy hides saddle points, stochastic gradient noise, and discrete/batch estimation effects.",
      },
      evidenceRefs: ["model-gradient-descent", "local-boyd-convex-opt", "kg-gradient-descent"],
    };
  }

  if (/bubble\s*sort/i.test(lower)) {
    const ko = getKnowledgeObject("algo-bubble-sort");
    return {
      topic: "Bubble Sort",
      kind: "algorithm",
      formalDefinition: ko?.definition || "Adjacent-swap comparison sort until no swaps remain.",
      mechanism: ko?.explanation || "Repeated passes bubble larger values toward the end.",
      mathOrSteps: ko && "pseudocode" in ko ? ko.pseudocode : undefined,
      limitations: ko?.scientificLimitations || ["Θ(n²) typical cost — pedagogical, not production default"],
      analogy: {
        text: "Like people in a line swapping with neighbors until heights are ordered.",
        breaksDown: "Human-line analogy does not capture asymptotic cost or cache behavior.",
      },
      evidenceRefs: ["algo-bubble-sort", "local-clrs-sorting"],
    };
  }

  if (/tiến hóa|evolution|natural selection|chọn lọc tự nhiên/i.test(lower)) {
    return {
      topic: "Evolution by Natural Selection",
      kind: "biology",
      formalDefinition:
        "Descent with modification via heritable variation and differential reproductive success in populations over generations.",
      mechanism:
        "Variation arises (e.g., mutation/recombination); selection filters variants by fitness in an environment; populations change allele frequencies over time.",
      limitations: [
        "Natural selection is not the only evolutionary process (drift, gene flow, etc.)",
        "Teleology ('evolution wants') is a common misconception",
        "This bundle is educational; attach M30.2 research for contested edge claims",
      ],
      analogy: {
        text: "Like a filter on a stream of varied designs — some pass more often into the next generation.",
        breaksDown:
          "Filter analogy can wrongly imply a designer or progress-toward-perfection; evolution has no foresight.",
      },
      evidenceRefs: ["domain:evolution-ecology"],
    };
  }

  if (/newton|lực|force|cơ học/i.test(lower)) {
    return {
      topic: "Newtonian Force Concept (intro)",
      kind: "physics",
      formalDefinition: "In Newtonian mechanics, net force relates to acceleration via F=ma for constant mass in inertial frames.",
      mechanism: "Forces are interactions; the vector sum determines acceleration of the center of mass under Newton’s second law.",
      mathOrSteps: "F_net = m a (SI units: N, kg, m/s²)",
      limitations: [
        "Not valid as a universal law at relativistic speeds or quantum scales without reformulation",
        "Educational intro — not a full classical mechanics course",
      ],
      evidenceRefs: ["domain:physics"],
    };
  }

  return {
    topic,
    kind: "concept",
    formalDefinition: `Working educational definition for “${topic}” — refine via Knowledge Object / research when available.`,
    mechanism: `Explain ${topic} by definition → mechanism → limits. Prefer graph prerequisites when present.`,
    limitations: [
      "No dedicated seeded Knowledge Object for this topic yet",
      "Do not treat this template as peer-reviewed science",
    ],
    evidenceRefs: [],
  };
}
