import { KnowledgeStore, DEFAULT_KNOWLEDGE_DIR, emptySnapshot } from "./store.js";
import {
  seedInitialDomains,
  registerOntologyNode,
  registerDomain,
  getOntologyNode,
  listDomains,
  findByAliasOrTitle,
} from "./ontology/ontology.js";
import {
  createNode,
  createEdge,
  getNode,
  neighborhood,
  queryByDomain,
  shortestPath,
  traverse,
} from "./graph/graph.js";
import { registerSource, getSource, searchSources } from "./research/sources.js";
import { addEvidence, getEvidenceForClaim } from "./evidence/evidence.js";
import {
  proposeClaim,
  submitReview,
  getClaim,
  transitionClaim,
} from "./verification/claims.js";
import { getHistory, readHistoricalState } from "./versioning/versioning.js";
import {
  findSharedConcepts,
  detectClaimContradictions,
  findMissingEvidence,
  crossDomainPath,
  proposeHypothesis,
} from "./reasoning/reasoning.js";
import type {
  ClaimStatus,
  ClaimType,
  ConceptKind,
  EvidenceType,
  KnowledgeRole,
  RelationshipType,
  ReviewerDecision,
  SourceType,
} from "./types.js";

const ROLE_PERMS: Record<KnowledgeRole, Set<string>> = {
  research: new Set([
    "read",
    "register_source",
    "propose_claim",
    "submit_evidence",
    "create_node",
    "create_edge",
  ]),
  fact_checker: new Set([
    "read",
    "submit_evidence",
    "submit_review",
    "register_source",
  ]),
  educator: new Set(["read"]),
  orchestrator: new Set([
    "read",
    "register_source",
    "propose_claim",
    "submit_evidence",
    "create_node",
    "create_edge",
    "submit_review",
    "validate_update",
  ]),
  admin: new Set([
    "read",
    "register_source",
    "propose_claim",
    "submit_evidence",
    "create_node",
    "create_edge",
    "submit_review",
    "validate_update",
    "register_domain",
  ]),
};

export class PermissionError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "PermissionError";
  }
}

export class KnowledgeService {
  store: KnowledgeStore;
  role: KnowledgeRole;

  constructor(opts?: { dir?: string; role?: KnowledgeRole; seed?: boolean }) {
    this.store = new KnowledgeStore(opts?.dir || DEFAULT_KNOWLEDGE_DIR);
    this.role = opts?.role || "orchestrator";
    if (opts?.seed !== false && listDomains(this.store).length === 0) {
      seedInitialDomains(this.store);
    }
  }

  private require(perm: string): void {
    if (!ROLE_PERMS[this.role].has(perm)) {
      throw new PermissionError(`Role ${this.role} lacks permission ${perm}`);
    }
  }

  persist(): string {
    return this.store.persist();
  }

  // --- Ontology / concepts ---
  searchConcepts(q: string) {
    this.require("read");
    return findByAliasOrTitle(this.store, q);
  }

  getConcept(id: string) {
    this.require("read");
    return getOntologyNode(this.store, id) || getNode(this.store, id);
  }

  listDomains() {
    this.require("read");
    return listDomains(this.store);
  }

  registerDomain(title: string, definition: string, aliases?: string[]) {
    this.require("register_domain");
    return registerDomain(this.store, title, definition, aliases);
  }

  registerOntologyConcept(input: {
    kind: ConceptKind;
    title: string;
    definition: string;
    parent_ids?: string[];
    domain_ids?: string[];
    aliases?: string[];
  }) {
    this.require("create_node");
    return registerOntologyNode(this.store, input);
  }

  // --- Sources ---
  searchSources(q: string) {
    this.require("read");
    return searchSources(this.store, q);
  }

  getSource(id: string) {
    this.require("read");
    return getSource(this.store, id);
  }

  registerSource(input: Parameters<typeof registerSource>[1]) {
    this.require("register_source");
    return registerSource(this.store, input);
  }

  // --- Evidence / claims ---
  getEvidence(claimId: string) {
    this.require("read");
    return getEvidenceForClaim(this.store, claimId);
  }

  getClaim(id: string) {
    this.require("read");
    return getClaim(this.store, id);
  }

  proposeClaim(input: {
    statement: string;
    domain: string[];
    claim_type: ClaimType;
    scope?: string;
    assumptions?: string[];
    limitations?: string[];
    uncertainty?: string[];
    author: string;
  }) {
    this.require("propose_claim");
    return proposeClaim(this.store, input);
  }

  submitEvidence(input: Parameters<typeof addEvidence>[1]) {
    this.require("submit_evidence");
    return addEvidence(this.store, input);
  }

  submitReview(claimId: string, decision: ReviewerDecision) {
    this.require("submit_review");
    return submitReview(this.store, claimId, decision);
  }

  getKnowledgeHistory(entityId: string) {
    this.require("read");
    return getHistory(this.store, entityId);
  }

  readHistoricalState(revisionId: string) {
    this.require("read");
    return readHistoricalState(this.store, revisionId);
  }

  // --- Graph ---
  queryGraph(opts: {
    domain?: string;
    nodeId?: string;
    depth?: number;
    pathFrom?: string;
    pathTo?: string;
    traverseFrom?: string;
    relationshipTypes?: RelationshipType[];
  }) {
    this.require("read");
    if (opts.pathFrom && opts.pathTo) {
      return { path: shortestPath(this.store, opts.pathFrom, opts.pathTo) };
    }
    if (opts.nodeId) return neighborhood(this.store, opts.nodeId, opts.depth ?? 1);
    if (opts.traverseFrom) {
      return {
        edges: traverse(this.store, opts.traverseFrom, opts.relationshipTypes),
      };
    }
    if (opts.domain) return { nodes: queryByDomain(this.store, opts.domain) };
    return { nodes: this.store.snapshot.nodes, edges: this.store.snapshot.edges };
  }

  createKnowledgeNode(input: Parameters<typeof createNode>[1]) {
    this.require("create_node");
    return createNode(this.store, input);
  }

  createKnowledgeEdge(input: Parameters<typeof createEdge>[1]) {
    this.require("create_edge");
    return createEdge(this.store, input);
  }

  proposeKnowledgeUpdate(input: {
    claim_id: string;
    to_status: ClaimStatus;
    author: string;
    reason: string;
  }) {
    this.require("propose_claim");
    return transitionClaim(
      this.store,
      input.claim_id,
      input.to_status,
      input.author,
      input.reason
    );
  }

  validateKnowledgeUpdate(claimId: string): { ok: boolean; issues: string[] } {
    this.require("validate_update");
    const claim = getClaim(this.store, claimId);
    const issues: string[] = [];
    if (!claim) return { ok: false, issues: ["missing claim"] };
    if (claim.status === "SUPPORTED" && claim.supporting_evidence.length === 0) {
      issues.push("SUPPORTED without evidence");
    }
    if (claim.status === "REFUTED" && claim.refuting_evidence.length === 0) {
      issues.push("REFUTED without evidence");
    }
    return { ok: issues.length === 0, issues };
  }

  // --- Reasoning ---
  reasonShared(domainA: string, domainB: string) {
    this.require("read");
    return findSharedConcepts(this.store, domainA, domainB);
  }

  reasonContradictions() {
    this.require("read");
    return detectClaimContradictions(this.store);
  }

  reasonMissingEvidence() {
    this.require("read");
    return findMissingEvidence(this.store);
  }

  reasonPath(fromId: string, toId: string) {
    this.require("read");
    return crossDomainPath(this.store, fromId, toId);
  }

  reasonHypothesis(description: string, nodeIds: string[]) {
    this.require("read");
    return proposeHypothesis(description, nodeIds);
  }

  /** In-memory fresh store for tests */
  static inMemory(role: KnowledgeRole = "admin"): KnowledgeService {
    const svc = new KnowledgeService({ role, seed: false });
    svc.store.snapshot = emptySnapshot();
    seedInitialDomains(svc.store);
    return svc;
  }
}

export type { SourceType, EvidenceType, ClaimType };
