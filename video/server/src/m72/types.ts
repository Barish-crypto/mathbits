/**
 * M7.2 — Deep Research Intelligence Engine Domain Model & Typed Contracts
 *
 * Schema Version: m7.2.v1
 *
 * Non-negotiable honesty invariants:
 * - Never fabricate sources, URLs, DOIs, titles, authors, quotations, or page numbers.
 * - Never claim full-text inspection from search snippets or metadata alone.
 * - Never treat MODEL_OUTPUT or ANALOGY as independent empirical proof.
 * - Never silently discard contradictory evidence or auto-resolve via majority vote.
 * - Reuse M6.5 source/evidence/claim tables, M6.4 Artifact Registry, M6.2 DAG engine,
 *   M6.8 Observability, M6.9 API contracts, M6.10 security guards, and M7.1 understanding.
 */

import type { M65VerificationStatus } from "../m65/types.js";
import type { TopicUnderstandingPlan } from "../m71/types.js";

export const M72_SCHEMA_VERSION = "m7.2.v1" as const;

// ── Phase B: Research Planning ─────────────────────────────────────────────

export const M72_QUESTION_TYPES = [
  "DEFINITION",
  "MECHANISM",
  "CAUSALITY",
  "MATHEMATICAL_DERIVATION",
  "EMPIRICAL_FINDING",
  "HISTORICAL_CONTEXT",
  "COMPARISON",
  "CLASSIFICATION",
  "QUANTITATIVE_ESTIMATE",
  "MODEL_VALIDATION",
  "LIMITATION",
  "OPEN_QUESTION",
] as const;
export type M72QuestionType = (typeof M72_QUESTION_TYPES)[number];

export const M72_SOURCE_CATEGORIES = [
  "PRIMARY_SOURCE",
  "SECONDARY_SOURCE",
  "TERTIARY_SOURCE",
  "SPECIALIZED_DATABASE",
  "LOCAL_DOCUMENT",
  "PUBLIC_WEB_DOCUMENT",
] as const;
export type M72SourceCategory = (typeof M72_SOURCE_CATEGORIES)[number];

export const M72_RESEARCH_DEPTHS = ["OVERVIEW", "STANDARD", "DEEP", "EXHAUSTIVE"] as const;
export type M72ResearchDepth = (typeof M72_RESEARCH_DEPTHS)[number];

export const M72_RESEARCH_STATUSES = [
  "COMPLETE",
  "PARTIAL",
  "INSUFFICIENT_EVIDENCE",
  "CONTRADICTORY",
  "BLOCKED",
  "FAILED",
] as const;
export type M72ResearchStatus = (typeof M72_RESEARCH_STATUSES)[number];

export const M72_RETRIEVAL_STATUSES = [
  "DISCOVERED",
  "RETRIEVAL_REQUESTED",
  "RETRIEVED",
  "PARTIALLY_RETRIEVED",
  "ACCESS_DENIED",
  "UNAVAILABLE",
  "FAILED",
  "NOT_ATTEMPTED",
] as const;
export type M72RetrievalStatus = (typeof M72_RETRIEVAL_STATUSES)[number];

export const M72_EVIDENCE_TYPES = [
  "DIRECT_OBSERVATION",
  "EXPERIMENTAL_RESULT",
  "MEASUREMENT",
  "MATHEMATICAL_PROOF",
  "DERIVATION",
  "DATASET",
  "OFFICIAL_STATEMENT",
  "HISTORICAL_RECORD",
  "REVIEW_SYNTHESIS",
  "EXPERT_INTERPRETATION",
  "MODEL_OUTPUT",
  "ANALOGY",
  "OTHER",
] as const;
export type M72EvidenceType = (typeof M72_EVIDENCE_TYPES)[number];

export const M72_SOURCE_QUALITY_STATUSES = [
  "HIGH_CONFIDENCE_SOURCE",
  "USEFUL_WITH_LIMITATIONS",
  "WEAK_SOURCE",
  "UNVERIFIED_SOURCE",
  "UNSUITABLE_SOURCE",
] as const;
export type M72SourceQualityStatus = (typeof M72_SOURCE_QUALITY_STATUSES)[number];

export const M72_CLAIM_CATEGORIES = [
  "ESTABLISHED_FACT",
  "EMPIRICAL_CLAIM",
  "MATHEMATICAL_CLAIM",
  "CAUSAL_CLAIM",
  "HISTORICAL_CLAIM",
  "MODEL_ASSUMPTION",
  "APPROXIMATION",
  "INTERPRETATION",
  "HYPOTHESIS",
  "OPEN_QUESTION",
] as const;
export type M72ClaimCategory = (typeof M72_CLAIM_CATEGORIES)[number];

export const M72_CONTRADICTION_CATEGORIES = [
  "DIRECT_CONTRADICTION",
  "NUMERICAL_DISAGREEMENT",
  "DEFINITIONS_DIFFER",
  "CONTEXT_DIFFERENCE",
  "METHODOLOGY_DIFFERENCE",
  "TIME_DEPENDENT_DIFFERENCE",
  "MODEL_ASSUMPTION_DIFFERENCE",
  "APPARENT_CONTRADICTION",
  "UNRESOLVED",
] as const;
export type M72ContradictionCategory = (typeof M72_CONTRADICTION_CATEGORIES)[number];

export interface ResearchQuestion {
  question_id: string;
  question_type: M72QuestionType;
  text: string;
  rationale: string;
  related_concept_ids: string[];
  related_gap_ids: string[];
  required_evidence_types: M72EvidenceType[];
  preferred_source_categories: M72SourceCategory[];
  priority: "HIGH" | "MEDIUM" | "LOW";
}

export interface ResearchPlan {
  schema_version: typeof M72_SCHEMA_VERSION;
  research_plan_id: string;
  topic_id: string;
  normalized_topic: string;
  research_objective: string;
  domain: string;
  subdomains: string[];
  secondary_domains: string[];
  research_questions: ResearchQuestion[];
  subquestions: Array<{ subquestion_id: string; parent_question_id: string; text: string }>;
  hypotheses: string[];
  required_claims: string[];
  required_evidence_types: M72EvidenceType[];
  preferred_source_types: M72SourceCategory[];
  exclusion_criteria: string[];
  research_depth: M72ResearchDepth;
  time_scope: string;
  geographic_scope: string;
  language_preferences: string[];
  dependencies: string[];
  priority: "LOW" | "NORMAL" | "HIGH" | "URGENT";
  budget: {
    max_total_sources: number;
    max_sources_per_task: number;
    max_concurrency: number;
    paid_api_allowed: false;
    timeout_ms: number;
  };
  execution_status: "PLANNED" | "RUNNING" | "COMPLETED" | "PARTIAL" | "FAILED" | "CANCELLED" | "BLOCKED";
  created_at: string;
}

// ── Phase C: Research Task Decomposition (M6.2 DAG-Integrated) ─────────────

export interface ResearchTask {
  task_id: string;
  question_id: string;
  objective: string;
  search_queries: string[];
  target_source_types: M72SourceCategory[];
  target_providers: string[];
  required_evidence: M72EvidenceType[];
  dependencies: string[];
  priority: "HIGH" | "MEDIUM" | "LOW";
  maximum_sources: number;
  status: "PENDING" | "RUNNING" | "COMPLETED" | "PARTIAL" | "FAILED" | "CANCELLED" | "SKIPPED";
  attempts: number;
  checkpoint_at: string | null;
  error_message: string | null;
  result_artifacts: string[];
  discovered_source_ids: string[];
}

export interface ResearchTaskDagSummary {
  m62_workflow_id: string;
  m62_workflow_version: string;
  dag_valid: boolean;
  validation_errors: string[];
  node_count: number;
  edge_count: number;
  parallel_groups: string[][];
  max_concurrency: number;
}

// ── Phase D & E: Universal Source Discovery & Retrieval ────────────────────

export interface ProviderCapabilityRecord {
  provider_id: string;
  name: string;
  source_category: M72SourceCategory;
  paid: boolean;
  available: boolean;
  supports_full_text: boolean;
  rate_limit_note: string;
  supported_domains: string[];
  last_status: "OK" | "UNAVAILABLE" | "RATE_LIMITED" | "NOT_PROBED" | "OFFLINE_SKIPPED";
  last_error?: string;
}

export interface RetrievedDocumentExtract {
  raw_source_ref: string;
  retrieved_content: string;
  retrieval_timestamp: string;
  content_hash: string;
  extraction_method:
    | "OPENALEX_ABSTRACT_RECONSTRUCTION"
    | "CROSSREF_METADATA_JATS"
    | "ARXIV_ATOM_ABSTRACT"
    | "WIKIPEDIA_REST_EXTRACT"
    | "PUBMED_EFETCH_ABSTRACT"
    | "PUBLIC_HTML_TEXT"
    | "LOCAL_TEXT_FILE"
    | "LOCAL_PDF_STREAM_EXTRACT"
    | "METADATA_ONLY";
  inspected_scope: "FULL_TEXT" | "PUBLIC_EXCERPT" | "ABSTRACT_ONLY" | "METADATA_ONLY" | "NONE";
  page_count?: number;
  pages?: Array<{ page_number: number; text: string; warnings: string[] }>;
  section_refs: string[];
  extraction_warnings: string[];
  completeness_status: "COMPLETE" | "PARTIAL" | "METADATA_ONLY" | "GARBLED" | "EMPTY";
  security_flags: string[];
}

export interface M72SourceRecord {
  source_id: string;
  m65_source_id: string | null;
  title: string;
  url: string | null;
  doi: string | null;
  authors: string[];
  publisher: string | null;
  publication_date: string | null;
  source_category: M72SourceCategory;
  source_subtype: string;
  language: string;
  access_date: string;
  retrieval_status: M72RetrievalStatus;
  content_hash: string | null;
  license_limitations: string;
  provider: string;
  metadata_completeness: "COMPLETE" | "PARTIAL" | "MINIMAL";
  peer_reviewed: boolean | null;
  is_preprint: boolean;
  retraction_status: "NONE_DETECTED" | "RETRACTED" | "CONCERN_NOTED" | "UNKNOWN";
  duplicate_of_source_id: string | null;
  lineage_note: string | null;
  extracted: RetrievedDocumentExtract | null;
  user_annotations?: Array<{ note: string; actor: string; updated_at: string }>;
}

// ── Phase F: Evidence Extraction ───────────────────────────────────────────

export interface M72EvidenceItem {
  evidence_id: string;
  m65_evidence_id: string | null;
  source_id: string;
  research_task_id: string;
  related_question_id: string;
  related_claim_ids: string[];
  evidence_type: M72EvidenceType;
  exact_quote_or_paraphrase: string;
  is_exact_quote: boolean;
  page: number | null;
  section: string | null;
  paragraph: number | null;
  data_location: string;
  extraction_method: string;
  content_hash: string;
  evidence_scope: "FULL_TEXT" | "PUBLIC_EXCERPT" | "ABSTRACT_ONLY" | "METADATA_ONLY";
  is_independent_evidence: boolean;
  limitations: string[];
  verification_status: M65VerificationStatus;
}

// ── Phase G: Source Quality Evaluation ─────────────────────────────────────

export interface SourceQualityDimension {
  dimension:
    | "source_origin"
    | "author_qualifications"
    | "publisher_institution"
    | "peer_review_status"
    | "publication_recency_relevance"
    | "methodology_transparency"
    | "data_availability"
    | "reproducibility"
    | "conflicts_of_interest"
    | "retractions_corrections"
    | "independent_corroboration"
    | "question_applicability";
  assessment: "STRONG" | "MODERATE" | "WEAK" | "UNKNOWN" | "CONCERN";
  evidence_note: string;
}

export interface M72SourceQualityEvaluation {
  source_id: string;
  domain: string;
  dimensions: SourceQualityDimension[];
  unknown_dimensions: string[];
  limitations: string[];
  overall_assessment: M72SourceQualityStatus;
  rationale: string;
}

// ── Phase H: Claim Extraction & Evidence Linking ───────────────────────────

export interface M72ClaimRecord {
  claim_id: string;
  m65_claim_id: string | null;
  claim_text: string;
  claim_category: M72ClaimCategory;
  related_question_id: string;
  source_ids: string[];
  independent_source_count: number;
  evidence_ids: string[];
  relevant_concepts: string[];
  domain: string;
  verification_status: M65VerificationStatus;
  assumptions: string[];
  limitations: string[];
  contradictory_claim_ids: string[];
  requires_further_research: boolean;
}

// ── Phase I & J: Cross-Source Synthesis & Contradiction Detection ──────────

export interface M72QuestionSynthesis {
  question_id: string;
  question_text: string;
  answer_status: "ANSWERED" | "PARTIALLY_ANSWERED" | "UNANSWERED" | "CONTESTED";
  agreement_points: string[];
  disagreement_points: string[];
  distinct_independent_sources: number;
  duplicated_or_derived_sources_excluded: number;
  synthesized_summary: string;
  synthesis_origin: "RETRIEVED_EVIDENCE_SYNTHESIS" | "INSUFFICIENT_RETRIEVED_EVIDENCE";
  supporting_evidence_ids: string[];
  uncertainties: string[];
  evidence_gaps: string[];
}

export interface M72ContradictionRecord {
  contradiction_id: string;
  category: M72ContradictionCategory;
  claim_a_id: string;
  claim_a_text: string;
  claim_b_id: string;
  claim_b_text: string;
  source_ids: string[];
  evidence_spans: Array<{ evidence_id: string; source_id: string; span: string }>;
  difference_description: string;
  possible_explanation: string;
  required_followup: string;
  resolution_status: "UNRESOLVED" | "EXPLAINED_BY_CONTEXT" | "REQUIRES_PRIMARY_DATA";
}

// ── Phase K & L: Completeness & 17-Section Research Document ───────────────

export interface M72CompletenessReport {
  overall_status: M72ResearchStatus;
  questions_total: number;
  questions_answered: string[];
  questions_partially_answered: string[];
  questions_unanswered: string[];
  claims_without_evidence: string[];
  weakly_supported_claims: string[];
  conflicting_evidence_count: number;
  missing_primary_sources: boolean;
  missing_quantitative_data: boolean;
  missing_assumptions: string[];
  unresolved_limitations: string[];
  knowledge_gaps: Array<{
    gap_id: string;
    severity: "HIGH" | "MEDIUM" | "LOW";
    description: string;
    recommended_action: string;
  }>;
  citation_validation: {
    valid: boolean;
    total_citations: number;
    fabricated_or_dangling_citations: string[];
    invalid_dois: string[];
    unretrieved_source_citations: string[];
  };
}

export interface M72ResearchDocument {
  schema_version: typeof M72_SCHEMA_VERSION;
  document_id: string;
  generated_at: string;
  // All 17 Phase L required sections:
  research_objective: string; // 1
  topic_interpretation: {
    topic_id: string;
    original_input: string;
    normalized_topic: string;
    primary_domain: string;
    secondary_domains: string[];
    scope_level: string;
  }; // 2
  research_questions: ResearchQuestion[]; // 3
  executive_summary: {
    text: string;
    epistemic_notice: string;
    retrieved_fact_vs_synthesis_boundary: string;
  }; // 4
  key_findings: Array<{
    finding_id: string;
    statement: string;
    claim_id: string;
    verification_status: M65VerificationStatus;
    citations: Array<{ source_id: string; evidence_id: string; location: string; url_or_doi: string | null }>;
  }>; // 5
  concept_explanations: Array<{
    concept_id: string;
    canonical_name: string;
    explanation: string;
    evidence_ids: string[];
    epistemic_label: "RETRIEVED_EVIDENCE" | "M71_PRE_RESEARCH_DEFINITION";
  }>; // 6
  supporting_evidence: M72EvidenceItem[]; // 7
  mathematical_or_scientific_derivations: Array<{
    concept_id: string;
    notation: string[];
    assumptions: string[];
    evidence_ids: string[];
    status: "SUPPORTED_BY_RETRIEVED_SOURCE" | "UNVERIFIED_PRE_RESEARCH_NOTATION";
  }>; // 8
  quantitative_data: Array<{
    statement: string;
    source_id: string;
    evidence_id: string;
    units_or_context: string;
  }>; // 9
  source_comparison: M72QuestionSynthesis[]; // 10
  contradictions: M72ContradictionRecord[]; // 11
  uncertainties: string[]; // 12
  limitations: string[]; // 13
  open_questions: string[]; // 14
  research_completeness: M72CompletenessReport; // 15
  recommended_next_research: string[]; // 16
  full_source_register: Array<{
    source_id: string;
    title: string;
    authors: string[];
    publisher: string | null;
    publication_date: string | null;
    url: string | null;
    doi: string | null;
    source_category: M72SourceCategory;
    retrieval_status: M72RetrievalStatus;
    inspected_scope: string;
    access_date: string;
    quality_assessment: M72SourceQualityStatus;
    provider: string;
  }>; // 17
}

// ── Phase P: Canonical Skill Lifecycle (Honest Receipts) ───────────────────

export interface M72SkillLifecycleEntry {
  skill_id: string;
  canonical_name: string;
  registry_verified: boolean;
  skill_file: string | null;
  task_brief: {
    research_objective: string;
    permitted_source_scope: string[];
    required_evidence_format: string;
    citation_requirements: string;
  };
  lifecycle: {
    skill_selected: boolean;
    agent_requested: boolean;
    host_dispatched: boolean;
    host_completed: boolean;
    output_received: boolean;
    output_validated: boolean;
  };
  agent_execution_status: "NOT_AVAILABLE" | "HOST_VERIFIED_RECEIPT";
  execution_note: string;
}

// ── End-to-End Persisted Research Run ──────────────────────────────────────

export interface M72ResearchRunInput {
  topic?: string;
  topic_understanding_plan?: TopicUnderstandingPlan;
  research_depth?: M72ResearchDepth;
  language?: string;
  max_sources_per_task?: number;
  max_concurrency?: number;
  offline?: boolean;
  providers?: string[];
  local_document_paths?: string[];
  custom_queries?: string[];
  owner_id?: string;
  job_id?: string;
  idempotency_key?: string;
  persist?: boolean;
}

export interface M72ResearchRun {
  schema_version: typeof M72_SCHEMA_VERSION;
  research_run_id: string;
  idempotency_key: string | null;
  owner_id: string;
  job_id: string | null;
  created_at: string;
  updated_at: string;
  topic_understanding: TopicUnderstandingPlan;
  plan: ResearchPlan;
  tasks: ResearchTask[];
  task_dag: ResearchTaskDagSummary;
  providers_used: ProviderCapabilityRecord[];
  sources: M72SourceRecord[];
  source_quality: M72SourceQualityEvaluation[];
  evidence: M72EvidenceItem[];
  claims: M72ClaimRecord[];
  syntheses: M72QuestionSynthesis[];
  contradictions: M72ContradictionRecord[];
  completeness: M72CompletenessReport;
  document: M72ResearchDocument;
  skill_integration: M72SkillLifecycleEntry[];
  persistence: {
    m64_artifact_id: string | null;
    m64_content_hash: string | null;
    m65_source_ids: string[];
    m65_evidence_ids: string[];
    m65_claim_ids: string[];
    m68_trace_id: string | null;
  };
}
