/**
 * Crossref Works API — free polite pool (mailto).
 * https://api.crossref.org/
 * Metadata only unless abstract present in message.
 */
import { contentHash, isSafeHttpUrl, sanitizeAbstract } from "../security.js";
import type { SourceRecord } from "../types.js";

export const CROSSREF_ADAPTER_ID = "crossref";
const ENDPOINT = "https://api.crossref.org/works";

export interface CrossrefAdapterOptions {
  fetchImpl?: typeof fetch;
  timeoutMs?: number;
  mailto?: string;
  offline?: boolean;
}

function mapItem(item: Record<string, unknown>, retrievedAt: string): SourceRecord | null {
  const titleArr = item.title;
  const title = Array.isArray(titleArr) ? String(titleArr[0] || "").trim() : String(titleArr || "").trim();
  if (!title) return null;
  const doi = item.DOI ? String(item.DOI) : undefined;
  const id = doi ? `crossref-${doi}` : `crossref-${contentHash(title).slice(0, 12)}`;
  const authorsRaw = Array.isArray(item.author) ? item.author : [];
  const authors = authorsRaw
    .map((a) => {
      const x = a as { given?: string; family?: string; name?: string };
      if (x.name) return x.name;
      return [x.given, x.family].filter(Boolean).join(" ");
    })
    .filter(Boolean)
    .slice(0, 12);
  const container = Array.isArray(item["container-title"])
    ? String(item["container-title"][0] || "")
    : undefined;
  const created = item.created as { "date-parts"?: number[][] } | undefined;
  const parts = created?.["date-parts"]?.[0];
  const publicationDate = parts?.length ? parts.join("-") : undefined;
  const absRaw = item.abstract ? String(item.abstract).replace(/<[^>]+>/g, " ") : "";
  const abs = absRaw ? sanitizeAbstract(absRaw) : { text: "", flags: [] };
  const url = doi && isSafeHttpUrl(`https://doi.org/${doi}`) ? `https://doi.org/${doi}` : undefined;
  const type = String(item.type || "");
  const isPreprint = /posted-content|preprint/i.test(type);

  return {
    sourceId: id,
    title,
    authors: authors.length ? authors : undefined,
    publication: container || undefined,
    publicationDate,
    retrievedAt,
    sourceType: isPreprint ? "preprint" : type.includes("book") ? "book" : "journal_paper",
    canonicalUrl: url,
    doi,
    accessType: "metadata_only",
    sourceStatus: "retrieved",
    contentHash: contentHash(`${title}\n${doi || ""}\n${abs.text}`),
    extractionStatus: abs.text ? "abstract_only" : "metadata_only",
    retrievalMethod: "crossref_works_search",
    adapterId: CROSSREF_ADAPTER_ID,
    inspectedScope: abs.text ? "abstract" : "metadata",
    abstract: abs.text || undefined,
    excerpts: abs.text
      ? [
          {
            passageId: `${id}-abs`,
            sourceId: id,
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
        ? "Crossref abstract/metadata only — full text not retrieved"
        : "Crossref metadata only — no abstract on this record",
    ],
  };
}

export async function searchCrossref(
  query: string,
  opts: CrossrefAdapterOptions = {}
): Promise<{ sources: SourceRecord[]; error?: string; live: boolean }> {
  if (opts.offline) return { sources: [], live: false, error: "offline" };
  const mode = (process.env.RESEARCH_LIVE || "1").toLowerCase();
  if (mode === "0" || mode === "off" || mode === "offline") {
    return { sources: [], live: false, error: "RESEARCH_LIVE disabled" };
  }

  const fetchImpl = opts.fetchImpl || fetch;
  const timeoutMs = opts.timeoutMs ?? 12_000;
  const mailto = opts.mailto || process.env.CROSSREF_MAILTO || "ai-knowledge-universe@localhost";
  const url = new URL(ENDPOINT);
  url.searchParams.set("query", query.slice(0, 200));
  url.searchParams.set("rows", "5");
  url.searchParams.set("mailto", mailto);

  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetchImpl(url.toString(), {
      method: "GET",
      headers: { Accept: "application/json" },
      signal: ctrl.signal,
    });
    if (!res.ok) return { sources: [], live: true, error: `Crossref HTTP ${res.status}` };
    const data = (await res.json()) as { message?: { items?: Record<string, unknown>[] } };
    const retrievedAt = new Date().toISOString();
    const sources = (data.message?.items || [])
      .map((it) => mapItem(it, retrievedAt))
      .filter((x): x is SourceRecord => !!x);
    return { sources, live: true };
  } catch (e) {
    return { sources: [], live: true, error: e instanceof Error ? e.message : String(e) };
  } finally {
    clearTimeout(t);
  }
}

export function mapCrossrefFixture(item: Record<string, unknown>): SourceRecord | null {
  return mapItem(item, "2026-12-08T00:00:00.000Z");
}
