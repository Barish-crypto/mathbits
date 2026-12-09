# M7.2 Source Discovery Report

- **Milestone:** M7.2 — Deep Research Intelligence Engine
- **Module:** `C:/Project/video/server/src/m72/providers.ts`
- **Reused Legacy Adapters:** `server/src/research/adapters/openAlex.ts`, `server/src/research/adapters/crossref.ts`
- **Security Reuse:** `validateResearchSourceUrl`, `validateDoiReference`, `sanitizeUntrustedResearchContent`, `assertSafeContainedRealpath` (`server/src/m610/securityGuards.ts`)

## 1. Registered Free & Local Providers (7 Built-In)

| Provider ID | Default Category | Full-Text Capable | Paid API | Live Status |
|---|---|---|---|---|
| `openalex` | `PRIMARY_SOURCE` | No (metadata + reconstructed abstract) | `false` | Verified HTTP 200 |
| `crossref` | `PRIMARY_SOURCE` | No (DOI metadata + optional JATS abstract) | `false` | Verified HTTP 200 |
| `arxiv` | `PRIMARY_SOURCE` (preprint, `peer_reviewed: false`) | No (Atom abstract; PDF link recorded) | `false` | Verified HTTP 200 |
| `pubmed` | `PRIMARY_SOURCE` | No (NCBI E-utilities metadata + abstract) | `false` | Verified HTTP 200 |
| `wikipedia` | `TERTIARY_SOURCE` | No (REST lead summary excerpt) | `false` | Verified HTTP 200 |
| `web_html_public` | `PUBLIC_WEB_DOCUMENT` | Public HTML text excerpt (SSRF-guarded) | `false` | Verified (unit + SSRF guard) |
| `local_documents` | `LOCAL_DOCUMENT` | Yes (TXT/MD/JSON/PDF page extraction, containment-guarded) | `false` | Verified (unit tests 2 & 3) |

## 2. Live Discovered Sources Across 6 Experiments (71 Total, 70 Independent)

- **Exp A (Math):** 13 sources (13 independent) — e.g., `openalex-W4312447581` (`10.15622/ia.21.5.7`), `openalex-W1979771852` (`10.1090/s0025-5718-09-02204-2`), `crossref-10.1016/j.ymssp.2007.11.002`.
- **Exp B (Physics):** 11 sources (11 independent) — e.g., `openalex-W1992474441` (`10.4310/sdg.2005.v10.n1.a5`), `crossref-10.22541/essoar.176208350.00601717/v1`, `crossref-10.1017/9781108770385.004`.
- **Exp C (Biology):** 12 sources (**11 independent** — duplicate title detected between `crossref-10.1016/0013-7480(73)90074-0` and `crossref-10.1016/0013-7480(73)90071-5`!), plus `pubmed-42821656` (`10.1021/acsami.6c15751`), `openalex-W4225106338` (`10.1038/s41586-022-04662-9`).
- **Exp D (Chemistry):** 11 sources (11 independent) — e.g., `openalex-W2005188773` (`10.1126/science.157.3784.13`), `openalex-W2152846815` (`10.1021/ct400247p`), `openalex-W2911059676` (`10.1021/acs.jpcc.8b08934`).
- **Exp E (CS):** 13 sources (13 independent) — e.g., `openalex-W1935515061` (`10.1109/ijcnn.2001.938792`), `openalex-W4392385407` (`10.1137/22m1523765`), `crossref-10.7551/mitpress/4931.003.0015`.
- **Exp F (Interdisciplinary):** 11 sources (11 independent) — e.g., `openalex-W7203668748` (`10.48550/arxiv.2608.15462`), `openalex-W2190001876` (`10.3390/e18020046`), `openalex-W2134287462` (`10.1017/s0960129512000783`), `wikipedia-9891` (`https://en.wikipedia.org/wiki/Entropy`), `wikipedia-7815174`.

Every discovered record preserves `source_id`, `title`, `url`, `doi`, `authors`, `publisher`, `publication_date`, `source_category`, `language`, `access_date`, `retrieval_status`, `content_hash`, `license_limitations`, `provider`, and `metadata_completeness`.
