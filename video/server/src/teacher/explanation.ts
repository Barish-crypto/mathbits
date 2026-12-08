/**
 * Adaptive explanation — level changes depth, not just wording.
 * Educational simplifications are labeled; not promoted to scientific fact.
 */
import type { ContentOrigin, ExplanationLevel, LessonSection } from "./types.js";

export interface TopicBundle {
  topic: string;
  kind: "algorithm" | "mathematical_model" | "biology" | "physics" | "concept";
  formalDefinition: string;
  mechanism: string;
  mathOrSteps?: string;
  limitations: string[];
  analogy?: { text: string; breaksDown: string };
  evidenceRefs: string[];
}

export function buildLevelSections(
  bundle: TopicBundle,
  level: ExplanationLevel,
  extras?: { graphMarkdown?: string; researchNotes?: string[] }
): LessonSection[] {
  const sections: LessonSection[] = [];
  const push = (
    key: string,
    title: string,
    body: string,
    origin: ContentOrigin,
    mins: number
  ) =>
    sections.push({
      key,
      title,
      body,
      origin,
      evidenceRefs: bundle.evidenceRefs.slice(),
      estimatedMinutes: mins,
    });

  push(
    "objectives",
    "Learning objective",
    level <= 2
      ? `Understand what ${bundle.topic} is and when it is used.`
      : level <= 4
        ? `Explain the mechanism of ${bundle.topic}, key assumptions, and limits.`
        : `Analyze ${bundle.topic} with formal assumptions, edge cases, and open debates.`,
    "deterministic_template",
    1
  );

  push(
    "prerequisites",
    "What you should already know",
    level === 1
      ? "No formal background assumed; everyday language first."
      : level === 2
        ? "Basic vocabulary of the domain; no proofs yet."
        : level === 3
          ? "Comfortable with core definitions and simple formulas."
          : level === 4
            ? "Prior models, notation, and reading formal statements."
            : "Graduate-style familiarity with assumptions, proofs/sketches, and literature caveats.",
    "deterministic_template",
    1
  );

  push(
    "intro",
    "Intuitive introduction",
    level <= 2
      ? `${bundle.topic}: ${bundle.analogy?.text || bundle.mechanism.slice(0, 220)}`
      : `Intuition: ${bundle.mechanism.slice(0, 280)}`,
    level <= 2 && bundle.analogy ? "educational_simplification" : "deterministic_template",
    2
  );

  if (level <= 2 && bundle.analogy) {
    push(
      "analogy_limits",
      "Where the analogy breaks down",
      bundle.analogy.breaksDown +
        " Analogies are teaching aids, not scientific evidence.",
      "educational_simplification",
      1
    );
  }

  push(
    "definition",
    "Formal definition",
    bundle.formalDefinition,
    "knowledge_object",
    2
  );

  if (level >= 2) {
    push("mechanism", "Mechanism / underlying logic", bundle.mechanism, "knowledge_object", 3);
  }

  if (level >= 3 && bundle.mathOrSteps) {
    push(
      "formalism",
      bundle.kind === "algorithm" ? "Steps / pseudocode" : "Mathematical representation",
      bundle.mathOrSteps,
      "knowledge_object",
      3
    );
  }

  if (level >= 4) {
    push(
      "limitations",
      "Limitations & boundary conditions",
      bundle.limitations.map((l) => `- ${l}`).join("\n"),
      "research_evidence",
      2
    );
  }

  if (extras?.graphMarkdown && level >= 2) {
    push(
      "concept_map",
      "Related concepts (Knowledge Graph)",
      extras.graphMarkdown +
        "\n\nUnverified graph edges remain unverified; multi-hop ≠ causation.",
      "knowledge_graph",
      2
    );
  }

  if (extras?.researchNotes?.length && level >= 3) {
    push(
      "evidence",
      "Evidence notes",
      extras.researchNotes.map((n) => `- ${n}`).join("\n"),
      "research_evidence",
      2
    );
  }

  push(
    "summary",
    "Summary",
    level <= 2
      ? `${bundle.topic} in one line: ${bundle.formalDefinition.slice(0, 160)}`
      : `Remember assumptions and limits: ${bundle.limitations[0] || "see limitations section"}.`,
    "deterministic_template",
    1
  );

  return sections;
}
