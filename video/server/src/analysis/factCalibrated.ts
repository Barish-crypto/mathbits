/**
 * Fact analysis — per-claim statuses; never invent sources or VERIFIED without evidence.
 */
import { extractClaimsFromScript } from "../content/factCheck.js";
import { envelope, type BreakdownPart, type ScoreEnvelope } from "./calibration.js";

export type ClaimVerification = "VERIFIED" | "CONTRADICTED" | "UNVERIFIED" | "NOT_APPLICABLE";

export interface CalibratedClaim {
  claimText: string;
  source: string;
  sourceType: "research" | "speaker_opinion" | "speculation" | "none" | "local_bank";
  verificationStatus: ClaimVerification;
  confidence: number;
  evidence: string[];
  explanation: string;
}

function isRealHttpSource(s: string): boolean {
  return /^https?:\/\//i.test(s) && !/example\.com|localhost|fake|placeholder/i.test(s);
}

export function calibrateClaims(
  script: string,
  fromReport?: Array<{
    text?: string;
    unsupported?: boolean;
    kind?: string;
    confidence?: number;
    note?: string;
    sources?: string[];
  }>
): CalibratedClaim[] {
  const raw =
    fromReport ||
    extractClaimsFromScript(script).map((c) => ({
      text: c.text,
      unsupported: c.unsupported,
      kind: c.kind,
      confidence: c.confidence,
      note: c.note,
      sources: c.sources,
    }));

  return raw.map((c) => {
    const text = String(c.text || "").trim();
    const sources = Array.isArray(c.sources) ? c.sources.map(String) : [];
    const kind = String(c.kind || "unknown");

    if (kind === "opinion") {
      return {
        claimText: text,
        source: sources[0] || "speaker_opinion",
        sourceType: "speaker_opinion",
        verificationStatus: "NOT_APPLICABLE" as const,
        confidence: 0.5,
        evidence: ["kind=opinion"],
        explanation: "Opinion — not scored as factual verification.",
      };
    }
    if (kind === "speculation") {
      return {
        claimText: text,
        source: sources[0] || "speculation",
        sourceType: "speculation",
        verificationStatus: "UNVERIFIED" as const,
        confidence: 0.35,
        evidence: ["kind=speculation"],
        explanation: "Speculative wording — cannot verify.",
      };
    }

    const real = sources.filter(isRealHttpSource);
    if (real.length > 0 && !c.unsupported) {
      // Still cannot live-verify unpaid — mark UNVERIFIED with source listed, never auto VERIFIED
      return {
        claimText: text,
        source: real[0],
        sourceType: "research",
        verificationStatus: "UNVERIFIED",
        confidence: 0.45,
        evidence: real.slice(0, 3),
        explanation:
          "Source URL present locally but live verification NOT_CONNECTED ($0 / no paid web check) — remains UNVERIFIED.",
      };
    }

    return {
      claimText: text,
      source: sources[0] || "none",
      sourceType: sources.length ? "local_bank" : "none",
      verificationStatus: "UNVERIFIED" as const,
      confidence: 0.3,
      evidence: c.unsupported ? ["unsupported_flag"] : ["no_reachable_source"],
      explanation: c.note || "No verifiable source — UNVERIFIED (not upgraded to VERIFIED).",
    };
  });
}

export function scoreFacts(claims: CalibratedClaim[]): ScoreEnvelope & {
  claims: CalibratedClaim[];
  factAccuracy: number | null;
  sourceCoverage: number | null;
  unsupportedRate: number | null;
} {
  const limitations = [
    "No paid web verification — VERIFIED requires live source check (NOT_CONNECTED)",
    "Local claim classification only",
  ];
  if (!claims.length) {
    return {
      ...envelope({
        score: null,
        status: "INSUFFICIENT_EVIDENCE",
        confidence: 1,
        evidence: ["no_claims"],
        warnings: [],
        limitations,
        breakdown: [],
      }),
      claims,
      factAccuracy: null,
      sourceCoverage: null,
      unsupportedRate: null,
    };
  }

  const factual = claims.filter((c) => c.verificationStatus !== "NOT_APPLICABLE");
  const verified = claims.filter((c) => c.verificationStatus === "VERIFIED");
  const contradicted = claims.filter((c) => c.verificationStatus === "CONTRADICTED");
  const unverified = claims.filter((c) => c.verificationStatus === "UNVERIFIED");
  const withRealSource = claims.filter((c) => isRealHttpSource(c.source));

  const sourceCoverage = claims.length ? withRealSource.length / claims.length : null;
  const unsupportedRate = factual.length ? unverified.length / factual.length : null;

  // Never assign a vanity accuracy when nothing is VERIFIED
  const factAccuracy =
    verified.length > 0
      ? Math.round((verified.length / Math.max(1, factual.length)) * 100)
      : null;

  const parts: BreakdownPart[] = [
    {
      id: "factAccuracy",
      score: factAccuracy,
      weight: 40,
      reason:
        verified.length > 0
          ? `verified=${verified.length}/${factual.length}`
          : "No VERIFIED claims — accuracy null",
      evidence: [`verified=${verified.length}`, `contradicted=${contradicted.length}`],
      confidence: verified.length ? 0.7 : 0.9,
    },
    {
      id: "sourceCoverage",
      score: sourceCoverage == null ? null : Math.round(sourceCoverage * 100),
      weight: 30,
      reason: `realHttpSources=${withRealSource.length}/${claims.length}`,
      evidence: withRealSource.slice(0, 3).map((c) => c.source),
      confidence: 0.85,
    },
    {
      id: "unsupportedRate",
      score: unsupportedRate == null ? null : Math.round(100 * (1 - unsupportedRate)),
      weight: 30,
      reason: `unverifiedFactual=${unverified.filter((c) => c.verificationStatus === "UNVERIFIED").length}`,
      evidence: unverified.slice(0, 5).map((c) => c.claimText.slice(0, 60)),
      confidence: 0.8,
    },
  ];

  const warnings: string[] = [];
  if (contradicted.length) warnings.push(`contradicted=${contradicted.length}`);
  if (factAccuracy == null) warnings.push("no_verified_claims");

  const status =
    contradicted.length > 0
      ? ("PARTIAL" as const)
      : factAccuracy == null
        ? ("INSUFFICIENT_EVIDENCE" as const)
        : ("COMPLETED" as const);

  return {
    ...envelope({
      score: factAccuracy == null ? null : factAccuracy,
      status,
      confidence: 0.55,
      evidence: [
        `claims=${claims.length}`,
        `verified=${verified.length}`,
        `unverified=${unverified.length}`,
        `sourceCoverage=${sourceCoverage?.toFixed?.(2) ?? "n/a"}`,
      ],
      warnings,
      limitations,
      breakdown: parts,
    }),
    claims,
    factAccuracy,
    sourceCoverage,
    unsupportedRate,
  };
}
