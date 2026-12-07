/**
 * Knowledge synthesis — label origin of each section; link claims.
 */
import { randomUUID } from "node:crypto";
import type {
  ClaimRecord,
  ContradictionRecord,
  ResearchPlan,
  ResearchReport,
  SourceRecord,
  VerificationResult,
} from "./types.js";

export function synthesizeReport(input: {
  plan: ResearchPlan;
  sources: SourceRecord[];
  claims: ClaimRecord[];
  verifications: VerificationResult[];
  contradictions: ContradictionRecord[];
  liveAdaptersUsed: string[];
  offlineFallback: boolean;
}): ResearchReport {
  const { plan, sources, claims, verifications, contradictions, liveAdaptersUsed, offlineFallback } =
    input;
  const defClaims = claims.filter((c) => c.claimType === "definition").slice(0, 3);
  const limitClaims = claims.filter((c) =>
    /limit|not generally|challenge|saddle|quadratic/i.test(c.normalizedClaim)
  );
  const mathClaims = claims.filter((c) => c.claimType === "mathematical_statement").slice(0, 3);

  const execBody = [
    `${plan.subject}: research intent=${plan.intent}, establishment=${plan.establishment}, domain=${plan.domainId}.`,
    `Sources inspected: ${sources.length} (adapters: ${[...new Set(sources.map((s) => s.adapterId))].join(", ") || "none"}).`,
    `Claims extracted: ${claims.length}. Contradictions recorded: ${contradictions.length}.`,
    contradictions.length
      ? "Uncertainty preserved — see contradiction records; agreement was not forced."
      : "No explicit contradiction records in this run.",
  ].join(" ");

  const formalDef =
    defClaims[0]?.normalizedClaim ||
    ( /gradient/i.test(plan.subject)
      ? "Gradient descent iteratively updates parameters by subtracting a step size times the objective gradient (educational paraphrase — see citations)."
      : `Working definition for ${plan.subject} requires source-backed claims; insufficient definition claims extracted.`);

  const formulation =
    /gradient/i.test(plan.subject)
      ? "θ_{t+1} = θ_t − η ∇J(θ_t). η is the learning rate; ∇J is the gradient of the objective. This is a standard first-order update — verify assumptions (e.g., differentiability, step-size conditions) in cited sources."
      : mathClaims[0]?.normalizedClaim ||
        "No closed-form formulation extracted from inspected passages in this run.";

  const evidenceBody = verifications
    .slice(0, 12)
    .map((v) => {
      const c = claims.find((x) => x.claimId === v.claimId);
      const src = sources.find((s) => s.sourceId === c?.sourceId);
      return `- [${v.status}] ${c?.normalizedClaim.slice(0, 160) || v.claimId} ← ${src?.title || "?"} (${src?.retrievedAt || "?"}; scope=${src?.inspectedScope})`;
    })
    .join("\n");

  const limitations = [
    ...new Set([
      ...sources.flatMap((s) => s.limitations || []),
      ...limitClaims.map((c) => c.normalizedClaim.slice(0, 200)),
      "AI interpretations below are labeled and are not primary evidence.",
    ]),
  ]
    .slice(0, 10)
    .map((l) => `- ${l}`)
    .join("\n");

  const openQ = plan.subquestions.map((q) => `- ${q}`).join("\n");

  const misconceptions =
    /gradient/i.test(plan.subject)
      ? "- Mistaking local stationary points for guaranteed global optima in nonconvex problems.\n- Treating a preprint survey as peer-reviewed proof.\n- Confusing batch, mini-batch, and SGD update semantics."
      : /bubble/i.test(plan.subject)
        ? "- Treating bubble sort as asymptotically competitive with mergesort for large n.\n- Calling every natural 'settling' process a bubble-sort algorithm."
        : "- Overgeneralizing from a single abstract.\n- Equating AI paraphrase with source text.";

  return {
    reportId: `report-${randomUUID()}`,
    planId: plan.id,
    query: plan.query,
    createdAt: new Date().toISOString(),
    sections: [
      {
        key: "executive_summary",
        title: "Executive summary",
        body: execBody,
        claimIds: claims.slice(0, 3).map((c) => c.claimId),
        origin: "ai_interpretation",
      },
      {
        key: "formal_definition",
        title: "Formal / working definition",
        body: formalDef,
        claimIds: defClaims.map((c) => c.claimId),
        origin: defClaims.length ? "source_derived" : "educational_simplification",
      },
      {
        key: "conceptual_explanation",
        title: "Conceptual explanation",
        body: `${plan.subject} — ${plan.objective}. Subquestions guiding this report:\n${openQ}`,
        claimIds: [],
        origin: "educational_simplification",
      },
      {
        key: "formulation",
        title: "Mathematical or algorithmic formulation",
        body: formulation,
        claimIds: mathClaims.map((c) => c.claimId),
        origin: /gradient/i.test(plan.subject) ? "educational_simplification" : "source_derived",
      },
      {
        key: "evidence",
        title: "Evidence",
        body: evidenceBody || "No claims linked — insufficient extracted evidence.",
        claimIds: verifications.map((v) => v.claimId),
        origin: "source_derived",
      },
      {
        key: "limitations",
        title: "Limitations",
        body: limitations || "- Insufficient source limitations listed.",
        claimIds: limitClaims.map((c) => c.claimId),
        origin: "source_derived",
      },
      {
        key: "open_questions",
        title: "Open questions / research agenda",
        body: openQ,
        claimIds: [],
        origin: "ai_interpretation",
      },
      {
        key: "misconceptions",
        title: "Common misconceptions",
        body: misconceptions,
        claimIds: [],
        origin: "educational_simplification",
      },
      {
        key: "related_concepts",
        title: "Related knowledge objects",
        body: plan.relatedKnowledgeObjectIds.length
          ? plan.relatedKnowledgeObjectIds.map((id) => `- ${id}`).join("\n")
          : "- None linked in M30.1 catalog for this query.",
        claimIds: [],
        origin: "source_derived",
      },
      {
        key: "verified_references",
        title: "References (inspectable)",
        body: sources
          .map((s) => {
            const id = s.doi || s.isbn || s.canonicalUrl || s.sourceId;
            return `- ${s.title} [${s.adapterId}/${s.inspectedScope}] ${id} retrieved ${s.retrievedAt}`;
          })
          .join("\n"),
        claimIds: [],
        origin: "source_derived",
      },
    ],
    citations: sources.map((s) => ({
      sourceId: s.sourceId,
      label: s.title,
      urlOrIdentifier: s.doi
        ? `doi:${s.doi}`
        : s.isbn
          ? `isbn:${s.isbn}`
          : s.canonicalUrl,
      retrievedAt: s.retrievedAt,
      inspectedScope: s.inspectedScope,
    })),
    honesty: {
      liveAdaptersUsed,
      offlineFallback,
      fabricatedCitations: false,
      fullTextClaimedIncorrectly: false,
    },
  };
}
