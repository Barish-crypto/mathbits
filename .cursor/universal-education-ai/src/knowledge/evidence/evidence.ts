import crypto from "node:crypto";
import type { EvidenceRecord, EvidenceType } from "../types.js";
import type { KnowledgeStore } from "../store.js";

export class EvidenceError extends Error {
  constructor(message: string, public code: string) {
    super(message);
    this.name = "EvidenceError";
  }
}

export function addEvidence(
  store: KnowledgeStore,
  input: {
    claim_id: string;
    source_id?: string | null;
    artifact_ref?: string | null;
    evidence_type: EvidenceType;
    supporting_or_refuting: "supporting" | "refuting" | "neutral";
    excerpt_or_data_reference: string;
    locator?: string | null;
    methodology?: string | null;
    limitations?: string[];
    reliability_assessment?: string | null;
    reviewer?: string | null;
  }
): EvidenceRecord {
  if (!store.snapshot.claims.some((c) => c.claim_id === input.claim_id)) {
    throw new EvidenceError(`Unknown claim ${input.claim_id}`, "CLAIM");
  }
  if (!input.source_id && !input.artifact_ref) {
    throw new EvidenceError(
      "Evidence must reference a registered source_id or supplied artifact_ref",
      "MISSING_SOURCE"
    );
  }
  if (input.source_id && !store.snapshot.sources.some((s) => s.source_id === input.source_id)) {
    throw new EvidenceError(`Unknown source ${input.source_id}`, "SOURCE");
  }
  if (!input.excerpt_or_data_reference.trim()) {
    throw new EvidenceError("excerpt_or_data_reference required", "SCHEMA");
  }

  // Never convert lack of evidence into evidence of absence
  if (/absence of evidence|no evidence found therefore false/i.test(input.excerpt_or_data_reference)) {
    throw new EvidenceError(
      "Refuse absence-of-evidence-as-proof phrasing",
      "LOGIC"
    );
  }

  const rec: EvidenceRecord = {
    evidence_id: `ev.${crypto.randomBytes(4).toString("hex")}`,
    claim_id: input.claim_id,
    source_id: input.source_id || null,
    artifact_ref: input.artifact_ref || null,
    evidence_type: input.evidence_type,
    supporting_or_refuting: input.supporting_or_refuting,
    excerpt_or_data_reference: input.excerpt_or_data_reference.trim(),
    locator: input.locator ?? null,
    methodology: input.methodology ?? null,
    limitations: input.limitations || [],
    reliability_assessment: input.reliability_assessment ?? null,
    reviewer: input.reviewer ?? null,
    created_at: new Date().toISOString(),
  };
  store.snapshot.evidence.push(rec);

  const claim = store.snapshot.claims.find((c) => c.claim_id === input.claim_id)!;
  if (input.supporting_or_refuting === "supporting") {
    claim.supporting_evidence.push(rec.evidence_id);
  } else if (input.supporting_or_refuting === "refuting") {
    claim.refuting_evidence.push(rec.evidence_id);
  }
  claim.updated_at = new Date().toISOString();
  store.touch();
  return rec;
}

export function getEvidenceForClaim(store: KnowledgeStore, claimId: string): EvidenceRecord[] {
  return store.snapshot.evidence.filter((e) => e.claim_id === claimId);
}

export function listConflicts(store: KnowledgeStore, claimId: string): EvidenceRecord[] {
  const all = getEvidenceForClaim(store, claimId);
  const hasSup = all.some((e) => e.supporting_or_refuting === "supporting");
  const hasRef = all.some((e) => e.supporting_or_refuting === "refuting");
  if (hasSup && hasRef) return all;
  return all.filter((e) => e.evidence_type === "conflicting");
}
