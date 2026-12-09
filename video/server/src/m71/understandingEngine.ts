/**
 * M7.1 — Universal Topic Understanding Engine (Phases B, C, J, K, L).
 *
 * Orchestrates:
 * - Topic normalization preserving `original_input` verbatim (never silently altering topic)
 * - M6.10 security check (`sanitizeUntrustedResearchContent`) on untrusted topic input
 * - Intent, scope, ambiguity, and clarification analysis (Phase C)
 * - Universal multi-domain classification reusing M4.2 `detectDomain` (Phase D)
 * - Concept decomposition + canonical alias resolution + prerequisite DAG (Phases E–F)
 * - Transparent 9-factor complexity analysis (Phase G)
 * - Misconceptions & GENUINE_KNOWLEDGE_GAP vs UNRESEARCHED_INFORMATION (Phase H)
 * - Honest M4.2/M4.4 visual representation recommendations (Phase I)
 * - Machine-readable 16-section `TopicUnderstandingPlan` (Phase J)
 * - Canonical M1 Skill Registry integration with honest 6-stage lifecycle (Phase K)
 * - Optional local Ollama model hook with deterministic fallback (no paid API)
 * - Persistence via existing M6.4 Artifact Registry & M6.5 Traceability Graph (Phase L)
 */

import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import type { DatabaseSync } from "node:sqlite";
import { getDb } from "../db/index.js";
import { getSharedM64Registry, type UniversalArtifactRegistry } from "../m64/index.js";
import { getSharedM65Engine, type UniversalKnowledgeTraceabilityEngine } from "../m65/index.js";
import type { M65RelationType } from "../m65/types.js";
import { getSharedM67Engine } from "../m67/index.js";
import { sanitizeUntrustedResearchContent } from "../m610/securityGuards.js";
import {
  analyzeMisconceptionsAndGaps,
  analyzeTopicComplexity,
  deriveOverallM4Capability,
  recommendVisualRepresentations,
} from "./analysisEngines.js";
import { buildPrerequisiteGraph, decomposeTopicConcepts } from "./conceptAndPrereq.js";
import { classifyUniversalDomains } from "./domainIntelligence.js";
import {
  M71_SCHEMA_VERSION,
  type DomainClassificationResult,
  type M71AmbiguityReport,
  type M71IntentCategory,
  type M71ScopeLevel,
  type M71ScopeProblem,
  type M71TopicType,
  type M71UnderstandingStatus,
  type SkillLifecycleEntry,
  type TopicUnderstanding,
  type TopicUnderstandingInput,
  type TopicUnderstandingPlan,
} from "./types.js";

const DEFAULT_SKILLS_REGISTRY_PATH = path.resolve(
  "C:/Project/.cursor/universal-education-ai/data/skills.registry.json"
);

interface CanonicalSkillRegistryRecord {
  skill_id: string;
  name: string;
  skill_file?: string;
}

function loadCanonicalSkillRegistry(): CanonicalSkillRegistryRecord[] {
  try {
    if (fs.existsSync(DEFAULT_SKILLS_REGISTRY_PATH)) {
      const parsed = JSON.parse(fs.readFileSync(DEFAULT_SKILLS_REGISTRY_PATH, "utf8")) as {
        skills?: CanonicalSkillRegistryRecord[];
      };
      if (Array.isArray(parsed.skills)) return parsed.skills;
    }
  } catch {
    /* fallback below */
  }
  return [];
}

// ── Phase B: Normalization (Preserves Original Meaning) ────────────────────

export function normalizeTopicInput(rawTopic: string): {
  original_input: string;
  normalized_topic: string;
  language: string;
  security_flagged: boolean;
  security_flags: string[];
} {
  const original = String(rawTopic ?? "");
  const sec = sanitizeUntrustedResearchContent(original);
  const cleaned = sec.sanitizedText
    .normalize("NFC")
    .replace(/\s+/g, " ")
    .trim();

  // Detect Vietnamese diacritics vs English/default
  const isVi = /[àáảãạăắằẳẵặâấầẩẫậèéẻẽẹêếềểễệìíỉĩịòóỏõọôốồổỗộơớờởỡợùúủũụưứừửữựỳýỷỹỵđ]/i.test(cleaned);
  const language = isVi ? "vi" : "en";

  // Non-destructive canonical expansion of common STEM abbreviations (original_input is always preserved verbatim)
  const canonicalized = cleaned
    .replace(/\bbackprop\b/gi, "backpropagation")
    .replace(/\bneural nets\b/gi, "neural networks")
    .replace(/\bneural net\b/gi, "neural network");

  // Capitalize cleanly only if input is all-lowercase; preserve technical capitalization (DNA, H2O, ATP, AI)
  const normalized_topic =
    canonicalized && canonicalized === canonicalized.toLowerCase()
      ? canonicalized.charAt(0).toUpperCase() + canonicalized.slice(1)
      : canonicalized;

  return {
    original_input: original,
    normalized_topic,
    language,
    security_flagged: sec.injectionDetected,
    security_flags: sec.matchedRuleIds,
  };
}

// ── Phase B & C: Topic Type, Intent, Scope & Ambiguity ─────────────────────

export function classifyTopicType(
  topic: string,
  domains: DomainClassificationResult
): M71TopicType {
  const lower = topic.toLowerCase();
  if (!lower.trim()) return "UNKNOWN";
  if (/\bvs\.?\b|\bversus\b|\bcompare\b|\bcomparison\b|\bdifference between\b/i.test(lower)) {
    return "COMPARISON";
  }
  if (domains.is_interdisciplinary || domains.primary_domain.domain_id === "interdisciplinary") {
    return "INTERDISCIPLINARY_TOPIC";
  }
  if (/\balgorithm\b|merge sort|binary search|bfs|dfs|backpropagation|gradient descent|quicksort|dijkstra/i.test(lower)) {
    return "ALGORITHM";
  }
  if (/general relativity|special relativity|quantum theory|information theory|evolutionary theory|\btheory\b/i.test(lower)) {
    return "THEORY";
  }
  if (/photosynthesis|cellular respiration|dna replication|protein synthesis|mitosis|meiosis|metabolism/i.test(lower)) {
    return "BIOLOGICAL_PROCESS";
  }
  if (/molecular orbital|chemical bond|bonding|reaction|titration|redox|catalysis|hybridization/i.test(lower)) {
    return "CHEMICAL_PROCESS";
  }
  if (/induction|curvature|refraction|diffraction|interference|thermodynamics|gravity|magnetic|electric/i.test(lower)) {
    return "PHYSICAL_PHENOMENON";
  }
  if (/fourier|series|matrix|derivative|integral|vector|eigenvalue|quadratic|theorem|manifold|topology/i.test(lower)) {
    return "MATHEMATICAL_OBJECT";
  }
  if (/revolution|war|empire|century|renaissance|treaty|dynasty|history of/i.test(lower)) {
    return "HISTORICAL_EVENT";
  }
  if (/\bexperiment\b|double slit|michelson|millikan/i.test(lower)) return "EXPERIMENT";
  if (/\bproblem\b|\bparadox\b|\bpuzzle\b/i.test(lower)) return "PROBLEM";
  if (/\bmodel\b/i.test(lower)) return "MODEL";
  if (/\bsystem\b|network|ecosystem|hierarchy/i.test(lower)) return "SYSTEM";
  if (/\bprocess\b|cycle|conversion|reconstruction/i.test(lower)) return "PROCESS";
  if (domains.primary_domain.domain_id === "general_knowledge") return "UNKNOWN";
  return "CONCEPT";
}

export function analyzeIntentAndScope(input: {
  topic: string;
  domains: DomainClassificationResult;
  desiredScope?: M71ScopeLevel;
  userIntentHint?: string;
}): {
  user_intent: TopicUnderstanding["user_intent"];
  scope: TopicUnderstanding["scope"];
  ambiguity: M71AmbiguityReport;
} {
  const lower = `${input.topic} ${input.userIntentHint ?? ""}`.toLowerCase();
  const secondary: M71IntentCategory[] = [];
  let primary: M71IntentCategory = "GENERAL_EXPLANATION";

  if (/\bvs\.?\b|\bcompare\b|\bversus\b|\bcompeting\b|\bcontrast\b/i.test(lower)) {
    primary = "COMPARE_THEORIES";
  } else if (/calculate|compute|solve|derive|formula|how to find/i.test(lower)) {
    primary = "LEARN_CALCULATION";
  } else if (/simulate|simulation|dynamics|time evolution/i.test(lower)) {
    primary = "SIMULATE_PROCESS";
  } else if (/visualize|visual|intuition|geometric|picture/i.test(lower)) {
    primary = "VISUALIZE_ABSTRACT";
  } else if (/history|historical|origin|evolution of/i.test(lower)) {
    primary = "HISTORICAL_DEVELOPMENT";
  } else if (/^\s*how\b|\bhow does\b|\bhow do\b/i.test(lower)) {
    primary = "UNDERSTAND_HOW";
  } else if (/^\s*why\b|\bwhy does\b|\bwhy do\b/i.test(lower)) {
    primary = "UNDERSTAND_WHY";
  } else if (/^\s*what is\b|\bdefinition of\b/i.test(lower)) {
    primary = "UNDERSTAND_WHAT";
  } else if (input.domains.is_interdisciplinary) {
    primary = "EXPLORE_INTERDISCIPLINARY";
  } else if (/mechanism|through\b|process|conversion|reconstruction|learn/i.test(lower)) {
    primary = "UNDERSTAND_HOW";
  } else if (/cause|reason/i.test(lower)) {
    primary = "UNDERSTAND_WHY";
  } else if (/meaning|overview/i.test(lower)) {
    primary = "UNDERSTAND_WHAT";
  } else {
    primary = "UNDERSTAND_HOW";
  }

  if (input.domains.is_interdisciplinary && primary !== "EXPLORE_INTERDISCIPLINARY") {
    secondary.push("EXPLORE_INTERDISCIPLINARY");
  }

  if (primary !== "VISUALIZE_ABSTRACT" && input.domains.primary_domain.capability_status === "IMPLEMENTED") {
    secondary.push("VISUALIZE_ABSTRACT");
  }
  if (input.domains.is_interdisciplinary && primary !== "EXPLORE_INTERDISCIPLINARY") {
    secondary.push("EXPLORE_INTERDISCIPLINARY");
  }

  // Scope level estimation
  let level: M71ScopeLevel = input.desiredScope ?? "INTERMEDIATE";
  if (!input.desiredScope) {
    if (/research|frontier|open problem|reconciliation|quantum gravity/i.test(lower)) {
      level = "RESEARCH_LEVEL";
    } else if (/general relativity|spacetime curvature|molecular orbital|shannon entropy|backpropagation|fourier/i.test(lower)) {
      level = "ADVANCED";
    } else if (/intro|basic|beginner|101|simple/i.test(lower)) {
      level = "INTRODUCTORY";
    } else {
      level = "INTERMEDIATE";
    }
  }

  // Scope problems & ambiguity detection
  const problems: M71ScopeProblem[] = [];
  const words = input.topic.trim().split(/\s+/).filter(Boolean);
  const alternates: M71AmbiguityReport["alternate_interpretations"] = [];
  const questions: string[] = [];

  if (words.length <= 1) {
    problems.push("UNDERSPECIFIED");
    if (/^(entropy|energy|light|cell|wave|force|field|bond|matrix|graph|scale|power|charge|current)$/i.test(words[0] ?? "")) {
      problems.push("AMBIGUOUS");
    } else if (/^(physics|math|mathematics|biology|chemistry|history|science|ai|philosophy)$/i.test(words[0] ?? "")) {
      problems.push("TOO_BROAD");
    }
  }
  if (words.length > 24 || /everything about|all of|complete history of everything/i.test(lower)) {
    problems.push("TOO_BROAD", "UNBOUNDED");
  }
  if (
    /flat earth proves general relativity|perpetual motion machine that obeys second law|impossible perpetual motion|square circle|circular square/i.test(
      lower
    )
  ) {
    problems.push("CONTRADICTORY");
  }

  // Classic homonym / ambiguous single-word interpretations
  if (/^entropy$/i.test(input.topic.trim())) {
    alternates.push(
      { interpretation: "Thermodynamic / Statistical Entropy (S = k_B ln Ω)", domain_id: "physics", rationale: "Physical state function governing irreversibility and the Second Law." },
      { interpretation: "Shannon Information Entropy (H(X) = -Σ p log₂ p)", domain_id: "computer_science", rationale: "Expected uncertainty / compression bound in bits." }
    );
    questions.push("Do you mean Thermodynamic Entropy (physics), Shannon Information Entropy (information theory), or the connection between both?");
  } else if (/^cell$/i.test(input.topic.trim())) {
    alternates.push(
      { interpretation: "Biological Cell (eukaryotic/prokaryotic)", domain_id: "biology", rationale: "Fundamental structural unit of living organisms." },
      { interpretation: "Electrochemical / Galvanic Cell", domain_id: "chemistry", rationale: "Device converting chemical energy to electrical energy." }
    );
    questions.push("Should this focus on a Biological Cell or an Electrochemical Cell?");
  } else if (problems.includes("TOO_BROAD")) {
    questions.push(`"${input.topic.trim()}" spans an entire discipline. Which specific concept, law, or mechanism should we focus on?`);
  } else if (problems.includes("CONTRADICTORY")) {
    questions.push("The prompt contains mutually contradictory premises; please clarify whether you want an explanation of why the premise is physically/logically impossible.");
  } else if (input.domains.classification_uncertain && words.length <= 2) {
    problems.push("UNDERSPECIFIED");
    questions.push(`Please clarify the target discipline or learning goal for "${input.topic.trim()}".`);
  }

  const dedupProblems = [...new Set(problems)];
  const clarificationRequired =
    dedupProblems.includes("AMBIGUOUS") ||
    dedupProblems.includes("CONTRADICTORY") ||
    (dedupProblems.includes("UNDERSPECIFIED") && input.domains.classification_uncertain);

  const ambiguityLevel: M71AmbiguityReport["level"] =
    dedupProblems.includes("CONTRADICTORY") || alternates.length >= 2
      ? "HIGH"
      : clarificationRequired
        ? "MODERATE"
        : dedupProblems.length > 0
          ? "LOW"
          : "NONE";

  const intentDescMap: Record<M71IntentCategory, string> = {
    UNDERSTAND_WHAT: "Define core terminology, scope, and foundational meaning.",
    UNDERSTAND_HOW: "Trace underlying mechanisms, step-by-step dynamics, and causal flow.",
    UNDERSTAND_WHY: "Explain root causes, governing laws, and logical derivations.",
    LEARN_CALCULATION: "Master quantitative formulas, units, and worked computation steps.",
    COMPARE_THEORIES: "Contrast competing models, assumptions, and domains of validity.",
    VISUALIZE_ABSTRACT: "Build spatial/geometric visual intuition for abstract structures.",
    SIMULATE_PROCESS: "Observe time-evolving system behavior under explicit governing rules.",
    HISTORICAL_DEVELOPMENT: "Trace historical progression, primary evidence, and context.",
    EXPLORE_INTERDISCIPLINARY: "Bridge formal concepts across multiple scientific disciplines while preserving term boundaries.",
    GENERAL_EXPLANATION: "Provide a balanced conceptual and visual explanation.",
  };

  return {
    user_intent: {
      primary_intent: primary,
      secondary_intents: secondary,
      description: intentDescMap[primary],
      goal_statement: `Enable learner to ${intentDescMap[primary].toLowerCase().replace(/\.$/, "")} for "${input.topic.trim()}".`,
    },
    scope: {
      level,
      problems: dedupProblems,
      recommended_focus:
        dedupProblems.includes("TOO_BROAD")
          ? "Narrow to 1 core mechanism and 2–3 foundational prerequisites for a focused educational video."
          : `Focus on ${level.toLowerCase()} core mechanism, key equations/representations, and common misconceptions.`,
    },
    ambiguity: {
      is_ambiguous: ambiguityLevel !== "NONE",
      level: ambiguityLevel,
      clarification_required: clarificationRequired,
      clarification_questions: questions,
      alternate_interpretations: alternates,
      scope_problems: dedupProblems,
    },
  };
}

// ── Phase K: Canonical M1 Skill Registry Integration (Honest Receipts) ─────

export function selectCanonicalSkillsForTopic(
  domains: DomainClassificationResult,
  m4Supported = true
): SkillLifecycleEntry[] {
  const registry = loadCanonicalSkillRegistry();
  const byName = new Map<string, CanonicalSkillRegistryRecord>();
  for (const s of registry) {
    if (s.name) byName.set(s.name, s);
    if (s.skill_id) byName.set(s.skill_id, s);
  }

  const picks: Array<{ id: string; rationale: string }> = [
    { id: "supreme-ai-orchestrator", rationale: "Coordinates M7.1 topic understanding and downstream pipeline gates." },
    { id: "algorithm-researcher", rationale: "Required in M7.2 to retrieve sourced definitions, formulas, and evidence." },
    { id: "scientific-accuracy-fact-checker", rationale: "Required to verify scientific claims, units, and analogy limits." },
    { id: "educational-scriptwriter", rationale: "Transforms verified understanding plan into clear pedagogical narration." },
    { id: "storyboard-architect", rationale: "Maps concepts and prerequisites to visual scenes and pacing." },
  ];

  const domIds = new Set([
    domains.primary_domain.domain_id,
    ...domains.supporting_domains.map((d) => d.domain_id),
  ]);
  if (domIds.has("mathematics")) {
    picks.push({ id: "mathematics-visualizer", rationale: "Plans mathematical graphs, equations, and geometric visualizations." });
  }
  if (domIds.has("physics") || domIds.has("astronomy")) {
    picks.push({ id: "physics-simulator", rationale: "Validates physical laws, units, and dynamic simulation constraints." });
  }
  if (domIds.has("artificial_intelligence") || domIds.has("computer_science")) {
    picks.push({ id: "ai-visualization-engineer", rationale: "Visualizes neural architectures, computational graphs, and training dynamics." });
  }

  return picks.map((p) => {
    const rec = byName.get(p.id);
    const defaultSkillPath = path.resolve("C:/Project/.cursor/skills", p.id, "SKILL.md");
    const resolvedSkillFile = rec?.skill_file ?? (fs.existsSync(defaultSkillPath) ? defaultSkillPath : null);
    return {
      skill_id: p.id,
      canonical_name: rec ? `${rec.skill_id}:${rec.name}` : p.id,
      registry_verified: Boolean(rec),
      skill_file: resolvedSkillFile,
      rationale: p.rationale,
      lifecycle: {
        skill_selected: true,
        skill_requested: false,
        host_agent_dispatched: false,
        host_agent_completed: false,
        output_received: false,
        output_validated: false,
      },
      execution_receipt: {
        mode: "SELECTED_ONLY_NO_HOST_DISPATCH",
        note: m4Supported
          ? "Selected deterministically from M1 skills.registry.json; NOT dispatched to an external host subagent during M7.1 pre-analysis."
          : "Selected from M1 skills.registry.json for downstream planning; no fabricated host execution receipt.",
      },
    };
  });
}

// ── Optional Local Ollama Hook (Free/Local-First, Deterministic Fallback) ──

async function tryOptionalLocalModelSummary(
  topic: string,
  opts: { enabled?: boolean; simulateFailure?: boolean }
): Promise<{
  used: boolean;
  model: string | null;
  summaryAddition: string | null;
  fallbackReason: string | null;
}> {
  if (!opts.enabled) {
    return { used: false, model: null, summaryAddition: null, fallbackReason: null };
  }
  if (opts.simulateFailure) {
    return {
      used: false,
      model: null,
      summaryAddition: null,
      fallbackReason: "Simulated local model provider failure — seamlessly fell back to deterministic M7.1 engine.",
    };
  }
  const baseUrl = process.env.OLLAMA_BASE_URL?.trim() || "http://127.0.0.1:11434";
  const model = process.env.OLLAMA_MODEL?.trim() || "llama3.2";
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 2500);
  try {
    const res = await fetch(`${baseUrl}/api/generate`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      signal: controller.signal,
      body: JSON.stringify({
        model,
        prompt: `Provide one concise 2-sentence educational summary of the topic "${topic}". Do not claim citations.`,
        stream: false,
      }),
    });
    if (!res.ok) {
      return {
        used: false,
        model: null,
        summaryAddition: null,
        fallbackReason: `Local Ollama returned HTTP ${res.status}; fell back to deterministic M7.1 engine.`,
      };
    }
    const json = (await res.json()) as { response?: string };
    const clean = sanitizeUntrustedResearchContent(String(json.response ?? "")).sanitizedText.trim().slice(0, 400);
    if (!clean) {
      return {
        used: false,
        model: null,
        summaryAddition: null,
        fallbackReason: "Local Ollama returned empty output; fell back to deterministic M7.1 engine.",
      };
    }
    return { used: true, model, summaryAddition: clean, fallbackReason: null };
  } catch (e) {
    return {
      used: false,
      model: null,
      summaryAddition: null,
      fallbackReason: `Local Ollama unavailable (${e instanceof Error ? e.message : "connection error"}); fell back to deterministic M7.1 engine.`,
    };
  } finally {
    clearTimeout(timer);
  }
}

// ── Main Engine Class ──────────────────────────────────────────────────────

export class UniversalTopicUnderstandingEngine {
  private readonly db: DatabaseSync;
  private readonly m64: UniversalArtifactRegistry;
  private readonly m65: UniversalKnowledgeTraceabilityEngine;

  constructor(opts?: {
    db?: DatabaseSync;
    m64?: UniversalArtifactRegistry;
    m65?: UniversalKnowledgeTraceabilityEngine;
  }) {
    this.db = opts?.db ?? getDb();
    this.m64 = opts?.m64 ?? getSharedM64Registry({ db: this.db });
    this.m65 = opts?.m65 ?? getSharedM65Engine({ db: this.db });
    this.ensureSchema();
  }

  private ensureSchema(): void {
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS m71_understanding_runs (
        topic_id TEXT PRIMARY KEY,
        plan_id TEXT NOT NULL,
        owner_id TEXT NOT NULL,
        original_input TEXT NOT NULL,
        normalized_topic TEXT NOT NULL,
        primary_domain TEXT NOT NULL,
        understanding_status TEXT NOT NULL,
        m64_artifact_id TEXT,
        plan_json TEXT NOT NULL,
        created_at TEXT NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_m71_runs_owner ON m71_understanding_runs(owner_id, created_at DESC);
    `);
  }

  async generateUnderstandingPlan(input: TopicUnderstandingInput): Promise<TopicUnderstandingPlan> {
    const ownerId = input.owner_id ?? "system";
    const norm = normalizeTopicInput(input.topic);
    if (norm.security_flagged) {
      throw Object.assign(
        new Error(
          `Input rejected by M6.10 prompt-injection guard (${norm.security_flags.join(", ")})`
        ),
        { statusCode: 400, code: "VALIDATION_ERROR" }
      );
    }

    const effectiveTopic = input.user_overrides?.normalized_topic?.trim() || norm.normalized_topic;
    const effectiveDomainHint = input.user_overrides?.primary_domain || input.domain_hint;
    const effectiveScope = input.user_overrides?.scope_level || input.desired_scope;

    // Phase D: Universal Multi-Domain Classification (reusing M4.2)
    const domains = classifyUniversalDomains(effectiveTopic, effectiveDomainHint);

    // Phase B & C: Topic Type, Intent, Scope & Ambiguity
    const topicType = classifyTopicType(effectiveTopic, domains);
    const { user_intent, scope, ambiguity } = analyzeIntentAndScope({
      topic: effectiveTopic,
      domains,
      desiredScope: effectiveScope,
      userIntentHint: input.user_intent_hint,
    });

    // Phase E & F: Concept Decomposition & Prerequisite Graph
    const decomposition = decomposeTopicConcepts(effectiveTopic, domains);
    const prereqGraph = buildPrerequisiteGraph(decomposition.concepts);

    // Phase G: Transparent 9-Factor Complexity Analysis
    const complexity = analyzeTopicComplexity({
      topic: effectiveTopic,
      domains,
      decomposition,
      prereqGraph,
    });

    // Optional local model augmentation with deterministic fallback
    const localModel = await tryOptionalLocalModelSummary(effectiveTopic, {
      enabled: input.use_local_model,
      simulateFailure: input.simulate_model_failure,
    });
    if (localModel.used && localModel.summaryAddition) {
      complexity.model_generated_judgments.push(
        `Local Ollama (${localModel.model}) unverified draft note: ${localModel.summaryAddition}`
      );
    }

    // Phase H: Misconceptions & Knowledge Gaps
    const { misconceptions, knowledgeGaps } = analyzeMisconceptionsAndGaps({
      topic: effectiveTopic,
      domains,
      decomposition,
      prereqGraph,
    });

    // Phase I: Honest M4.2/M4.4 Visual Representations
    const visualizations = recommendVisualRepresentations({ domains, decomposition });
    const overallM4Cap = deriveOverallM4Capability(domains);

    // Learning objectives & assumed knowledge derived from topological order
    const orderedNames = prereqGraph.topological_order
      .map((id) => decomposition.concepts.find((c) => c.concept_id === id)?.canonical_name)
      .filter((x): x is string => Boolean(x));

    const learningObjectives = [
      `Explain the core meaning and scope of ${effectiveTopic || "the topic"} in ${domains.primary_domain.name}.`,
      ...(orderedNames.length > 0
        ? [`Trace the conceptual progression across ${orderedNames.slice(0, 4).join(" → ")}.`]
        : []),
      ...(misconceptions.length > 0
        ? [`Identify and avoid key misconception(s), including: ${misconceptions[0]!.description}`]
        : []),
    ];

    const assumedKnowledge =
      prereqGraph.nodes
        .filter((n) => n.is_root_prerequisite)
        .map((n) => n.canonical_name)
        .slice(0, 5);

    const unresolvedQuestions: string[] = [
      ...ambiguity.clarification_questions,
      ...knowledgeGaps
        .filter((g) => g.classification === "GENUINE_KNOWLEDGE_GAP")
        .map((g) => g.description),
    ];

    // Understanding status
    let understandingStatus: M71UnderstandingStatus = "UNDERSTOOD";
    if (!effectiveTopic) {
      understandingStatus = "UNKNOWN";
    } else if (ambiguity.clarification_required) {
      understandingStatus = "NEEDS_CLARIFICATION";
    } else if (domains.primary_domain.domain_id === "general_knowledge") {
      understandingStatus = "PARTIAL";
    } else if (unresolvedQuestions.length > 0 || knowledgeGaps.length > 0) {
      understandingStatus = "UNDERSTOOD_WITH_UNCERTAINTIES";
    }

    const topicId = `topic-${Date.now()}-${crypto.randomBytes(3).toString("hex")}`;
    const planId = `m71plan-${Date.now()}-${crypto.randomBytes(3).toString("hex")}`;

    const heuristicScore = Math.round(
      Math.max(
        0.15,
        Math.min(
          0.95,
          domains.primary_domain.structural_score * 0.55 +
            (decomposition.concepts.some((c) =>
              c.evidence_references.some((e) => e.status === "LOCAL_M42_MODEL")
            )
              ? 0.35
              : 0.15) -
            (ambiguity.clarification_required ? 0.25 : 0)
        )
      ) * 100
    ) / 100;

    const understanding: TopicUnderstanding = {
      topic_id: topicId,
      original_input: norm.original_input,
      normalized_topic: effectiveTopic,
      topic_summary: `${effectiveTopic} (${domains.primary_domain.name}${
        domains.supporting_domains.length > 0
          ? ` + ${domains.supporting_domains.slice(0, 2).map((d) => d.name).join(", ")}`
          : ""
      }): ${user_intent.description}`,
      primary_domain: domains.primary_domain.domain_id,
      secondary_domains: domains.supporting_domains.map((d) => d.domain_id),
      subdomains: domains.subdomains,
      topic_type: topicType,
      user_intent,
      learning_objectives: learningObjectives,
      target_audience: input.target_audience?.trim() || `${scope.level.toLowerCase()} STEM/general learner`,
      assumed_knowledge: assumedKnowledge,
      complexity: complexity.category,
      abstraction_level: complexity.abstraction_level,
      scope,
      language: input.language?.trim() || norm.language,
      ambiguity,
      confidence: {
        structural_heuristic_score: heuristicScore,
        basis: localModel.used
          ? "HYBRID_LOCAL_MODEL"
          : domains.primary_domain.domain_id === "general_knowledge"
            ? "INSUFFICIENT_SIGNAL"
            : "DETERMINISTIC_STRUCTURAL",
        disclaimer:
          "Structural heuristic readiness indicator only — NOT a statistical probability and NOT scientific verification.",
        factors: [
          {
            factor: "domain_signal_match",
            contribution: domains.primary_domain.structural_score,
            basis: "STRUCTURAL_ESTIMATE",
          },
          {
            factor: "decomposed_concept_count",
            contribution: Math.min(1, decomposition.concepts.length / 4),
            basis: "MEASURED",
          },
          {
            factor: "m72_primary_sources_retrieved",
            contribution: 0,
            basis: "UNKNOWN",
          },
        ],
      },
      unresolved_questions: unresolvedQuestions,
      understanding_status: understandingStatus,
    };

    // Recommended M6.7 template hint (reusing existing M6.7 Template Engine)
    let templateHint: string | null = null;
    try {
      const m67 = getSharedM67Engine({ db: this.db });
      const sel = m67.selectTemplate({
        topic: effectiveTopic,
        complexity: scope.level === "INTRODUCTORY" ? "beginner" : scope.level === "ADVANCED" || scope.level === "EXPERT" ? "advanced" : "intermediate",
        desired_duration_sec: 52,
        aspect_ratio: "vertical_9x16",
      });
      templateHint = sel?.selected?.template_id ?? null;
    } catch {
      templateHint = null;
    }

    const blockingReasons: string[] = [];
    if (overallM4Cap === "UNSUPPORTED") {
      blockingReasons.push(
        `Domain '${domains.primary_domain.domain_id}' is honestly marked UNSUPPORTED by M4.2/M4.4 video renderers.`
      );
    }
    if (prereqGraph.has_cycle) {
      blockingReasons.push("Circular prerequisite graph must be resolved before script ordering.");
    }
    if (ambiguity.scope_problems.includes("CONTRADICTORY")) {
      blockingReasons.push("Contradictory input premises require clarification before production.");
    }

    const keyQuestions = [
      `What core definition and boundary conditions govern ${effectiveTopic}?`,
      ...(prereqGraph.formal_derivation_concepts.length > 0
        ? [`Which mathematical derivations are essential vs. optional for ${scope.level.toLowerCase()} learners?`]
        : []),
      ...(misconceptions.length > 0
        ? [`How can we visually disprove: "${misconceptions[0]!.description}"?`]
        : []),
      ...(domains.is_interdisciplinary
        ? ["Which terms carry different formal meanings across the constituent domains?"]
        : []),
    ];

    const recommendedExplanations: TopicUnderstandingPlan["recommended_explanations"] = [
      {
        strategy: "Intuition-First Concrete Anchor → Formal Model → Boundary Conditions",
        target_level: scope.level,
        rationale: "Grounds abstract concepts before introducing notation while preserving scientific precision.",
        epistemic_label: "ESTABLISHED_PEDAGOGY",
      },
      ...(prereqGraph.formal_derivation_concepts.length > 0
        ? [
            {
              strategy: "Stepwise Symbolic Derivation Linked to Visual State",
              target_level: scope.level,
              rationale: `Concepts (${prereqGraph.formal_derivation_concepts.join(", ")}) require explicit formal derivation.`,
              epistemic_label: "FORMAL_DERIVATION" as const,
            },
          ]
        : []),
      ...(domains.primary_domain.domain_id === "physics" || domains.is_interdisciplinary
        ? [
            {
              strategy: "Bounded Schematic Analogy with Explicit Failure-Mode Disclosure",
              target_level: scope.level,
              rationale: "Prevents analogy-as-reality misconceptions (e.g. 2D rubber-sheet spacetime or Shannon/Boltzmann conflation).",
              epistemic_label: "SCHEMATIC_ANALOGY" as const,
            },
          ]
        : []),
    ];

    const scientificValidationReqs = [
      ...new Set([
        ...decomposition.concepts.flatMap((c) => c.validation_requirements),
        "Never mark unresearched claims VERIFIED without consulted M7.2 primary/textbook evidence.",
        "Explicitly distinguish established scientific facts, schematic teaching analogies, and open research questions.",
      ]),
    ];

    const skillIntegration = selectCanonicalSkillsForTopic(domains, overallM4Cap === "IMPLEMENTED");

    const plan: TopicUnderstandingPlan = {
      schema_version: M71_SCHEMA_VERSION,
      plan_id: planId,
      created_at: new Date().toISOString(),
      owner_id: ownerId,
      execution_provider: {
        mode: localModel.used
          ? "LOCAL_OLLAMA_HYBRID"
          : localModel.fallbackReason
            ? "FALLBACK_AFTER_MODEL_FAILURE"
            : "DETERMINISTIC_LOCAL",
        local_model_used: localModel.model,
        paid_api_used: false,
        fallback_reason: localModel.fallbackReason,
      },
      understanding,
      domain_classification: domains,
      concept_decomposition: decomposition,
      prerequisite_graph: prereqGraph,
      complexity_analysis: complexity,
      misconceptions,
      knowledge_gaps: knowledgeGaps,
      key_questions: keyQuestions,
      recommended_explanations: recommendedExplanations,
      recommended_visualizations: visualizations,
      research_requirements: {
        requires_m72_research:
          knowledgeGaps.some((g) => g.classification === "UNRESEARCHED_INFORMATION") ||
          overallM4Cap !== "IMPLEMENTED",
        priority_questions: keyQuestions,
        required_source_types: ["peer_reviewed_paper", "academic_book", "university_publication"],
        epistemic_warning:
          "M7.1 performs pre-research topic understanding only. Scientific verification requires M7.2 evidence retrieval + M6.5 claim provenance.",
      },
      scientific_validation_requirements: scientificValidationReqs,
      production_constraints: {
        m4_production_supported: overallM4Cap === "IMPLEMENTED" || overallM4Cap === "PARTIAL",
        m4_capability_status: overallM4Cap,
        recommended_m67_template_hint: templateHint,
        recommended_duration_sec: complexity.category === "VERY_HIGH" || complexity.category === "HIGH" ? 60 : 52,
        hardware_constraints: [
          "CPU-only local host (GPU=NOT_AVAILABLE); M4.4 software renderer bounded to 30fps.",
          "Free/local-first execution; zero paid API dependencies.",
        ],
        blocking_reasons: blockingReasons,
      },
      unresolved_uncertainties: [
        ...unresolvedQuestions,
        ...complexity.unknown_information,
      ],
      skill_integration: skillIntegration,
      persistence: {
        m64_artifact_id: null,
        m64_content_hash: null,
        m65_entity_ids: [],
        m65_relation_count: 0,
      },
    };

    // Phase L: Persist through existing M6.4 Artifact Registry & M6.5 Traceability Graph
    if (input.persist !== false) {
      const m65EntityIds: string[] = [];
      let m65RelCount = 0;

      // 1) Record TOPIC & CONCEPT entities + prerequisite edges in existing M6.5 SQLite graph (ZERO duplicate graph!)
      try {
        const topicEntity = this.m65.createEntity({
          entity_type: "TOPIC",
          canonical_name: effectiveTopic || "Unknown Topic",
          description: understanding.topic_summary,
          domain: domains.primary_domain.domain_id,
          provenance: `m71:${planId}`,
          verification_status: "UNVERIFIED",
          metadata: { topic_id: topicId, topic_type: topicType, schema_version: M71_SCHEMA_VERSION },
          actor: ownerId,
        });
        m65EntityIds.push(topicEntity.id);

        const conceptIdToM65 = new Map<string, string>();
        for (const c of decomposition.concepts) {
          const ent = this.m65.createEntity({
            entity_type: "CONCEPT",
            canonical_name: c.canonical_name,
            description: c.definition,
            domain: c.domain,
            provenance: `m71:${planId}:${c.concept_id}`,
            verification_status: "UNVERIFIED",
            metadata: { m71_concept_id: c.concept_id, aliases: c.aliases, subdomain: c.subdomain },
            actor: ownerId,
          });
          m65EntityIds.push(ent.id);
          conceptIdToM65.set(c.concept_id, ent.id);

          this.m65.createRelation({
            source_entity_id: topicEntity.id,
            target_entity_id: ent.id,
            relation_type: "CONTAINS",
            verification_status: "UNVERIFIED",
            provenance: `m71:${planId}`,
            actor: ownerId,
          });
          m65RelCount++;
        }

        // Persist prerequisite & concept relationships into M6.5
        for (const edge of prereqGraph.edges) {
          const fromM65 = conceptIdToM65.get(edge.dependent_id);
          const toM65 = conceptIdToM65.get(edge.prerequisite_id);
          if (fromM65 && toM65 && fromM65 !== toM65) {
            this.m65.createRelation({
              source_entity_id: fromM65,
              target_entity_id: toM65,
              relation_type: "REQUIRES" as M65RelationType,
              verification_status: "UNVERIFIED",
              provenance: `m71:${planId}:prereq`,
              actor: ownerId,
            });
            m65RelCount++;
          }
        }
      } catch {
        /* non-fatal if isolated test DB omits M6.5 prerequisites */
      }

      // 2) Register immutable SHA256 M6.4 artifact (`EXPLANATION_PLAN`)
      try {
        const artifact = this.m64.registerArtifact({
          job_id: input.job_id ?? topicId,
          owner_id: ownerId,
          type: "EXPLANATION_PLAN",
          name: `m71_topic_understanding_${topicId}.json`,
          description: `M7.1 Universal Topic Understanding Plan for "${effectiveTopic}"`,
          content: Buffer.from(JSON.stringify(plan, null, 2), "utf8"),
          declared_mime_type: "application/json",
          producer: "m71.understanding_engine",
          metadata: {
            schema_version: "1.0",
            domain: domains.primary_domain.domain_id,
            topic: effectiveTopic,
            language: plan.understanding.language,
            attributes: {
              m71_schema_version: M71_SCHEMA_VERSION,
              topic_id: topicId,
              plan_id: planId,
              primary_domain: domains.primary_domain.domain_id,
            },
          },
        });
        plan.persistence = {
          m64_artifact_id: artifact.id,
          m64_content_hash: artifact.content_hash,
          m65_entity_ids: m65EntityIds,
          m65_relation_count: m65RelCount,
        };
      } catch {
        plan.persistence = {
          m64_artifact_id: null,
          m64_content_hash: null,
          m65_entity_ids: m65EntityIds,
          m65_relation_count: m65RelCount,
        };
      }

      // 3) Save fast index record for `/api/v1/understanding/:topicId`
      this.db
        .prepare(
          `INSERT OR REPLACE INTO m71_understanding_runs (
            topic_id, plan_id, owner_id, original_input, normalized_topic,
            primary_domain, understanding_status, m64_artifact_id, plan_json, created_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
        )
        .run(
          topicId,
          planId,
          ownerId,
          norm.original_input,
          effectiveTopic,
          domains.primary_domain.domain_id,
          understandingStatus,
          plan.persistence.m64_artifact_id,
          JSON.stringify(plan),
          plan.created_at
        );
    }

    return plan;
  }

  getUnderstandingByTopicId(
    topicId: string,
    user: { id: string; role: string }
  ): { found: boolean; allowed: boolean; plan?: TopicUnderstandingPlan } {
    const row = this.db
      .prepare(`SELECT owner_id, plan_json FROM m71_understanding_runs WHERE topic_id = ?`)
      .get(topicId) as { owner_id: string; plan_json: string } | undefined;
    if (!row) return { found: false, allowed: true };
    if (user.role !== "admin" && row.owner_id !== user.id) {
      return { found: true, allowed: false };
    }
    return { found: true, allowed: true, plan: JSON.parse(row.plan_json) as TopicUnderstandingPlan };
  }

  listUnderstandings(
    user: { id: string; role: string },
    limit = 25
  ): Array<{
    topic_id: string;
    plan_id: string;
    owner_id: string;
    normalized_topic: string;
    primary_domain: string;
    understanding_status: string;
    m64_artifact_id: string | null;
    created_at: string;
  }> {
    const safeLimit = Math.max(1, Math.min(100, limit));
    if (user.role === "admin") {
      return this.db
        .prepare(
          `SELECT topic_id, plan_id, owner_id, normalized_topic, primary_domain, understanding_status, m64_artifact_id, created_at
           FROM m71_understanding_runs ORDER BY created_at DESC LIMIT ?`
        )
        .all(safeLimit) as any[];
    }
    return this.db
      .prepare(
        `SELECT topic_id, plan_id, owner_id, normalized_topic, primary_domain, understanding_status, m64_artifact_id, created_at
         FROM m71_understanding_runs WHERE owner_id = ? ORDER BY created_at DESC LIMIT ?`
      )
      .all(user.id, safeLimit) as any[];
  }
}
