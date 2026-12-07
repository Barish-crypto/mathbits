/**
 * Fact checking — classify claims; never invent citations or statistics.
 * Unsupported numeric/absolute claims are flagged, not "verified" with fake sources.
 */
import type { ClaimKind, FactClaim } from "./types.js";

const OPINION_CUES =
  /\b(i think|i feel|in my view|should|better|best|worst|love|hate|mình nghĩ|nên|tốt hơn|tệ)\b/i;
const SPECULATION_CUES =
  /\b(might|maybe|perhaps|could|possibly|likely|có thể|muốn|dễ dàng trở thành)\b/i;
const ABSOLUTE_CUES =
  /\b(always|never|everyone|no one|guaranteed|100%|proves that|luôn luôn|không bao giờ|chắc chắn 100)\b/i;
const STAT_CUES = /\b(\d+\s*%|\d+\s*x|\d{3,}\s*(people|users|views)|người dùng|\d+\s*triệu)\b/i;

export function classifyClaimText(text: string): ClaimKind {
  if (OPINION_CUES.test(text)) return "opinion";
  if (SPECULATION_CUES.test(text)) return "speculation";
  if (ABSOLUTE_CUES.test(text) || STAT_CUES.test(text)) return "unknown";
  return "fact"; // "fact-shaped" — still may be unsupported without source
}

export function extractClaimsFromScript(script: string, researchClaims?: Array<{
  claim: string;
  confidence?: number;
  sources?: string[];
  verified?: boolean;
}>): FactClaim[] {
  const sentences = (script || "")
    .split(/(?<=[.!?…])\s+/)
    .map((s) => s.trim())
    .filter((s) => s.length > 12);

  const research = researchClaims || [];
  const out: FactClaim[] = [];

  for (const s of sentences) {
    const kind = classifyClaimText(s);
    const hasStat = STAT_CUES.test(s) || ABSOLUTE_CUES.test(s);
    // Match against research brief (local/freellm knowledge) — never invent URLs
    const matched = research.find((r) => overlap(s, r.claim) >= 0.25);

    if (kind === "opinion") {
      out.push({
        text: s,
        kind,
        confidence: 0.5,
        sources: ["speaker_opinion"],
        unsupported: false,
        note: "Opinion — do not present as verified fact.",
      });
      continue;
    }
    if (kind === "speculation") {
      out.push({
        text: s,
        kind,
        confidence: 0.4,
        sources: ["speculation"],
        unsupported: true,
        note: "Speculative wording — keep hedging in voiceover.",
      });
      continue;
    }

    if (matched) {
      out.push({
        text: s,
        kind: hasStat && !STAT_CUES.test(matched.claim) ? "unknown" : "fact",
        confidence:
          typeof matched.confidence === "number" && Number.isFinite(matched.confidence)
            ? matched.confidence
            : 0.65,
        sources: Array.isArray(matched.sources) && matched.sources.length
          ? matched.sources.map(String)
          : ["research_brief"],
        unsupported: matched.verified === false || (hasStat && !STAT_CUES.test(matched.claim)),
        note: hasStat && !STAT_CUES.test(matched.claim)
          ? "Numeric/absolute claim not backed by research brief — flagged unsupported; no citation invented."
          : "Aligned with research brief (not an external URL citation).",
      });
    } else if (hasStat) {
      out.push({
        text: s,
        kind: "unknown",
        confidence: 0.25,
        sources: [],
        unsupported: true,
        note: "Statistic/absolute claim without source — flagged. No fabricated citation.",
      });
    } else {
      out.push({
        text: s,
        kind: "fact",
        confidence: 0.55,
        sources: ["script_heuristic"],
        unsupported: false,
        note: "General practical claim; treat as guidance, not measured statistic.",
      });
    }
  }

  return out;
}

function overlap(a: string, b: string): number {
  const A = new Set(
    a
      .toLowerCase()
      .split(/\s+/)
      .filter((w) => w.length > 3)
  );
  const B = b
    .toLowerCase()
    .split(/\s+/)
    .filter((w) => w.length > 3);
  if (!A.size || !B.length) return 0;
  let hit = 0;
  for (const w of B) if (A.has(w)) hit++;
  return hit / Math.max(B.length, 1);
}

export function factCheckSummary(claims: FactClaim[]): {
  unsupportedCount: number;
  accuracyHeuristic: number;
  warnings: string[];
} {
  const unsupportedCount = claims.filter((c) => c.unsupported).length;
  const opinions = claims.filter((c) => c.kind === "opinion").length;
  const warnings = claims.filter((c) => c.unsupported || c.kind === "speculation").map((c) => c.note);
  const accuracyHeuristic = Math.max(
    0,
    Math.min(100, 85 - unsupportedCount * 18 - Math.max(0, opinions - 2) * 5)
  );
  return { unsupportedCount, accuracyHeuristic, warnings: [...new Set(warnings)] };
}
