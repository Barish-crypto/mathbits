/**
 * M7.7 Sections 4, 5, 8, 9 — Universal Story Structures (15),
 * Storytelling Styles (12), Optional Narrator Personas (6),
 * and Truthful Hook Generator + Validator.
 */

import type {
  M77DurationPreset,
  M77HookSpec,
  M77HookType,
  M77HookValidationResult,
  M77NarrativeDomain,
  M77NarrativeStructureId,
  M77PersonaId,
  M77StorytellingStyleId,
} from "./types.js";

export interface M77StructureDescriptor {
  id: M77NarrativeStructureId;
  name: string;
  arcStages: string[];
  bestDomains: M77NarrativeDomain[];
  bestFor: string;
}

export const M77_STORY_STRUCTURES: Record<M77NarrativeStructureId, M77StructureDescriptor> = {
  MYSTERY_INVESTIGATION_DISCOVERY: {
    id: "MYSTERY_INVESTIGATION_DISCOVERY",
    name: "Mystery → Investigation → Discovery",
    arcStages: ["Mystery Hook", "Evidence Gathering", "Structural Investigation", "Discovery", "Limitations & Resolution"],
    bestDomains: ["physics", "chemistry", "astronomy_cosmology", "mathematics"],
    bestFor: "Counterintuitive phenomena or hidden mathematical/quantum structures",
  },
  QUESTION_EXPLORATION_ANSWER: {
    id: "QUESTION_EXPLORATION_ANSWER",
    name: "Question → Exploration → Answer",
    arcStages: ["Central Question", "Prerequisite Context", "Guided Exploration", "Direct Answer", "Caveats & Summary"],
    bestDomains: ["general_stem", "mathematics", "biology", "earth_science"],
    bestFor: "Clear conceptual explanations for broad audiences",
  },
  PROBLEM_MECHANISM_SOLUTION: {
    id: "PROBLEM_MECHANISM_SOLUTION",
    name: "Problem → Mechanism → Solution",
    arcStages: ["Concrete Problem", "Bottleneck Analysis", "Core Mechanism", "Verified Solution", "Trade-offs & Limits"],
    bestDomains: ["computer_science_ai", "engineering", "economics"],
    bestFor: "Algorithms, neural training, control systems, and engineering designs",
  },
  OBSERVATION_HYPOTHESIS_EXPERIMENT_RESULT: {
    id: "OBSERVATION_HYPOTHESIS_EXPERIMENT_RESULT",
    name: "Observation → Hypothesis → Experiment → Result",
    arcStages: ["Empirical Observation", "Testable Hypothesis", "Controlled Experiment / Model", "Measured Result", "Scope & Uncertainty"],
    bestDomains: ["physics", "biology", "chemistry", "earth_science"],
    bestFor: "Empirical laws, induction experiments, and hypothesis testing",
  },
  HISTORICAL_DISCOVERY_JOURNEY: {
    id: "HISTORICAL_DISCOVERY_JOURNEY",
    name: "Historical Discovery Journey",
    arcStages: ["Documented Historical Puzzle", "Prior Model Limits", "Key Breakthrough", "Modern Formulation", "Distinction: History vs Model"],
    bestDomains: ["history_of_science", "astronomy_cosmology", "physics", "biology"],
    bestFor: "Tracing documented scientific turning points without invented quotes",
  },
  CAUSE_EFFECT_CONSEQUENCE: {
    id: "CAUSE_EFFECT_CONSEQUENCE",
    name: "Cause → Effect → Consequence",
    arcStages: ["Initiating Cause", "Causal Mechanism", "Direct Effect", "Systemic Consequence", "Boundary Conditions"],
    bestDomains: ["biology", "earth_science", "economics", "complex_systems"],
    bestFor: "Causal chains where direction of causality is supported by evidence",
  },
  MICRO_TO_MACRO_SCALE: {
    id: "MICRO_TO_MACRO_SCALE",
    name: "From Micro Scale to Macro Scale",
    arcStages: ["Microscopic Element", "Local Interactions", "Emergent Mesoscale", "Macroscopic Phenomenon", "Scale Limitations"],
    bestDomains: ["chemistry", "biology", "physics", "complex_systems"],
    bestFor: "Connecting orbitals/molecules/cells to macroscopic properties",
  },
  SIMPLE_TO_COMPLEX_SYSTEM: {
    id: "SIMPLE_TO_COMPLEX_SYSTEM",
    name: "From Simple Concept to Complex System",
    arcStages: ["Minimal Building Block", "Combination Rule", "Emergent System", "Realistic Complexity", "Approximation Limits"],
    bestDomains: ["mathematics", "computer_science_ai", "complex_systems", "engineering"],
    bestFor: "Fourier superposition, recursive algorithms, and layered networks",
  },
  MYTH_EVIDENCE_CORRECTION: {
    id: "MYTH_EVIDENCE_CORRECTION",
    name: "Myth → Evidence → Correction",
    arcStages: ["Common Misconception", "Why It Seems Plausible", "Decisive Evidence", "Accurate Scientific Model", "Remaining Caveats"],
    bestDomains: ["physics", "biology", "astronomy_cosmology", "economics"],
    bestFor: "Topics plagued by misleading analogies (e.g., rubber-sheet gravity, evolution)",
  },
  COMPARISON_DIFFERENCE_INSIGHT: {
    id: "COMPARISON_DIFFERENCE_INSIGHT",
    name: "Comparison → Difference → Insight",
    arcStages: ["Two Competing Models/Approaches", "Controlled Comparison", "Decisive Difference", "Unifying Insight", "When Each Applies"],
    bestDomains: ["computer_science_ai", "mathematics", "economics", "engineering"],
    bestFor: "Algorithm complexity trade-offs, Newtonian vs GR, bonding vs antibonding",
  },
  JOURNEY_THROUGH_SYSTEM: {
    id: "JOURNEY_THROUGH_SYSTEM",
    name: "Journey Through a System",
    arcStages: ["Entry Input", "Stage 1 Transformation", "Stage 2 Transfer", "Final Output", "System Boundaries"],
    bestDomains: ["biology", "engineering", "earth_science", "computer_science_ai"],
    bestFor: "Photosynthesis energy flow, metabolic pathways, data pipelines",
  },
  FAILURE_DEBUGGING_UNDERSTANDING: {
    id: "FAILURE_DEBUGGING_UNDERSTANDING",
    name: "Failure → Debugging → Understanding",
    arcStages: ["Observed Error/Failure", "Diagnostic Trace", "Root Cause Mechanism", "Correction / Update", "General Principle"],
    bestDomains: ["computer_science_ai", "engineering"],
    bestFor: "Neural network backpropagation, software/hardware failure analysis",
  },
  PREDICTION_SIMULATION_VERIFICATION: {
    id: "PREDICTION_SIMULATION_VERIFICATION",
    name: "Prediction → Simulation → Verification",
    arcStages: ["Quantitative Prediction", "Model & Initial Conditions", "Numerical Simulation", "Verification vs Law", "Model Limits"],
    bestDomains: ["physics", "astronomy_cosmology", "computer_science_ai", "complex_systems"],
    bestFor: "Topics with live numerical simulation outputs (EM induction, orbits, backprop)",
  },
  DOCUMENTARY_EXPLANATION: {
    id: "DOCUMENTARY_EXPLANATION",
    name: "Documentary Explanation",
    arcStages: ["Establishing Frame", "Context & Evidence", "Mechanism Breakdown", "Broader Significance", "Verified Limits"],
    bestDomains: ["astronomy_cosmology", "earth_science", "biology", "history_of_science"],
    bestFor: "Calm, measured, evidence-forward documentary narratives",
  },
  MATHEMATICAL_DERIVATION_NARRATIVE: {
    id: "MATHEMATICAL_DERIVATION_NARRATIVE",
    name: "Mathematical Derivation Narrative",
    arcStages: ["Problem Statement", "Definitions & Assumptions", "Step-by-Step Derivation", "Geometric Visualization", "Convergence & Edge Cases"],
    bestDomains: ["mathematics", "physics", "computer_science_ai"],
    bestFor: "Fourier series, calculus theorems, complexity bounds",
  },
};

export interface M77StyleDescriptor {
  id: M77StorytellingStyleId;
  name: string;
  preferredStructures: M77NarrativeStructureId[];
  tone: string;
  pacing: "CALM" | "BALANCED" | "DYNAMIC";
  narrationStyle: string;
  visualRequirement: string;
  evidencePresentation: string;
  suitableAudiences: string[];
  suitableDurations: M77DurationPreset[];
}

export const M77_STORYTELLING_STYLES: Record<M77StorytellingStyleId, M77StyleDescriptor> = {
  EDUCATIONAL_EXPLAINER: {
    id: "EDUCATIONAL_EXPLAINER",
    name: "Educational Explainer",
    preferredStructures: ["QUESTION_EXPLORATION_ANSWER", "SIMPLE_TO_COMPLEX_SYSTEM"],
    tone: "Clear, structured, encouraging, rigorous",
    pacing: "BALANCED",
    narrationStyle: "Direct, jargon-decoded, step-by-step",
    visualRequirement: "Clean progressive diagrams with explicit labels",
    evidencePresentation: "Cite core law or definition inline with each mechanism",
    suitableAudiences: ["general", "high_school", "undergraduate"],
    suitableDurations: ["30s", "60s", "3m", "5m"],
  },
  SCIENTIFIC_DOCUMENTARY: {
    id: "SCIENTIFIC_DOCUMENTARY",
    name: "Scientific Documentary",
    preferredStructures: ["DOCUMENTARY_EXPLANATION", "HISTORICAL_DISCOVERY_JOURNEY"],
    tone: "Measured, authoritative, evidence-anchored",
    pacing: "CALM",
    narrationStyle: "Composed documentary narration with deliberate visual pauses",
    visualRequirement: "Wide establishing visual transitioning to annotated system inspection",
    evidencePresentation: "Distinguish observation, model, and open scientific limits explicitly",
    suitableAudiences: ["general", "high_school", "undergraduate", "advanced"],
    suitableDurations: ["60s", "3m", "5m", "10m", "long_form"],
  },
  CINEMATIC_SCIENCE: {
    id: "CINEMATIC_SCIENCE",
    name: "Cinematic Science",
    preferredStructures: ["MYSTERY_INVESTIGATION_DISCOVERY", "MICRO_TO_MACRO_SCALE"],
    tone: "Awe-inspiring yet strictly grounded in verified science",
    pacing: "CALM",
    narrationStyle: "Evocative clarity without hyperbole or fabricated claims",
    visualRequirement: "Spatial 3D/2.5D reveals synchronized to narration beats",
    evidencePresentation: "Explicitly label schematic/analogy visuals so aesthetics never mask limits",
    suitableAudiences: ["general", "high_school", "undergraduate"],
    suitableDurations: ["60s", "3m", "5m", "10m"],
  },
  MYSTERY_AND_DISCOVERY: {
    id: "MYSTERY_AND_DISCOVERY",
    name: "Mystery and Discovery",
    preferredStructures: ["MYSTERY_INVESTIGATION_DISCOVERY", "MYTH_EVIDENCE_CORRECTION"],
    tone: "Inquisitive, suspenseful through genuine scientific puzzles",
    pacing: "DYNAMIC",
    narrationStyle: "Question-led progression resolving every clue truthfully",
    visualRequirement: "Visual mystery reveal followed by step-by-step deconstruction",
    evidencePresentation: "Introduce clues as verifiable observations or mathematical properties",
    suitableAudiences: ["general", "high_school", "undergraduate"],
    suitableDurations: ["30s", "60s", "3m", "5m"],
  },
  INVESTIGATIVE: {
    id: "INVESTIGATIVE",
    name: "Investigative",
    preferredStructures: ["OBSERVATION_HYPOTHESIS_EXPERIMENT_RESULT", "MYTH_EVIDENCE_CORRECTION"],
    tone: "Analytical, skeptical of myths, evidence-first",
    pacing: "BALANCED",
    narrationStyle: "Tests assumptions one by one against verified findings",
    evidencePresentation: "Forefront provenance, counterexamples, and falsification conditions",
    visualRequirement: "Side-by-side comparisons and annotated evidence tables/charts",
    suitableAudiences: ["high_school", "undergraduate", "advanced"],
    suitableDurations: ["60s", "3m", "5m", "10m"],
  },
  HISTORICAL_SCIENCE: {
    id: "HISTORICAL_SCIENCE",
    name: "Historical Science",
    preferredStructures: ["HISTORICAL_DISCOVERY_JOURNEY", "DOCUMENTARY_EXPLANATION"],
    tone: "Reflective, historically faithful, zero fabricated quotes",
    pacing: "CALM",
    narrationStyle: "Chronological problem evolution grounded in documented milestones",
    visualRequirement: "Historical timeline linked to formal mathematical/physical models",
    evidencePresentation: "Strictly separate documented historical record from pedagogical reconstruction",
    suitableAudiences: ["general", "high_school", "undergraduate"],
    suitableDurations: ["3m", "5m", "10m", "long_form"],
  },
  EXPERIMENTAL: {
    id: "EXPERIMENTAL",
    name: "Experimental",
    preferredStructures: ["OBSERVATION_HYPOTHESIS_EXPERIMENT_RESULT", "PREDICTION_SIMULATION_VERIFICATION"],
    tone: "Empirical, quantitative, testable",
    pacing: "BALANCED",
    narrationStyle: "States prediction, runs simulation/model, inspects quantitative output",
    visualRequirement: "Real simulation trajectories, state curves, and error readouts",
    evidencePresentation: "Explicitly separate numerical model outputs from physical lab measurements",
    suitableAudiences: ["high_school", "undergraduate", "advanced"],
    suitableDurations: ["60s", "3m", "5m", "10m"],
  },
  MATHEMATICAL_JOURNEY: {
    id: "MATHEMATICAL_JOURNEY",
    name: "Mathematical Journey",
    preferredStructures: ["MATHEMATICAL_DERIVATION_NARRATIVE", "SIMPLE_TO_COMPLEX_SYSTEM"],
    tone: "Precise, lucid, visually illuminating",
    pacing: "CALM",
    narrationStyle: "Builds formal intuition step-by-step with equation breathing pauses",
    visualRequirement: "Synchronized equation reveals paired with geometric plots",
    evidencePresentation: "State hypotheses, domain of convergence, and edge-case theorems",
    suitableAudiences: ["high_school", "undergraduate", "advanced"],
    suitableDurations: ["60s", "3m", "5m", "10m"],
  },
  ENGINEERING_CASE_STUDY: {
    id: "ENGINEERING_CASE_STUDY",
    name: "Engineering Case Study",
    preferredStructures: ["PROBLEM_MECHANISM_SOLUTION", "FAILURE_DEBUGGING_UNDERSTANDING"],
    tone: "Pragmatic, systems-oriented, trade-off aware",
    pacing: "BALANCED",
    narrationStyle: "Constraint-first analysis with concrete operational metrics",
    visualRequirement: "System block diagrams, failure traces, and before/after comparisons",
    evidencePresentation: "Anchor claims to measured constraints, tolerances, and boundary cases",
    suitableAudiences: ["undergraduate", "advanced", "practitioner"],
    suitableDurations: ["3m", "5m", "10m", "long_form"],
  },
  TECHNICAL_DEEP_DIVE: {
    id: "TECHNICAL_DEEP_DIVE",
    name: "Technical Deep Dive",
    preferredStructures: ["PROBLEM_MECHANISM_SOLUTION", "COMPARISON_DIFFERENCE_INSIGHT"],
    tone: "Rigorous, high-precision, minimal fluff",
    pacing: "BALANCED",
    narrationStyle: "Exact terminology, invariants, complexity, and failure modes",
    visualRequirement: "Algorithm traces, state machines, gradient vectors, exact formulas",
    evidencePresentation: "Reference invariants, convergence checks, and formal assumptions",
    suitableAudiences: ["undergraduate", "advanced", "practitioner"],
    suitableDurations: ["3m", "5m", "10m", "long_form"],
  },
  CONCEPTUAL_VISUALIZATION: {
    id: "CONCEPTUAL_VISUALIZATION",
    name: "Conceptual Visualization",
    preferredStructures: ["JOURNEY_THROUGH_SYSTEM", "MICRO_TO_MACRO_SCALE"],
    tone: "Visual-first, intuitive, honest about simplifications",
    pacing: "BALANCED",
    narrationStyle: "Guides the viewer's eye directly across visual transformations",
    visualRequirement: "High-clarity 2D/3D spatial animations with synchronized highlights",
    evidencePresentation: "Pair every conceptual schematic with its explicit scope limitation",
    suitableAudiences: ["general", "high_school", "undergraduate"],
    suitableDurations: ["30s", "60s", "3m", "5m"],
  },
  NARRATIVE_SCIENCE: {
    id: "NARRATIVE_SCIENCE",
    name: "Narrative Science",
    preferredStructures: ["JOURNEY_THROUGH_SYSTEM", "CAUSE_EFFECT_CONSEQUENCE"],
    tone: "Engaging, coherent story arc grounded in real mechanisms",
    pacing: "BALANCED",
    narrationStyle: "Follows an entity (photon, gradient, allele, array) through real steps",
    visualRequirement: "Continuous object identity across scene transitions",
    evidencePresentation: "Never anthropomorphize into false teleology; keep causal steps verified",
    suitableAudiences: ["general", "high_school", "undergraduate"],
    suitableDurations: ["60s", "3m", "5m", "10m"],
  },
};

export interface M77PersonaDescriptor {
  id: M77PersonaId;
  label: string;
  voiceGuidance: string;
  isFictionalGuide: boolean;
  dramatizationBoundaryNote: string;
}

export const M77_PERSONAS: Record<M77PersonaId, M77PersonaDescriptor> = {
  NEUTRAL_SCIENTIFIC_NARRATOR: {
    id: "NEUTRAL_SCIENTIFIC_NARRATOR",
    label: "Neutral Scientific Narrator",
    voiceGuidance: "Clear, steady, objective pacing; emphasizes exact definitions and caveats.",
    isFictionalGuide: false,
    dramatizationBoundaryNote: "No fictional character or dramatized dialogue; strictly factual narration.",
  },
  CURIOUS_INVESTIGATOR: {
    id: "CURIOUS_INVESTIGATOR",
    label: "Curious Investigator",
    voiceGuidance: "Inquisitive tone posing authentic questions and examining clues methodically.",
    isFictionalGuide: false,
    dramatizationBoundaryNote: "Investigative framing only; never fabricates personal anecdotes or historical quotes.",
  },
  DOCUMENTARY_NARRATOR: {
    id: "DOCUMENTARY_NARRATOR",
    label: "Documentary Narrator",
    voiceGuidance: "Warm, measured documentary cadence with space for visual comprehension.",
    isFictionalGuide: false,
    dramatizationBoundaryNote: "Documentary framing separates verified evidence from conceptual models.",
  },
  EXPERIMENTAL_GUIDE: {
    id: "EXPERIMENTAL_GUIDE",
    label: "Experimental Guide",
    voiceGuidance: "Hands-on analytical voice stepping through predictions, simulations, and verification.",
    isFictionalGuide: false,
    dramatizationBoundaryNote: "Explicitly labels computational model outputs vs physical experiments.",
  },
  HISTORICAL_GUIDE: {
    id: "HISTORICAL_GUIDE",
    label: "Historical Guide",
    voiceGuidance: "Thoughtful chronicler of documented scientific milestones.",
    isFictionalGuide: false,
    dramatizationBoundaryNote: "Zero invented historical dialogue or unverified quotations; reconstructions explicitly labeled.",
  },
  TECHNICAL_INSTRUCTOR: {
    id: "TECHNICAL_INSTRUCTOR",
    label: "Technical Instructor",
    voiceGuidance: "Crisp, precise engineering/mathematical delivery highlighting invariants and formulas.",
    isFictionalGuide: false,
    dramatizationBoundaryNote: "Formal instructional framing; zero dramatization.",
  },
};

export function classifyNarrativeDomain(topic: string, hintDomain?: string): M77NarrativeDomain {
  const t = `${topic} ${hintDomain ?? ""}`.toLowerCase();
  if (/fourier|calculus|derivative|integral|matrix|eigen|theorem|prime|geometry|topology|math/.test(t)) {
    return "mathematics";
  }
  if (/neural|backprop|gradient|merge sort|binary search|algorithm|bfs|dfs|computer|ai|machine learning|hash|distributed/.test(t)) {
    return "computer_science_ai";
  }
  if (/spacetime|relativity|black hole|orbit|planet|cosmology|galaxy|astronomy|kepler|gravity/.test(t)) {
    return "astronomy_cosmology";
  }
  if (/electromagnetic|faraday|lenz|projectile|pendulum|harmonic|wave|quantum|thermodynamics|physics|force|energy/.test(t)) {
    return "physics";
  }
  if (/orbital|molecule|molecular|chemical|reaction|kinetics|bond|atom|chemistry|stoichiometry/.test(t)) {
    return "chemistry";
  }
  if (/photosynthesis|evolution|natural selection|dna|protein|cell|biology|ecosystem|gene|enzyme/.test(t)) {
    return "biology";
  }
  if (/circuit|bridge|control system|fluid|turbine|engineering|mechanism/.test(t)) {
    return "engineering";
  }
  if (/climate|plate tectonic|volcano|earth|geology|atmosphere|carbon cycle/.test(t)) {
    return "earth_science";
  }
  if (/supply|demand|inflation|market|economy|economics|game theory/.test(t)) {
    return "economics";
  }
  if (/history of|galileo|newton discovered|darwin's voyage|historical/.test(t)) {
    return "history_of_science";
  }
  if (/chaos|emergent|network|complex system|feedback loop|cellular automaton/.test(t)) {
    return "complex_systems";
  }
  return "general_stem";
}

/**
 * Intelligent structure selector adapting to topic, domain, style, simulation availability, and duration.
 */
export function selectNarrativeStructureIntelligently(opts: {
  topic: string;
  domain: M77NarrativeDomain;
  style?: M77StorytellingStyleId;
  hasSimulation: boolean;
  durationPreset: M77DurationPreset;
  requestedStructure?: M77NarrativeStructureId;
}): { structure: M77NarrativeStructureId; reason: string } {
  if (opts.requestedStructure && M77_STORY_STRUCTURES[opts.requestedStructure]) {
    return {
      structure: opts.requestedStructure,
      reason: `Explicitly requested narrative structure ${opts.requestedStructure}.`,
    };
  }
  const t = opts.topic.toLowerCase();
  if (opts.style === "SCIENTIFIC_DOCUMENTARY") {
    return {
      structure: "DOCUMENTARY_EXPLANATION",
      reason: "SCIENTIFIC_DOCUMENTARY style pairs with DOCUMENTARY_EXPLANATION for measured evidence progression.",
    };
  }
  if (opts.style === "MYSTERY_AND_DISCOVERY") {
    return {
      structure: "MYSTERY_INVESTIGATION_DISCOVERY",
      reason: "MYSTERY_AND_DISCOVERY style uses Mystery → Investigation → Discovery arc.",
    };
  }
  if (opts.style === "MATHEMATICAL_JOURNEY") {
    return {
      structure: "MATHEMATICAL_DERIVATION_NARRATIVE",
      reason: "MATHEMATICAL_JOURNEY uses formal step-by-step mathematical derivation arc.",
    };
  }
  if (opts.style === "HISTORICAL_SCIENCE") {
    return {
      structure: "HISTORICAL_DISCOVERY_JOURNEY",
      reason: "HISTORICAL_SCIENCE traces documented scientific progression chronologically.",
    };
  }
  if (/backprop|neural|debugging|error/.test(t)) {
    return {
      structure: "FAILURE_DEBUGGING_UNDERSTANDING",
      reason: "Backpropagation is inherently an error-driven credit-assignment mechanism (Failure → Debugging → Understanding).",
    };
  }
  if (/electromagnetic|faraday|lenz|induction/.test(t)) {
    return {
      structure: opts.hasSimulation ? "PREDICTION_SIMULATION_VERIFICATION" : "OBSERVATION_HYPOTHESIS_EXPERIMENT_RESULT",
      reason: "Electromagnetic induction naturally follows Prediction/Observation → Experiment/Simulation → Verification of Lenz's sign.",
    };
  }
  if (/photosynthesis|chloroplast|metabolism|protein synthesis/.test(t)) {
    return {
      structure: "JOURNEY_THROUGH_SYSTEM",
      reason: "Photosynthesis transforms light energy step-by-step through thylakoid and stroma stages.",
    };
  }
  if (/spacetime|curvature|relativity/.test(t)) {
    return {
      structure: "MYTH_EVIDENCE_CORRECTION",
      reason: "Spacetime curvature benefits from addressing the rubber-sheet analogy misconception directly with geometric evidence.",
    };
  }
  if (/fourier/.test(t)) {
    return {
      structure: "MATHEMATICAL_DERIVATION_NARRATIVE",
      reason: "Fourier series builds from orthogonal sine/cosine harmonics to waveform reconstruction and convergence bounds.",
    };
  }
  if (/molecular orbital/.test(t)) {
    return {
      structure: "MICRO_TO_MACRO_SCALE",
      reason: "Molecular orbitals link quantum wavefunction overlap to observable bonding vs antibonding stability.",
    };
  }
  if (/evolution|natural selection/.test(t)) {
    return {
      structure: "OBSERVATION_HYPOTHESIS_EXPERIMENT_RESULT",
      reason: "Evolution requires cleanly separating empirical observations, selection mechanisms, and geological timescales.",
    };
  }
  if (/merge sort|algorithm|sort/.test(t)) {
    return {
      structure: "PROBLEM_MECHANISM_SOLUTION",
      reason: "Merge Sort solves O(n^2) sorting bottlenecks through divide-and-conquer splitting and linear merging.",
    };
  }
  if (/orbit|kepler|two-body/.test(t)) {
    return {
      structure: "PREDICTION_SIMULATION_VERIFICATION",
      reason: "Orbital mechanics pairs Newtonian inverse-square predictions with quantitative trajectory & conservation checks.",
    };
  }
  if (opts.durationPreset === "30s") {
    return {
      structure: "QUESTION_EXPLORATION_ANSWER",
      reason: "30s compact duration prioritizes direct Question → Exploration → Answer clarity without dropping caveats.",
    };
  }
  return {
    structure: "QUESTION_EXPLORATION_ANSWER",
    reason: `Default domain-balanced structure for ${opts.domain}.`,
  };
}

export function selectPersonaForStyle(
  style: M77StorytellingStyleId,
  requested?: M77PersonaId
): M77PersonaId {
  if (requested && M77_PERSONAS[requested]) return requested;
  switch (style) {
    case "SCIENTIFIC_DOCUMENTARY":
    case "CINEMATIC_SCIENCE":
      return "DOCUMENTARY_NARRATOR";
    case "MYSTERY_AND_DISCOVERY":
    case "INVESTIGATIVE":
      return "CURIOUS_INVESTIGATOR";
    case "EXPERIMENTAL":
      return "EXPERIMENTAL_GUIDE";
    case "HISTORICAL_SCIENCE":
      return "HISTORICAL_GUIDE";
    case "TECHNICAL_DEEP_DIVE":
    case "ENGINEERING_CASE_STUDY":
    case "MATHEMATICAL_JOURNEY":
      return "TECHNICAL_INSTRUCTOR";
    default:
      return "NEUTRAL_SCIENTIFIC_NARRATOR";
  }
}

/**
 * Truthful Hook Validator (Section 5) — prohibits fake statistics, invented quotes,
 * fabricated discoveries, false urgency, unsupported mystery claims, and unresolved clickbait.
 */
export function validateHookSpec(
  hook: M77HookSpec,
  opts: { topic: string; beatIds: Set<string>; resolvedBeatText?: string }
): M77HookValidationResult {
  const violations: M77HookValidationResult["violations"] = [];
  const txt = hook.text.trim();

  // 1. Fake / unsourced percentages or shock statistics in hooks
  const hasPercentOrStat = /\b\d+(?:\.\d+)?\s*(?:%|percent|times faster|million scientists|billion people)\b/i.test(txt);
  if (hasPercentOrStat && hook.evidenceRefs.length === 0) {
    violations.push({
      code: "FAKE_STATISTIC",
      severity: "CRITICAL",
      message: `Hook cites numerical statistic without verified evidence reference: "${txt}"`,
    });
  }
  if (/\b(?:99%|98\.7%|100% of scientists|studies prove|secret study|shocking poll)\b/i.test(txt)) {
    violations.push({
      code: "FAKE_STATISTIC",
      severity: "CRITICAL",
      message: `Hook contains fabricated or unverified clickbait statistic: "${txt}"`,
    });
  }

  // 2. Invented historical quotations
  if (
    /["“][^"”]{8,}["”]/.test(txt) &&
    /\b(?:einstein|newton|darwin|faraday|fourier|galileo|curie|feynman)\s+(?:said|whispered|declared|exclaimed|wrote)\b/i.test(
      txt
    ) &&
    !hook.evidenceRefs.some((r) => /primary_source|verified_quote|archive/i.test(r))
  ) {
    violations.push({
      code: "INVENTED_QUOTATION",
      severity: "CRITICAL",
      message: "Hook attributes a direct historical quotation without a verified primary source citation.",
    });
  }

  // 3. Fabricated scientific discoveries / breakthroughs
  if (/\b(?:yesterday scientists discovered|just broke physics|disproved einstein|secret formula banned)\b/i.test(txt)) {
    violations.push({
      code: "FABRICATED_DISCOVERY",
      severity: "CRITICAL",
      message: "Hook claims a fabricated or sensationalized scientific breakthrough.",
    });
  }

  // 4. False urgency
  if (/\b(?:watch before|deleted soon|you must know today|they don't want you to know|stop everything)\b/i.test(txt)) {
    violations.push({
      code: "FALSE_URGENCY",
      severity: "HIGH",
      message: "Hook uses manipulative false urgency prohibited by M7.7 rules.",
    });
  }

  // 5. Unsupported "scientists cannot explain this" claims
  if (/\b(?:scientists (?:still )?can(?:not|'t) explain|science has no answer|defies all laws of physics)\b/i.test(txt)) {
    violations.push({
      code: "UNSUPPORTED_MYSTERY_CLAIM",
      severity: "CRITICAL",
      message: "Hook makes an unsupported 'scientists cannot explain this' claim.",
    });
  }

  // 6. Unresolved clickbait
  const resolvedByVideo = Boolean(hook.resolvedInBeatId && opts.beatIds.has(hook.resolvedInBeatId));
  if (!resolvedByVideo) {
    violations.push({
      code: "UNRESOLVED_CLICKBAIT",
      severity: "HIGH",
      message: `Hook promises a question/claim not resolved in any beat (resolvedInBeatId="${hook.resolvedInBeatId}").`,
    });
  }

  // 7. Evidence backing for factual hooks
  const factualHookTypes: M77HookType[] = [
    "COUNTERINTUITIVE_FACT",
    "EXPERIMENTAL_OBSERVATION",
    "HISTORICAL_PUZZLE",
    "SCIENTIFIC_PREDICTION",
  ];
  const evidenceSupported =
    !factualHookTypes.includes(hook.hookType) || hook.evidenceRefs.length > 0;
  if (!evidenceSupported) {
    violations.push({
      code: "MISSING_EVIDENCE_REF",
      severity: "HIGH",
      message: `Factual hook type ${hook.hookType} requires at least one evidence reference.`,
    });
  }

  // 8. Topic relevance
  const topicWords = opts.topic
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .split(/\s+/)
    .filter((w) => w.length >= 4);
  const txtLower = txt.toLowerCase();
  const relevantToTopic =
    topicWords.length === 0 ||
    topicWords.some((w) => txtLower.includes(w)) ||
    /wave|gravity|light|plant|network|orbital|electron|evolv|selection|species|allele|flux|magnet|sort|orbit|energy|heat|cell|atom/i.test(
      txtLower
    );
  if (!relevantToTopic) {
    violations.push({
      code: "OFF_TOPIC",
      severity: "HIGH",
      message: `Hook does not connect clearly to topic "${opts.topic}".`,
    });
  }

  return {
    passed: violations.length === 0,
    truthful: !violations.some((v) =>
      ["FAKE_STATISTIC", "INVENTED_QUOTATION", "FABRICATED_DISCOVERY", "UNSUPPORTED_MYSTERY_CLAIM"].includes(
        v.code
      )
    ),
    relevantToTopic,
    evidenceSupported,
    resolvedByVideo,
    contextSafe: hook.contextSafe && !violations.some((v) => v.code === "FALSE_URGENCY"),
    violations,
  };
}
