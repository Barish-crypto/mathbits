import crypto from "node:crypto";
import type { SourceRecord, SourceType } from "../types.js";
import type { KnowledgeStore } from "../store.js";

export class SourceError extends Error {
  constructor(message: string, public code: string) {
    super(message);
    this.name = "SourceError";
  }
}

export function normalizeDoi(doi: string | null | undefined): string | null {
  if (!doi) return null;
  const t = doi.trim().replace(/^https?:\/\/(dx\.)?doi\.org\//i, "");
  if (!t) return null;
  if (/^10\.\d{4,9}\/\S+$/i.test(t)) return t.toLowerCase();
  throw new SourceError(`Invalid DOI format: ${doi}`, "DOI");
}

export function normalizeUrl(url: string | null | undefined): string | null {
  if (!url) return null;
  try {
    const u = new URL(url.trim());
    if (!/^https?:$/i.test(u.protocol)) throw new Error("bad proto");
    return u.toString();
  } catch {
    throw new SourceError(`Invalid URL: ${url}`, "URL");
  }
}

export function registerSource(
  store: KnowledgeStore,
  input: {
    title: string;
    authors?: string[];
    publication?: string | null;
    publication_date?: string | null;
    publisher?: string | null;
    doi?: string | null;
    url?: string | null;
    source_type: SourceType;
    retrieved_at?: string | null;
    consulted?: boolean;
    language?: string;
    metadata?: Record<string, unknown>;
    source_version?: string;
  }
): SourceRecord {
  if (!input.title.trim()) throw new SourceError("title required", "SCHEMA");

  const doi = normalizeDoi(input.doi);
  const url = normalizeUrl(input.url);

  // Never invent DOI/URL — empty stays null
  // Duplicate detection
  const dup = store.snapshot.sources.find((s) => {
    if (doi && s.doi && s.doi === doi) return true;
    if (url && s.url && s.url === url) return true;
    if (
      s.title.trim().toLowerCase() === input.title.trim().toLowerCase() &&
      JSON.stringify(s.authors) === JSON.stringify(input.authors || [])
    ) {
      return true;
    }
    return false;
  });
  if (dup) return dup;

  const consulted = input.consulted === true;
  const record: SourceRecord = {
    source_id: `src.${crypto.randomBytes(4).toString("hex")}`,
    title: input.title.trim(),
    authors: input.authors || [],
    publication: input.publication ?? null,
    publication_date: input.publication_date ?? null,
    publisher: input.publisher ?? null,
    doi,
    url,
    source_type: input.source_type,
    retrieved_at: consulted ? input.retrieved_at || new Date().toISOString() : null,
    consulted,
    language: input.language || "en",
    metadata: {
      ...(input.metadata || {}),
      unknown_fields: Object.entries({
        publication: input.publication,
        publication_date: input.publication_date,
        publisher: input.publisher,
        doi,
        url,
      })
        .filter(([, v]) => v == null)
        .map(([k]) => k),
    },
    source_version: input.source_version || "1",
    created_at: new Date().toISOString(),
  };
  store.snapshot.sources.push(record);
  store.touch();
  return record;
}

export function getSource(store: KnowledgeStore, id: string): SourceRecord | undefined {
  return store.snapshot.sources.find((s) => s.source_id === id);
}

export function searchSources(store: KnowledgeStore, q: string): SourceRecord[] {
  const n = q.toLowerCase();
  return store.snapshot.sources.filter(
    (s) =>
      s.title.toLowerCase().includes(n) ||
      s.authors.some((a) => a.toLowerCase().includes(n)) ||
      (s.doi && s.doi.includes(n)) ||
      (s.url && s.url.toLowerCase().includes(n))
  );
}

/** Assert we do not claim consultation unless flagged. */
export function assertConsultedIfClaimed(source: SourceRecord): void {
  if (source.consulted && !source.retrieved_at) {
    throw new SourceError("consulted=true requires retrieved_at", "PROVENANCE");
  }
}
