/**
 * Cross-source verification — statuses are conservative.
 */
import type {
  ClaimRecord,
  ClaimVerificationStatus,
  EvidenceRecord,
  SourceRecord,
  VerificationResult,
} from "./types.js";

function tokenize(s: string): Set<string> {
  return new Set(
    s
      .toLowerCase()
      .split(/[^a-z0-9à-ỹ]+/i)
      .filter((t) => t.length > 3)
  );
}

function jaccard(a: Set<string>, b: Set<string>): number {
  let inter = 0;
  for (const x of a) if (b.has(x)) inter += 1;
  const union = a.size + b.size - inter;
  return union ? inter / union : 0;
}

function negatePair(a: string, b: string): boolean {
  const x = a.toLowerCase();
  const y = b.toLowerCase();
  const hasNeg = (t: string) => /\bnot\b|\bno\b|không|does not|do not/.test(t);
  return (hasNeg(x) && !hasNeg(y)) || (hasNeg(y) && !hasNeg(x));
}

export function verifyClaims(
  claims: ClaimRecord[],
  evidence: EvidenceRecord[],
  sources: SourceRecord[]
): VerificationResult[] {
  const sourceById = new Map(sources.map((s) => [s.sourceId, s]));
  const evidenceByClaim = new Map<string, EvidenceRecord[]>();
  for (const e of evidence) {
    const list = evidenceByClaim.get(e.claimId) || [];
    list.push(e);
    evidenceByClaim.set(e.claimId, list);
  }

  const results: VerificationResult[] = [];

  for (const c of claims) {
    const ev = evidenceByClaim.get(c.claimId) || [];
    const src = sourceById.get(c.sourceId);
    const supporting = new Set<string>([c.sourceId]);
    const opposing = new Set<string>();
    const notes: string[] = [];
    const tok = tokenize(c.normalizedClaim);

    for (const other of claims) {
      if (other.claimId === c.claimId) continue;
      const sim = jaccard(tok, tokenize(other.normalizedClaim));
      if (sim < 0.25) continue;
      if (negatePair(c.normalizedClaim, other.normalizedClaim)) {
        opposing.add(other.sourceId);
        notes.push(`Possible contradiction with claim ${other.claimId}`);
      } else if (sim >= 0.45 && other.sourceId !== c.sourceId) {
        supporting.add(other.sourceId);
      }
    }

    const groups = new Set(
      [...supporting]
        .map((id) => evidence.find((e) => e.sourceId === id)?.independenceGroup || id)
    );
    const independentCorroboration = groups.size >= 2 && supporting.size >= 2;

    let status: ClaimVerificationStatus = "UNVERIFIED";
    if (opposing.size && supporting.size) status = "CONTESTED";
    else if (opposing.size) status = "CONTRADICTED";
    else if (src?.isPreprint && !independentCorroboration) {
      status = "PARTIALLY_SUPPORTED";
      notes.push("Preprint without independent corroboration");
    } else if (independentCorroboration && ev.some((e) => e.domainRelevance === "high")) {
      status = "STRONGLY_SUPPORTED";
      notes.push("Multiple independence groups with topical overlap — still not absolute proof");
    } else if (src?.adapterId === "local_corpus" && src.sourceType === "book") {
      status = "STRONGLY_SUPPORTED";
      notes.push("Established textbook/local corpus excerpt for teaching — not experimental replication");
    } else if (src && (src.abstract || (src.excerpts && src.excerpts.length))) {
      status = "PARTIALLY_SUPPORTED";
      notes.push("Single-source or weakly corroborated support");
    } else {
      status = "INSUFFICIENT_EVIDENCE";
    }

    if (src?.inspectedScope === "metadata") {
      status = status === "STRONGLY_SUPPORTED" ? "PARTIALLY_SUPPORTED" : status;
      notes.push("Downgraded: metadata-only inspection");
    }

    c.verificationStatus = status;
    results.push({
      claimId: c.claimId,
      status,
      supportingSourceIds: [...supporting],
      opposingSourceIds: [...opposing],
      notes,
      independentCorroboration,
    });
  }

  return results;
}
