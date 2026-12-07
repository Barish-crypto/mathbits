/**
 * M30.3 Knowledge Graph contracts.
 * Align verification statuses with M30.2 — do not invent a second citation system.
 */
import type { ClaimVerificationStatus } from "../research/types.js";

export const KG_ENGINE_VERSION = "knowledge-graph-1.0.0";
export const KG_SCHEMA_VERSION = "1.0";

export type KgNodeType =
  | "DOMAIN"
  | "DISCIPLINE"
  | "TOPIC"
  | "CONCEPT"
  | "DEFINITION"
  | "ALGORITHM"
  | "MATHEMATICAL_MODEL"
  | "SCIENTIFIC_LAW"
  | "SCIENTIFIC_THEORY"
  | "BIOLOGICAL_MECHANISM"
  | "PHYSICAL_PROCESS"
  | "CHEMICAL_PROCESS"
  | "COMPUTATIONAL_PROCESS"
  | "SYSTEM"
  | "COMPONENT"
  | "VARIABLE"
  | "PARAMETER"
  | "EQUATION"
  | "THEOREM"
  | "EXPERIMENT"
  | "OBSERVATION"
  | "HYPOTHESIS"
  | "CLAIM"
  | "EVIDENCE"
  | "SOURCE"
  | "RESEARCH_DOCUMENT"
  | "SCIENTIST_OR_AUTHOR"
  | "APPLICATION"
  | "SIMULATION";

export type KgNodeStatus = "active" | "archived" | "draft";

export interface KgProvenance {
  origin: "seed" | "research_bridge" | "user" | "proposed_discovery" | "manual";
  note?: string;
  researchJobId?: string;
  knowledgeObjectId?: string;
  sourceIds?: string[];
  claimIds?: string[];
}

export interface KgNode {
  id: string;
  nodeType: KgNodeType;
  canonicalName: string;
  aliases: string[];
  description: string;
  language: string;
  domainIds: string[];
  taxonomyPath?: string;
  definitions: string[];
  attributes: Record<string, unknown>;
  tags: string[];
  status: KgNodeStatus;
  provenance: KgProvenance;
  sourceReferences: string[];
  createdAt: string;
  updatedAt: string;
  version: number;
  schemaVersion: typeof KG_SCHEMA_VERSION;
  workspaceId?: string;
}

export type KgRelationshipType =
  | "IS_A"
  | "INSTANCE_OF"
  | "PART_OF"
  | "HAS_COMPONENT"
  | "SUBDOMAIN_OF"
  | "BELONGS_TO"
  | "CONTAINS"
  | "REQUIRES"
  | "DEPENDS_ON"
  | "ENABLES"
  | "CONSTRAINS"
  | "PRODUCES"
  | "TRANSFORMS_INTO"
  | "REGULATES"
  | "INFLUENCES"
  | "INTERACTS_WITH"
  | "USES_EQUATION"
  | "SOLVES"
  | "OPTIMIZES"
  | "GENERALIZES"
  | "SPECIALIZES"
  | "IMPLEMENTS"
  | "DERIVED_FROM"
  | "EQUIVALENT_UNDER_ASSUMPTIONS"
  | "APPROXIMATES"
  | "OBSERVED_IN"
  | "SUPPORTED_BY"
  | "CONTRADICTED_BY"
  | "TESTED_BY"
  | "PREDICTS"
  | "EXPLAINS"
  | "CORRELATES_WITH"
  | "CAUSES"
  | "ASSOCIATED_WITH"
  | "HAS_EVIDENCE"
  | "PREREQUISITE_OF"
  | "LEADS_TO"
  | "COMPARED_WITH"
  | "ANALOGOUS_TO"
  | "APPLIED_IN"
  | "EXAMPLE_OF";

export type KgEdgeLifecycle = "PROPOSED" | "ACTIVE" | "REJECTED" | "ARCHIVED";

export interface KgEdgeEvidence {
  evidenceId: string;
  edgeId: string;
  claimId?: string;
  sourceId?: string;
  researchJobId?: string;
  passageExcerpt?: string;
  note: string;
  verificationStatus: ClaimVerificationStatus;
  independentGroup?: string;
}

export interface KgEdge {
  id: string;
  sourceNodeId: string;
  targetNodeId: string;
  relationshipType: KgRelationshipType;
  /** true = directed source→target */
  directed: true;
  description: string;
  context?: string;
  conditions: string[];
  assumptions: string[];
  domain?: string;
  evidenceRefs: KgEdgeEvidence[];
  sourceReferences: string[];
  verificationStatus: ClaimVerificationStatus;
  lifecycle: KgEdgeLifecycle;
  provenance: KgProvenance;
  validFrom?: string;
  validUntil?: string;
  createdAt: string;
  updatedAt: string;
  version: number;
  /** Cross-domain link classification when relevant */
  linkKind?:
    | "formal_dependence"
    | "shared_structure"
    | "functional_analogy"
    | "terminology_overlap"
    | "empirical"
    | "speculative";
}

export interface KgPathStep {
  edgeId: string;
  relationshipType: KgRelationshipType;
  fromNodeId: string;
  toNodeId: string;
  verificationStatus: ClaimVerificationStatus;
  description: string;
}

export interface KgExplainedPath {
  nodeIds: string[];
  steps: KgPathStep[];
  warnings: string[];
  /** Multi-hop ≠ direct causation */
  notDirectCausation: true;
}

export interface KgResolveCandidate {
  node: KgNode;
  score: number;
  match: "exact_id" | "canonical" | "alias" | "fuzzy";
}

export interface KgTeacherGraphContext {
  focusNodeId: string;
  focusName: string;
  prerequisites: Array<{ id: string; name: string; via: KgRelationshipType; status: ClaimVerificationStatus }>;
  related: Array<{ id: string; name: string; via: KgRelationshipType; status: ClaimVerificationStatus }>;
  contested: Array<{ edgeId: string; summary: string }>;
  unexplainedGaps: string[];
  conceptMapMarkdown: string;
  uncertaintyNotes: string[];
}
