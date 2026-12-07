/**
 * M30.1 — concept ↔ asset relevance.
 * Lexical overlap between a VisualConcept and asset metadata (Pexels alt, Pixabay tags,
 * search query). There is NO vision model: method is "lexical_metadata", and thin
 * metadata is reported as uncertain rather than guessed.
 */
import type { AlignmentResult, NarrationSegment, ScoreAssetRelevance } from "./types.js";

/** Shots scoring below this need a replacement asset or a weaker claim. */
export const ALIGNMENT_ACCEPT_THRESHOLD = 0.35;
/** Modifiers matched but the head noun did not: below the accept threshold and the low-confidence floor. */
export const SUBJECT_HEAD_MISSING_CAP = 0.12;

const STOP = new Set([
  "a", "an", "the", "of", "on", "in", "into", "at", "with", "to", "for", "and", "or", "by", "from",
  "up", "near", "over", "under", "next", "close", "is", "are", "its", "their", "his", "her", "this", "that",
  "very", "some", "few", "many", "while", "as", "photo", "image", "stock", "picture", "free",
]);

/** Light English stemmer: plural s/es/ies, -ing, -ed, trailing e. */
export function stemToken(word: string): string {
  let w = String(word ?? "").toLowerCase();
  if (w.length <= 3) return w;
  if (w.length > 4 && w.endsWith("ies")) w = `${w.slice(0, -3)}y`;
  else if (/(sses|ches|shes|xes|zes)$/.test(w)) w = w.slice(0, -2);
  else if (w.endsWith("s") && !/(ss|us|is)$/.test(w)) w = w.slice(0, -1);
  const undouble = (s: string) => (/([b-df-hj-km-rt-z])\1$/.test(s) ? s.slice(0, -1) : s);
  if (w.length > 5 && w.endsWith("ing")) w = undouble(w.slice(0, -3));
  else if (w.length > 4 && w.endsWith("ed") && !w.endsWith("eed")) w = undouble(w.slice(0, -2));
  if (w.length >= 4 && w.endsWith("e") && !w.endsWith("ee")) w = w.slice(0, -1);
  return w;
}

const SYNONYM_GROUPS: string[][] = [
  ["cup", "mug"],
  ["coffee", "latte", "espresso", "cappuccino", "americano"],
  ["money", "cash", "banknote", "currency"],
  ["phone", "smartphone", "mobile", "cellphone", "iphone"],
  ["laptop", "computer", "notebook", "macbook", "pc"],
  ["person", "woman", "man", "people", "girl", "boy", "guy", "lady", "businesswoman", "businessman", "student", "adult", "female", "male", "worker", "employee"],
  ["salary", "wage", "paycheck", "payslip", "payroll", "income"],
  ["envelope", "envelopes"],
  ["takeaway", "takeout"],
  ["receipt", "invoice"],
  ["wallet", "purse"],
  ["hand", "finger", "thumb", "palm"],
  ["street", "road", "sidewalk"],
  ["home", "house", "apartment"],
  ["shop", "store", "shopping"],
  ["buy", "purchase"],
  ["chart", "graph"],
  ["friend", "buddy"],
  ["email", "mail", "inbox"],
  ["sleep", "asleep", "nap"],
];

const SYNONYMS = (() => {
  const map = new Map<string, string>();
  for (const group of SYNONYM_GROUPS) {
    const canon = stemToken(group[0]);
    for (const w of group) map.set(stemToken(w), canon);
  }
  return map;
})();

/** Content tokens: lowercase, stemmed, synonym-canonical, stopwords removed. */
export function alignmentTokens(text: string | undefined): string[] {
  return String(text ?? "")
    .toLowerCase()
    .split(/[^\p{L}\p{N}]+/u)
    .filter((t) => t && !STOP.has(t))
    .map((t) => {
      const s = stemToken(t);
      return SYNONYMS.get(s) ?? s;
    });
}

function containsSeq(hay: string[], needle: string[]): boolean {
  if (!needle.length || needle.length > hay.length) return false;
  outer: for (let i = 0; i + needle.length <= hay.length; i++) {
    for (let k = 0; k < needle.length; k++) if (hay[i + k] !== needle[k]) continue outer;
    return true;
  }
  return false;
}

function round3(n: number): number {
  return Number.isFinite(n) ? Math.round(n * 1000) / 1000 : 0;
}

function band(score: number): AlignmentResult["confidence"] {
  if (score >= 0.6) return "high";
  if (score >= 0.4) return "medium";
  if (score >= 0.25) return "low";
  return "uncertain";
}

/**
 * Score one asset against one concept.
 * Weights: subject 0.55, action 0.2, environment 0.15, query echo 0.1; a missing
 * action/environment moves its weight onto the subject. Metadata hits count 1,
 * hits only in the asset's own search query count 0.3 (circular evidence).
 */
export const scoreAssetRelevance: ScoreAssetRelevance = (concept, asset) => {
  const kind = asset?.kind;
  if (kind === "svg" || kind === "solid_fallback") {
    return { score: 0, method: "none", matchedTerms: [], contradictions: [], confidence: "uncertain", note: `${kind} placeholder; no visual content to align` };
  }
  if (kind === "procedural") {
    return {
      score: 0.5,
      method: "procedural_by_construction",
      matchedTerms: [],
      contradictions: [],
      confidence: "medium",
      note: "procedural visual generated from the concept; relevance assumed by construction, not measured",
    };
  }

  const metaTokens = alignmentTokens(asset?.metadataText);
  const queryTokens = alignmentTokens(asset?.query);
  const queryOnly = metaTokens.length === 0;
  const meta = new Set(queryOnly ? queryTokens : metaTokens);
  const query = new Set(queryOnly ? [] : queryTokens);
  const matched = new Set<string>();

  const coverage = (terms: string[], cap: number, queryCredit: number): number => {
    const unique = [...new Set(terms)];
    if (!unique.length) return 0;
    let hits = 0;
    for (const t of unique) {
      if (meta.has(t)) {
        hits += 1;
        matched.add(t);
      } else if (query.has(t)) hits += queryCredit;
    }
    return Math.min(1, hits / Math.min(unique.length, cap));
  };

  const subj = alignmentTokens(concept?.subject);
  const act = alignmentTokens(concept?.action);
  const env = alignmentTokens(concept?.environment);
  const echoTerms = (concept?.queries ?? []).flatMap((q) => alignmentTokens(q));

  let wS = 0.55;
  const wA = act.length ? 0.2 : 0;
  const wE = env.length ? 0.15 : 0;
  if (!act.length) wS += 0.2;
  if (!env.length) wS += 0.15;

  let score =
    wS * coverage(subj, 3, 0.3) + wA * coverage(act, 2, 0.3) + wE * coverage(env, 2, 0.3) + 0.1 * coverage(echoTerms, 6, 0.5);
  score = Number.isFinite(score) ? Math.max(0, Math.min(1, score)) : 0;

  const contradictions: string[] = [];
  if (!queryOnly) {
    for (const neg of concept?.negativeTerms ?? []) {
      if (containsSeq(metaTokens, alignmentTokens(neg)) && !contradictions.includes(neg)) contradictions.push(neg);
    }
  }

  const notes: string[] = [];
  const personCanon = SYNONYMS.get(stemToken("person"));
  const needsPerson = !queryOnly && subj.includes(personCanon ?? "person") && !meta.has(personCanon ?? "person");
  if (needsPerson && !contradictions.length) {
    score = Math.min(score, SUBJECT_HEAD_MISSING_CAP);
    notes.push("subject is a person but metadata names no person");
  }
  let confidence: AlignmentResult["confidence"];
  if (contradictions.length) {
    score = Math.min(score, 0.15);
    confidence = "low";
    notes.push("metadata names a wrong-sense subject");
  } else if (queryOnly) {
    score = Math.min(score, 0.5);
    confidence = "uncertain";
    notes.push("no asset metadata; scored against the search query only (circular)");
  } else {
    confidence = band(score);
    if (new Set(metaTokens).size < 2) {
      confidence = "uncertain";
      notes.push("low-information metadata");
    }
  }
  if (concept && concept.literal === false) notes.push("symbolic concept; literal match not expected");

  const result: AlignmentResult = {
    score: round3(score),
    method: queryOnly ? "query_only" : "lexical_metadata",
    matchedTerms: [...matched],
    contradictions,
    confidence,
  };
  if (notes.length) result.note = notes.join("; ");
  return result;
};

/** Shots whose planned alignment is contradicted, uncertain, missing or below threshold. */
export function detectMisalignment(
  segments: NarrationSegment[],
  shots: Array<{ shotId: string; segmentId: string; alignment?: AlignmentResult }>
): Array<{ shotId: string; reason: string }> {
  const byId = new Map((segments ?? []).map((s) => [s.segmentId, s]));
  const out: Array<{ shotId: string; reason: string }> = [];
  for (const shot of shots ?? []) {
    const seg = byId.get(shot.segmentId);
    const where = seg ? ` for "${seg.text.slice(0, 60)}"` : "";
    if (!seg) out.push({ shotId: shot.shotId, reason: `unknown segment ${shot.segmentId}` });
    const a = shot.alignment;
    if (!a) {
      out.push({ shotId: shot.shotId, reason: `no alignment computed${where}` });
      continue;
    }
    const score = Number.isFinite(a.score) ? a.score : 0;
    if (a.contradictions?.length) {
      out.push({ shotId: shot.shotId, reason: `contradiction (${a.contradictions.join(", ")})${where}` });
    } else if (score < ALIGNMENT_ACCEPT_THRESHOLD) {
      out.push({ shotId: shot.shotId, reason: `score ${score.toFixed(2)} below ${ALIGNMENT_ACCEPT_THRESHOLD} (${a.method})${where}` });
    } else if (a.confidence === "uncertain") {
      out.push({ shotId: shot.shotId, reason: `uncertain alignment (${a.method})${where}` });
    }
  }
  return out;
}
