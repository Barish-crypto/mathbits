/**
 * M7.2 Phase D & E — Universal Source Discovery, Real Free Providers & Retrieval Engine
 *
 * Reuses existing `searchOpenAlex` and `searchCrossref` adapters from
 * `server/src/research/adapters/` and adds real free scholarly/open-knowledge
 * providers:
 * - arXiv Atom API (primary preprints — physics, math, CS, AI, bio)
 * - Wikipedia REST / MediaWiki API (tertiary encyclopedic reference — strictly labeled TERTIARY_SOURCE)
 * - PubMed E-utilities (peer-reviewed biomedical literature)
 * - Public HTML retrieval (strictly guarded by M6.10 `validateResearchSourceUrl`)
 * - Local Document & PDF page-level text extraction (built-in `zlib` FlateDecode + PDF text operators)
 *
 * Honesty rules:
 * - Never fabricate sources, URLs, DOIs, titles, authors, or quotations.
 * - Never claim full-text review from metadata or abstracts alone.
 * - If a provider fails or is unavailable/offline, record it honestly without simulating results.
 */

import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";
import { searchCrossref } from "../research/adapters/crossref.js";
import { searchOpenAlex } from "../research/adapters/openAlex.js";
import type { SourceRecord as LegacySourceRecord } from "../research/types.js";
import {
  assertSafeContainedRealpath,
  sanitizeUntrustedResearchContent,
  validateDoiReference,
  validateResearchSourceUrl,
} from "../m610/securityGuards.js";
import type {
  M72RetrievalStatus,
  M72SourceCategory,
  M72SourceRecord,
  ProviderCapabilityRecord,
  RetrievedDocumentExtract,
} from "./types.js";

const UA = "UniversalEducationAI-M72-Research/1.0 (local-educational-research; free-polite-pool)";

function sha256Hex(text: string | Buffer): string {
  return crypto.createHash("sha256").update(text).digest("hex");
}

function decodeXmlEntities(s: string): string {
  return s
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/\s+/g, " ")
    .trim();
}

function mapLegacyToM72(s: LegacySourceRecord, provider: string): M72SourceRecord {
  const now = s.retrievedAt || new Date().toISOString();
  const absRaw = s.abstract ?? s.excerpts?.[0]?.text ?? "";
  const san = absRaw ? sanitizeUntrustedResearchContent(absRaw) : { sanitizedText: "", matchedRuleIds: [] as string[], injectionDetected: false };
  const hasAbstract = san.sanitizedText.trim().length > 20;
  const doiCheck = s.doi ? validateDoiReference(s.doi) : { valid: false };
  const validDoi = doiCheck.valid && s.doi ? s.doi : null;

  const urlCheck = s.canonicalUrl ? validateResearchSourceUrl(s.canonicalUrl) : { valid: false };
  const safeUrl = urlCheck.valid && s.canonicalUrl ? s.canonicalUrl : validDoi ? `https://doi.org/${validDoi}` : null;

  const st = String(s.sourceType);
  const category: M72SourceCategory =
    st === "book" || st === "review"
      ? "SECONDARY_SOURCE"
      : st === "encyclopedia"
        ? "TERTIARY_SOURCE"
        : "PRIMARY_SOURCE";

  const retrievalStatus: M72RetrievalStatus = hasAbstract ? "PARTIALLY_RETRIEVED" : "DISCOVERED";
  const contentHash = sha256Hex(`${s.title}\n${validDoi ?? ""}\n${san.sanitizedText}`);

  const extracted: RetrievedDocumentExtract = {
    raw_source_ref: safeUrl ?? s.sourceId,
    retrieved_content: san.sanitizedText,
    retrieval_timestamp: now,
    content_hash: contentHash,
    extraction_method:
      provider === "openalex"
        ? hasAbstract
          ? "OPENALEX_ABSTRACT_RECONSTRUCTION"
          : "METADATA_ONLY"
        : hasAbstract
          ? "CROSSREF_METADATA_JATS"
          : "METADATA_ONLY",
    inspected_scope: hasAbstract ? "ABSTRACT_ONLY" : "METADATA_ONLY",
    section_refs: hasAbstract ? ["abstract"] : [],
    extraction_warnings: [
      ...(hasAbstract
        ? ["Abstract only retrieved via scholarly API; full-text PDF was NOT inspected."]
        : ["Metadata only retrieved; no abstract available on this record."]),
      ...(san.injectionDetected ? [`Prompt-injection patterns neutralized: ${san.matchedRuleIds.join(", ")}`] : []),
    ],
    completeness_status: hasAbstract ? "PARTIAL" : "METADATA_ONLY",
    security_flags: san.matchedRuleIds,
  };

  const completeness: M72SourceRecord["metadata_completeness"] =
    s.authors?.length && s.publicationDate && (validDoi || safeUrl)
      ? "COMPLETE"
      : s.authors?.length || s.publicationDate
        ? "PARTIAL"
        : "MINIMAL";

  return {
    source_id: s.sourceId,
    m65_source_id: null,
    title: s.title,
    url: safeUrl,
    doi: validDoi,
    authors: s.authors ?? [],
    publisher: s.publication ?? null,
    publication_date: s.publicationDate ?? null,
    source_category: category,
    source_subtype: s.isPreprint ? "preprint" : s.sourceType || "journal_paper",
    language: "en",
    access_date: now,
    retrieval_status: retrievalStatus,
    content_hash: contentHash,
    license_limitations:
      s.licenseInformation ??
      (hasAbstract
        ? "Metadata and abstract retrieved from public scholarly index; full text subject to publisher license."
        : "Metadata only; full text not accessed."),
    provider,
    metadata_completeness: completeness,
    peer_reviewed: s.isPreprint ? false : s.peerReviewed ?? null,
    is_preprint: Boolean(s.isPreprint),
    retraction_status: "UNKNOWN",
    duplicate_of_source_id: null,
    lineage_note: null,
    extracted,
  };
}

// ── Live Free Provider: arXiv Atom API ─────────────────────────────────────

export async function searchArxiv(
  query: string,
  opts: { maxResults?: number; offline?: boolean; fetchImpl?: typeof fetch; timeoutMs?: number } = {}
): Promise<{ sources: M72SourceRecord[]; error?: string; status: ProviderCapabilityRecord["last_status"] }> {
  if (opts.offline) return { sources: [], error: "offline", status: "OFFLINE_SKIPPED" };
  const f = opts.fetchImpl ?? fetch;
  const max = Math.max(1, Math.min(opts.maxResults ?? 3, 6));
  const url = `https://export.arxiv.org/api/query?search_query=all:${encodeURIComponent(query)}&start=0&max_results=${max}`;
  try {
    const res = await f(url, {
      headers: { "User-Agent": UA },
      signal: AbortSignal.timeout(opts.timeoutMs ?? 9000),
    });
    if (res.status === 429) return { sources: [], error: "HTTP 429 rate limited", status: "RATE_LIMITED" };
    if (!res.ok) return { sources: [], error: `HTTP ${res.status}`, status: "UNAVAILABLE" };
    const xml = await res.text();
    const entries = xml.match(/<entry>[\s\S]*?<\/entry>/g) ?? [];
    const now = new Date().toISOString();
    const sources: M72SourceRecord[] = [];

    for (const entry of entries) {
      const idRaw = entry.match(/<id>([\s\S]*?)<\/id>/)?.[1]?.trim() ?? "";
      const titleRaw = entry.match(/<title>([\s\S]*?)<\/title>/)?.[1] ?? "";
      const summaryRaw = entry.match(/<summary>([\s\S]*?)<\/summary>/)?.[1] ?? "";
      const pubRaw = entry.match(/<published>([\s\S]*?)<\/published>/)?.[1]?.trim() ?? null;
      const doiRaw = entry.match(/<arxiv:doi[^>]*>([\s\S]*?)<\/arxiv:doi>/)?.[1]?.trim() ?? null;
      const authorMatches = [...entry.matchAll(/<author>[\s\S]*?<name>([\s\S]*?)<\/name>[\s\S]*?<\/author>/g)];
      const authors = authorMatches.map((m) => decodeXmlEntities(m[1] ?? "")).filter(Boolean).slice(0, 12);

      const title = decodeXmlEntities(titleRaw);
      if (!title) continue;
      const absDecoded = decodeXmlEntities(summaryRaw);
      const san = sanitizeUntrustedResearchContent(absDecoded);
      const arxivId = idRaw.replace(/^https?:\/\/arxiv\.org\/abs\//i, "").trim() || sha256Hex(title).slice(0, 10);
      const canonicalUrl = idRaw.startsWith("http") ? idRaw.replace(/^http:\/\//i, "https://") : `https://arxiv.org/abs/${arxivId}`;
      const doiOk = doiRaw && validateDoiReference(doiRaw).valid ? doiRaw : null;
      const hash = sha256Hex(`${title}\n${arxivId}\n${san.sanitizedText}`);

      sources.push({
        source_id: `arxiv-${arxivId.replace(/[^a-zA-Z0-9._-]/g, "_")}`,
        m65_source_id: null,
        title,
        url: canonicalUrl,
        doi: doiOk,
        authors,
        publisher: "arXiv",
        publication_date: pubRaw ? pubRaw.slice(0, 10) : null,
        source_category: "PRIMARY_SOURCE",
        source_subtype: "preprint",
        language: "en",
        access_date: now,
        retrieval_status: san.sanitizedText.length > 20 ? "PARTIALLY_RETRIEVED" : "DISCOVERED",
        content_hash: hash,
        license_limitations: "arXiv preprint abstract retrieved; preprint is NOT peer-reviewed unless separately published. Full PDF not inspected.",
        provider: "arxiv",
        metadata_completeness: authors.length && pubRaw ? "COMPLETE" : "PARTIAL",
        peer_reviewed: false,
        is_preprint: true,
        retraction_status: "UNKNOWN",
        duplicate_of_source_id: null,
        lineage_note: null,
        extracted: {
          raw_source_ref: canonicalUrl,
          retrieved_content: san.sanitizedText,
          retrieval_timestamp: now,
          content_hash: hash,
          extraction_method: "ARXIV_ATOM_ABSTRACT",
          inspected_scope: san.sanitizedText.length > 20 ? "ABSTRACT_ONLY" : "METADATA_ONLY",
          section_refs: san.sanitizedText.length > 20 ? ["abstract"] : [],
          extraction_warnings: [
            "Preprint abstract only; full PDF text was not extracted.",
            ...(san.injectionDetected ? [`Sanitized flags: ${san.matchedRuleIds.join(", ")}`] : []),
          ],
          completeness_status: san.sanitizedText.length > 20 ? "PARTIAL" : "METADATA_ONLY",
          security_flags: san.matchedRuleIds,
        },
      });
    }
    return { sources, status: "OK" };
  } catch (err) {
    return { sources: [], error: err instanceof Error ? err.message : String(err), status: "UNAVAILABLE" };
  }
}

// ── Live Free Provider: Wikipedia Search + REST Summary (Strictly TERTIARY) ──

export async function searchWikipedia(
  query: string,
  opts: { maxResults?: number; offline?: boolean; fetchImpl?: typeof fetch; timeoutMs?: number } = {}
): Promise<{ sources: M72SourceRecord[]; error?: string; status: ProviderCapabilityRecord["last_status"] }> {
  if (opts.offline) return { sources: [], error: "offline", status: "OFFLINE_SKIPPED" };
  const f = opts.fetchImpl ?? fetch;
  const max = Math.max(1, Math.min(opts.maxResults ?? 2, 4));
  const searchUrl = `https://en.wikipedia.org/w/api.php?action=query&list=search&srsearch=${encodeURIComponent(query)}&srlimit=${max}&format=json`;
  try {
    const sr = await f(searchUrl, {
      headers: { "User-Agent": UA },
      signal: AbortSignal.timeout(opts.timeoutMs ?? 8000),
    });
    if (!sr.ok) return { sources: [], error: `HTTP ${sr.status}`, status: "UNAVAILABLE" };
    const srJson = (await sr.json()) as { query?: { search?: Array<{ title: string; pageid: number; timestamp?: string }> } };
    const hits = srJson.query?.search ?? [];
    const now = new Date().toISOString();
    const sources: M72SourceRecord[] = [];

    for (const h of hits.slice(0, max)) {
      const slug = encodeURIComponent(h.title.replace(/ /g, "_"));
      const sumUrl = `https://en.wikipedia.org/api/rest_v1/page/summary/${slug}`;
      try {
        const sumRes = await f(sumUrl, {
          headers: { "User-Agent": UA },
          signal: AbortSignal.timeout(opts.timeoutMs ?? 8000),
        });
        if (!sumRes.ok) continue;
        const sumJson = (await sumRes.json()) as {
          title?: string;
          extract?: string;
          timestamp?: string;
          content_urls?: { desktop?: { page?: string } };
        };
        const title = sumJson.title || h.title;
        const extractRaw = sumJson.extract || "";
        const san = sanitizeUntrustedResearchContent(extractRaw);
        const pageUrl = sumJson.content_urls?.desktop?.page || `https://en.wikipedia.org/wiki/${slug}`;
        const hash = sha256Hex(`${title}\n${san.sanitizedText}`);

        sources.push({
          source_id: `wikipedia-${h.pageid}`,
          m65_source_id: null,
          title: `${title} — Wikipedia`,
          url: pageUrl,
          doi: null,
          authors: ["Wikipedia contributors"],
          publisher: "Wikimedia Foundation (Wikipedia)",
          publication_date: (sumJson.timestamp || h.timestamp || "").slice(0, 10) || null,
          source_category: "TERTIARY_SOURCE",
          source_subtype: "encyclopedia",
          language: "en",
          access_date: now,
          retrieval_status: san.sanitizedText.length > 20 ? "PARTIALLY_RETRIEVED" : "DISCOVERED",
          content_hash: hash,
          license_limitations: "CC BY-SA 4.0 tertiary encyclopedia summary; NOT a primary peer-reviewed source.",
          provider: "wikipedia",
          metadata_completeness: "PARTIAL",
          peer_reviewed: false,
          is_preprint: false,
          retraction_status: "UNKNOWN",
          duplicate_of_source_id: null,
          lineage_note: null,
          extracted: {
            raw_source_ref: pageUrl,
            retrieved_content: san.sanitizedText,
            retrieval_timestamp: now,
            content_hash: hash,
            extraction_method: "WIKIPEDIA_REST_EXTRACT",
            inspected_scope: san.sanitizedText.length > 20 ? "PUBLIC_EXCERPT" : "METADATA_ONLY",
            section_refs: ["lead_summary"],
            extraction_warnings: [
              "Tertiary encyclopedia lead extract only; must be corroborated with primary/secondary scholarly literature.",
              ...(san.injectionDetected ? [`Sanitized flags: ${san.matchedRuleIds.join(", ")}`] : []),
            ],
            completeness_status: san.sanitizedText.length > 20 ? "PARTIAL" : "METADATA_ONLY",
            security_flags: san.matchedRuleIds,
          },
        });
      } catch {
        /* continue to next hit */
      }
    }
    return { sources, status: "OK" };
  } catch (err) {
    return { sources: [], error: err instanceof Error ? err.message : String(err), status: "UNAVAILABLE" };
  }
}

// ── Live Free Provider: PubMed E-utilities (Biomedical / Life Sciences) ────

export async function searchPubmed(
  query: string,
  opts: { maxResults?: number; offline?: boolean; fetchImpl?: typeof fetch; timeoutMs?: number } = {}
): Promise<{ sources: M72SourceRecord[]; error?: string; status: ProviderCapabilityRecord["last_status"] }> {
  if (opts.offline) return { sources: [], error: "offline", status: "OFFLINE_SKIPPED" };
  const f = opts.fetchImpl ?? fetch;
  const max = Math.max(1, Math.min(opts.maxResults ?? 3, 5));
  const esearchUrl = `https://eutils.ncbi.nlm.nih.gov/entrez/eutils/esearch.fcgi?db=pubmed&term=${encodeURIComponent(query)}&retmax=${max}&retmode=json`;
  try {
    const sr = await f(esearchUrl, {
      headers: { "User-Agent": UA },
      signal: AbortSignal.timeout(opts.timeoutMs ?? 9000),
    });
    if (sr.status === 429) return { sources: [], error: "HTTP 429 rate limited", status: "RATE_LIMITED" };
    if (!sr.ok) return { sources: [], error: `HTTP ${sr.status}`, status: "UNAVAILABLE" };
    const srJson = (await sr.json()) as { esearchresult?: { idlist?: string[] } };
    const ids = srJson.esearchresult?.idlist ?? [];
    if (ids.length === 0) return { sources: [], status: "OK" };

    const efetchUrl = `https://eutils.ncbi.nlm.nih.gov/entrez/eutils/efetch.fcgi?db=pubmed&id=${ids.join(",")}&retmode=xml`;
    const fr = await f(efetchUrl, {
      headers: { "User-Agent": UA },
      signal: AbortSignal.timeout(opts.timeoutMs ?? 9000),
    });
    if (!fr.ok) return { sources: [], error: `efetch HTTP ${fr.status}`, status: "UNAVAILABLE" };
    const xml = await fr.text();
    const articles = xml.match(/<PubmedArticle>[\s\S]*?<\/PubmedArticle>/g) ?? [];
    const now = new Date().toISOString();
    const sources: M72SourceRecord[] = [];

    for (const art of articles) {
      const pmid = art.match(/<PMID[^>]*>(\d+)<\/PMID>/)?.[1] ?? "";
      const title = decodeXmlEntities(art.match(/<ArticleTitle>([\s\S]*?)<\/ArticleTitle>/)?.[1] ?? "");
      if (!pmid || !title) continue;
      const absParts = [...art.matchAll(/<AbstractText[^>]*>([\s\S]*?)<\/AbstractText>/g)].map((m) =>
        decodeXmlEntities(m[1] ?? "")
      );
      const absRaw = absParts.join(" ").trim();
      const san = sanitizeUntrustedResearchContent(absRaw);
      const journal = decodeXmlEntities(art.match(/<Journal>[\s\S]*?<Title>([\s\S]*?)<\/Title>/)?.[1] ?? "") || null;
      const year = art.match(/<PubDate>[\s\S]*?<Year>(\d{4})<\/Year>/)?.[1] ?? null;
      const doiMatch = art.match(/<ArticleId IdType="doi">([\s\S]*?)<\/ArticleId>/)?.[1]?.trim() ?? null;
      const validDoi = doiMatch && validateDoiReference(doiMatch).valid ? doiMatch : null;
      const authorMatches = [...art.matchAll(/<Author[^>]*>[\s\S]*?<LastName>([\s\S]*?)<\/LastName>[\s\S]*?(?:<ForeName>([\s\S]*?)<\/ForeName>)?[\s\S]*?<\/Author>/g)];
      const authors = authorMatches
        .map((m) => [decodeXmlEntities(m[2] ?? ""), decodeXmlEntities(m[1] ?? "")].filter(Boolean).join(" "))
        .filter(Boolean)
        .slice(0, 12);
      const pubUrl = `https://pubmed.ncbi.nlm.nih.gov/${pmid}/`;
      const hash = sha256Hex(`${title}\n${pmid}\n${san.sanitizedText}`);

      sources.push({
        source_id: `pubmed-${pmid}`,
        m65_source_id: null,
        title,
        url: pubUrl,
        doi: validDoi,
        authors,
        publisher: journal ?? "PubMed / NCBI",
        publication_date: year,
        source_category: "PRIMARY_SOURCE",
        source_subtype: "peer_reviewed_journal_article",
        language: "en",
        access_date: now,
        retrieval_status: san.sanitizedText.length > 20 ? "PARTIALLY_RETRIEVED" : "DISCOVERED",
        content_hash: hash,
        license_limitations: "PubMed metadata and abstract retrieved via NCBI E-utilities; full text not retrieved.",
        provider: "pubmed",
        metadata_completeness: authors.length && year ? "COMPLETE" : "PARTIAL",
        peer_reviewed: true,
        is_preprint: false,
        retraction_status: "UNKNOWN",
        duplicate_of_source_id: null,
        lineage_note: null,
        extracted: {
          raw_source_ref: pubUrl,
          retrieved_content: san.sanitizedText,
          retrieval_timestamp: now,
          content_hash: hash,
          extraction_method: "PUBMED_EFETCH_ABSTRACT",
          inspected_scope: san.sanitizedText.length > 20 ? "ABSTRACT_ONLY" : "METADATA_ONLY",
          section_refs: san.sanitizedText.length > 20 ? ["abstract"] : [],
          extraction_warnings: [
            "PubMed abstract only; full article methods/tables not inspected.",
            ...(san.injectionDetected ? [`Sanitized flags: ${san.matchedRuleIds.join(", ")}`] : []),
          ],
          completeness_status: san.sanitizedText.length > 20 ? "PARTIAL" : "METADATA_ONLY",
          security_flags: san.matchedRuleIds,
        },
      });
    }
    return { sources, status: "OK" };
  } catch (err) {
    return { sources: [], error: err instanceof Error ? err.message : String(err), status: "UNAVAILABLE" };
  }
}

// ── Phase E: Guarded Public HTML Retrieval ─────────────────────────────────

export async function retrievePublicHtmlUrl(
  rawUrl: string,
  opts: { fetchImpl?: typeof fetch; timeoutMs?: number; offline?: boolean } = {}
): Promise<M72SourceRecord> {
  const now = new Date().toISOString();
  const check = validateResearchSourceUrl(rawUrl);
  if (!check.valid) {
    return {
      source_id: `web-blocked-${sha256Hex(rawUrl).slice(0, 10)}`,
      m65_source_id: null,
      title: `Blocked URL (${rawUrl.slice(0, 60)})`,
      url: null,
      doi: null,
      authors: [],
      publisher: null,
      publication_date: null,
      source_category: "PUBLIC_WEB_DOCUMENT",
      source_subtype: "web_html",
      language: "en",
      access_date: now,
      retrieval_status: "ACCESS_DENIED",
      content_hash: null,
      license_limitations: `Blocked by M6.10 SSRF URL validator: ${check.reason}`,
      provider: "web_html_public",
      metadata_completeness: "MINIMAL",
      peer_reviewed: null,
      is_preprint: false,
      retraction_status: "UNKNOWN",
      duplicate_of_source_id: null,
      lineage_note: null,
      extracted: null,
    };
  }

  if (opts.offline) {
    return {
      source_id: `web-offline-${sha256Hex(rawUrl).slice(0, 10)}`,
      m65_source_id: null,
      title: rawUrl,
      url: rawUrl,
      doi: null,
      authors: [],
      publisher: null,
      publication_date: null,
      source_category: "PUBLIC_WEB_DOCUMENT",
      source_subtype: "web_html",
      language: "en",
      access_date: now,
      retrieval_status: "NOT_ATTEMPTED",
      content_hash: null,
      license_limitations: "Offline mode enabled; remote HTML fetch skipped.",
      provider: "web_html_public",
      metadata_completeness: "MINIMAL",
      peer_reviewed: null,
      is_preprint: false,
      retraction_status: "UNKNOWN",
      duplicate_of_source_id: null,
      lineage_note: null,
      extracted: null,
    };
  }

  const f = opts.fetchImpl ?? fetch;
  try {
    const res = await f(rawUrl, {
      headers: { "User-Agent": UA, Accept: "text/html,text/plain;q=0.9" },
      signal: AbortSignal.timeout(opts.timeoutMs ?? 8000),
    });
    if (res.status === 401 || res.status === 403 || res.status === 402) {
      return {
        source_id: `web-denied-${sha256Hex(rawUrl).slice(0, 10)}`,
        m65_source_id: null,
        title: rawUrl,
        url: rawUrl,
        doi: null,
        authors: [],
        publisher: new URL(rawUrl).hostname,
        publication_date: null,
        source_category: "PUBLIC_WEB_DOCUMENT",
        source_subtype: "web_html",
        language: "en",
        access_date: now,
        retrieval_status: "ACCESS_DENIED",
        content_hash: null,
        license_limitations: `HTTP ${res.status} — access denied or paywalled.`,
        provider: "web_html_public",
        metadata_completeness: "MINIMAL",
        peer_reviewed: null,
        is_preprint: false,
        retraction_status: "UNKNOWN",
        duplicate_of_source_id: null,
        lineage_note: null,
        extracted: null,
      };
    }
    if (!res.ok) {
      return {
        source_id: `web-fail-${sha256Hex(rawUrl).slice(0, 10)}`,
        m65_source_id: null,
        title: rawUrl,
        url: rawUrl,
        doi: null,
        authors: [],
        publisher: new URL(rawUrl).hostname,
        publication_date: null,
        source_category: "PUBLIC_WEB_DOCUMENT",
        source_subtype: "web_html",
        language: "en",
        access_date: now,
        retrieval_status: "UNAVAILABLE",
        content_hash: null,
        license_limitations: `HTTP ${res.status} — source unavailable.`,
        provider: "web_html_public",
        metadata_completeness: "MINIMAL",
        peer_reviewed: null,
        is_preprint: false,
        retraction_status: "UNKNOWN",
        duplicate_of_source_id: null,
        lineage_note: null,
        extracted: null,
      };
    }

    const html = await res.text();
    const title =
      decodeXmlEntities(html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1] ?? "") || new URL(rawUrl).hostname;
    const stripped = html
      .replace(/<script[\s\S]*?<\/script>/gi, " ")
      .replace(/<style[\s\S]*?<\/style>/gi, " ")
      .replace(/<[^>]+>/g, " ")
      .replace(/\s+/g, " ")
      .trim()
      .slice(0, 8000);
    const san = sanitizeUntrustedResearchContent(stripped);
    const hash = sha256Hex(san.sanitizedText);

    return {
      source_id: `web-${hash.slice(0, 12)}`,
      m65_source_id: null,
      title,
      url: rawUrl,
      doi: null,
      authors: [],
      publisher: new URL(rawUrl).hostname,
      publication_date: null,
      source_category: "PUBLIC_WEB_DOCUMENT",
      source_subtype: "web_html",
      language: "en",
      access_date: now,
      retrieval_status: san.sanitizedText.length > 40 ? "RETRIEVED" : "PARTIALLY_RETRIEVED",
      content_hash: hash,
      license_limitations: "Public web HTML excerpt; verify authority and license before quoting.",
      provider: "web_html_public",
      metadata_completeness: "MINIMAL",
      peer_reviewed: null,
      is_preprint: false,
      retraction_status: "UNKNOWN",
      duplicate_of_source_id: null,
      lineage_note: null,
      extracted: {
        raw_source_ref: rawUrl,
        retrieved_content: san.sanitizedText,
        retrieval_timestamp: now,
        content_hash: hash,
        extraction_method: "PUBLIC_HTML_TEXT",
        inspected_scope: "PUBLIC_EXCERPT",
        section_refs: ["body_text"],
        extraction_warnings: san.injectionDetected ? [`Prompt-injection neutralized: ${san.matchedRuleIds.join(", ")}`] : [],
        completeness_status: san.sanitizedText.length > 40 ? "PARTIAL" : "EMPTY",
        security_flags: san.matchedRuleIds,
      },
    };
  } catch (err) {
    return {
      source_id: `web-err-${sha256Hex(rawUrl).slice(0, 10)}`,
      m65_source_id: null,
      title: rawUrl,
      url: rawUrl,
      doi: null,
      authors: [],
      publisher: null,
      publication_date: null,
      source_category: "PUBLIC_WEB_DOCUMENT",
      source_subtype: "web_html",
      language: "en",
      access_date: now,
      retrieval_status: "FAILED",
      content_hash: null,
      license_limitations: `Retrieval error: ${err instanceof Error ? err.message : String(err)}`,
      provider: "web_html_public",
      metadata_completeness: "MINIMAL",
      peer_reviewed: null,
      is_preprint: false,
      retraction_status: "UNKNOWN",
      duplicate_of_source_id: null,
      lineage_note: null,
      extracted: null,
    };
  }
}

// ── Phase E: Pure-Node PDF Page-Level Text Extractor + Local Doc Ingestion ──

function unescapePdfString(raw: string): string {
  return raw
    .replace(/\\n/g, "\n")
    .replace(/\\r/g, " ")
    .replace(/\\t/g, " ")
    .replace(/\\\(/g, "(")
    .replace(/\\\)/g, ")")
    .replace(/\\\\/g, "\\");
}

function extractTextOpsFromPdfContent(content: string): string {
  const parts: string[] = [];
  // Match Tj strings: (hello) Tj
  const tjMatches = content.matchAll(/\(([^()\\]*(?:\\.[^()\\]*)*)\)\s*Tj/g);
  for (const m of tjMatches) {
    if (m[1]) parts.push(unescapePdfString(m[1]));
  }
  // Match TJ arrays: [(he) -10 (llo)] TJ
  const arrMatches = content.matchAll(/\[([\s\S]*?)\]\s*TJ/g);
  for (const m of arrMatches) {
    const inner = m[1] ?? "";
    for (const s of inner.matchAll(/\(([^()\\]*(?:\\.[^()\\]*)*)\)/g)) {
      if (s[1]) parts.push(unescapePdfString(s[1]));
    }
  }
  return parts.join(" ").replace(/\s+/g, " ").trim();
}

/**
 * Pure-Node PDF text & page extractor (no paid tools or external binaries needed).
 * Extracts plain & FlateDecode (`zlib`) text streams page-by-page and honestly flags
 * encrypted, scanned, empty, or garbled PDFs without fabricating text.
 */
export function extractPdfTextPages(pdfBuffer: Buffer): {
  pages: Array<{ page_number: number; text: string; warnings: string[] }>;
  warnings: string[];
  completeness: RetrievedDocumentExtract["completeness_status"];
} {
  const latin = pdfBuffer.toString("latin1");
  const warnings: string[] = [];

  if (!latin.startsWith("%PDF-")) {
    return {
      pages: [],
      warnings: ["Invalid PDF header (%PDF- missing)."],
      completeness: "GARBLED",
    };
  }
  if (/\/Encrypt\b/.test(latin)) {
    return {
      pages: [],
      warnings: ["PDF is encrypted (/Encrypt dictionary present); text extraction blocked without password."],
      completeness: "EMPTY",
    };
  }

  const streamTexts: string[] = [];
  const streamRegex = /<<([\s\S]*?)>>\s*stream\r?\n([\s\S]*?)\r?\nendstream/g;
  let match: RegExpExecArray | null;
  while ((match = streamRegex.exec(latin)) !== null) {
    const dict = match[1] ?? "";
    const rawStream = match[2] ?? "";
    let decoded = rawStream;
    if (/\/FlateDecode\b/.test(dict)) {
      try {
        decoded = zlib.inflateSync(Buffer.from(rawStream, "latin1")).toString("latin1");
      } catch {
        warnings.push("Failed to decompress one FlateDecode stream; marked partial.");
        continue;
      }
    }
    const text = extractTextOpsFromPdfContent(decoded);
    if (text.length > 0) streamTexts.push(text);
  }

  // Fallback for uncompressed inline BT..ET blocks outside standard stream blocks
  if (streamTexts.length === 0) {
    const btText = extractTextOpsFromPdfContent(latin);
    if (btText.length > 0) streamTexts.push(btText);
  }

  if (streamTexts.length === 0) {
    warnings.push("No extractable PDF text operators found (document may be scanned image-only or use unsupported font encodings).");
    return { pages: [], warnings, completeness: "EMPTY" };
  }

  const pages = streamTexts.map((t, idx) => {
    const nonPrintableRatio = (t.match(/[^\x20-\x7E\u00A0-\uFFFF]/g)?.length ?? 0) / Math.max(1, t.length);
    const pageWarnings: string[] = [];
    if (nonPrintableRatio > 0.25) {
      pageWarnings.push("High non-printable character ratio; extracted text may be garbled.");
    }
    return {
      page_number: idx + 1,
      text: t,
      warnings: pageWarnings,
    };
  });

  const anyGarbled = pages.some((p) => p.warnings.length > 0);
  const completeness: RetrievedDocumentExtract["completeness_status"] = anyGarbled
    ? "GARBLED"
    : warnings.length > 0
      ? "PARTIAL"
      : "COMPLETE";

  return { pages, warnings, completeness };
}

export function ingestLocalDocument(
  filePath: string,
  allowedRootDir: string
): M72SourceRecord {
  const now = new Date().toISOString();
  const resolvedCandidate = path.resolve(filePath);
  const resolvedRoot = path.resolve(allowedRootDir);
  if (!fs.existsSync(resolvedCandidate)) {
    // Still guard obvious path-traversal attempts outside allowedRootDir before reporting UNAVAILABLE
    const rel = path.relative(resolvedRoot, resolvedCandidate);
    if (rel.startsWith("..") || path.isAbsolute(rel)) {
      return {
        source_id: `local-denied-${sha256Hex(filePath).slice(0, 10)}`,
        m65_source_id: null,
        title: path.basename(filePath),
        url: null,
        doi: null,
        authors: [],
        publisher: "Local Filesystem",
        publication_date: null,
        source_category: "LOCAL_DOCUMENT",
        source_subtype: "local_file",
        language: "en",
        access_date: now,
        retrieval_status: "ACCESS_DENIED",
        content_hash: null,
        license_limitations: "Blocked by M6.10 path containment guard: target outside allowed root",
        provider: "local_documents",
        metadata_completeness: "MINIMAL",
        peer_reviewed: null,
        is_preprint: false,
        retraction_status: "UNKNOWN",
        duplicate_of_source_id: null,
        lineage_note: null,
        extracted: null,
      };
    }
    return {
      source_id: `local-missing-${sha256Hex(resolvedCandidate).slice(0, 10)}`,
      m65_source_id: null,
      title: path.basename(resolvedCandidate),
      url: null,
      doi: null,
      authors: [],
      publisher: "Local Filesystem",
      publication_date: null,
      source_category: "LOCAL_DOCUMENT",
      source_subtype: "local_file",
      language: "en",
      access_date: now,
      retrieval_status: "UNAVAILABLE",
      content_hash: null,
      license_limitations: "Local file not found",
      provider: "local_documents",
      metadata_completeness: "MINIMAL",
      peer_reviewed: null,
      is_preprint: false,
      retraction_status: "UNKNOWN",
      duplicate_of_source_id: null,
      lineage_note: null,
      extracted: null,
    };
  }

  const safe = assertSafeContainedRealpath(resolvedCandidate, [resolvedRoot]);
  if (!safe.safe || !safe.resolvedRealpath) {
    return {
      source_id: `local-denied-${sha256Hex(filePath).slice(0, 10)}`,
      m65_source_id: null,
      title: path.basename(filePath),
      url: null,
      doi: null,
      authors: [],
      publisher: "Local Filesystem",
      publication_date: null,
      source_category: "LOCAL_DOCUMENT",
      source_subtype: "local_file",
      language: "en",
      access_date: now,
      retrieval_status: "ACCESS_DENIED",
      content_hash: null,
      license_limitations: `Blocked by M6.10 path containment guard: ${safe.reason}`,
      provider: "local_documents",
      metadata_completeness: "MINIMAL",
      peer_reviewed: null,
      is_preprint: false,
      retraction_status: "UNKNOWN",
      duplicate_of_source_id: null,
      lineage_note: null,
      extracted: null,
    };
  }

  const absPath = safe.resolvedRealpath;
  if (!fs.existsSync(absPath)) {
    return {
      source_id: `local-missing-${sha256Hex(absPath).slice(0, 10)}`,
      m65_source_id: null,
      title: path.basename(absPath),
      url: null,
      doi: null,
      authors: [],
      publisher: "Local Filesystem",
      publication_date: null,
      source_category: "LOCAL_DOCUMENT",
      source_subtype: "local_file",
      language: "en",
      access_date: now,
      retrieval_status: "UNAVAILABLE",
      content_hash: null,
      license_limitations: "Local file not found.",
      provider: "local_documents",
      metadata_completeness: "MINIMAL",
      peer_reviewed: null,
      is_preprint: false,
      retraction_status: "UNKNOWN",
      duplicate_of_source_id: null,
      lineage_note: null,
      extracted: null,
    };
  }

  const rawBuf = fs.readFileSync(absPath);
  const fileHash = sha256Hex(rawBuf);
  const ext = path.extname(absPath).toLowerCase();

  if (ext === ".pdf") {
    const pdfRes = extractPdfTextPages(rawBuf);
    const joined = pdfRes.pages.map((p) => p.text).join("\n\n");
    const san = sanitizeUntrustedResearchContent(joined);
    const retrievalStatus: M72RetrievalStatus =
      pdfRes.completeness === "COMPLETE"
        ? "RETRIEVED"
        : pdfRes.completeness === "PARTIAL" || pdfRes.completeness === "GARBLED"
          ? "PARTIALLY_RETRIEVED"
          : "FAILED";

    return {
      source_id: `local-pdf-${fileHash.slice(0, 12)}`,
      m65_source_id: null,
      title: path.basename(absPath),
      url: null,
      doi: null,
      authors: [],
      publisher: "Local Document Corpus",
      publication_date: fs.statSync(absPath).mtime.toISOString().slice(0, 10),
      source_category: "LOCAL_DOCUMENT",
      source_subtype: "local_pdf",
      language: "en",
      access_date: now,
      retrieval_status: retrievalStatus,
      content_hash: fileHash,
      license_limitations: "User-supplied local PDF document; verify external copyright before distribution.",
      provider: "local_documents",
      metadata_completeness: "PARTIAL",
      peer_reviewed: null,
      is_preprint: false,
      retraction_status: "UNKNOWN",
      duplicate_of_source_id: null,
      lineage_note: null,
      extracted: {
        raw_source_ref: path.basename(absPath),
        retrieved_content: san.sanitizedText,
        retrieval_timestamp: now,
        content_hash: fileHash,
        extraction_method: "LOCAL_PDF_STREAM_EXTRACT",
        inspected_scope: pdfRes.pages.length > 0 ? "FULL_TEXT" : "NONE",
        page_count: pdfRes.pages.length,
        pages: pdfRes.pages.map((p) => ({
          page_number: p.page_number,
          text: sanitizeUntrustedResearchContent(p.text).sanitizedText,
          warnings: p.warnings,
        })),
        section_refs: pdfRes.pages.map((p) => `page_${p.page_number}`),
        extraction_warnings: [
          ...pdfRes.warnings,
          ...(san.injectionDetected ? [`Prompt-injection neutralized: ${san.matchedRuleIds.join(", ")}`] : []),
        ],
        completeness_status: pdfRes.completeness,
        security_flags: san.matchedRuleIds,
      },
    };
  }

  // Plain text / Markdown / JSON local document
  const textRaw = rawBuf.toString("utf8");
  const san = sanitizeUntrustedResearchContent(textRaw);
  return {
    source_id: `local-doc-${fileHash.slice(0, 12)}`,
    m65_source_id: null,
    title: path.basename(absPath),
    url: null,
    doi: null,
    authors: [],
    publisher: "Local Document Corpus",
    publication_date: fs.statSync(absPath).mtime.toISOString().slice(0, 10),
    source_category: "LOCAL_DOCUMENT",
    source_subtype: ext.replace(".", "") || "text",
    language: "en",
    access_date: now,
    retrieval_status: san.sanitizedText.trim().length > 0 ? "RETRIEVED" : "PARTIALLY_RETRIEVED",
    content_hash: fileHash,
    license_limitations: "Local workspace document.",
    provider: "local_documents",
    metadata_completeness: "PARTIAL",
    peer_reviewed: null,
    is_preprint: false,
    retraction_status: "UNKNOWN",
    duplicate_of_source_id: null,
    lineage_note: null,
    extracted: {
      raw_source_ref: path.basename(absPath),
      retrieved_content: san.sanitizedText.slice(0, 20_000),
      retrieval_timestamp: now,
      content_hash: fileHash,
      extraction_method: "LOCAL_TEXT_FILE",
      inspected_scope: "FULL_TEXT",
      section_refs: ["full_document"],
      extraction_warnings: san.injectionDetected ? [`Prompt-injection neutralized: ${san.matchedRuleIds.join(", ")}`] : [],
      completeness_status: san.sanitizedText.trim().length > 0 ? "COMPLETE" : "EMPTY",
      security_flags: san.matchedRuleIds,
    },
  };
}

// ── Extensible Provider Registry ───────────────────────────────────────────

export type CustomProviderFn = (
  query: string,
  opts: { maxResults: number; offline: boolean; fetchImpl?: typeof fetch }
) => Promise<{ sources: M72SourceRecord[]; error?: string; status: ProviderCapabilityRecord["last_status"] }>;

const CUSTOM_PROVIDERS = new Map<string, { meta: ProviderCapabilityRecord; fn: CustomProviderFn }>();

export function registerResearchProvider(meta: ProviderCapabilityRecord, fn: CustomProviderFn): void {
  CUSTOM_PROVIDERS.set(meta.provider_id, { meta, fn });
}

export function listBuiltinResearchProviders(): ProviderCapabilityRecord[] {
  const builtins: ProviderCapabilityRecord[] = [
    {
      provider_id: "openalex",
      name: "OpenAlex Works API",
      source_category: "PRIMARY_SOURCE",
      paid: false,
      available: true,
      supports_full_text: false,
      rate_limit_note: "Free polite pool; returns metadata + inverted-index abstracts (not full PDF).",
      supported_domains: ["all"],
      last_status: "NOT_PROBED",
    },
    {
      provider_id: "crossref",
      name: "Crossref Works API",
      source_category: "PRIMARY_SOURCE",
      paid: false,
      available: true,
      supports_full_text: false,
      rate_limit_note: "Free polite pool; returns authoritative DOIs, metadata & optional JATS abstracts.",
      supported_domains: ["all"],
      last_status: "NOT_PROBED",
    },
    {
      provider_id: "arxiv",
      name: "arXiv Atom API",
      source_category: "PRIMARY_SOURCE",
      paid: false,
      available: true,
      supports_full_text: false,
      rate_limit_note: "Free public preprint API; preprints are NOT peer-reviewed.",
      supported_domains: ["mathematics", "physics", "computer_science", "artificial_intelligence", "astronomy", "biology"],
      last_status: "NOT_PROBED",
    },
    {
      provider_id: "pubmed",
      name: "PubMed NCBI E-utilities",
      source_category: "PRIMARY_SOURCE",
      paid: false,
      available: true,
      supports_full_text: false,
      rate_limit_note: "Free NCBI E-utilities (3 req/s without key); abstracts & peer-reviewed biomedical metadata.",
      supported_domains: ["biology", "chemistry", "neuroscience", "interdisciplinary"],
      last_status: "NOT_PROBED",
    },
    {
      provider_id: "wikipedia",
      name: "Wikipedia REST / MediaWiki API",
      source_category: "TERTIARY_SOURCE",
      paid: false,
      available: true,
      supports_full_text: false,
      rate_limit_note: "Free CC BY-SA tertiary encyclopedia summary; must be corroborated with primary/secondary sources.",
      supported_domains: ["all"],
      last_status: "NOT_PROBED",
    },
    {
      provider_id: "local_documents",
      name: "Local Document & PDF Page Extractor",
      source_category: "LOCAL_DOCUMENT",
      paid: false,
      available: true,
      supports_full_text: true,
      rate_limit_note: "Local FS only; path-containment guarded via M6.10; pure-Node PDF stream extraction.",
      supported_domains: ["all"],
      last_status: "OK",
    },
    {
      provider_id: "web_html_public",
      name: "SSRF-Guarded Public HTML Retriever",
      source_category: "PUBLIC_WEB_DOCUMENT",
      paid: false,
      available: true,
      supports_full_text: true,
      rate_limit_note: "Public HTTP(S) only; private IPs/localhost blocked; paywalls marked ACCESS_DENIED.",
      supported_domains: ["all"],
      last_status: "NOT_PROBED",
    },
  ];
  for (const c of CUSTOM_PROVIDERS.values()) builtins.push({ ...c.meta });
  return builtins;
}

/**
 * Execute discovery against requested providers with honest error & availability tracking.
 */
export async function queryResearchProvider(
  providerId: string,
  query: string,
  opts: { maxResults?: number; offline?: boolean; fetchImpl?: typeof fetch; timeoutMs?: number } = {}
): Promise<{
  provider: ProviderCapabilityRecord;
  sources: M72SourceRecord[];
}> {
  const max = Math.max(1, Math.min(opts.maxResults ?? 3, 6));
  const offline = Boolean(opts.offline);
  const baseMeta =
    listBuiltinResearchProviders().find((p) => p.provider_id === providerId) ?? {
      provider_id: providerId,
      name: providerId,
      source_category: "PRIMARY_SOURCE" as M72SourceCategory,
      paid: false,
      available: false,
      supports_full_text: false,
      rate_limit_note: "Unknown provider",
      supported_domains: [],
      last_status: "UNAVAILABLE" as const,
    };

  if (CUSTOM_PROVIDERS.has(providerId)) {
    const custom = CUSTOM_PROVIDERS.get(providerId)!;
    const res = await custom.fn(query, { maxResults: max, offline, fetchImpl: opts.fetchImpl });
    return {
      provider: { ...custom.meta, available: res.status === "OK", last_status: res.status, last_error: res.error },
      sources: res.sources.slice(0, max),
    };
  }

  if (providerId === "openalex") {
    const res = await searchOpenAlex(query, { offline, fetchImpl: opts.fetchImpl, timeoutMs: opts.timeoutMs ?? 9000 });
    return {
      provider: {
        ...baseMeta,
        available: !res.error,
        last_status: offline ? "OFFLINE_SKIPPED" : res.error ? "UNAVAILABLE" : "OK",
        last_error: res.error,
      },
      sources: res.sources.slice(0, max).map((s) => mapLegacyToM72(s, "openalex")),
    };
  }

  if (providerId === "crossref") {
    const res = await searchCrossref(query, { offline, fetchImpl: opts.fetchImpl, timeoutMs: opts.timeoutMs ?? 9000 });
    return {
      provider: {
        ...baseMeta,
        available: !res.error,
        last_status: offline ? "OFFLINE_SKIPPED" : res.error ? "UNAVAILABLE" : "OK",
        last_error: res.error,
      },
      sources: res.sources.slice(0, max).map((s) => mapLegacyToM72(s, "crossref")),
    };
  }

  if (providerId === "arxiv") {
    const res = await searchArxiv(query, { maxResults: max, offline, fetchImpl: opts.fetchImpl, timeoutMs: opts.timeoutMs });
    return {
      provider: { ...baseMeta, available: res.status === "OK", last_status: res.status, last_error: res.error },
      sources: res.sources,
    };
  }

  if (providerId === "pubmed") {
    const res = await searchPubmed(query, { maxResults: max, offline, fetchImpl: opts.fetchImpl, timeoutMs: opts.timeoutMs });
    return {
      provider: { ...baseMeta, available: res.status === "OK", last_status: res.status, last_error: res.error },
      sources: res.sources,
    };
  }

  if (providerId === "wikipedia") {
    const res = await searchWikipedia(query, { maxResults: Math.min(max, 2), offline, fetchImpl: opts.fetchImpl, timeoutMs: opts.timeoutMs });
    return {
      provider: { ...baseMeta, available: res.status === "OK", last_status: res.status, last_error: res.error },
      sources: res.sources,
    };
  }

  return {
    provider: { ...baseMeta, available: false, last_status: "UNAVAILABLE", last_error: `Unsupported provider: ${providerId}` },
    sources: [],
  };
}
