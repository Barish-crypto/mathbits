/**
 * OpenAlex Works API — free polite pool, no paid key.
 * Docs: https://docs.openalex.org/
 * Only metadata + abstract_inverted_index reconstruction when present.
 * Never claim full-text inspection.
 */
import { contentHash, isSafeHttpUrl, sanitizeAbstract } from "../security.js";
import type { SourceRecord } from "../types.js";

export const OPENALEX_ADAPTER_ID = "openalex";
const ENDPOINT = "https://api.openalex.org/works";

export interface OpenAlexAdapterOptions {
  fetchImpl?: typeof fetch;
  timeoutMs?: number;
  mailto?: string;
  /** When true, do not hit network — return []. */
  offline?: boolean;
}

function reconstructAbstract(inv: Record<string, number[]> | undefined): string | undefined {
  if (!inv || typeof inv !== "object") return undefined;
  const words: Array<{ w: string; i: number }> = [];
  for (const [w, idxs] of Object.entries(inv)) {
    if (!Array.isArray(idxs)) continue;
    for (const i of idxs) {
      if (typeof i === "number" && Number.isFinite(i)) words.push({ w, i });
    }
  }
  if (!words.length) return undefined;
  words.sort((a, b) => a.i - b.i);
  return words.map((x) => x.w).join(" ");
}

function mapWork(work: Record<string, unknown>, retrievedAt: string): SourceRecord | null {
  const title = String(work.display_name || work.title || "").trim();
  if (!title) return null;
  const id = String(work.id || "").replace("https://openalex.org/", "openalex-") || `openalex-${contentHash(title).slice(0, 12)}`;
  const doiRaw = work.doi ? String(work.doi).replace(/^https?:\/\/doi.org\//i, "") : undefined;
  const pub =
    work.primary_location && typeof work.primary_location === "object"
      ? (work.primary_location as { source?: { display_name?: string } }).source?.display_name
      : undefined;
  const authorships = Array.isArray(work.authorships) ? work.authorships : [];
  const authors = authorships
    .map((a) => {
      const auth = a as { author?: { display_name?: string } };
      return auth.author?.display_name;
    })
    .filter((x): x is string => !!x)
    .slice(0, 12);
  const absRaw = reconstructAbstract(work.abstract_inverted_index as Record<string, number[]> | undefined);
  const abs = absRaw ? sanitizeAbstract(absRaw) : { text: "", flags: [] };
  const landing =
    (work.primary_location as { landing_page_url?: string } | undefined)?.landing_page_url ||
    (doiRaw ? `https://doi.org/${doiRaw}` : undefined);
  const url = isSafeHttpUrl(landing) ? landing : undefined;
  const isOA = Boolean((work.open_access as { is_oa?: boolean } | undefined)?.is_oa);
  const type = String(work.type || "");
  const isPreprint = /preprint|posted-content/i.test(type);
  const year = work.publication_year != null ? String(work.publication_year) : undefined;

  return {
    sourceId: id.startsWith("openalex-") ? id : `openalex-${id}`,
    title,
    authors: authors.length ? authors : undefined,
    publication: pub,
    publicationDate: year,
    retrievedAt,
    sourceType: isPreprint ? "preprint" : "journal_paper",
    canonicalUrl: url,
    doi: doiRaw,
    accessType: isOA ? "open" : "metadata_only",
    sourceStatus: "retrieved",
    contentHash: contentHash(`${title}\n${doiRaw || ""}\n${abs.text}`),
    extractionStatus: abs.text ? "abstract_only" : "metadata_only",
    licenseInformation: isOA ? "OpenAlex OA flag true — still not a full-text license grant to copy the PDF" : undefined,
    retrievalMethod: "openalex_works_search",
    adapterId: OPENALEX_ADAPTER_ID,
    inspectedScope: abs.text ? "abstract" : "metadata",
    abstract: abs.text || undefined,
    excerpts: abs.text
      ? [
          {
            passageId: `${id}-abs`,
            sourceId: id.startsWith("openalex-") ? id : `openalex-${id}`,
            text: abs.text.slice(0, 1200),
            section: "abstract",
            kind: "abstract",
          },
        ]
      : [],
    peerReviewed: isPreprint ? false : null,
    isPreprint,
    limitations: [
      abs.text
        ? "Only OpenAlex abstract/metadata inspected — not the full PDF"
        : "Metadata only — abstract unavailable from OpenAlex for this work",
      "OpenAlex aggregation can lag or misclassify venue metadata",
    ],
  };
}

export async function searchOpenAlex(
  query: string,
  opts: OpenAlexAdapterOptions = {}
): Promise<{ sources: SourceRecord[]; error?: string; live: boolean }> {
  if (opts.offline) return { sources: [], live: false, error: "offline" };
  const mode = (process.env.RESEARCH_LIVE || "1").toLowerCase();
  if (mode === "0" || mode === "off" || mode === "offline") {
    return { sources: [], live: false, error: "RESEARCH_LIVE disabled" };
  }

  const fetchImpl = opts.fetchImpl || fetch;
  const timeoutMs = opts.timeoutMs ?? 12_000;
  const mailto = opts.mailto || process.env.OPENALEX_MAILTO || "ai-knowledge-universe@localhost";
  const url = new URL(ENDPOINT);
  url.searchParams.set("search", query.slice(0, 200));
  url.searchParams.set("per_page", "5");
  url.searchParams.set("mailto", mailto);

  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetchImpl(url.toString(), {
      method: "GET",
      headers: { Accept: "application/json" },
      signal: ctrl.signal,
    });
    if (!res.ok) {
      return { sources: [], live: true, error: `OpenAlex HTTP ${res.status}` };
    }
    const data = (await res.json()) as { results?: Record<string, unknown>[] };
    const retrievedAt = new Date().toISOString();
    const sources = (data.results || [])
      .map((w) => mapWork(w, retrievedAt))
      .filter((x): x is SourceRecord => !!x);
    return { sources, live: true };
  } catch (e) {
    return {
      sources: [],
      live: true,
      error: e instanceof Error ? e.message : String(e),
    };
  } finally {
    clearTimeout(t);
  }
}

/** Test helper — map a fixture work object. */
export function mapOpenAlexFixture(work: Record<string, unknown>): SourceRecord | null {
  return mapWork(work, "2026-12-08T00:00:00.000Z");
}
