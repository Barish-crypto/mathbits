# M7.2 — Research Provider Inventory (Live Probed)

**Date:** 2026-12-10  
**Probe Environment:** Local Windows 10 host (`Node v24.22.1`, Python `3.13.14`, built-in `zlib`), zero paid API keys configured.

## 1. Live Provider Reachability & Capability Matrix

| Provider ID | Endpoint / Source | Paid? | Live Probe Status | Latency | Retrieval Scope | Full-Text? | Access / Rate Limitations |
|---|---|---|---|---|---|---|---|
| `openalex` | `https://api.openalex.org/works` (reuses `server/src/research/adapters/openAlex.ts`) | Free | **LIVE (`HTTP 200`)** | 1246 ms | Peer-reviewed & OA works metadata + reconstructed abstracts + DOIs + OA URLs | Abstract / Metadata only (OA PDF URL discovered when open) | Polite pool; no API key required; never claim full-text read from abstract |
| `crossref` | `https://api.crossref.org/works` (reuses `server/src/research/adapters/crossref.ts`) | Free | **LIVE (`HTTP 200`)** | 867 ms | Peer-reviewed journal/book DOIs, authors, publishers, dates, optional JATS abstracts | Metadata / Abstract only | Polite pool; no full text |
| `arxiv` | `https://export.arxiv.org/api/query` (new M7.2 adapter) | Free | **LIVE (`HTTP 200`)** | 811 ms | Primary physics/math/CS/AI/bio preprints (arXiv ID, authors, date, full abstract, PDF link) | Full abstract + optional public PDF retrieval | Preprints are NOT peer-reviewed unless published; rate-limit respectful |
| `wikipedia` | `https://en.wikipedia.org/w/api.php` & `/api/rest_v1/page/summary/` (new M7.2 adapter) | Free | **LIVE (`HTTP 200`)** | 256–571 ms | Tertiary encyclopedia articles, structured plaintext extracts, revision/timestamp | Public extract / summary | Strictly classified `TERTIARY_SOURCE` — never treated as primary peer-reviewed proof |
| `pubmed` | `https://eutils.ncbi.nlm.nih.gov/entrez/eutils/` (new M7.2 adapter) | Free | **LIVE (`HTTP 200`)** | 962 ms | Biomedical & life-science peer-reviewed journal records (PMID, title, authors, journal, date, abstract via `efetch`/`esummary`) | Abstract / Metadata | NCBI rate limit (3 req/s without key); biomedical focus |
| `local_documents` | Local `.txt`, `.md`, `.json`, `.pdf` ingestion (`zlib` PDF stream/page extractor + safe path containment) | Free / Local | **LIVE (Local FS)** | < 10 ms | Full text or page-indexed PDF text with SHA256 hash | Full text (or `PARTIALLY_RETRIEVED` if PDF streams encrypted/scanned) | Strictly restricted by M6.10 `assertSafeContainedRealpath`; binary/encrypted PDFs flagged honestly |
| `web_html_public` | Public HTTP(S) HTML retrieval guarded by M6.10 `validateResearchSourceUrl` | Free | **LIVE (Guarded)** | Variable | Public page text extraction + SHA256 | Permitted public HTML excerpt | SSRF-blocked for private IPs/localhost; paywalls/403 recorded honestly as `ACCESS_DENIED` |
| `paid_commercial_search` | (None configured) | Paid | **UNAVAILABLE** | N/A | N/A | N/A | Excluded per free/local-first policy |

## 2. Failure & Offline Honesty Rule
Every provider adapter returns an explicit availability & retrieval status (`DISCOVERED`, `RETRIEVAL_REQUESTED`, `RETRIEVED`, `PARTIALLY_RETRIEVED`, `ACCESS_DENIED`, `UNAVAILABLE`, `FAILED`, `NOT_ATTEMPTED`). If a network provider times out or returns HTTP 403/429/5xx, M7.2 records `UNAVAILABLE`/`ACCESS_DENIED`/`FAILED` and never simulates or fabricates a retrieval result.
