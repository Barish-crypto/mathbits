/**
 * M30.2 Research Intelligence — versioned contracts.
 * Intermediate evidence records required; never one opaque LLM blob.
 */

export const RESEARCH_ENGINE_VERSION = "research-intelligence-1.0.0";
export const RESEARCH_PACKAGE_VERSION = "1.0";

export type ResearchIntent =
  | "learn_concept"
  | "understand_algorithm"
  | "verify_claim"
  | "compare_theories"
  | "investigate_math_method"
  | "understand_biological_mechanism"
  | "study_physical_model"
  | "review_history"
  | "emerging_topic";

export type KnowledgeEstablishment =
  | "established"
  | "active_research"
  | "mixed"
  | "unknown";

export type SourceType =
  | "journal_paper"
  | "preprint"
  | "book"
  | "standard"
  | "technical_documentation"
  | "institutional_report"
  | "educational_resource"
  | "dataset"
  | "other";

export type AccessType = "open" | "metadata_only" | "restricted_unknown" | "local_corpus";

export type ClaimType =
  | "definition"
  | "empirical_observation"
  | "mathematical_statement"
  | "algorithm_property"
  | "experimental_result"
  | "historical_claim"
  | "hypothesis"
  | "interpretation"
  | "approximation"
  | "recommendation";

export type ClaimVerificationStatus =
  | "VERIFIED"
  | "STRONGLY_SUPPORTED"
  | "PARTIALLY_SUPPORTED"
  | "CONTESTED"
  | "UNVERIFIED"
  | "OUTDATED"
  | "CONTRADICTED"
  | "INSUFFICIENT_EVIDENCE"
  | "NOT_APPLICABLE";

export type ExtractionCompleteness =
  | "metadata_only"
  | "abstract_only"
  | "passages"
  | "full_text_unavailable"
  | "failed";

export interface ResearchPlan {
  id: string;
  query: string;
  subject: string;
  domainId: string;
  knowledgeKinds: string[];
  intent: ResearchIntent;
  establishment: KnowledgeEstablishment;
  objective: string;
  subquestions: string[];
  terminology: string[];
  synonyms: string[];
  prerequisites: string[];
  authoritativeCategories: string[];
  requiredEvidence: string[];
  skipLiveSearch: boolean;
  skipReason?: string;
  relatedKnowledgeObjectIds: string[];
  createdAt: string;
}

export interface SourceRecord {
  sourceId: string;
  title: string;
  authors?: string[];
  organization?: string;
  publication?: string;
  publicationDate?: string;
  updatedDate?: string;
  retrievedAt: string;
  sourceType: SourceType;
  domain?: string;
  canonicalUrl?: string;
  doi?: string;
  arxivId?: string;
  pmid?: string;
  isbn?: string;
  documentVersion?: string;
  language?: string;
  accessType: AccessType;
  sourceStatus: "discovered" | "retrieved" | "failed" | "manual";
  contentHash?: string;
  extractionStatus: ExtractionCompleteness;
  licenseInformation?: string;
  retrievalMethod: string;
  adapterId: string;
  /** Honest: what was actually fetched */
  inspectedScope: "metadata" | "abstract" | "selected_passages" | "full_document";
  abstract?: string;
  /** Short excerpts only — not full copyrighted works */
  excerpts?: ExtractedPassage[];
  peerReviewed?: boolean | null;
  isPreprint?: boolean;
  limitations?: string[];
}

export interface ExtractedPassage {
  passageId: string;
  sourceId: string;
  text: string;
  section?: string;
  page?: string;
  kind: "abstract" | "definition" | "method" | "result" | "limitation" | "other";
}

export interface DocumentRecord {
  documentId: string;
  sourceId: string;
  format: "json_api" | "html" | "pdf" | "plain" | "markdown" | "xml";
  contentHash: string;
  extractionCompleteness: ExtractionCompleteness;
  title?: string;
  abstract?: string;
  passages: ExtractedPassage[];
  parseErrors: string[];
  retrievedAt: string;
}

export interface ClaimRecord {
  claimId: string;
  normalizedClaim: string;
  originalText: string;
  sourceId: string;
  sourceLocation?: string;
  claimType: ClaimType;
  domain?: string;
  relevantKnowledgeObjectId?: string;
  extractionMethod: "rule" | "structured_field" | "manual";
  verificationStatus: ClaimVerificationStatus;
  limitations?: string[];
  qualifiers: string[];
}

export interface EvidenceRecord {
  evidenceId: string;
  claimId: string;
  sourceId: string;
  passageId?: string;
  criteriaNotes: string[];
  authorityNote: string;
  peerReviewNote: string;
  domainRelevance: "high" | "medium" | "low" | "unknown";
  independenceGroup: string;
  /** AI confidence is not statistical certainty */
  aiConfidenceNotStatistical: true;
}

export interface VerificationResult {
  claimId: string;
  status: ClaimVerificationStatus;
  supportingSourceIds: string[];
  opposingSourceIds: string[];
  notes: string[];
  independentCorroboration: boolean;
}

export interface ContradictionRecord {
  contradictionId: string;
  claimIds: string[];
  kind:
    | "direct"
    | "experimental_difference"
    | "competing_theory"
    | "definition_difference"
    | "assumption_difference"
    | "domain_difference"
    | "historical_change";
  summary: string;
  unresolved: true;
}

export interface ResearchReportSection {
  key:
    | "executive_summary"
    | "formal_definition"
    | "conceptual_explanation"
    | "formulation"
    | "historical_context"
    | "mechanism"
    | "evidence"
    | "applications"
    | "limitations"
    | "open_questions"
    | "misconceptions"
    | "related_concepts"
    | "verified_references";
  title: string;
  body: string;
  /** claimIds supporting this section */
  claimIds: string[];
  origin: "source_derived" | "ai_interpretation" | "educational_simplification" | "unverified_inference";
}

export interface ResearchReport {
  reportId: string;
  planId: string;
  query: string;
  createdAt: string;
  sections: ResearchReportSection[];
  citations: Array<{
    sourceId: string;
    label: string;
    urlOrIdentifier?: string;
    retrievedAt: string;
    inspectedScope: SourceRecord["inspectedScope"];
  }>;
  honesty: {
    liveAdaptersUsed: string[];
    offlineFallback: boolean;
    fabricatedCitations: false;
    fullTextClaimedIncorrectly: false;
  };
}

export type ResearchJobStatus =
  | "planned"
  | "discovering"
  | "ingesting"
  | "extracting"
  | "verifying"
  | "synthesizing"
  | "completed"
  | "failed";

export interface ResearchJobProgress {
  stage: ResearchJobStatus;
  detail: string;
  at: string;
}

export interface ResearchJob {
  jobId: string;
  version: typeof RESEARCH_PACKAGE_VERSION;
  engineVersion: typeof RESEARCH_ENGINE_VERSION;
  query: string;
  status: ResearchJobStatus;
  progress: ResearchJobProgress[];
  plan: ResearchPlan;
  sources: SourceRecord[];
  documents: DocumentRecord[];
  claims: ClaimRecord[];
  evidence: EvidenceRecord[];
  verifications: VerificationResult[];
  contradictions: ContradictionRecord[];
  report: ResearchReport | null;
  teacherContext?: TeacherResearchContext;
  error?: string;
  createdAt: string;
  updatedAt: string;
}

/** Consumed by M30.1 AI Teacher — evidence-backed, uncertainty-preserving. */
export interface TeacherResearchContext {
  query: string;
  knowledgeObjectIds: string[];
  verifiedDefinitions: Array<{ text: string; sourceId: string; status: ClaimVerificationStatus }>;
  supportingSources: Array<{ sourceId: string; title: string; urlOrIdentifier?: string }>;
  evidenceStatuses: ClaimVerificationStatus[];
  assumptions: string[];
  limitations: string[];
  contradictions: string[];
  relatedKnowledgeObjectIds: string[];
  insufficientEvidence: boolean;
  levels: {
    beginner: string;
    intermediate: string;
    advanced: string;
    expert: string;
  };
}
