/**
 * Controlled ingestion — build DocumentRecords from SourceRecords.
 * Never claim full-document inspection when only abstract/metadata exists.
 */
import { contentHash } from "./security.js";
import type { DocumentRecord, SourceRecord } from "./types.js";

export function ingestSources(sources: SourceRecord[]): DocumentRecord[] {
  const docs: DocumentRecord[] = [];
  for (const s of sources) {
    const parseErrors: string[] = [];
    if (s.inspectedScope === "metadata" && !s.abstract) {
      parseErrors.push("metadata_only_no_abstract");
    }
    if (s.extractionStatus === "failed") parseErrors.push("extraction_failed");
    const passages = s.excerpts || [];
    const completeness = s.extractionStatus;
    if (s.inspectedScope === "full_document") {
      // Defensive: adapters must not set this unless truly true
      parseErrors.push("unexpected_full_document_scope");
    }
    docs.push({
      documentId: `doc-${s.sourceId}`,
      sourceId: s.sourceId,
      format: "json_api",
      contentHash: s.contentHash || contentHash(s.title),
      extractionCompleteness: completeness,
      title: s.title,
      abstract: s.abstract,
      passages,
      parseErrors,
      retrievedAt: s.retrievedAt,
    });
  }
  return docs;
}

export function detectDuplicateSources(sources: SourceRecord[]): string[] {
  const seen = new Set<string>();
  const dups: string[] = [];
  for (const s of sources) {
    const key = (s.doi || s.contentHash || s.title).toLowerCase();
    if (seen.has(key)) dups.push(s.sourceId);
    seen.add(key);
  }
  return dups;
}
