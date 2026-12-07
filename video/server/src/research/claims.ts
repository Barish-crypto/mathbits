/**
 * Claim extraction — atomic claims from passages; preserve qualifiers.
 */
import { randomUUID } from "node:crypto";
import type { ClaimRecord, ClaimType, ResearchPlan, SourceRecord } from "./types.js";

const QUALIFIER_RE =
  /\b(approximately|under these conditions|for this population|within this model|may|might|often|typically|generally|not generally|not always)\b/gi;

function detectQualifiers(text: string): string[] {
  const out = new Set<string>();
  for (const m of text.matchAll(QUALIFIER_RE)) {
    out.add(m[0]!.toLowerCase());
  }
  return [...out];
}

function guessClaimType(text: string, plan: ResearchPlan): ClaimType {
  const s = text.toLowerCase();
  if (/hypothesis|may converge|might/.test(s)) return "hypothesis";
  if (/complexity|o\(|θ\(|theta\(|η|eta|update|algorithm/.test(s)) return "algorithm_property";
  if (/theorem|proof|lipschitz|convex|gradient/.test(s)) return "mathematical_statement";
  if (/defin|is a |là một|method that/.test(s)) return "definition";
  if (/limit|not suitable|challenge|not generally/.test(s)) return "interpretation";
  if (plan.intent === "understand_algorithm") return "algorithm_property";
  return "interpretation";
}

export function extractClaims(
  plan: ResearchPlan,
  sources: SourceRecord[]
): ClaimRecord[] {
  const claims: ClaimRecord[] = [];
  for (const s of sources) {
    const passages = s.excerpts?.length
      ? s.excerpts
      : s.abstract
        ? [
            {
              passageId: `${s.sourceId}-abs`,
              sourceId: s.sourceId,
              text: s.abstract,
              section: "abstract",
              kind: "abstract" as const,
            },
          ]
        : [];

    for (const p of passages) {
      const text = p.text.trim();
      if (text.length < 40) continue;
      // Split on sentence-ish boundaries without merging dissimilar claims
      const parts = text.split(/(?<=[.:;])\s+(?=[A-ZÀ-Ỹ])/).filter((x) => x.trim().length >= 40);
      const units = parts.length ? parts : [text];
      for (const unit of units.slice(0, 4)) {
        const normalized = unit.replace(/\s+/g, " ").trim();
        const claimType = guessClaimType(normalized, plan);
        claims.push({
          claimId: `claim-${randomUUID()}`,
          normalizedClaim: normalized.slice(0, 500),
          originalText: unit.slice(0, 800),
          sourceId: s.sourceId,
          sourceLocation: [p.section, p.page].filter(Boolean).join(":") || p.kind,
          claimType,
          domain: plan.domainId,
          relevantKnowledgeObjectId: plan.relatedKnowledgeObjectIds[0],
          extractionMethod: "rule",
          verificationStatus: "UNVERIFIED",
          limitations: [
            s.isPreprint ? "Source is a preprint — not peer-reviewed journal status" : "",
            s.inspectedScope === "metadata" ? "Claim from metadata-thin record" : "",
            s.inspectedScope === "abstract" ? "Claim from abstract only — full paper not inspected" : "",
          ].filter(Boolean),
          qualifiers: detectQualifiers(normalized),
        });
      }
    }
  }
  return claims;
}
