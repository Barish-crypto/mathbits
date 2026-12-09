/**
 * M7.2 Phase B & C — Research Planning Engine & M6.2 DAG Task Decomposition
 *
 * Consumes M7.1 `TopicUnderstandingPlan` directly (reusing its concepts,
 * domains, prerequisites, misconceptions, and knowledge gaps) to build a
 * bounded, relevant `ResearchPlan` and decompose it into deduplicated
 * `ResearchTask` units validated by the existing M6.2 `validateWorkflowDefinition`
 * DAG engine (ZERO second DAG engine).
 */

import crypto from "node:crypto";
import { validateWorkflowDefinition } from "../m62/dagValidator.js";
import type { WorkflowDefinition, WorkflowEdge, WorkflowNode } from "../m62/types.js";
import type { TopicUnderstandingPlan } from "../m71/types.js";
import {
  M72_SCHEMA_VERSION,
  type M72EvidenceType,
  type M72ResearchDepth,
  type M72SourceCategory,
  type ResearchPlan,
  type ResearchQuestion,
  type ResearchTask,
  type ResearchTaskDagSummary,
} from "./types.js";

function preferredProvidersForDomain(domainId: string, secondaryDomains: string[]): string[] {
  const all = new Set([domainId, ...secondaryDomains]);
  const providers: string[] = [];

  if (all.has("biology") || all.has("neuroscience")) {
    providers.push("pubmed", "openalex", "crossref", "wikipedia");
  } else if (
    all.has("physics") ||
    all.has("mathematics") ||
    all.has("computer_science") ||
    all.has("artificial_intelligence") ||
    all.has("astronomy")
  ) {
    providers.push("arxiv", "openalex", "crossref", "wikipedia");
  } else if (all.has("chemistry")) {
    providers.push("openalex", "crossref", "pubmed", "wikipedia");
  } else {
    providers.push("openalex", "crossref", "wikipedia");
  }
  return [...new Set(providers)];
}

function preferredSourcesForDomain(domainId: string): M72SourceCategory[] {
  switch (domainId) {
    case "mathematics":
    case "physics":
    case "chemistry":
    case "biology":
    case "astronomy":
    case "computer_science":
    case "artificial_intelligence":
    case "neuroscience":
      return ["PRIMARY_SOURCE", "SECONDARY_SOURCE", "TERTIARY_SOURCE"];
    case "history":
    case "economics":
    case "geography":
      return ["PRIMARY_SOURCE", "SECONDARY_SOURCE", "SPECIALIZED_DATABASE", "TERTIARY_SOURCE"];
    default:
      return ["SECONDARY_SOURCE", "PRIMARY_SOURCE", "TERTIARY_SOURCE"];
  }
}

/**
 * Phase B: Build a typed ResearchPlan directly from an M7.1 TopicUnderstandingPlan.
 * Every generated question is anchored to a concrete M7.1 concept or gap to
 * prevent irrelevant research expansion.
 */
export function buildResearchPlanFromUnderstanding(
  understandingPlan: TopicUnderstandingPlan,
  opts?: {
    depth?: M72ResearchDepth;
    maxSourcesPerTask?: number;
    maxConcurrency?: number;
    language?: string;
    priority?: ResearchPlan["priority"];
  }
): ResearchPlan {
  const u = understandingPlan.understanding;
  const dom = understandingPlan.domain_classification;
  const primaryDomain = dom.primary_domain.domain_id;
  const secondaryDomains = dom.supporting_domains.map((d) => d.domain_id);
  const depth: M72ResearchDepth = opts?.depth ?? "STANDARD";
  const maxPerTask = Math.max(1, Math.min(opts?.maxSourcesPerTask ?? 4, 8));
  const maxConc = Math.max(1, Math.min(opts?.maxConcurrency ?? 3, 5));

  const concepts = understandingPlan.concept_decomposition.concepts;
  const gaps = understandingPlan.knowledge_gaps;
  const planId = `rplan-${Date.now()}-${crypto.randomBytes(3).toString("hex")}`;

  const questions: ResearchQuestion[] = [];
  const subquestions: ResearchPlan["subquestions"] = [];
  let qIdx = 1;

  // Q1: Core authoritative definition & scope
  const rootConceptIds = concepts.slice(0, 3).map((c) => c.concept_id);
  const q1Id = `rq-${qIdx++}`;
  questions.push({
    question_id: q1Id,
    question_type: "DEFINITION",
    text: `What are the authoritative scientific/formal definitions and scope boundaries of ${u.normalized_topic}?`,
    rationale: `Resolves foundational terminology for M7.1 topic "${u.normalized_topic}" (${primaryDomain}).`,
    related_concept_ids: rootConceptIds,
    related_gap_ids: gaps.filter((g) => g.kind === "MISSING_DEFINITION" || g.kind === "MISSING_EVIDENCE").slice(0, 2).map((g) => g.gap_id),
    required_evidence_types: ["REVIEW_SYNTHESIS", "MATHEMATICAL_PROOF", "OFFICIAL_STATEMENT"],
    preferred_source_categories: ["PRIMARY_SOURCE", "SECONDARY_SOURCE", "TERTIARY_SOURCE"],
    priority: "HIGH",
  });

  // Q2: Core mechanism or mathematical derivation
  const needsDerivation =
    understandingPlan.prerequisite_graph.formal_derivation_concepts.length > 0 ||
    primaryDomain === "mathematics" ||
    primaryDomain === "physics" ||
    primaryDomain === "computer_science" ||
    primaryDomain === "artificial_intelligence";
  const q2Id = `rq-${qIdx++}`;
  questions.push({
    question_id: q2Id,
    question_type: needsDerivation ? "MATHEMATICAL_DERIVATION" : "MECHANISM",
    text: needsDerivation
      ? `What formal equations, derivations, convergence/stability conditions, or quantitative mechanisms govern ${u.normalized_topic}?`
      : `What step-by-step causal mechanism or physical/biological process governs ${u.normalized_topic}?`,
    rationale: needsDerivation
      ? `Anchored to M7.1 formal derivation concepts: ${understandingPlan.prerequisite_graph.formal_derivation_concepts.join(", ") || u.normalized_topic}.`
      : `Explains core mechanism required by M7.1 user intent (${u.user_intent.primary_intent}).`,
    related_concept_ids: concepts.map((c) => c.concept_id),
    related_gap_ids: gaps.filter((g) => g.kind === "MISSING_EQUATION" || g.kind === "MISSING_EVIDENCE").slice(0, 2).map((g) => g.gap_id),
    required_evidence_types: needsDerivation
      ? ["DERIVATION", "MATHEMATICAL_PROOF", "REVIEW_SYNTHESIS"]
      : ["EXPERIMENTAL_RESULT", "DIRECT_OBSERVATION", "REVIEW_SYNTHESIS"],
    preferred_source_categories: ["PRIMARY_SOURCE", "SECONDARY_SOURCE"],
    priority: "HIGH",
  });

  // Q3: Empirical evidence, applications, or cross-domain bridge
  const q3Id = `rq-${qIdx++}`;
  const isInter = dom.is_interdisciplinary || secondaryDomains.length >= 2;
  questions.push({
    question_id: q3Id,
    question_type: isInter ? "COMPARISON" : "EMPIRICAL_FINDING",
    text: isInter
      ? `How do the formal definitions and empirical models of ${u.normalized_topic} relate and differ across ${[primaryDomain, ...secondaryDomains.slice(0, 2)].join(", ")}?`
      : `What empirical measurements, experimental evidence, or verified real-world applications substantiate ${u.normalized_topic}?`,
    rationale: isInter
      ? "Prevents cross-domain conflation and verifies mathematical/physical bridge assumptions identified by M7.1."
      : "Grounds educational explanations in retrieved empirical findings rather than textbook slogans alone.",
    related_concept_ids: concepts.slice(0, 4).map((c) => c.concept_id),
    related_gap_ids: gaps.filter((g) => g.kind === "MISSING_MODEL_ASSUMPTIONS" || g.kind === "MISSING_EVIDENCE").slice(0, 2).map((g) => g.gap_id),
    required_evidence_types: ["EXPERIMENTAL_RESULT", "MEASUREMENT", "REVIEW_SYNTHESIS", "DATASET"],
    preferred_source_categories: ["PRIMARY_SOURCE", "SECONDARY_SOURCE"],
    priority: "HIGH",
  });

  // Q4: Model assumptions, limitations, & misconception boundaries
  const q4Id = `rq-${qIdx++}`;
  questions.push({
    question_id: q4Id,
    question_type: "LIMITATION",
    text: `What are the key model assumptions, boundary conditions, failure modes, and common misconceptions of ${u.normalized_topic}?`,
    rationale: `Addresses ${understandingPlan.misconceptions.length} M7.1 pedagogical misconceptions and ensures analogies are bounded.`,
    related_concept_ids: concepts.map((c) => c.concept_id),
    related_gap_ids: gaps.filter((g) => g.kind === "MISSING_BOUNDARY_CONDITIONS" || g.kind === "UNSUPPORTED_ASSUMPTION").slice(0, 2).map((g) => g.gap_id),
    required_evidence_types: ["REVIEW_SYNTHESIS", "EXPERT_INTERPRETATION", "EXPERIMENTAL_RESULT"],
    preferred_source_categories: ["SECONDARY_SOURCE", "PRIMARY_SOURCE", "TERTIARY_SOURCE"],
    priority: "MEDIUM",
  });

  // Attach focused subquestions derived from top M7.1 concepts (bounded to avoid bloat)
  for (const c of concepts.slice(0, depth === "DEEP" || depth === "EXHAUSTIVE" ? 5 : 3)) {
    subquestions.push({
      subquestion_id: `subq-${c.concept_id}`,
      parent_question_id: q2Id,
      text: `What verified definition, key properties, and boundary conditions apply specifically to "${c.canonical_name}" within ${u.normalized_topic}?`,
    });
  }

  const requiredEvidenceTypes: M72EvidenceType[] = [
    ...new Set(questions.flatMap((q) => q.required_evidence_types)),
  ];

  return {
    schema_version: M72_SCHEMA_VERSION,
    research_plan_id: planId,
    topic_id: u.topic_id,
    normalized_topic: u.normalized_topic,
    research_objective: `Conduct multi-source, evidence-backed research for "${u.normalized_topic}" (${primaryDomain}) to resolve M7.1 knowledge gaps and supply verifiable citations for downstream educational production.`,
    domain: primaryDomain,
    subdomains: dom.subdomains,
    secondary_domains: secondaryDomains,
    research_questions: questions,
    subquestions,
    hypotheses: [
      `Independent scholarly and reference sources agree on the core formal definition of ${u.normalized_topic}, while differing in pedagogical approximations or domain boundary conditions.`,
    ],
    required_claims: [
      `Core definition of ${u.normalized_topic}`,
      `Primary mechanism or governing formal equations of ${u.normalized_topic}`,
      `Boundary conditions, model assumptions, and analogy limitations of ${u.normalized_topic}`,
    ],
    required_evidence_types: requiredEvidenceTypes,
    preferred_source_types: preferredSourcesForDomain(primaryDomain),
    exclusion_criteria: [
      "Exclude unverified anonymous blogs, fabricated DOIs, and non-public/SSRF URLs.",
      "Never treat search snippets or metadata-only records as full-text review.",
      "Do not treat repeated copies of a single source as independent corroboration.",
    ],
    research_depth: depth,
    time_scope: "Foundational canonical publications through current peer-reviewed literature",
    geographic_scope: "Global scientific and scholarly consensus",
    language_preferences: u.language === "vi" ? ["en", "vi"] : ["en"],
    dependencies: [u.topic_id],
    priority: opts?.priority ?? "NORMAL",
    budget: {
      max_total_sources: maxPerTask * questions.length,
      max_sources_per_task: maxPerTask,
      max_concurrency: maxConc,
      paid_api_allowed: false,
      timeout_ms: 15_000,
    },
    execution_status: "PLANNED",
    created_at: new Date().toISOString(),
  };
}

/**
 * Phase C: Decompose ResearchPlan into deduplicated ResearchTask units with
 * explicit objectives, targeted queries, dependencies, and bounded concurrency.
 */
export function decomposeResearchTasks(
  plan: ResearchPlan,
  opts?: { providers?: string[]; customQueries?: string[] }
): ResearchTask[] {
  const defaultProviders =
    opts?.providers && opts.providers.length > 0
      ? opts.providers
      : preferredProvidersForDomain(plan.domain, plan.secondary_domains);

  const tasks: ResearchTask[] = [];
  const seenKeys = new Set<string>();

  for (let i = 0; i < plan.research_questions.length; i++) {
    const q = plan.research_questions[i]!;
    const strategyTag = q.question_type;
    const dedupeKey = `${q.question_id}::${strategyTag}`;
    if (seenKeys.has(dedupeKey)) continue;
    seenKeys.add(dedupeKey);

    // Tailor focused search queries per question type without drifting off-topic
    const base = plan.normalized_topic;
    let queries: string[];
    switch (q.question_type) {
      case "DEFINITION":
        queries = [base];
        break;
      case "MATHEMATICAL_DERIVATION":
        queries = [`${base} equation derivation convergence`, base];
        break;
      case "MECHANISM":
        queries = [`${base} mechanism process`, base];
        break;
      case "COMPARISON":
        queries = [`${base} comparison relationship`, base];
        break;
      case "EMPIRICAL_FINDING":
        queries = [`${base} experimental evidence`, base];
        break;
      case "LIMITATION":
        queries = [`${base} limitations assumptions approximation`, base];
        break;
      default:
        queries = [base];
    }

    if (i === 0 && opts?.customQueries?.length) {
      queries = [...opts.customQueries.slice(0, 2), ...queries];
    }

    // Q1..Q3 run independently in parallel; Q4 (limitations/assumptions) depends on Q1
    // so downstream synthesis can check definitions before assessing limitation scope.
    const deps = q.question_type === "LIMITATION" && tasks[0] ? [tasks[0].task_id] : [];

    // Distribute providers smartly per question type so we get genuine source diversity
    const taskProviders =
      q.question_type === "DEFINITION"
        ? defaultProviders.filter((p) => p === "wikipedia" || p === "openalex" || p === "crossref" || p === "local_documents")
        : q.question_type === "MATHEMATICAL_DERIVATION" || q.question_type === "MECHANISM"
          ? defaultProviders.filter((p) => p === "arxiv" || p === "openalex" || p === "pubmed" || p === "local_documents")
          : defaultProviders;

    tasks.push({
      task_id: `rtask-${i + 1}-${q.question_id}`,
      question_id: q.question_id,
      objective: `${q.question_type}: ${q.text}`,
      search_queries: [...new Set(queries)],
      target_source_types: q.preferred_source_categories,
      target_providers: taskProviders.length > 0 ? taskProviders : defaultProviders,
      required_evidence: q.required_evidence_types,
      dependencies: deps,
      priority: q.priority,
      maximum_sources: plan.budget.max_sources_per_task,
      status: "PENDING",
      attempts: 0,
      checkpoint_at: null,
      error_message: null,
      result_artifacts: [],
      discovered_source_ids: [],
    });
  }

  return tasks;
}

/**
 * Reuse existing M6.2 Workflow Engine DAG Validator (`validateWorkflowDefinition`)
 * so M7.2 NEVER creates a second DAG validation engine.
 */
export function buildAndValidateM62ResearchDag(
  plan: ResearchPlan,
  tasks: ResearchTask[]
): { workflow: WorkflowDefinition; summary: ResearchTaskDagSummary } {
  const nodes: WorkflowNode[] = [];
  const edges: WorkflowEdge[] = [];

  for (const t of tasks) {
    nodes.push({
      id: t.task_id,
      name: `Research Task ${t.question_id}`,
      type: "TASK",
      description: t.objective,
      handler_key: "m72.research_task",
      input_contract: { contract_type: "m72.task.input", required_fields: ["question_id", "search_queries"] },
      output_contract: { contract_type: "m72.task.output", required_fields: ["discovered_source_ids", "sources", "evidence"] },
      dependencies: [...t.dependencies],
      execution_mode: "EXTERNAL_FREE_SERVICE",
      timeout_ms: plan.budget.timeout_ms,
      retry_policy: {
        max_attempts: 2,
        initial_delay_ms: 250,
        maximum_delay_ms: 2000,
        backoff_strategy: "EXPONENTIAL",
        retryable_error_categories: ["TRANSIENT"],
      },
      resource_requirements: { cpu_units: 1, ram_mb: 128, gpu_required: false },
      failure_policy: "CONTINUE_INDEPENDENT_BRANCHES",
      validation_policy: { required_output_fields: ["discovered_source_ids"] },
    });
    for (const dep of t.dependencies) {
      edges.push({
        id: `edge-${dep}-${t.task_id}`,
        from: dep,
        to: t.task_id,
        dependency_type: "DATA",
      });
    }
  }

  // Final synthesis & completeness gate node depends on all research tasks
  const synthNodeId = "m72_synthesize_and_validate";
  nodes.push({
    id: synthNodeId,
    name: "M7.2 Cross-Source Synthesis & Contradiction Gate",
    type: "VALIDATION",
    description: "Compare retrieved evidence across independent sources, detect contradictions, validate citations, and compute research completeness.",
    handler_key: "m72.synthesis",
    input_contract: { contract_type: "m72.synthesis.input", required_fields: ["sources", "evidence"] },
    output_contract: { contract_type: "m72.synthesis.output", required_fields: ["completeness", "document"] },
    dependencies: tasks.map((t) => t.task_id),
    execution_mode: "LOCAL",
    timeout_ms: 10_000,
    retry_policy: {
      max_attempts: 1,
      initial_delay_ms: 100,
      maximum_delay_ms: 100,
      backoff_strategy: "FIXED",
      retryable_error_categories: [],
    },
    resource_requirements: { cpu_units: 1, ram_mb: 128, gpu_required: false },
    failure_policy: "MARK_PARTIAL",
    validation_policy: { required_output_fields: ["completeness"], scientific_hard_gate: true },
  });
  for (const t of tasks) {
    edges.push({
      id: `edge-${t.task_id}-${synthNodeId}`,
      from: t.task_id,
      to: synthNodeId,
      dependency_type: "DATA",
    });
  }

  const workflow: WorkflowDefinition = {
    id: `wf-m72-${plan.research_plan_id}`,
    name: `M7.2 Deep Research DAG — ${plan.normalized_topic}`,
    description: plan.research_objective,
    version: "1.0.0",
    nodes,
    edges,
    input_schema: {
      contract_type: "m72.workflow.input",
      required_fields: ["research_plan_id", "question_id", "search_queries"],
    },
    output_schema: { contract_type: "m72.workflow.output", required_fields: ["research_run_id", "completeness"] },
    resource_requirements: { cpu_units: 1, ram_mb: 256, gpu_required: false },
    retry_policy: {
      max_attempts: 2,
      initial_delay_ms: 250,
      maximum_delay_ms: 2000,
      backoff_strategy: "EXPONENTIAL",
      retryable_error_categories: ["TRANSIENT"],
    },
    validation_rules: ["DAG_ACYCLIC", "NO_ORPHAN_NODES", "CITATION_INTEGRITY_GATE"],
    execution_policy: {
      max_concurrency: plan.budget.max_concurrency,
      allow_parallel: true,
      fallback_to_sequential: true,
      max_subworkflow_depth: 1,
      fail_fast_on_scientific_error: false,
    },
    timeout_policy: {
      workflow_timeout_ms: 60_000,
      default_node_timeout_ms: plan.budget.timeout_ms,
    },
    created_at: plan.created_at,
    updated_at: plan.created_at,
  };

  const validation = validateWorkflowDefinition(workflow);
  const rootTasks = tasks.filter((t) => t.dependencies.length === 0).map((t) => t.task_id);
  const depTasks = tasks.filter((t) => t.dependencies.length > 0).map((t) => t.task_id);
  const parallelGroups: string[][] = [];
  if (rootTasks.length > 0) parallelGroups.push(rootTasks);
  if (depTasks.length > 0) parallelGroups.push(depTasks);
  parallelGroups.push([synthNodeId]);

  return {
    workflow,
    summary: {
      m62_workflow_id: workflow.id,
      m62_workflow_version: workflow.version,
      dag_valid: validation.valid,
      validation_errors: validation.diagnostics
        .filter((d) => d.severity === "ERROR")
        .map((d) => `${d.error_code}: ${d.explanation}`),
      node_count: nodes.length,
      edge_count: edges.length,
      parallel_groups: parallelGroups,
      max_concurrency: plan.budget.max_concurrency,
    },
  };
}
