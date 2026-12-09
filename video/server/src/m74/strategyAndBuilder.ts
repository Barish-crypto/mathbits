/**
 * M7.4 Phases E, F & O — Explanation Strategy Engine, Progressive Explanation Builder & Multi-Style Adapter
 *
 * - 12 justified strategies (multi-strategy support within one video).
 * - Progressive 8-level builder selecting ONLY levels that serve learning objectives & audience.
 * - 10 presentation styles (styles alter presentation, NEVER scientific truth).
 */

import type { M45NarrativeStructureId } from "../m45/types.js";
import type { TopicPedagogicalPack } from "./examplesAnalogiesMisconceptions.js";
import { selectVisualRepresentation } from "./mathVisualPacing.js";
import type {
  ExplanationSegment,
  M74AnalogyItem,
  M74AudienceProfile,
  M74CreateConfig,
  M74EquationSpec,
  M74ProgressiveLevel,
  M74StrategyId,
  M74StyleId,
} from "./types.js";

const STRATEGY_TO_M45_NARRATIVE: Record<M74StrategyId, M45NarrativeStructureId> = {
  INTUITIVE_FIRST: "abstract_analogy_formal_explanation",
  CONCRETE_TO_ABSTRACT: "concept_example_visualization_application",
  QUESTION_DRIVEN: "question_discovery_explanation_conclusion",
  PROBLEM_SOLUTION: "problem_mechanism_solution",
  VISUAL_DISCOVERY: "concept_example_visualization_application",
  MATHEMATICAL_DERIVATION: "problem_mechanism_solution",
  EXPERIMENTAL_INQUIRY: "observation_hypothesis_experiment_result",
  MECHANISM_FIRST: "cause_process_effect",
  COMPARATIVE_EXPLANATION: "comparison_difference_implication",
  HISTORICAL_DISCOVERY: "historical_development_modern_impact",
  SYSTEMS_THINKING: "cause_process_effect",
  CASE_STUDY: "concept_example_visualization_application",
};

export function selectExplanationStrategies(opts: {
  topic: string;
  domain: string;
  audience: M74AudienceProfile;
  config?: M74CreateConfig;
}): {
  primary_strategy: M74StrategyId;
  secondary_strategies: M74StrategyId[];
  justification: string;
  m45_narrative_alignment: M45NarrativeStructureId;
  selected_styles: M74StyleId[];
  selected_progressive_levels: M74ProgressiveLevel[];
} {
  const cfg = opts.config ?? {};
  const t = opts.topic.toLowerCase();

  let primary: M74StrategyId = "CONCRETE_TO_ABSTRACT";
  let secondary: M74StrategyId[] = ["VISUAL_DISCOVERY"];
  let justification = "";

  if (cfg.preferred_strategies?.length) {
    primary = cfg.preferred_strategies[0]!;
    secondary = cfg.preferred_strategies.slice(1, 3);
    if (!secondary.length) secondary = ["VISUAL_DISCOVERY"];
    justification = `User-configured strategy ${primary} paired with ${secondary.join(", ")} for multi-angle clarity while preserving scientific invariants.`;
  } else if (opts.audience.audience_level === "RESEARCHER" || opts.audience.audience_level === "EXPERT") {
    primary = opts.domain === "mathematics" || opts.domain === "physics" ? "MATHEMATICAL_DERIVATION" : "MECHANISM_FIRST";
    secondary = ["COMPARATIVE_EXPLANATION", "EXPERIMENTAL_INQUIRY"];
    justification = `Specialist audience (${opts.audience.audience_level}) benefits from ${primary} paired with boundary/model comparisons without sacrificing rigor.`;
  } else if (opts.audience.audience_level === "CHILD" || opts.audience.audience_level === "BEGINNER") {
    primary = "INTUITIVE_FIRST";
    secondary = ["CONCRETE_TO_ABSTRACT", "VISUAL_DISCOVERY"];
    justification = `Introductory audience (${opts.audience.audience_level}) starts from familiar observation (${primary}) before moving to concrete examples and visual discovery.`;
  } else if (/photosynthesis|evolution|selection/i.test(t)) {
    primary = "MECHANISM_FIRST";
    secondary = ["EXPERIMENTAL_INQUIRY", "SYSTEMS_THINKING"];
    justification = `Biological process '${opts.topic}' involves coupled stages and empirical proof; ${primary} + ${secondary.join(", ")} builds causal clarity without teleology.`;
  } else if (/fourier|backprop/i.test(t)) {
    primary = "VISUAL_DISCOVERY";
    secondary = ["CONCRETE_TO_ABSTRACT", "MATHEMATICAL_DERIVATION"];
    justification = `Signal/gradient mechanics in '${opts.topic}' become clearest by observing visual decomposition/updates first, then anchoring in exact formulas.`;
  } else if (/relativity|induction|faraday|entropy|orbital/i.test(t)) {
    primary = "QUESTION_DRIVEN";
    secondary = ["VISUAL_DISCOVERY", "MECHANISM_FIRST"];
    justification = `Counterintuitive physics/chemistry topic '${opts.topic}' uses a hook question to surface misconceptions before building the verified mechanism.`;
  } else {
    primary = "CONCRETE_TO_ABSTRACT";
    secondary = ["MECHANISM_FIRST"];
    justification = `Balanced progression from concrete case to underlying mechanism suited to ${opts.audience.audience_level}.`;
  }

  // Phase O — Styles (style changes presentation, NEVER scientific truth)
  const styles: M74StyleId[] = [];
  if (cfg.primary_style) styles.push(cfg.primary_style);
  else if (opts.audience.audience_level === "CHILD" || opts.audience.audience_level === "BEGINNER") styles.push("INTUITIVE", "VISUAL");
  else if (opts.audience.audience_level === "RESEARCHER" || opts.audience.audience_level === "EXPERT") styles.push("SCIENTIFIC", "MATHEMATICAL");
  else if (opts.audience.audience_level === "UNIVERSITY") styles.push("SCIENTIFIC", "VISUAL");
  else styles.push("VISUAL", "DOCUMENTARY");
  if (cfg.secondary_styles?.length) {
    for (const st of cfg.secondary_styles) if (!styles.includes(st)) styles.push(st);
  }

  // Phase F — Select ONLY progressive levels that serve learning objectives & audience
  const levels: M74ProgressiveLevel[] = ["L1_INTUITION", "L2_CONCRETE_EXAMPLE", "L3_MECHANISM"];
  if (opts.audience.available_duration_sec >= 60) {
    levels.push("L4_STRUCTURE");
  }
  if (
    cfg.math_depth !== "NONE" &&
    (opts.audience.audience_level === "HIGH_SCHOOL" ||
      opts.audience.audience_level === "UNIVERSITY" ||
      opts.audience.audience_level === "PROFESSIONAL" ||
      opts.audience.audience_level === "RESEARCHER" ||
      opts.audience.audience_level === "EXPERT" ||
      cfg.math_depth === "STANDARD" ||
      cfg.math_depth === "RIGOROUS")
  ) {
    levels.push("L5_FORMALIZATION");
  }
  if (opts.audience.available_duration_sec >= 75) {
    levels.push("L6_APPLICATION");
  }
  // L7_LIMITATIONS is ALWAYS included so we NEVER hide important scientific boundaries!
  levels.push("L7_LIMITATIONS");
  if (opts.audience.technical_depth === "RESEARCH" || opts.audience.explanation_depth === "EXPERT_LEVEL") {
    levels.push("L8_DEEP_CONNECTIONS");
  }

  return {
    primary_strategy: primary,
    secondary_strategies: secondary,
    justification,
    m45_narrative_alignment: STRATEGY_TO_M45_NARRATIVE[primary],
    selected_styles: [...new Set(styles)],
    selected_progressive_levels: levels,
  };
}

export function buildProgressiveExplanationSegments(opts: {
  topic: string;
  domain: string;
  audience: M74AudienceProfile;
  pack: TopicPedagogicalPack;
  equations: M74EquationSpec[];
  analogies: M74AnalogyItem[];
  primaryStrategy: M74StrategyId;
  secondaryStrategies: M74StrategyId[];
  selectedLevels: M74ProgressiveLevel[];
  styles: M74StyleId[];
  config?: M74CreateConfig;
  evidenceIds: string[];
  validationCaseIds: string[];
}): ExplanationSegment[] {
  const cfg = opts.config ?? {};
  const tone =
    opts.styles.includes("CINEMATIC") || opts.styles.includes("DOCUMENTARY")
      ? "engaging_scientific_documentary"
      : opts.styles.includes("MATHEMATICAL") || opts.styles.includes("TECHNICAL")
        ? "precise_analytical_clear"
        : "warm_curious_scientifically_rigorous";

  const baseWpm =
    cfg.pacing_preference === "RELAXED" || opts.audience.audience_level === "CHILD"
      ? 115
      : cfg.pacing_preference === "DENSE" || opts.audience.technical_depth === "RESEARCH"
        ? 145
        : 130;

  const coreConcepts = opts.pack.coreConcepts;
  const conceptFor = (idx: number) => coreConcepts[Math.min(idx, Math.max(0, coreConcepts.length - 1))]!;
  const segments: ExplanationSegment[] = [];
  const totalLevels = opts.selectedLevels.length;
  const baseDur = Math.max(10, Math.round(opts.audience.available_duration_sec / Math.max(1, totalLevels)));

  const useAnalogy = cfg.analogy_preference !== "NONE" && opts.analogies.length > 0;
  const primaryAnalogy = useAnalogy ? opts.analogies[0]! : null;
  const primaryEq = opts.equations[0] ?? null;
  const primaryEx = opts.pack.examples[0] ?? null;
  const primaryMc = opts.pack.misconceptions[0] ?? null;

  const prereqNames = opts.pack.prerequisites.map((p) => p.name);

  for (let i = 0; i < opts.selectedLevels.length; i++) {
    const level = opts.selectedLevels[i]!;
    const segId = `seg-${i + 1}-${level.toLowerCase()}`;
    const nextLevel = opts.selectedLevels[i + 1] ?? null;
    const strategy = i === 0 ? opts.primaryStrategy : opts.secondaryStrategies[i % Math.max(1, opts.secondaryStrategies.length)] ?? opts.primaryStrategy;

    let concept = conceptFor(0);
    let purpose = "";
    let keyMessage = "";
    let text = "";
    let example = null as ExplanationSegment["example"];
    let analogyId: string | null = null;
    let eqIds: string[] = [];
    let isMisconception = false;
    let duration = baseDur;
    let definedTerms: string[] = [];

    if (level === "L1_INTUITION") {
      concept = conceptFor(0);
      purpose = `Build accurate ${opts.audience.audience_level.toLowerCase()} intuition without oversimplifying truth`;
      keyMessage = `${concept.name}: ${concept.summary}`;
      text =
        `Why does ${opts.topic} matter? At its core, ${concept.summary} ` +
        (primaryAnalogy
          ? `As an explicit pedagogical analogy (not the literal mechanism), you can picture ${primaryAnalogy.familiar_source_concept} — noting upfront that ${primaryAnalogy.differences[0] ?? "the analogy has strict limits"}.`
          : `Before writing any formula, let's anchor this idea in clear physical or logical intuition.`);
      analogyId = primaryAnalogy ? primaryAnalogy.analogy_id : null;
      definedTerms = [concept.name];
    } else if (level === "L2_CONCRETE_EXAMPLE") {
      concept = conceptFor(0);
      purpose = "Ground the concept in a concrete, traceable example";
      example = primaryEx;
      keyMessage = primaryEx ? `${primaryEx.title}: ${primaryEx.expected_result}` : `Concrete illustration of ${opts.topic}`;
      text = primaryEx
        ? `Let's make this concrete with ${primaryEx.title} (${primaryEx.reality_class.toLowerCase().replace(/_/g, " ")}): ${primaryEx.description} Expected outcome: ${primaryEx.expected_result}.`
        : `Observe how ${concept.name} manifests in a concrete case under stated assumptions.`;
      definedTerms = primaryEx ? [primaryEx.title] : [];
    } else if (level === "L3_MECHANISM") {
      concept = conceptFor(1);
      purpose = "Explain the actual scientific mechanism (never replaced by analogy)";
      keyMessage = `${concept.name}: ${concept.summary}`;
      text = `How does ${opts.topic} actually work? ${concept.summary} ${
        prereqNames.length ? `This builds directly on ${prereqNames.join(" and ")}.` : ""
      }`;
      definedTerms = [concept.name, ...prereqNames.slice(0, 1)];
    } else if (level === "L4_STRUCTURE") {
      concept = conceptFor(Math.min(2, coreConcepts.length - 1));
      purpose = "Map interacting components and prevent key misconception";
      isMisconception = Boolean(primaryMc);
      keyMessage = primaryMc
        ? `Watch out: ${primaryMc.misconception_statement} — actually, ${primaryMc.correct_explanation}`
        : `Component structure of ${concept.name}`;
      text = primaryMc
        ? `${concept.summary} A key pitfall to avoid: ${primaryMc.recommended_corrective_narration}`
        : `${concept.summary} Notice how each component interacts across clear dependency boundaries.`;
      definedTerms = [concept.name];
    } else if (level === "L5_FORMALIZATION") {
      concept = conceptFor(1);
      purpose = "Introduce mathematical/formal representation with all symbols, units & assumptions";
      eqIds = primaryEq ? [primaryEq.equation_id] : [];
      duration = Math.max(12, baseDur); // Ensure >= 12s equation dwell time!
      keyMessage = primaryEq
        ? `${primaryEq.label}: ${primaryEq.expression}`
        : `Formal structure of ${opts.topic}`;
      text = primaryEq
        ? `Formally (${primaryEq.formulation_tier.toLowerCase().replace(/_/g, " ")}), ${primaryEq.label} writes ${primaryEq.expression}, which ${primaryEq.describes} Here ${primaryEq.symbols
            .map((s) => `${s.symbol} is ${s.meaning} (${s.unit})`)
            .join("; ")}. Key assumptions: ${primaryEq.assumptions.join("; ")}.`
        : `Formal specification aligns definitions and constraints without hidden assumptions.`;
      definedTerms = primaryEq ? primaryEq.symbols.map((s) => s.symbol) : [];
    } else if (level === "L6_APPLICATION") {
      concept = conceptFor(coreConcepts.length - 1);
      purpose = "Connect mechanism to practical scientific/engineering application";
      example = opts.pack.examples[1] ?? primaryEx;
      keyMessage = `Real-world application of ${opts.topic}`;
      text = `In practice, ${concept.summary} ${
        example ? `For instance, ${example.title}: ${example.expected_result}.` : ""
      }`;
      definedTerms = [concept.name];
    } else if (level === "L7_LIMITATIONS") {
      concept = conceptFor(coreConcepts.length - 1);
      purpose = "Disclose model boundaries, omitted conditions, and analogy limits honestly";
      keyMessage = opts.pack.limitations[0] ?? `Explicit assumptions & scope limits of ${opts.topic}`;
      text = `Where does this explanation stop working? ${opts.pack.limitations.join(" ")} ${
        primaryAnalogy ? `And remember: ${primaryAnalogy.never_replaces_mechanism_notice}` : ""
      }`.trim();
      definedTerms = ["Model boundary", "Validity assumptions"];
    } else {
      // L8_DEEP_CONNECTIONS
      concept = conceptFor(coreConcepts.length - 1);
      purpose = "Connect to advanced disciplinary generalizations and open scientific questions";
      keyMessage = `Deep theoretical links & open frontiers of ${opts.topic}`;
      text = `At advanced/research depth, ${opts.topic} connects to broader formal frameworks. ${
        opts.pack.uncertaintyNotes.length
          ? `Open frontier: ${opts.pack.uncertaintyNotes.join(" ")}`
          : "Every generalized model must continue tracking its assumptions and empirical boundaries."
      }`;
      definedTerms = ["Generalization boundary"];
    }

    const visual = selectVisualRepresentation({
      segmentId: segId,
      conceptId: concept.concept_id,
      domain: opts.domain,
      hasEquation: eqIds.length > 0,
      hasAnalogy: Boolean(analogyId),
      isMisconception,
      visualPreference: cfg.visual_preference,
    });

    segments.push({
      segment_id: segId,
      concept_id: concept.concept_id,
      purpose,
      explanation_level: level,
      strategy_used: strategy,
      key_message: keyMessage,
      prerequisite: i === 0 ? prereqNames : [segments[i - 1]!.concept_id],
      explanation_text: text,
      example,
      analogy_id: analogyId,
      equation_ids: eqIds,
      visual_representation: visual,
      narration_intent: {
        tone,
        target_wpm: eqIds.length > 0 ? Math.min(130, baseWpm) : baseWpm,
        pause_after_equation_sec: eqIds.length > 0 ? 2.5 : 0.8,
        key_terms_defined: definedTerms,
      },
      evidence_links: opts.evidenceIds.slice(0, 3),
      validation_links: opts.validationCaseIds.slice(0, 3),
      difficulty:
        level === "L5_FORMALIZATION" || level === "L8_DEEP_CONNECTIONS"
          ? "HIGH"
          : level === "L3_MECHANISM" || level === "L4_STRUCTURE"
            ? "MODERATE"
            : "LOW",
      estimated_duration: duration,
      transition_to_next: nextLevel
        ? `Bridge from ${level} to ${nextLevel} by carrying forward '${concept.name}' without skipping prerequisites.`
        : "Conclude by summarizing core takeaway, key assumptions, and what remains outside model scope.",
    });
  }

  return segments;
}
