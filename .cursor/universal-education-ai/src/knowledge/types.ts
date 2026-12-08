/**
 * M3 Universal Knowledge Engine — shared types.
 * Claims ≠ task completion. Evidence ≠ absence of evidence.
 */

export const KNOWLEDGE_SCHEMA_VERSION = "1.0.0" as const;

export const CONCEPT_KINDS = [
  "Domain",
  "Discipline",
  "Subdiscipline",
  "Concept",
  "Entity",
  "Property",
  "Relationship",
  "Process",
  "Law",
  "Theory",
  "Model",
  "Algorithm",
  "Hypothesis",
  "Observation",
  "Experiment",
  "Measurement",
  "ScientificClaim",
] as const;
export type ConceptKind = (typeof CONCEPT_KINDS)[number];

export const RELATIONSHIP_TYPES = [
  "IS_A",
  "PART_OF",
  "INSTANCE_OF",
  "DERIVED_FROM",
  "DEPENDS_ON",
  "CAUSES",
  "CORRELATES_WITH",
  "CONTRADICTS",
  "SUPPORTS",
  "IMPLEMENTS",
  "GENERALIZES",
  "SPECIALIZES",
  "RELATED_TO",
  "MEASURED_BY",
  "EXPLAINS",
  "APPLIES_TO",
] as const;
export type RelationshipType = (typeof RELATIONSHIP_TYPES)[number];

export const SOURCE_TYPES = [
  "peer_reviewed_paper",
  "academic_book",
  "university_publication",
  "government_publication",
  "scientific_institution",
  "dataset",
  "technical_documentation",
  "standards_document",
  "historical_primary_source",
  "reputable_reference_work",
  "other_documented",
] as const;
export type SourceType = (typeof SOURCE_TYPES)[number];

export const EVIDENCE_TYPES = [
  "supporting",
  "refuting",
  "conflicting",
  "experimental",
  "observational",
  "mathematical_proof",
  "computational_reproduction",
  "historical_documentation",
  "expert_interpretation",
] as const;
export type EvidenceType = (typeof EVIDENCE_TYPES)[number];

export const CLAIM_STATUSES = [
  "PROPOSED",
  "UNDER_REVIEW",
  "SUPPORTED",
  "REFUTED",
  "CONTESTED",
  "INSUFFICIENT_EVIDENCE",
  "OUTDATED",
  "SUPERSEDED",
] as const;
export type ClaimStatus = (typeof CLAIM_STATUSES)[number];

export const CLAIM_TYPES = [
  "fact",
  "definition",
  "theorem",
  "algorithmic",
  "empirical",
  "theoretical",
  "historical",
  "methodological",
  "hypothesis",
] as const;
export type ClaimType = (typeof CLAIM_TYPES)[number];

export type KnowledgeRole =
  | "research"
  | "fact_checker"
  | "educator"
  | "orchestrator"
  | "admin";

export interface OntologyNode {
  id: string;
  kind: ConceptKind;
  title: string;
  definition: string;
  parent_ids: string[];
  domain_ids: string[];
  aliases: string[];
  properties: Record<string, unknown>;
  ontology_version: string;
  created_at: string;
  updated_at: string;
}

export interface KnowledgeNode {
  id: string;
  type: ConceptKind | string;
  title: string;
  description: string;
  domains: string[];
  ontology_refs: string[];
  properties: Record<string, unknown>;
  source_refs: string[];
  evidence_refs: string[];
  version: number;
  created_at: string;
  updated_at: string;
}

export interface KnowledgeEdge {
  id: string;
  source_node_id: string;
  target_node_id: string;
  relationship_type: RelationshipType;
  description: string;
  confidence: "low" | "medium" | "high" | "unknown";
  confidence_justification: string;
  provenance: string[];
  version: number;
  created_at: string;
}

export interface SourceRecord {
  source_id: string;
  title: string;
  authors: string[];
  publication: string | null;
  publication_date: string | null;
  publisher: string | null;
  doi: string | null;
  url: string | null;
  source_type: SourceType;
  retrieved_at: string | null;
  consulted: boolean;
  language: string;
  metadata: Record<string, unknown>;
  source_version: string;
  created_at: string;
}

export type ResearchArtifactKind =
  | "direct_source_evidence"
  | "secondary_interpretation"
  | "ai_generated_synthesis"
  | "unverified_statement";

export interface EvidenceRecord {
  evidence_id: string;
  claim_id: string;
  source_id: string | null;
  artifact_ref: string | null;
  evidence_type: EvidenceType;
  supporting_or_refuting: "supporting" | "refuting" | "neutral";
  excerpt_or_data_reference: string;
  locator: string | null;
  methodology: string | null;
  limitations: string[];
  reliability_assessment: string | null;
  reviewer: string | null;
  created_at: string;
}

export interface ReviewerDecision {
  reviewer_id: string;
  decision: ClaimStatus;
  rationale: string;
  at: string;
}

export interface ScientificClaim {
  claim_id: string;
  statement: string;
  domain: string[];
  claim_type: ClaimType;
  status: ClaimStatus;
  supporting_evidence: string[];
  refuting_evidence: string[];
  uncertainty: string[];
  scope: string;
  assumptions: string[];
  limitations: string[];
  reviewer_decisions: ReviewerDecision[];
  version: number;
  created_at: string;
  updated_at: string;
  superseded_by: string | null;
}

export interface KnowledgeRevision {
  revision_id: string;
  parent_revision_id: string | null;
  entity_type: "claim" | "node" | "edge" | "source" | "evidence" | "ontology";
  entity_id: string;
  change_description: string;
  changed_fields: string[];
  snapshot: Record<string, unknown>;
  author: string;
  timestamp: string;
  source_changes: string[];
  evidence_changes: string[];
  reviewer_decisions: ReviewerDecision[];
}

export interface ReasoningResult {
  kind: "shared_concept" | "analogy" | "hypothesis" | "contradiction" | "missing_evidence" | "path";
  description: string;
  node_ids: string[];
  edge_ids: string[];
  labeled_as_analogy: boolean;
  is_causal_claim: boolean;
  evidence_backed: boolean;
  caveats: string[];
}

export interface KnowledgeStoreSnapshot {
  schema_version: typeof KNOWLEDGE_SCHEMA_VERSION | string;
  ontology_version: string;
  ontology: OntologyNode[];
  nodes: KnowledgeNode[];
  edges: KnowledgeEdge[];
  sources: SourceRecord[];
  evidence: EvidenceRecord[];
  claims: ScientificClaim[];
  revisions: KnowledgeRevision[];
  updated_at: string;
}
