# M7.2 Source Retrieval & Extraction Report

- **Milestone:** M7.2 — Deep Research Intelligence Engine
- **Module:** `C:/Project/video/server/src/m72/providers.ts` (`retrievePublicHtmlUrl`, `extractPdfTextPages`, `ingestLocalDocument`)

## 1. Honest Retrieval State Separation

Every source explicitly records one of 8 canonical states:
`DISCOVERED` · `RETRIEVAL_REQUESTED` · `RETRIEVED` · `PARTIALLY_RETRIEVED` · `ACCESS_DENIED` · `UNAVAILABLE` · `FAILED` · `NOT_ATTEMPTED`.

- Metadata-only records (e.g., Crossref entries lacking an abstract) are strictly marked `DISCOVERED` with `inspected_scope: "METADATA_ONLY"` — NEVER claimed as retrieved full text.
- Scholarly abstracts and Wikipedia lead summaries are strictly marked `PARTIALLY_RETRIEVED` with `inspected_scope: "ABSTRACT_ONLY"` or `"PUBLIC_EXCERPT"`.
- Full-text `RETRIEVED` (`inspected_scope: "FULL_TEXT"`) is assigned ONLY when full public HTML or local document/PDF text is actually read.

## 2. Live Retrieval Status Distribution (Phase Q — 6 Experiments)

| Exp | Total Sources | `PARTIALLY_RETRIEVED` (Abstract/Summary) | `DISCOVERED` (Metadata Only) | `RETRIEVED` (Full Text) |
|---|---|---|---|---|
| A (Math) | 13 | 11 | 2 | 0 (abstract/metadata APIs) |
| B (Physics) | 11 | 9 | 2 | 0 |
| C (Biology) | 12 | 7 | 5 | 0 |
| D (Chemistry) | 11 | 8 | 3 | 0 |
| E (CS) | 13 | 10 | 3 | 0 |
| F (Interdisciplinary) | 11 | 10 | 1 | 0 |

## 3. Pure-Node PDF Page-Level Extraction & Security Verification

- `extractPdfTextPages` parses uncompressed and `FlateDecode` (`zlib.inflateSync`) PDF page streams natively with zero paid or external dependencies, preserving page numbers (`pages: [{ page_number, text, warnings }]`) and flagging encrypted or garbled PDFs as `GARBLED`/`EMPTY` (verified in `m72.test.ts` Test 2 & Test 3).
- SSRF guard blocks `127.0.0.1` and `169.254.169.254` (`ACCESS_DENIED`), HTTP 403 paywalls return `ACCESS_DENIED`, malicious `<script>` / prompt-injection payloads are stripped via M6.10 `sanitizeUntrustedResearchContent`, and local path traversal (`../../Windows/win.ini`) is blocked (`ACCESS_DENIED`) (verified in `m72.test.ts` Test 3 & Test 4).
