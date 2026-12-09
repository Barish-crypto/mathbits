# M7.2 — Existing Evidence, Source & Claim Model Analysis

**Date:** 2026-12-10

## 1. Existing Canonical Models Reused (Zero Duplication)

### M6.5 Traceability Graph (`video/server/src/m65/`)
- **`m65_sources` (`registerSource`):** Stores `id`, `title`, `author_or_org`, `publication_date`, `location_ref`, `source_type` (`PRIMARY_SOURCE`, `REVIEW`, `TEXTBOOK`, `EDUCATIONAL_RESOURCE`, `SECONDARY_REPORTING`, `UNVERIFIED_MATERIAL`), `access_timestamp`, `relevant_location`, `reliability_assessment`, `content_hash`, and mandatory `consulted` flag.
- **`m65_evidence` (`registerEvidence`):** Links strictly to an existing `source_id` (`source_location`, `finding`, `evidence_type`, `supporting_claim_ids`, `contradicting_claim_ids`, `verification_status`, version history). **Hard invariant enforced in M6.5:** rejects `VERIFIED` if `source.consulted === false` or `source.source_type === "UNVERIFIED_MATERIAL"`.
- **`m65_claims` (`registerClaim`):** Links `claim_text`, `canonical_concept`, `claim_type`, `domain`, `source_references`, `evidence_references`, `verification_status`, `limitations`, and `contradictory_claim_ids` with immutable version history.

### M6.4 Artifact Registry (`video/server/src/m64/`)
- Persists immutable SHA256 research bundles (`RESEARCH_BUNDLE`), retrieved content snapshots, and synthesized research documents with owner scoping and integrity verification.

### M6.10 Security Guards (`video/server/src/m610/securityGuards.ts`)
- `validateResearchSourceUrl()` — prevents SSRF against `127.0.0.1`, `169.254.x.x`, RFC1918, non-HTTP(S) schemes.
- `validateDoiReference()` — blocks malformed/fabricated DOI strings.
- `sanitizeUntrustedResearchContent()` — strips/flags embedded prompt injections inside retrieved web/paper abstracts before downstream synthesis.

## 2. M7.2 Mapping Into M6.5 (Single Source of Truth)
| M7.2 Research Concept | Persisted Directly In |
|---|---|
| Discovered & Retrieved Source (`M72SourceRecord`) | `m65.registerSource()` + M6.4 content snapshot |
| Extracted Evidence (`M72EvidenceItem`) | `m65.registerEvidence()` linked to `source_id` |
| Extracted & Linked Claim (`M72ClaimRecord`) | `m65.registerClaim()` linked to `source_id` + `evidence_id` |
| Contradictions & Synthesis Document (`M72ResearchRun`) | M6.4 `RESEARCH_BUNDLE` SHA256 artifact + owner-scoped `m72_research_runs` SQLite lookup index |
