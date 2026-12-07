/**
 * Contradiction & uncertainty — do not force artificial agreement.
 */
import { randomUUID } from "node:crypto";
import type { ClaimRecord, ContradictionRecord, VerificationResult } from "./types.js";

export function detectContradictions(
  claims: ClaimRecord[],
  verifications: VerificationResult[]
): ContradictionRecord[] {
  const byId = new Map(verifications.map((v) => [v.claimId, v]));
  const out: ContradictionRecord[] = [];
  const seen = new Set<string>();

  for (const v of verifications) {
    if (!v.opposingSourceIds.length) continue;
    for (const oppSource of v.opposingSourceIds) {
      const other = claims.find(
        (c) => c.sourceId === oppSource && c.claimId !== v.claimId
      );
      if (!other) continue;
      const key = [v.claimId, other.claimId].sort().join("|");
      if (seen.has(key)) continue;
      seen.add(key);
      const kind =
        /defin/i.test(claims.find((c) => c.claimId === v.claimId)?.claimType || "")
          ? "definition_difference"
          : "direct";
      out.push({
        contradictionId: `contra-${randomUUID()}`,
        claimIds: [v.claimId, other.claimId],
        kind,
        summary: `Disagreement between sources on related claims (${byId.get(v.claimId)?.status}).`,
        unresolved: true,
      });
    }
  }

  // Contested stub topic: explicit dual claims in local corpus
  const stubA = claims.find((c) => /Supplement Z reduces fatigue in all adults/i.test(c.normalizedClaim));
  const stubB = claims.find((c) => /does not reduce fatigue in all adults/i.test(c.normalizedClaim));
  if (stubA && stubB) {
    out.push({
      contradictionId: `contra-${randomUUID()}`,
      claimIds: [stubA.claimId, stubB.claimId],
      kind: "competing_theory",
      summary:
        "Educational stub: absolute efficacy claim vs population-specific mixed evidence. Unresolved by design.",
      unresolved: true,
    });
  }

  return out;
}
