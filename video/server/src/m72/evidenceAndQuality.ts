/**
 * M7.2 Phase F, G & H — Evidence Extraction, Explainable Source Quality Evaluation,
 * Duplicate/Lineage Detection, Claim Linking & Adversarial Citation Validation
 *
 * Non-negotiable honesty invariants:
 * - Never fabricate page numbers, section numbers, quotes, or DOIs.
 * - Never reduce source quality to an opaque numeric score.
 * - MODEL_OUTPUT and ANALOGY are explicitly marked `is_independent_evidence: false`.
 * - Duplicate copies of the same source NEVER count as independent corroboration.
 * - Never mark a claim VERIFIED without adequate independent consulted evidence.
 */

import crypto from "node:crypto";
import { validateDoiReference } from "../m610/securityGuards.js";
import type { M65VerificationStatus } from "../m65/types.js";
import type {
  M72ClaimCategory,
  M72ClaimRecord,
  M72EvidenceItem,
  M72EvidenceType,
  M72SourceQualityEvaluation,
  M72SourceQualityStatus,
  M72SourceRecord,
  ResearchQuestion,
  SourceQualityDimension,
} from "./types.js";

function sha256Hex(s: string): string {
  return crypto.createHash("sha256").update(s).digest("hex");
}

function normalizeTitleKey(title: string): string {
  return title
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function textFingerprint(text: string): string {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 260);
}

// ── Duplicate Source & Content Lineage Detection ───────────────────────────

export function deduplicateSourcesAndDetectLineage(sources: M72SourceRecord[]): {
  sources: M72SourceRecord[];
  duplicate_count: number;
  copied_content_count: number;
} {
  const byDoi = new Map<string, M72SourceRecord>();
  const byTitle = new Map<string, M72SourceRecord>();
  const byContentFp = new Map<string, M72SourceRecord>();

  let duplicateCount = 0;
  let copiedCount = 0;

  const out: M72SourceRecord[] = sources.map((s) => ({ ...s }));

  for (const s of out) {
    const doiKey = s.doi?.toLowerCase().trim() ?? "";
    const titleKey = normalizeTitleKey(s.title);
    const contentFp = s.extracted?.retrieved_content ? textFingerprint(s.extracted.retrieved_content) : "";

    if (doiKey && byDoi.has(doiKey)) {
      const orig = byDoi.get(doiKey)!;
      s.duplicate_of_source_id = orig.source_id;
      s.lineage_note = `Duplicate DOI (${doiKey}) already recorded in ${orig.source_id} (${orig.provider}); excluded from independent corroboration count.`;
      duplicateCount++;
      continue;
    }

    if (titleKey.length > 10 && byTitle.has(titleKey)) {
      const orig = byTitle.get(titleKey)!;
      s.duplicate_of_source_id = orig.source_id;
      s.lineage_note = `Matching title already recorded in ${orig.source_id} (${orig.provider}); treated as duplicate lineage, not independent corroboration.`;
      duplicateCount++;
      continue;
    }

    if (contentFp.length > 80 && byContentFp.has(contentFp)) {
      const orig = byContentFp.get(contentFp)!;
      s.duplicate_of_source_id = orig.source_id;
      s.lineage_note = `Near-identical retrieved text fingerprint matching ${orig.source_id}; detected as copied/republished content rather than independent source.`;
      copiedCount++;
      continue;
    }

    if (doiKey) byDoi.set(doiKey, s);
    if (titleKey.length > 10) byTitle.set(titleKey, s);
    if (contentFp.length > 80) byContentFp.set(contentFp, s);
  }

  return {
    sources: out,
    duplicate_count: duplicateCount,
    copied_content_count: copiedCount,
  };
}

// ── Phase G: Multi-Dimensional Explainable Source Quality Evaluation ───────

export function evaluateSourceQuality(
  source: M72SourceRecord,
  domain: string,
  corroboratingIndependentCount = 0
): M72SourceQualityEvaluation {
  const dimensions: SourceQualityDimension[] = [];
  const unknownDims: string[] = [];
  const limitations: string[] = [];

  // 1. Source origin
  dimensions.push({
    dimension: "source_origin",
    assessment:
      source.source_category === "PRIMARY_SOURCE"
        ? "STRONG"
        : source.source_category === "SECONDARY_SOURCE" || source.source_category === "LOCAL_DOCUMENT"
          ? "MODERATE"
          : source.source_category === "TERTIARY_SOURCE"
            ? "MODERATE"
            : "WEAK",
    evidence_note: `${source.source_category} (${source.source_subtype}) via provider '${source.provider}'.`,
  });

  // 2. Author qualifications
  if (source.authors.length > 0 && !source.authors.includes("Wikipedia contributors")) {
    dimensions.push({
      dimension: "author_qualifications",
      assessment: "MODERATE",
      evidence_note: `Named authors recorded (${source.authors.slice(0, 3).join(", ")}${source.authors.length > 3 ? " et al." : ""}); institutional credentials not externally verified.`,
    });
  } else {
    unknownDims.push("author_qualifications");
    dimensions.push({
      dimension: "author_qualifications",
      assessment: "UNKNOWN",
      evidence_note: "Author credentials unavailable or crowd-edited tertiary article.",
    });
  }

  // 3. Publisher / institution
  if (source.publisher) {
    dimensions.push({
      dimension: "publisher_institution",
      assessment: source.source_category === "TERTIARY_SOURCE" ? "MODERATE" : "STRONG",
      evidence_note: `Publisher/venue: ${source.publisher}.`,
    });
  } else {
    unknownDims.push("publisher_institution");
    dimensions.push({
      dimension: "publisher_institution",
      assessment: "UNKNOWN",
      evidence_note: "Publisher or venue metadata absent.",
    });
  }

  // 4. Peer-review status
  if (source.peer_reviewed === true) {
    dimensions.push({
      dimension: "peer_review_status",
      assessment: "STRONG",
      evidence_note: "Indexed as peer-reviewed scholarly publication (note: peer review does not guarantee infallibility).",
    });
  } else if (source.is_preprint) {
    limitations.push("Preprint: has NOT undergone formal peer review unless published elsewhere.");
    dimensions.push({
      dimension: "peer_review_status",
      assessment: "WEAK",
      evidence_note: "Preprint repository record; not peer-reviewed.",
    });
  } else if (source.source_category === "TERTIARY_SOURCE") {
    limitations.push("Tertiary encyclopedia: useful for terminology orientation, NOT primary scientific proof.");
    dimensions.push({
      dimension: "peer_review_status",
      assessment: "WEAK",
      evidence_note: "Crowd-edited tertiary summary; not formally peer-reviewed.",
    });
  } else {
    unknownDims.push("peer_review_status");
    dimensions.push({
      dimension: "peer_review_status",
      assessment: "UNKNOWN",
      evidence_note: "Peer-review status could not be confirmed from metadata alone.",
    });
  }

  // 5. Publication recency / relevance
  if (source.publication_date) {
    dimensions.push({
      dimension: "publication_recency_relevance",
      assessment: "MODERATE",
      evidence_note: `Publication/revision date recorded: ${source.publication_date} (older foundational works remain valid in ${domain}).`,
    });
  } else {
    unknownDims.push("publication_recency_relevance");
    dimensions.push({
      dimension: "publication_recency_relevance",
      assessment: "UNKNOWN",
      evidence_note: "Publication date missing from metadata.",
    });
  }

  // 6-9. Methodology, Data Availability, Reproducibility, COI (honestly UNKNOWN when full text not retrieved!)
  const fullTextInspected = source.extracted?.inspected_scope === "FULL_TEXT";
  for (const dim of ["methodology_transparency", "data_availability", "reproducibility", "conflicts_of_interest"] as const) {
    unknownDims.push(dim);
    dimensions.push({
      dimension: dim,
      assessment: "UNKNOWN",
      evidence_note: fullTextInspected
        ? `Requires domain expert inspection of full text (${dim} not auto-verified).`
        : `Cannot verify ${dim}: only ${source.extracted?.inspected_scope ?? "METADATA_ONLY"} was retrieved.`,
    });
  }

  // 10. Retractions / corrections
  if (source.retraction_status === "RETRACTED") {
    limitations.push("Source flagged as RETRACTED — unsuitable as primary support.");
    dimensions.push({
      dimension: "retractions_corrections",
      assessment: "CONCERN",
      evidence_note: "Retraction detected.",
    });
  } else {
    unknownDims.push("retractions_corrections");
    dimensions.push({
      dimension: "retractions_corrections",
      assessment: "UNKNOWN",
      evidence_note: "No live Retraction Watch API check performed; retraction status unverified.",
    });
  }

  // 11. Independent corroboration
  dimensions.push({
    dimension: "independent_corroboration",
    assessment:
      corroboratingIndependentCount >= 2 ? "STRONG" : corroboratingIndependentCount === 1 ? "MODERATE" : "UNKNOWN",
    evidence_note:
      corroboratingIndependentCount >= 1
        ? `Cross-checked alongside ${corroboratingIndependentCount} other non-duplicate source(s).`
        : "Not yet independently corroborated by additional sources in this run.",
  });

  // 12. Question applicability
  const hasUsableText = Boolean(source.extracted && source.extracted.retrieved_content.trim().length > 40);
  dimensions.push({
    dimension: "question_applicability",
    assessment:
      source.retrieval_status === "RETRIEVED" || (source.retrieval_status === "PARTIALLY_RETRIEVED" && hasUsableText)
        ? "MODERATE"
        : "WEAK",
    evidence_note: hasUsableText
      ? `Retrieved ${source.extracted!.retrieved_content.length} chars (${source.extracted!.inspected_scope}).`
      : `Retrieval status: ${source.retrieval_status}; insufficient text inspected.`,
  });

  if (!fullTextInspected) {
    limitations.push(
      `Only ${source.extracted?.inspected_scope ?? "METADATA_ONLY"} inspected; full-text methods, equations, and tables were NOT read.`
    );
  }
  if (source.duplicate_of_source_id) {
    limitations.push(`Duplicate/derived lineage of ${source.duplicate_of_source_id}; excluded from independent corroboration.`);
  }
  if (source.extracted?.security_flags?.length) {
    limitations.push(`Untrusted content triggered security sanitization flags: ${source.extracted.security_flags.join(", ")}.`);
  }

  // Transparent categorical status (NEVER one unexplained numeric score)
  let overall: M72SourceQualityStatus;
  if (
    source.retraction_status === "RETRACTED" ||
    source.retrieval_status === "ACCESS_DENIED" ||
    source.retrieval_status === "FAILED" ||
    source.extracted?.completeness_status === "GARBLED"
  ) {
    overall = "UNSUITABLE_SOURCE";
  } else if (source.retrieval_status === "UNAVAILABLE" || source.retrieval_status === "NOT_ATTEMPTED" || !hasUsableText) {
    overall = "UNVERIFIED_SOURCE";
  } else if (
    source.source_category === "PRIMARY_SOURCE" &&
    source.peer_reviewed === true &&
    source.metadata_completeness === "COMPLETE" &&
    fullTextInspected
  ) {
    overall = "HIGH_CONFIDENCE_SOURCE";
  } else if (
    source.source_category === "PRIMARY_SOURCE" ||
    source.source_category === "SECONDARY_SOURCE" ||
    source.source_category === "LOCAL_DOCUMENT"
  ) {
    overall =
      source.peer_reviewed === true &&
      source.metadata_completeness === "COMPLETE" &&
      fullTextInspected
        ? "HIGH_CONFIDENCE_SOURCE"
        : "USEFUL_WITH_LIMITATIONS";
  } else if (source.source_category === "TERTIARY_SOURCE") {
    overall = "USEFUL_WITH_LIMITATIONS";
  } else {
    overall = "WEAK_SOURCE";
  }

  return {
    source_id: source.source_id,
    domain,
    dimensions,
    unknown_dimensions: unknownDims,
    limitations,
    overall_assessment: overall,
    rationale: `Assessed as ${overall} based on origin (${source.source_category}), peer-review (${String(source.peer_reviewed)}), inspection scope (${source.extracted?.inspected_scope ?? "NONE"}), and ${unknownDims.length} unverified dimension(s).`,
  };
}

// ── Phase F: Structured Evidence Extraction (Zero Fabricated Pages/Quotes) ──

function splitCleanSentences(text: string): string[] {
  return text
    .replace(/\s+/g, " ")
    .split(/(?<=[.!?])\s+/)
    .map((s) => s.trim())
    .filter((s) => s.length >= 35 && s.length <= 520);
}

function inferEvidenceType(sentence: string, source: M72SourceRecord): M72EvidenceType {
  const lower = sentence.toLowerCase();
  if (/\btheorem\b|\bproof\b|\bq\.e\.d\b|\blemma\b/.test(lower)) return "MATHEMATICAL_PROOF";
  if (/\bequation\b|\bderiv\w*\b|\bformula\b|\bgradient\b|\bintegral\b|\bseries\b/.test(lower)) return "DERIVATION";
  if (/\bexperiment\w*\b|\bmeasured\b|\bobserved\b|\bspectr\w*\b|\bassay\b/.test(lower)) return "EXPERIMENTAL_RESULT";
  if (/\bdataset\b|\bbenchmark\b|\bcorpus\b/.test(lower)) return "DATASET";
  if (/\banalogy\b|\brubber sheet\b|\blike a\b/.test(lower)) return "ANALOGY";
  if (/\bsimulation output\b|\bmodel predicts\b/.test(lower)) return "MODEL_OUTPUT";
  if (source.source_category === "TERTIARY_SOURCE" || source.source_category === "SECONDARY_SOURCE") {
    return "REVIEW_SYNTHESIS";
  }
  return "EXPERT_INTERPRETATION";
}

export function extractEvidenceFromSource(opts: {
  source: M72SourceRecord;
  researchTaskId: string;
  question: ResearchQuestion;
  topicKeywords: string[];
  maxItems?: number;
}): M72EvidenceItem[] {
  const { source, researchTaskId, question, topicKeywords } = opts;
  const maxItems = opts.maxItems ?? 3;
  if (!source.extracted || !source.extracted.retrieved_content.trim()) return [];
  if (
    source.retrieval_status === "ACCESS_DENIED" ||
    source.retrieval_status === "FAILED" ||
    source.retrieval_status === "UNAVAILABLE" ||
    source.extracted.completeness_status === "GARBLED"
  ) {
    return [];
  }

  const items: M72EvidenceItem[] = [];
  const scope: M72EvidenceItem["evidence_scope"] =
    source.extracted.inspected_scope === "NONE" ? "METADATA_ONLY" : source.extracted.inspected_scope;

  // If real PDF pages exist, preserve exact page numbers (NEVER fabricate page numbers!)
  const chunks: Array<{ text: string; page: number | null; section: string | null }> =
    source.extracted.pages && source.extracted.pages.length > 0
      ? source.extracted.pages.map((p) => ({
          text: p.text,
          page: p.page_number,
          section: `page_${p.page_number}`,
        }))
      : [
          {
            text: source.extracted.retrieved_content,
            page: null,
            section: source.extracted.section_refs[0] ?? null,
          },
        ];

  const kwLower = topicKeywords.map((k) => k.toLowerCase()).filter((k) => k.length >= 3);

  for (const chunk of chunks) {
    const sentences = splitCleanSentences(chunk.text);
    // Prioritize sentences overlapping topic keywords without inventing text
    const ranked = sentences
      .map((s, idx) => {
        const sl = s.toLowerCase();
        const hits = kwLower.reduce((acc, kw) => acc + (sl.includes(kw) ? 1 : 0), 0);
        return { s, idx, hits };
      })
      .sort((a, b) => b.hits - a.hits || a.idx - b.idx);

    for (const r of ranked) {
      if (items.length >= maxItems) break;
      const evType = inferEvidenceType(r.s, source);
      const isIndependent = evType !== "MODEL_OUTPUT" && evType !== "ANALOGY" && !source.duplicate_of_source_id;
      const evId = `ev-${sha256Hex(`${source.source_id}:${r.s}`).slice(0, 12)}`;
      const limitations: string[] = [];
      if (scope === "ABSTRACT_ONLY") {
        limitations.push("Extracted from abstract only; full-text assumptions/methods not inspected.");
      } else if (scope === "PUBLIC_EXCERPT") {
        limitations.push("Extracted from public summary excerpt; verify against primary literature.");
      }
      if (evType === "MODEL_OUTPUT") {
        limitations.push("MODEL_OUTPUT is NOT independent empirical evidence.");
      }
      if (evType === "ANALOGY") {
        limitations.push("ANALOGY is NOT scientific proof.");
      }
      if (source.is_preprint) {
        limitations.push("Source is an unrefereed preprint.");
      }

      items.push({
        evidence_id: evId,
        m65_evidence_id: null,
        source_id: source.source_id,
        research_task_id: researchTaskId,
        related_question_id: question.question_id,
        related_claim_ids: [],
        evidence_type: evType,
        exact_quote_or_paraphrase: r.s,
        is_exact_quote: true,
        page: chunk.page,
        section: chunk.section,
        paragraph: r.idx + 1,
        data_location: chunk.page
          ? `${source.provider}:${source.source_id}#page=${chunk.page}&sentence=${r.idx + 1}`
          : `${source.provider}:${source.source_id}#${chunk.section ?? "extract"}&sentence=${r.idx + 1}`,
        extraction_method: source.extracted.extraction_method,
        content_hash: sha256Hex(r.s),
        evidence_scope: scope,
        is_independent_evidence: isIndependent,
        limitations,
        verification_status:
          isIndependent && source.source_category === "PRIMARY_SOURCE" && source.peer_reviewed === true
            ? "PARTIALLY_VERIFIED"
            : "UNVERIFIED",
      });
    }
    if (items.length >= maxItems) break;
  }

  return items;
}

// ── Phase H: Claim Extraction & Evidence Linking ───────────────────────────

function classifyClaimCategory(text: string, evType: M72EvidenceType): M72ClaimCategory {
  const lower = text.toLowerCase();
  if (evType === "MATHEMATICAL_PROOF" || evType === "DERIVATION" || /\bequation\b|\btheorem\b|\bconverg\w*\b|\bderivative\b/.test(lower)) {
    return "MATHEMATICAL_CLAIM";
  }
  if (/\bapprox\w*\b|\blimit\w*\b|\bassum\w*\b/.test(lower)) return "APPROXIMATION";
  if (/\bcause\w*\b|\binduce\w*\b|\bdrive\w*\b|\blead\w* to\b/.test(lower)) return "CAUSAL_CLAIM";
  if (/\bmeasured\b|\bexperiment\w*\b|\bobserved\b|\bdata\b/.test(lower)) return "EMPIRICAL_CLAIM";
  if (/\bhistor\w*\b|\bcentury\b|\bfirst proposed\b|\bin 19\d\d\b|\bin 18\d\d\b/.test(lower)) return "HISTORICAL_CLAIM";
  if (/\bhypothes\w*\b|\bmay\b|\bmight\b|\bsuggests\b/.test(lower)) return "HYPOTHESIS";
  if (/\bopen question\b|\bremains unknown\b|\bunresolved\b/.test(lower)) return "OPEN_QUESTION";
  if (evType === "ANALOGY" || evType === "EXPERT_INTERPRETATION") return "INTERPRETATION";
  return "ESTABLISHED_FACT";
}

export function extractAndLinkClaims(opts: {
  evidence: M72EvidenceItem[];
  sources: M72SourceRecord[];
  qualityMap: Map<string, M72SourceQualityEvaluation>;
  domain: string;
  concepts: string[];
}): M72ClaimRecord[] {
  const sourceById = new Map(opts.sources.map((s) => [s.source_id, s]));
  const claims: M72ClaimRecord[] = [];
  const seenText = new Set<string>();

  for (const ev of opts.evidence) {
    const key = textFingerprint(ev.exact_quote_or_paraphrase);
    if (seenText.has(key)) continue;
    seenText.add(key);

    const src = sourceById.get(ev.source_id);
    if (!src) continue;
    const qual = opts.qualityMap.get(src.source_id);

    // Find any additional independent evidence items supporting the same question with overlapping key terms
    const evTokens = new Set(
      ev.exact_quote_or_paraphrase
        .toLowerCase()
        .split(/[^a-z0-9]+/)
        .filter((w) => w.length >= 5)
    );
    const corroboratingEv = opts.evidence.filter((other) => {
      if (other.evidence_id === ev.evidence_id) return false;
      if (other.source_id === ev.source_id) return false;
      const otherSrc = sourceById.get(other.source_id);
      if (!otherSrc || otherSrc.duplicate_of_source_id) return false;
      if (!other.is_independent_evidence) return false;
      const otherWords = other.exact_quote_or_paraphrase.toLowerCase().split(/[^a-z0-9]+/);
      const shared = otherWords.filter((w) => evTokens.has(w)).length;
      return shared >= 4;
    });

    const linkedEvidenceIds = [ev.evidence_id, ...corroboratingEv.map((e) => e.evidence_id)];
    const linkedSourceIds = [...new Set([ev.source_id, ...corroboratingEv.map((e) => e.source_id)])];
    const independentSourceIds = linkedSourceIds.filter((sid) => {
      const s = sourceById.get(sid);
      return Boolean(s && !s.duplicate_of_source_id);
    });

    const category = classifyClaimCategory(ev.exact_quote_or_paraphrase, ev.evidence_type);

    // Strict verification policy:
    // - MODEL_OUTPUT / ANALOGY / INTERPRETATION / HYPOTHESIS are NEVER auto-marked VERIFIED.
    // - Single abstract or single tertiary source -> PARTIALLY_VERIFIED or UNVERIFIED (never VERIFIED).
    // - VERIFIED requires >= 2 independent consulted non-weak sources AND not interpretation/hypothesis.
    let status: M65VerificationStatus = "UNVERIFIED";
    if (!ev.is_independent_evidence || qual?.overall_assessment === "UNSUITABLE_SOURCE") {
      status = "UNVERIFIED";
    } else if (
      category === "HYPOTHESIS" ||
      category === "OPEN_QUESTION" ||
      category === "INTERPRETATION"
    ) {
      status = "PARTIALLY_VERIFIED";
    } else if (
      independentSourceIds.length >= 2 &&
      independentSourceIds.some((sid) => {
        const s = sourceById.get(sid);
        return s?.source_category === "PRIMARY_SOURCE" || s?.source_category === "SECONDARY_SOURCE";
      })
    ) {
      status = "VERIFIED";
    } else if (
      qual?.overall_assessment === "HIGH_CONFIDENCE_SOURCE" ||
      qual?.overall_assessment === "USEFUL_WITH_LIMITATIONS"
    ) {
      status = "PARTIALLY_VERIFIED";
    }

    const claimId = `claim-${sha256Hex(`${ev.related_question_id}:${ev.exact_quote_or_paraphrase}`).slice(0, 12)}`;
    ev.related_claim_ids.push(claimId);

    const assumptions: string[] = [];
    if (ev.evidence_scope === "ABSTRACT_ONLY") {
      assumptions.push("Claim extracted from abstract; full-paper experimental/mathematical conditions require full-text review.");
    }
    if (category === "APPROXIMATION" || category === "MODEL_ASSUMPTION") {
      assumptions.push("Holds only within the stated model assumptions and boundary conditions.");
    }

    claims.push({
      claim_id: claimId,
      m65_claim_id: null,
      claim_text: ev.exact_quote_or_paraphrase,
      claim_category: category,
      related_question_id: ev.related_question_id,
      source_ids: linkedSourceIds,
      independent_source_count: independentSourceIds.length,
      evidence_ids: linkedEvidenceIds,
      relevant_concepts: opts.concepts.slice(0, 4),
      domain: opts.domain,
      verification_status: status,
      assumptions,
      limitations: [...new Set([...ev.limitations, ...(qual?.limitations.slice(0, 2) ?? [])])],
      contradictory_claim_ids: [],
      requires_further_research: status !== "VERIFIED",
    });
  }

  return claims;
}

// ── Adversarial Citation Validation ────────────────────────────────────────

export function validateCitationsAgainstSources(opts: {
  claims: M72ClaimRecord[];
  evidence: M72EvidenceItem[];
  sources: M72SourceRecord[];
}): {
  valid: boolean;
  total_citations: number;
  fabricated_or_dangling_citations: string[];
  invalid_dois: string[];
  unretrieved_source_citations: string[];
} {
  const srcById = new Map(opts.sources.map((s) => [s.source_id, s]));
  const evById = new Map(opts.evidence.map((e) => [e.evidence_id, e]));

  const fabricated: string[] = [];
  const invalidDois: string[] = [];
  const unretrieved: string[] = [];
  let total = 0;

  for (const s of opts.sources) {
    if (s.doi && !validateDoiReference(s.doi).valid) {
      invalidDois.push(`${s.source_id}: invalid DOI '${s.doi}'`);
    }
  }

  for (const c of opts.claims) {
    for (const sid of c.source_ids) {
      total++;
      const src = srcById.get(sid);
      if (!src) {
        fabricated.push(`Claim ${c.claim_id} references nonexistent source '${sid}'`);
        continue;
      }
      if (
        src.retrieval_status === "DISCOVERED" ||
        src.retrieval_status === "RETRIEVAL_REQUESTED" ||
        src.retrieval_status === "NOT_ATTEMPTED" ||
        src.retrieval_status === "UNAVAILABLE" ||
        src.retrieval_status === "ACCESS_DENIED" ||
        src.retrieval_status === "FAILED"
      ) {
        unretrieved.push(`Claim ${c.claim_id} cites unretrieved source '${sid}' (${src.retrieval_status})`);
      }
    }
    for (const eid of c.evidence_ids) {
      if (!evById.has(eid)) {
        fabricated.push(`Claim ${c.claim_id} references nonexistent evidence '${eid}'`);
      }
    }
  }

  return {
    valid: fabricated.length === 0 && invalidDois.length === 0 && unretrieved.length === 0,
    total_citations: total,
    fabricated_or_dangling_citations: fabricated,
    invalid_dois: invalidDois,
    unretrieved_source_citations: unretrieved,
  };
}
