/**
 * Evidence evaluation — domain-aware notes, not a single magic score.
 */
import type { ClaimRecord, EvidenceRecord, ResearchPlan, SourceRecord } from "./types.js";

function authorityNote(s: SourceRecord): string {
  if (s.adapterId === "local_corpus" && s.sourceType === "book") {
    return "Curated textbook/local corpus — high teaching authority, not a live page cite";
  }
  if (s.isPreprint) return "Preprint / non-peer-reviewed status must be preserved";
  if (s.doi) return "DOI-bearing scholarly metadata record";
  if (s.sourceType === "journal_paper") return "Journal-type metadata (peer-review not independently confirmed)";
  return "Authority based on adapter metadata only";
}

function peerReviewNote(s: SourceRecord): string {
  if (s.isPreprint || s.peerReviewed === false) return "Not peer-reviewed (preprint or explicit false)";
  if (s.peerReviewed === true) return "Marked peer-reviewed by adapter";
  return "Peer-review status unknown — do not invent it";
}

function domainRelevance(
  plan: ResearchPlan,
  s: SourceRecord,
  c: ClaimRecord
): EvidenceRecord["domainRelevance"] {
  const hay = `${s.title} ${s.abstract || ""} ${c.normalizedClaim}`.toLowerCase();
  const hits = plan.terminology.filter((t) => hay.includes(t.toLowerCase())).length;
  if (hits >= 2) return "high";
  if (hits === 1) return "medium";
  if (plan.domainId && (s.domain === plan.domainId || hay.includes(plan.subject.toLowerCase())))
    return "medium";
  return "low";
}

/** Independence group: review citing primary ≠ automatic independence. */
export function independenceGroup(s: SourceRecord): string {
  if (s.doi) return `doi:${s.doi.toLowerCase()}`;
  if (s.isbn) return `isbn:${s.isbn}`;
  return `title:${s.title.toLowerCase().slice(0, 80)}`;
}

export function buildEvidence(
  plan: ResearchPlan,
  claims: ClaimRecord[],
  sources: SourceRecord[]
): EvidenceRecord[] {
  const byId = new Map(sources.map((s) => [s.sourceId, s]));
  const out: EvidenceRecord[] = [];
  for (const c of claims) {
    const s = byId.get(c.sourceId);
    if (!s) continue;
    const criteria: string[] = [];
    if (plan.domainId === "mathematics" || plan.intent === "investigate_math_method") {
      criteria.push("Check formal assumptions / convexity / Lipschitz hypotheses before generalizing");
    }
    if (plan.intent === "understand_algorithm") {
      criteria.push("Prefer original specification + complexity assumptions over blog paraphrases");
    }
    if (s.inspectedScope !== "selected_passages" && s.inspectedScope !== "full_document") {
      criteria.push(`Inspected scope is ${s.inspectedScope} — limited evidentiary weight`);
    }
    if (c.qualifiers.length) {
      criteria.push(`Qualifiers preserved: ${c.qualifiers.join(", ")}`);
    }
    out.push({
      evidenceId: `ev-${c.claimId}`,
      claimId: c.claimId,
      sourceId: s.sourceId,
      passageId: s.excerpts?.[0]?.passageId,
      criteriaNotes: criteria,
      authorityNote: authorityNote(s),
      peerReviewNote: peerReviewNote(s),
      domainRelevance: domainRelevance(plan, s, c),
      independenceGroup: independenceGroup(s),
      aiConfidenceNotStatistical: true,
    });
  }
  return out;
}
