import crypto from "node:crypto";
import type {
  ClaimStatus,
  ClaimType,
  ReviewerDecision,
  ScientificClaim,
} from "../types.js";
import type { KnowledgeStore } from "../store.js";
import { getEvidenceForClaim } from "../evidence/evidence.js";
import { recordRevision } from "../versioning/versioning.js";

export class ClaimError extends Error {
  constructor(message: string, public code: string) {
    super(message);
    this.name = "ClaimError";
  }
}

const ALLOWED: Record<ClaimStatus, ClaimStatus[]> = {
  PROPOSED: ["UNDER_REVIEW", "INSUFFICIENT_EVIDENCE"],
  UNDER_REVIEW: [
    "SUPPORTED",
    "REFUTED",
    "CONTESTED",
    "INSUFFICIENT_EVIDENCE",
    "OUTDATED",
  ],
  SUPPORTED: ["CONTESTED", "OUTDATED", "SUPERSEDED", "UNDER_REVIEW"],
  REFUTED: ["CONTESTED", "UNDER_REVIEW", "SUPERSEDED"],
  CONTESTED: ["SUPPORTED", "REFUTED", "INSUFFICIENT_EVIDENCE", "UNDER_REVIEW", "SUPERSEDED"],
  INSUFFICIENT_EVIDENCE: ["UNDER_REVIEW", "PROPOSED"],
  OUTDATED: ["SUPERSEDED", "UNDER_REVIEW"],
  SUPERSEDED: [],
};

export function proposeClaim(
  store: KnowledgeStore,
  input: {
    statement: string;
    domain: string[];
    claim_type: ClaimType;
    scope?: string;
    assumptions?: string[];
    limitations?: string[];
    uncertainty?: string[];
    author: string;
  }
): ScientificClaim {
  if (!input.statement.trim()) throw new ClaimError("statement required", "SCHEMA");
  const now = new Date().toISOString();
  const claim: ScientificClaim = {
    claim_id: `claim.${crypto.randomBytes(4).toString("hex")}`,
    statement: input.statement.trim(),
    domain: input.domain.slice(),
    claim_type: input.claim_type,
    status: "PROPOSED",
    supporting_evidence: [],
    refuting_evidence: [],
    uncertainty: input.uncertainty || [],
    scope: input.scope || "unspecified",
    assumptions: input.assumptions || [],
    limitations: input.limitations || [],
    reviewer_decisions: [],
    version: 1,
    created_at: now,
    updated_at: now,
    superseded_by: null,
  };
  store.snapshot.claims.push(claim);
  recordRevision(store, {
    entity_type: "claim",
    entity_id: claim.claim_id,
    change_description: "Claim proposed",
    changed_fields: ["status", "statement"],
    snapshot: { ...claim },
    author: input.author,
  });
  store.touch();
  return claim;
}

export function submitReview(
  store: KnowledgeStore,
  claimId: string,
  decision: ReviewerDecision
): ScientificClaim {
  const claim = store.snapshot.claims.find((c) => c.claim_id === claimId);
  if (!claim) throw new ClaimError(`Unknown claim ${claimId}`, "MISSING");

  // Preserve disagreement — never overwrite other reviews
  claim.reviewer_decisions.push(decision);

  if (claim.status === "PROPOSED") {
    transitionClaim(store, claimId, "UNDER_REVIEW", decision.reviewer_id, "Entered review");
  }

  const evidence = getEvidenceForClaim(store, claimId);
  const hasSup = evidence.some((e) => e.supporting_or_refuting === "supporting");
  const hasRef = evidence.some((e) => e.supporting_or_refuting === "refuting");

  let next: ClaimStatus = decision.decision;
  if (decision.decision === "SUPPORTED" && !hasSup) {
    throw new ClaimError("Cannot mark SUPPORTED without supporting evidence", "NO_EVIDENCE");
  }
  if (decision.decision === "REFUTED" && !hasRef) {
    throw new ClaimError("Cannot mark REFUTED without refuting evidence", "NO_EVIDENCE");
  }
  if (hasSup && hasRef) {
    next = "CONTESTED";
  }

  return transitionClaim(store, claimId, next, decision.reviewer_id, decision.rationale);
}

export function transitionClaim(
  store: KnowledgeStore,
  claimId: string,
  to: ClaimStatus,
  author: string,
  reason: string
): ScientificClaim {
  const claim = store.snapshot.claims.find((c) => c.claim_id === claimId);
  if (!claim) throw new ClaimError(`Unknown claim ${claimId}`, "MISSING");
  const allowed = ALLOWED[claim.status];
  if (!allowed.includes(to)) {
    throw new ClaimError(`Illegal ${claim.status} → ${to}`, "TRANSITION");
  }
  if (to === "SUPPORTED") {
    const evidence = getEvidenceForClaim(store, claimId);
    if (!evidence.some((e) => e.supporting_or_refuting === "supporting")) {
      throw new ClaimError("SUPPORTED requires supporting evidence", "NO_EVIDENCE");
    }
  }

  const prev = claim.status;
  claim.status = to;
  claim.version += 1;
  claim.updated_at = new Date().toISOString();
  recordRevision(store, {
    entity_type: "claim",
    entity_id: claim.claim_id,
    change_description: `${prev} → ${to}: ${reason}`,
    changed_fields: ["status", "version"],
    snapshot: { ...claim },
    author,
    reviewer_decisions: claim.reviewer_decisions.slice(-1),
  });
  store.touch();
  return claim;
}

export function supersedeClaim(
  store: KnowledgeStore,
  oldId: string,
  newClaim: ScientificClaim,
  author: string
): void {
  const old = store.snapshot.claims.find((c) => c.claim_id === oldId);
  if (!old) throw new ClaimError(`Unknown claim ${oldId}`, "MISSING");
  transitionClaim(store, oldId, "SUPERSEDED", author, `Superseded by ${newClaim.claim_id}`);
  old.superseded_by = newClaim.claim_id;
}

export function getClaim(store: KnowledgeStore, id: string): ScientificClaim | undefined {
  return store.snapshot.claims.find((c) => c.claim_id === id);
}
