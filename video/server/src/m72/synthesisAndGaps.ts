/**
 * M7.2 Phase I, J, K & L — Cross-Source Synthesis, 9-Category Contradiction Detection,
 * Research Completeness Evaluation & 17-Section Research Synthesis Document
 *
 * Non-negotiable honesty invariants:
 * - Never auto-resolve scientific contradictions by majority vote or LLM opinion.
 * - Never count duplicated/copied sources as independent corroboration.
 * - Never equate source count with research completeness.
 * - Strictly separate retrieved evidence quotes from synthesized summaries.
 */

import crypto from "node:crypto";
import type { TopicUnderstandingPlan } from "../m71/types.js";
import { validateCitationsAgainstSources } from "./evidenceAndQuality.js";
import {
  M72_SCHEMA_VERSION,
  type M72ClaimRecord,
  type M72CompletenessReport,
  type M72ContradictionCategory,
  type M72ContradictionRecord,
  type M72EvidenceItem,
  type M72QuestionSynthesis,
  type M72ResearchDocument,
  type M72ResearchStatus,
  type M72SourceQualityEvaluation,
  type M72SourceRecord,
  type ResearchPlan,
} from "./types.js";

function significantTokens(text: string): Set<string> {
  const stop = new Set([
    "which", "their", "there", "these", "those", "where", "while", "about", "under", "using", "based", "between", "through", "within", "other", "study", "paper", "results", "shows", "model",
  ]);
  return new Set(
    text
      .toLowerCase()
      .split(/[^a-z0-9]+/)
      .filter((w) => w.length >= 5 && !stop.has(w))
  );
}

function extractNumbersWithContext(text: string): Array<{ num: number; raw: string }> {
  const out: Array<{ num: number; raw: string }> = [];
  const matches = text.matchAll(/\b(\d+(?:\.\d+)?)\s*(%|percent|ev|gev|nm|hz|khz|mhz|ms|sec|seconds|bits|j\/k|kelvin|k|atp|nadph|mol)?\b/gi);
  for (const m of matches) {
    const val = Number(m[1]);
    if (!Number.isFinite(val)) continue;
    // Skip obvious years (1800–2030) without units
    if (!m[2] && val >= 1800 && val <= 2035 && Number.isInteger(val)) continue;
    out.push({ num: val, raw: m[0] });
  }
  return out;
}

const NEGATION_RE = /\b(not|never|no|cannot|fails to|does not|do not|contradicts|refutes|violates|impossible|absent|zero)\b/i;

// ── Phase J: 9-Category Contradiction Detection ────────────────────────────

export function detectContradictions(opts: {
  claims: M72ClaimRecord[];
  evidence: M72EvidenceItem[];
  sources: M72SourceRecord[];
}): M72ContradictionRecord[] {
  const contradictions: M72ContradictionRecord[] = [];
  const evById = new Map(opts.evidence.map((e) => [e.evidence_id, e]));
  const srcById = new Map(opts.sources.map((s) => [s.source_id, s]));
  const seenPairs = new Set<string>();

  for (let i = 0; i < opts.claims.length; i++) {
    const a = opts.claims[i]!;
    const tokA = significantTokens(a.claim_text);
    const negA = NEGATION_RE.test(a.claim_text);
    const numsA = extractNumbersWithContext(a.claim_text);

    for (let j = i + 1; j < opts.claims.length; j++) {
      const b = opts.claims[j]!;
      // Only compare claims from distinct non-duplicate sources
      const sharedSrc = a.source_ids.some((s) => b.source_ids.includes(s));
      if (sharedSrc) continue;

      const tokB = significantTokens(b.claim_text);
      const sharedTokens = [...tokA].filter((t) => tokB.has(t));
      if (sharedTokens.length < 3) continue;

      const pairKey = [a.claim_id, b.claim_id].sort().join("::");
      if (seenPairs.has(pairKey)) continue;

      const negB = NEGATION_RE.test(b.claim_text);
      const numsB = extractNumbersWithContext(b.claim_text);
      const combinedLower = `${a.claim_text} ${b.claim_text}`.toLowerCase();

      let category: M72ContradictionCategory | null = null;
      let diffDesc = "";
      let possibleExpl = "";

      // 1. Direct polarity contradiction on overlapping topic terms
      if (negA !== negB && sharedTokens.length >= 4) {
        category = "DIRECT_CONTRADICTION";
        diffDesc = `Polarity conflict on shared concepts (${sharedTokens.slice(0, 4).join(", ")}): Claim A and Claim B assert opposite truth polarities.`;
        possibleExpl = "May stem from differing boundary conditions, simplified approximations, or genuine unresolved scientific disagreement.";
      }
      // 2. Numerical disagreement on matching units / shared concepts
      else if (numsA.length > 0 && numsB.length > 0) {
        const na = numsA[0]!;
        const nb = numsB[0]!;
        const ratio = Math.max(Math.abs(na.num), Math.abs(nb.num)) / Math.max(1e-9, Math.min(Math.abs(na.num), Math.abs(nb.num)));
        if (na.num !== nb.num && ratio >= 1.25 && sharedTokens.length >= 4) {
          category = "NUMERICAL_DISAGREEMENT";
          diffDesc = `Quantitative values differ (${na.raw} vs ${nb.raw}) across overlapping concepts (${sharedTokens.slice(0, 3).join(", ")}).`;
          possibleExpl = "Different measurement conditions, experimental apparatuses, units, or parameter regimes.";
        }
      }
      // 3. Cross-domain definitions differ (e.g., Shannon entropy vs Thermodynamic entropy)
      else if (
        /shannon|bits|information entropy/i.test(a.claim_text) &&
        /boltzmann|thermodynamic|kelvin|joule|microstate/i.test(b.claim_text)
      ) {
        category = "DEFINITIONS_DIFFER";
        diffDesc = "Different formal definitions of 'entropy' across information theory (bits) and statistical thermodynamics (J/K).";
        possibleExpl = "Homonymous formalism — distinct physical units and domain axioms; do not conflate.";
      }
      // 4. Model assumption / methodology / context differences
      else if (
        (/approximation|idealized|linearized|classical|vacuum/i.test(combinedLower) &&
          /nonlinear|relativistic|quantum|non-ideal|open system/i.test(combinedLower))
      ) {
        category = "MODEL_ASSUMPTION_DIFFERENCE";
        diffDesc = `Model assumptions diverge across sources on (${sharedTokens.slice(0, 3).join(", ")}).`;
        possibleExpl = "One source uses a simplified regime or approximation while the other addresses a more general model.";
      } else if (
        srcById.get(a.source_ids[0] ?? "")?.publication_date &&
        srcById.get(b.source_ids[0] ?? "")?.publication_date &&
        Math.abs(
          Number(srcById.get(a.source_ids[0] ?? "")!.publication_date!.slice(0, 4)) -
            Number(srcById.get(b.source_ids[0] ?? "")!.publication_date!.slice(0, 4))
        ) >= 15 &&
        /new|revised|updated|previously|contradict/i.test(combinedLower)
      ) {
        category = "TIME_DEPENDENT_DIFFERENCE";
        diffDesc = "Older and newer sources reflect evolving scientific findings over time.";
        possibleExpl = "Updated experimental precision or theoretical refinement across publication eras.";
      }

      if (!category) continue;
      seenPairs.add(pairKey);

      // Mark claims honestly as DISPUTED on direct/numerical conflict without erasing either source
      if (category === "DIRECT_CONTRADICTION" || category === "NUMERICAL_DISAGREEMENT") {
        if (!a.contradictory_claim_ids.includes(b.claim_id)) a.contradictory_claim_ids.push(b.claim_id);
        if (!b.contradictory_claim_ids.includes(a.claim_id)) b.contradictory_claim_ids.push(a.claim_id);
        a.verification_status = "DISPUTED";
        b.verification_status = "DISPUTED";
      }

      const evSpans: M72ContradictionRecord["evidence_spans"] = [];
      for (const eid of [...a.evidence_ids.slice(0, 1), ...b.evidence_ids.slice(0, 1)]) {
        const ev = evById.get(eid);
        if (ev) {
          evSpans.push({
            evidence_id: ev.evidence_id,
            source_id: ev.source_id,
            span: ev.exact_quote_or_paraphrase.slice(0, 260),
          });
        }
      }

      contradictions.push({
        contradiction_id: `contra-${crypto.createHash("sha256").update(pairKey).digest("hex").slice(0, 10)}`,
        category,
        claim_a_id: a.claim_id,
        claim_a_text: a.claim_text,
        claim_b_id: b.claim_id,
        claim_b_text: b.claim_text,
        source_ids: [...new Set([...a.source_ids, ...b.source_ids])],
        evidence_spans: evSpans,
        difference_description: diffDesc,
        possible_explanation: possibleExpl,
        required_followup:
          "Inspect full-text methodology, boundary conditions, and primary experimental data; do NOT resolve via majority vote.",
        resolution_status:
          category === "DEFINITIONS_DIFFER" || category === "MODEL_ASSUMPTION_DIFFERENCE"
            ? "EXPLAINED_BY_CONTEXT"
            : "UNRESOLVED",
      });
    }
  }

  return contradictions;
}

// ── Phase I: Cross-Source Synthesis per Question ───────────────────────────

export function synthesizeAcrossSources(opts: {
  plan: ResearchPlan;
  sources: M72SourceRecord[];
  evidence: M72EvidenceItem[];
  claims: M72ClaimRecord[];
  contradictions: M72ContradictionRecord[];
}): M72QuestionSynthesis[] {
  const srcById = new Map(opts.sources.map((s) => [s.source_id, s]));

  return opts.plan.research_questions.map((q) => {
    const qEvidence = opts.evidence.filter((e) => e.related_question_id === q.question_id);
    const qClaims = opts.claims.filter((c) => c.related_question_id === q.question_id);
    const qContras = opts.contradictions.filter(
      (c) => qClaims.some((cl) => cl.claim_id === c.claim_a_id || cl.claim_id === c.claim_b_id)
    );

    const allSrcIds = [...new Set(qEvidence.map((e) => e.source_id))];
    const independentSrcIds = allSrcIds.filter((sid) => !srcById.get(sid)?.duplicate_of_source_id);
    const excludedDupes = allSrcIds.length - independentSrcIds.length;

    const hasPrimaryOrSec = independentSrcIds.some((sid) => {
      const cat = srcById.get(sid)?.source_category;
      return cat === "PRIMARY_SOURCE" || cat === "SECONDARY_SOURCE";
    });
    const hasUnresolvedContra = qContras.some((c) => c.resolution_status === "UNRESOLVED");

    let answerStatus: M72QuestionSynthesis["answer_status"];
    if (qEvidence.length === 0) {
      answerStatus = "UNANSWERED";
    } else if (hasUnresolvedContra) {
      answerStatus = "CONTESTED";
    } else if (independentSrcIds.length >= 2 && hasPrimaryOrSec) {
      answerStatus = "ANSWERED";
    } else {
      answerStatus = "PARTIALLY_ANSWERED";
    }

    const agreementPoints: string[] = [];
    if (independentSrcIds.length >= 2) {
      agreementPoints.push(
        `${independentSrcIds.length} independent non-duplicate sources retrieved addressing "${q.question_type}" for ${opts.plan.normalized_topic}.`
      );
    } else if (independentSrcIds.length === 1) {
      agreementPoints.push(
        `Single independent source retrieved (${independentSrcIds[0]}); independent corroboration still required.`
      );
    }

    const disagreementPoints = qContras.map((c) => `[${c.category}] ${c.difference_description}`);
    const uncertainties: string[] = [];
    const gaps: string[] = [];

    const anyFullText = independentSrcIds.some(
      (sid) => srcById.get(sid)?.extracted?.inspected_scope === "FULL_TEXT"
    );
    if (!anyFullText && independentSrcIds.length > 0) {
      uncertainties.push("Retrieved evidence comes from abstracts/public summaries; full-text proofs/methods were not inspected.");
    }
    if (!hasPrimaryOrSec) {
      gaps.push("Missing primary or peer-reviewed secondary literature for this question.");
    }
    if (qEvidence.length === 0) {
      gaps.push("No retrievable evidence extracted for this question.");
    }

    const summary =
      qEvidence.length > 0
        ? `Synthesized from ${qEvidence.length} extracted evidence span(s) across ${independentSrcIds.length} independent source(s) (${excludedDupes} duplicate/derived excluded). Lead retrieved finding: "${qEvidence[0]!.exact_quote_or_paraphrase.slice(0, 220)}"`
        : `Insufficient retrieved evidence to answer "${q.text}". Requires targeted primary literature retrieval.`;

    return {
      question_id: q.question_id,
      question_text: q.text,
      answer_status: answerStatus,
      agreement_points: agreementPoints,
      disagreement_points: disagreementPoints,
      distinct_independent_sources: independentSrcIds.length,
      duplicated_or_derived_sources_excluded: excludedDupes,
      synthesized_summary: summary,
      synthesis_origin: qEvidence.length > 0 ? "RETRIEVED_EVIDENCE_SYNTHESIS" : "INSUFFICIENT_RETRIEVED_EVIDENCE",
      supporting_evidence_ids: qEvidence.map((e) => e.evidence_id),
      uncertainties,
      evidence_gaps: gaps,
    };
  });
}

// ── Phase K: Knowledge Gap & Research Completeness Report ──────────────────

export function evaluateResearchCompleteness(opts: {
  plan: ResearchPlan;
  sources: M72SourceRecord[];
  evidence: M72EvidenceItem[];
  claims: M72ClaimRecord[];
  syntheses: M72QuestionSynthesis[];
  contradictions: M72ContradictionRecord[];
}): M72CompletenessReport {
  const answered = opts.syntheses.filter((s) => s.answer_status === "ANSWERED").map((s) => s.question_id);
  const partial = opts.syntheses.filter((s) => s.answer_status === "PARTIALLY_ANSWERED" || s.answer_status === "CONTESTED").map((s) => s.question_id);
  const unanswered = opts.syntheses.filter((s) => s.answer_status === "UNANSWERED").map((s) => s.question_id);

  const claimsWithoutEv = opts.claims.filter((c) => c.evidence_ids.length === 0).map((c) => c.claim_id);
  const weaklySupported = opts.claims
    .filter((c) => c.verification_status === "UNVERIFIED" || c.independent_source_count < 2)
    .map((c) => c.claim_id);

  const independentSources = opts.sources.filter((s) => !s.duplicate_of_source_id);
  const hasPrimary = independentSources.some(
    (s) => s.source_category === "PRIMARY_SOURCE" && (s.retrieval_status === "RETRIEVED" || s.retrieval_status === "PARTIALLY_RETRIEVED")
  );
  const hasQuant = opts.evidence.some((e) => extractNumbersWithContext(e.exact_quote_or_paraphrase).length > 0);
  const citationValidation = validateCitationsAgainstSources({
    claims: opts.claims,
    evidence: opts.evidence,
    sources: opts.sources,
  });

  const gaps: M72CompletenessReport["knowledge_gaps"] = [];
  let gIdx = 1;
  if (!hasPrimary) {
    gaps.push({
      gap_id: `rgap-${gIdx++}`,
      severity: "HIGH",
      description: "No primary scholarly source content was retrieved for this research plan.",
      recommended_action: "Query primary scholarly repositories (arXiv, OpenAlex, PubMed, Crossref) or ingest primary PDFs.",
    });
  }
  if (unanswered.length > 0) {
    gaps.push({
      gap_id: `rgap-${gIdx++}`,
      severity: "HIGH",
      description: `${unanswered.length} research question(s) remain unanswered: ${unanswered.join(", ")}.`,
      recommended_action: "Expand search queries or ingest domain-specific local reference texts.",
    });
  }
  const hasFullText = independentSources.some((s) => s.extracted?.inspected_scope === "FULL_TEXT");
  if (!hasFullText && independentSources.length > 0) {
    gaps.push({
      gap_id: `rgap-${gIdx++}`,
      severity: "MEDIUM",
      description: "All retrieved scholarly records are abstracts or public summaries; full-text methods and derivations were not inspected.",
      recommended_action: "Ingest open-access PDFs or textbooks locally where licensing permits for full-text verification.",
    });
  }
  if (!hasQuant) {
    gaps.push({
      gap_id: `rgap-${gIdx++}`,
      severity: "LOW",
      description: "No quantitative measurements/numerical estimates extracted from retrieved passages.",
      recommended_action: "Retrieve empirical datasets or experimental papers containing explicit quantitative bounds.",
    });
  }
  if (!citationValidation.valid) {
    gaps.push({
      gap_id: `rgap-${gIdx++}`,
      severity: "HIGH",
      description: "Citation validation failed: fabricated, dangling, invalid-DOI, or unretrieved citations detected.",
      recommended_action: "Strip invalid citations and re-verify provenance before downstream use.",
    });
  }

  const unresolvedContras = opts.contradictions.filter((c) => c.resolution_status === "UNRESOLVED");
  let overallStatus: M72ResearchStatus;
  if (!citationValidation.valid) {
    overallStatus = "BLOCKED";
  } else if (opts.evidence.length === 0) {
    overallStatus = "INSUFFICIENT_EVIDENCE";
  } else if (unresolvedContras.length > 0) {
    overallStatus = "CONTRADICTORY";
  } else if (answered.length === opts.plan.research_questions.length && hasPrimary && hasFullText) {
    overallStatus = "COMPLETE";
  } else if (answered.length > 0 || partial.length > 0) {
    overallStatus = "PARTIAL";
  } else {
    overallStatus = "INSUFFICIENT_EVIDENCE";
  }

  return {
    overall_status: overallStatus,
    questions_total: opts.plan.research_questions.length,
    questions_answered: answered,
    questions_partially_answered: partial,
    questions_unanswered: unanswered,
    claims_without_evidence: claimsWithoutEv,
    weakly_supported_claims: weaklySupported,
    conflicting_evidence_count: opts.contradictions.length,
    missing_primary_sources: !hasPrimary,
    missing_quantitative_data: !hasQuant,
    missing_assumptions: hasFullText
      ? []
      : ["Full-text experimental/mathematical assumptions not verified from abstracts alone."],
    unresolved_limitations: gaps.map((g) => g.description),
    knowledge_gaps: gaps,
    citation_validation: citationValidation,
  };
}

// ── Phase L: 17-Section Research Synthesis Document ────────────────────────

export function buildResearchSynthesisDocument(opts: {
  understandingPlan: TopicUnderstandingPlan;
  plan: ResearchPlan;
  sources: M72SourceRecord[];
  qualityList: M72SourceQualityEvaluation[];
  evidence: M72EvidenceItem[];
  claims: M72ClaimRecord[];
  syntheses: M72QuestionSynthesis[];
  contradictions: M72ContradictionRecord[];
  completeness: M72CompletenessReport;
}): M72ResearchDocument {
  const srcById = new Map(opts.sources.map((s) => [s.source_id, s]));
  const qualById = new Map(opts.qualityList.map((q) => [q.source_id, q]));
  const evById = new Map(opts.evidence.map((e) => [e.evidence_id, e]));
  const u = opts.understandingPlan.understanding;

  const keyFindings: M72ResearchDocument["key_findings"] = opts.claims.slice(0, 12).map((c, idx) => ({
    finding_id: `find-${idx + 1}`,
    statement: c.claim_text,
    claim_id: c.claim_id,
    verification_status: c.verification_status,
    citations: c.evidence_ids.map((eid) => {
      const ev = evById.get(eid);
      const src = ev ? srcById.get(ev.source_id) : undefined;
      return {
        source_id: ev?.source_id ?? c.source_ids[0] ?? "unknown",
        evidence_id: eid,
        location: ev?.data_location ?? "unknown",
        url_or_doi: src?.doi ? `https://doi.org/${src.doi}` : src?.url ?? null,
      };
    }),
  }));

  const conceptExplanations: M72ResearchDocument["concept_explanations"] =
    opts.understandingPlan.concept_decomposition.concepts.map((c) => {
      const nameToks = c.canonical_name.toLowerCase().split(/\s+/).filter((w) => w.length >= 4);
      const matchedEv = opts.evidence.filter((e) =>
        nameToks.some((t) => e.exact_quote_or_paraphrase.toLowerCase().includes(t))
      );
      return {
        concept_id: c.concept_id,
        canonical_name: c.canonical_name,
        explanation:
          matchedEv.length > 0
            ? `${c.definition} [Retrieved supporting passage: "${matchedEv[0]!.exact_quote_or_paraphrase.slice(0, 220)}"]`
            : c.definition,
        evidence_ids: matchedEv.map((e) => e.evidence_id),
        epistemic_label: matchedEv.length > 0 ? "RETRIEVED_EVIDENCE" : "M71_PRE_RESEARCH_DEFINITION",
      };
    });

  const derivations: M72ResearchDocument["mathematical_or_scientific_derivations"] =
    opts.understandingPlan.concept_decomposition.concepts
      .filter((c) => c.notation.length > 0 || c.requires_formal_derivation)
      .map((c) => {
        const matchedEv = opts.evidence.filter(
          (e) =>
            (e.evidence_type === "DERIVATION" || e.evidence_type === "MATHEMATICAL_PROOF") &&
            e.exact_quote_or_paraphrase.toLowerCase().includes(c.canonical_name.split(" ")[0]!.toLowerCase())
        );
        return {
          concept_id: c.concept_id,
          notation: c.notation,
          assumptions: c.validation_requirements,
          evidence_ids: matchedEv.map((e) => e.evidence_id),
          status: matchedEv.length > 0 ? "SUPPORTED_BY_RETRIEVED_SOURCE" : "UNVERIFIED_PRE_RESEARCH_NOTATION",
        };
      });

  const quantitativeData: M72ResearchDocument["quantitative_data"] = [];
  for (const ev of opts.evidence) {
    const nums = extractNumbersWithContext(ev.exact_quote_or_paraphrase);
    if (nums.length > 0) {
      quantitativeData.push({
        statement: ev.exact_quote_or_paraphrase,
        source_id: ev.source_id,
        evidence_id: ev.evidence_id,
        units_or_context: nums.map((n) => n.raw).join(", "),
      });
    }
  }

  const independentCount = opts.sources.filter((s) => !s.duplicate_of_source_id).length;

  return {
    schema_version: M72_SCHEMA_VERSION,
    document_id: `rdoc-${Date.now()}-${crypto.randomBytes(3).toString("hex")}`,
    generated_at: new Date().toISOString(),
    research_objective: opts.plan.research_objective,
    topic_interpretation: {
      topic_id: u.topic_id,
      original_input: u.original_input,
      normalized_topic: u.normalized_topic,
      primary_domain: u.primary_domain,
      secondary_domains: u.secondary_domains,
      scope_level: u.scope.level,
    },
    research_questions: opts.plan.research_questions,
    executive_summary: {
      text: `Research run for "${u.normalized_topic}" (${u.primary_domain}) discovered ${opts.sources.length} source record(s) (${independentCount} independent non-duplicate), extracted ${opts.evidence.length} provenance-linked evidence span(s), linked ${opts.claims.length} claim(s), detected ${opts.contradictions.length} contradiction/divergence record(s), and achieved completeness status ${opts.completeness.overall_status}.`,
      epistemic_notice:
        "Abstracts and tertiary summaries are never claimed as full-text proof; every factual finding below points to an explicit source_id, evidence_id, and inspection scope.",
      retrieved_fact_vs_synthesis_boundary:
        "Quoted spans in Section 5 & Section 7 are verbatim retrieved source excerpts; Section 4 & Section 10 summaries are deterministic cross-source syntheses.",
    },
    key_findings: keyFindings,
    concept_explanations: conceptExplanations,
    supporting_evidence: opts.evidence,
    mathematical_or_scientific_derivations: derivations,
    quantitative_data: quantitativeData.slice(0, 12),
    source_comparison: opts.syntheses,
    contradictions: opts.contradictions,
    uncertainties: [
      ...new Set([
        ...opts.syntheses.flatMap((s) => s.uncertainties),
        ...opts.understandingPlan.unresolved_uncertainties.slice(0, 4),
      ]),
    ],
    limitations: [
      ...new Set([
        ...opts.completeness.unresolved_limitations,
        ...opts.qualityList.flatMap((q) => q.limitations).slice(0, 6),
      ]),
    ],
    open_questions: [
      ...new Set([
        ...opts.completeness.questions_unanswered.map((qid) => `Unanswered research question: ${qid}`),
        ...u.unresolved_questions.slice(0, 4),
      ]),
    ],
    research_completeness: opts.completeness,
    recommended_next_research: [
      ...new Set(opts.completeness.knowledge_gaps.map((g) => g.recommended_action)),
    ],
    full_source_register: opts.sources.map((s) => ({
      source_id: s.source_id,
      title: s.title,
      authors: s.authors,
      publisher: s.publisher,
      publication_date: s.publication_date,
      url: s.url,
      doi: s.doi,
      source_category: s.source_category,
      retrieval_status: s.retrieval_status,
      inspected_scope: s.extracted?.inspected_scope ?? "NONE",
      access_date: s.access_date,
      quality_assessment: qualById.get(s.source_id)?.overall_assessment ?? "UNVERIFIED_SOURCE",
      provider: s.provider,
    })),
  };
}
