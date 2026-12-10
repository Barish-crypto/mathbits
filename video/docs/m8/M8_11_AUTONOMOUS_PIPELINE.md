# M8.11 — Autonomous Pipeline & Topic Policy

## Topic Source Priority Strategy (`server/src/m811/topicAndResearch.ts`)

1. `USER_TOPIC_QUEUE` — Persisted per-tenant queue (`m811_topic_queue.json`) if configured internally.
2. `SAVED_BACKLOG` — Persisted backlog entries.
3. `CONFIGURED_SERIES` — Configured curriculum/content series.
4. `AUTONOMOUS_CURATED_CATALOG` — Verified multi-domain catalog spanning Cryptography/Bitcoin, Artificial Intelligence, Algorithms, Biology, Physics, and Mathematics.
5. `BRAND_NICHE_CANDIDATES` — Existing configured brand/niche topics via `readBrandPreference()` and `brandTopicCandidates()`.

### Evaluation & Deduplication

- Every candidate is scored on `educationalValue`, `nicheRelevance`, `feasibility`, source priority, and cross-domain diversity.
- Previously completed jobs are checked via exact normalized topic match and Jaccard token similarity (`topicSimilarity >= 0.65`) to eliminate duplicates and near-duplicates.
- `trendingClaimed` is permanently `false` unless real live trend evidence is connected (never fabricated).

## Autonomous Research & Domain Verification

- Uses `nicheSpokenFacts` + canonical M7.9/M7.10/M8.10 semantic truth + domain-specific verification rules (Bitcoin SHA-256 vs encryption, Physics SI units & kinematics, Biology 5'->3' semi-conservative base pairing, AI forward-pass equations, Algorithm admissibility & operators).
- Explicitly separates `establishedFacts`, `modelAssumptions`, and `uncertainties`.
- `fabricatedCitations: false` — zero invented DOIs, URLs, or papers.

## Downstream Execution

Delegates directly to `M810UniversalExperienceCreator.createOneClick()` (17 on-disk Skills, M8.1–M8.7 real models & scenes, M8.8 15-validator quality gate & bounded self-repair) followed by M8.9 real FFmpeg 9:16 MP4 rendering + independent FFprobe/frame decode validation and M8.9 standalone offline packaging.
