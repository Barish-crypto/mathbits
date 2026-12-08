import type { MisconceptionHit } from "./types.js";

const PATTERNS: Array<{
  id: string;
  re: RegExp;
  relatedConcept: string;
  errorPattern: string;
  severity: MisconceptionHit["severity"];
  corrective: string;
  remediation: string;
}> = [
  {
    id: "misc-evolution-wants",
    re: /evolution wants|tiến hóa muốn|on purpose|cố ý tiến hóa/i,
    relatedConcept: "Evolution by Natural Selection",
    errorPattern: "Teleology — attributing foresight/intent to evolution",
    severity: "high",
    corrective:
      "Natural selection has no foresight; traits spread because of differential reproductive success, not goals.",
    remediation: "Rewrite your answer without goal language; name variation + selection instead.",
  },
  {
    id: "misc-gd-global",
    re: /always finds (the )?global|luôn tìm được toàn cục|guarantees global/i,
    relatedConcept: "Gradient Descent",
    errorPattern: "Overgeneralizing GD to guaranteed global optima",
    severity: "high",
    corrective:
      "For general nonconvex objectives, GD may reach stationary points that are not global minima.",
    remediation: "State a convexity/smoothness assumption under which stronger guarantees hold.",
  },
  {
    id: "misc-corr-cause",
    re: /correlation means|tương quan nên|correlation implies cause/i,
    relatedConcept: "Causal reasoning",
    errorPattern: "Confusing correlation with causation",
    severity: "high",
    corrective: "Correlation alone does not establish causation without additional design/assumptions.",
    remediation: "Give a counterexample where two variables correlate without a direct cause.",
  },
  {
    id: "misc-bubble-fast",
    re: /bubble sort is as fast as merge|bubble sort o\(n log n\)|bubble nhanh như merge/i,
    relatedConcept: "Bubble Sort",
    errorPattern: "Wrong complexity class for bubble sort",
    severity: "medium",
    corrective: "Typical bubble sort is Θ(n²) comparisons/swaps; mergesort is Θ(n log n).",
    remediation: "Compare big-O of bubble vs merge on large n.",
  },
];

export function detectMisconceptions(
  answer: string,
  topic: string
): MisconceptionHit[] {
  const hits: MisconceptionHit[] = [];
  for (const p of PATTERNS) {
    if (!p.re.test(answer)) continue;
    // Soft topic gate — still allow cross-topic causal misconception
    if (
      p.id !== "misc-corr-cause" &&
      !topic.toLowerCase().includes(p.relatedConcept.toLowerCase().slice(0, 6)) &&
      !p.re.test(answer)
    ) {
      continue;
    }
    hits.push({
      id: p.id,
      relatedConcept: p.relatedConcept,
      errorPattern: p.errorPattern,
      evidenceFromAnswer: answer.slice(0, 240),
      severity: p.severity,
      confidenceBasis: `Regex/pattern match on learner answer; not a psychological diagnosis`,
      correctiveExplanation: p.corrective,
      remediationExercise: p.remediation,
    });
  }
  return hits;
}
