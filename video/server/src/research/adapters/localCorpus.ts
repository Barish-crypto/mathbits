/**
 * Curated local corpus — offline, $0, no fabricated live citations.
 * Metadata + short excerpts only; textbooks cited by ISBN (no full text).
 */
import { contentHash, sanitizeAbstract, sanitizeUntrustedText } from "../security.js";
import type { SourceRecord } from "../types.js";

export interface LocalCorpusEntry {
  id: string;
  title: string;
  authors: string[];
  publication?: string;
  publicationDate?: string;
  isbn?: string;
  doi?: string;
  canonicalUrl?: string;
  sourceType: SourceRecord["sourceType"];
  peerReviewed?: boolean | null;
  isPreprint?: boolean;
  topics: string[];
  abstract: string;
  excerpts: Array<{ text: string; section?: string; kind: "definition" | "method" | "limitation" | "other" }>;
  licenseInformation: string;
  limitations: string[];
}

/** Deterministic curated entries — not live search results. */
export const LOCAL_CORPUS: readonly LocalCorpusEntry[] = [
  {
    id: "local-clrs-sorting",
    title: "Introduction to Algorithms (CLRS) — sorting fundamentals",
    authors: ["Cormen, T.", "Leiserson, C.", "Rivest, R.", "Stein, C."],
    publication: "MIT Press",
    publicationDate: "2009",
    isbn: "978-0-262-03384-8",
    sourceType: "book",
    peerReviewed: null,
    topics: ["bubble sort", "sorting", "comparison sort", "algorithm"],
    abstract:
      "Textbook treatment of comparison-based sorting, asymptotic analysis, and elementary sorting methods.",
    excerpts: [
      {
        kind: "definition",
        section: "Sorting",
        text: "Comparison sorts order elements using pairwise comparisons and include methods such as insertion sort, heapsort, and mergesort; adjacent-transposition methods are classical teaching examples.",
      },
      {
        kind: "limitation",
        section: "Complexity",
        text: "Many elementary quadratic sorting algorithms are primarily of pedagogical interest for large n compared with O(n log n) comparison sorts.",
      },
    ],
    licenseInformation: "Citation metadata + short paraphrase for teaching; no full-book copy stored",
    limitations: ["Local corpus excerpt — not a page-faithful OCR of CLRS"],
  },
  {
    id: "local-boyd-convex-opt",
    title: "Convex Optimization — gradient methods context",
    authors: ["Boyd, S.", "Vandenberghe, L."],
    publication: "Cambridge University Press",
    publicationDate: "2004",
    isbn: "978-0-521-83378-3",
    canonicalUrl: "https://web.stanford.edu/~boyd/cvxbook/",
    sourceType: "book",
    peerReviewed: null,
    topics: ["gradient descent", "optimization", "convex", "learning rate"],
    abstract:
      "Graduate textbook on convex optimization, including gradient and descent methods for minimizing differentiable functions under convexity assumptions.",
    excerpts: [
      {
        kind: "definition",
        section: "Descent methods",
        text: "A gradient descent iteration updates the decision variable by subtracting a step size times the gradient of the objective, moving locally in a descent direction when the gradient is nonzero.",
      },
      {
        kind: "method",
        section: "Step size",
        text: "Step-size (learning-rate) selection affects convergence; analysis commonly assumes Lipschitz gradients or strong convexity for rate guarantees.",
      },
      {
        kind: "limitation",
        section: "Nonconvex",
        text: "Outside convex settings, gradient methods may converge to stationary points that are local minima or saddle-related points; global optimality is not generally guaranteed.",
      },
    ],
    licenseInformation: "Authors provide a free PDF of the book; we store only short teaching excerpts + metadata",
    limitations: ["Excerpted for pedagogy; consult the book for proofs and full assumptions"],
  },
  {
    id: "local-ruder-gd-overview",
    title: "An overview of gradient descent optimization algorithms (educational survey)",
    authors: ["Ruder, S."],
    publicationDate: "2016",
    doi: "10.48550/arXiv.1609.04747",
    canonicalUrl: "https://arxiv.org/abs/1609.04747",
    sourceType: "preprint",
    peerReviewed: false,
    isPreprint: true,
    topics: ["gradient descent", "sgd", "mini-batch", "adam", "optimization"],
    abstract:
      "Survey of gradient descent variants used in deep learning, including batch, stochastic, and mini-batch formulations and adaptive methods.",
    excerpts: [
      {
        kind: "definition",
        section: "Gradient descent",
        text: "Batch gradient descent computes the gradient of the cost function w.r.t. the parameters for the entire training dataset; stochastic gradient descent performs updates for each training example; mini-batch uses small batches.",
      },
      {
        kind: "limitation",
        section: "Challenges",
        text: "Challenges include choosing a learning rate, escaping saddle points, and navigating ravines; adaptive methods address some but not all issues.",
      },
    ],
    licenseInformation: "arXiv preprint — not peer-reviewed journal version in this corpus entry",
    limitations: [
      "Preprint / survey — must not be labeled peer-reviewed",
      "Deep-learning practice oriented; not a substitute for convex-opt proofs",
    ],
  },
  {
    id: "local-contested-diet",
    title: "Illustrative contested-topic stub (nutrition headline disagreement)",
    authors: ["Local Corpus Curators"],
    publicationDate: "2020",
    sourceType: "educational_resource",
    peerReviewed: null,
    topics: ["contested scientific topic", "nutrition debate stub"],
    abstract:
      "Stub used only to test contradiction handling: Source A claims X; Source B claims not-X. Not a real nutrition recommendation.",
    excerpts: [
      {
        kind: "other",
        section: "Claim A",
        text: "Stub claim A: Supplement Z reduces fatigue in all adults (unsupported absolute).",
      },
      {
        kind: "other",
        section: "Claim B",
        text: "Stub claim B: Supplement Z does not reduce fatigue in all adults; evidence is population-specific and mixed.",
      },
    ],
    licenseInformation: "Synthetic educational stub for contradiction tests",
    limitations: ["Not real biomedical guidance", "Exists solely for CONTESTED status tests"],
  },
];

export function searchLocalCorpus(query: string, limit = 8): SourceRecord[] {
  const q = query.toLowerCase();
  const terms = q.split(/[^a-z0-9à-ỹ]+/i).filter((t) => t.length > 2);
  const now = new Date().toISOString();
  const scored = LOCAL_CORPUS.map((e) => {
    const hay = `${e.title} ${e.topics.join(" ")} ${e.abstract}`.toLowerCase();
    let score = 0;
    for (const t of terms) if (hay.includes(t)) score += 1;
    for (const topic of e.topics) if (q.includes(topic)) score += 3;
    return { e, score };
  })
    .filter((x) => x.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, limit);

  return scored.map(({ e }) => entryToSource(e, now));
}

export function entryToSource(e: LocalCorpusEntry, retrievedAt = new Date().toISOString()): SourceRecord {
  const abs = sanitizeAbstract(e.abstract);
  const excerpts = e.excerpts.map((x, i) => {
    const s = sanitizeUntrustedText(x.text);
    return {
      passageId: `${e.id}-p${i}`,
      sourceId: e.id,
      text: s.text,
      section: x.section,
      kind: x.kind,
    };
  });
  const hashBase = [e.title, e.abstract, ...e.excerpts.map((x) => x.text)].join("\n");
  return {
    sourceId: e.id,
    title: e.title,
    authors: e.authors,
    publication: e.publication,
    publicationDate: e.publicationDate,
    retrievedAt,
    sourceType: e.sourceType,
    canonicalUrl: e.canonicalUrl,
    doi: e.doi,
    isbn: e.isbn,
    accessType: "local_corpus",
    sourceStatus: "retrieved",
    contentHash: contentHash(hashBase),
    extractionStatus: "passages",
    licenseInformation: e.licenseInformation,
    retrievalMethod: "local_corpus_v1",
    adapterId: "local_corpus",
    inspectedScope: "selected_passages",
    abstract: abs.text,
    excerpts,
    peerReviewed: e.peerReviewed ?? null,
    isPreprint: e.isPreprint === true,
    limitations: e.limitations,
  };
}

export function registerManualSource(input: {
  title: string;
  authors?: string[];
  canonicalUrl?: string;
  doi?: string;
  abstract?: string;
  excerpt?: string;
  sourceType?: SourceRecord["sourceType"];
}): SourceRecord {
  const id = `manual-${contentHash(input.title).slice(0, 12)}`;
  const now = new Date().toISOString();
  const abs = input.abstract ? sanitizeAbstract(input.abstract) : { text: "", flags: [] };
  const excerpts = input.excerpt
    ? [
        {
          passageId: `${id}-p0`,
          sourceId: id,
          text: sanitizeUntrustedText(input.excerpt).text,
          kind: "other" as const,
        },
      ]
    : [];
  return {
    sourceId: id,
    title: input.title.trim(),
    authors: input.authors,
    retrievedAt: now,
    sourceType: input.sourceType || "other",
    canonicalUrl: input.canonicalUrl,
    doi: input.doi,
    accessType: "local_corpus",
    sourceStatus: "manual",
    contentHash: contentHash(`${input.title}\n${abs.text}\n${input.excerpt || ""}`),
    extractionStatus: excerpts.length ? "passages" : abs.text ? "abstract_only" : "metadata_only",
    retrievalMethod: "manual_registration",
    adapterId: "manual",
    inspectedScope: excerpts.length ? "selected_passages" : abs.text ? "abstract" : "metadata",
    abstract: abs.text || undefined,
    excerpts,
    peerReviewed: null,
    limitations: ["Manually registered — verification status must not assume peer review"],
  };
}
