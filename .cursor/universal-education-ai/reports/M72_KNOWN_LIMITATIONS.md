# M7.2 Known Limitations

1. **Public Free APIs Primarily Provide Abstracts & Metadata (Not Full-Text PDFs):**
   - Live free APIs (`OpenAlex`, `Crossref`, `arXiv` Atom, `PubMed` E-utilities, `Wikipedia` REST) return bibliographic metadata, abstracts, and public lead summaries. Consequently, remote-only runs honestly report `PARTIALLY_RETRIEVED` / `DISCOVERED` and completeness `PARTIAL` (or `CONTRADICTORY`) rather than `COMPLETE`. Full-text verification requires ingesting open-access PDFs/textbooks locally via `local_document_paths` or `/api/v1/research/retrieve`.
2. **Pure-Node PDF Text Extractor Scope:**
   - `extractPdfTextPages` supports standard uncompressed and `FlateDecode` PDF text streams without external binaries, but cannot OCR scanned image-only PDFs or decrypt password-protected/encrypted PDFs (such files are honestly flagged `GARBLED`/`EMPTY` with explicit warnings).
3. **Deterministic Heuristic Contradiction & Evidence Extraction (No Paid LLM Reasoning):**
   - Operating under `COST_MODE=free_only` without paid APIs, evidence typing, claim extraction, and contradiction detection rely on deterministic lexical/structural heuristics (polarity, numerical divergence, cross-domain terminology, temporal eras). Subtle semantic contradictions requiring deep mathematical proof verification may still require human expert review.
4. **Host-Native Multi-Agent Dispatch Unavailable Inside Node Runtime:**
   - Cursor host subagents cannot be spawned directly from inside the Node backend process; M7.2 therefore executes through real sequential/bounded-concurrency TypeScript services and records `agent_execution_status: "NOT_AVAILABLE"` on every skill lifecycle record without fabricating host receipts.
5. **Pre-Existing Unrelated TypeScript Errors Outside M7.2:**
   - `npx tsc --noEmit` in `server/` reports pre-existing test-file type errors in `src/m610/m610.test.ts` and `src/m71/m71.test.ts` (not introduced by M7.2; `src/m72/*` and `src/m69/router.ts` have **0** TypeScript errors).
6. **External Rate Limits & Availability:**
   - Public scholarly APIs (`OpenAlex`, `Crossref`, `arXiv`, `PubMed`, `Wikipedia`) are subject to upstream network availability and polite rate limits. Bounded retries and `UNAVAILABLE` / `RATE_LIMITED` statuses handle outages gracefully without simulating retrieval.
