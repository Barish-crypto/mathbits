# M6.4 Universal Artifact Model Report (Phase B)

**Source:** `C:/Project/video/server/src/m64/types.ts`

## 1. All 19 Artifact Types Implemented

`RESEARCH_DOCUMENT`, `SOURCE_REFERENCE`, `EVIDENCE_RECORD`, `SCIENTIFIC_CLAIM`, `KNOWLEDGE_GRAPH`, `EXPLANATION_PLAN`, `SCRIPT`, `STORYBOARD`, `SCENE_GRAPH`, `VISUALIZATION`, `ANIMATION`, `IMAGE_FRAME`, `AUDIO`, `SUBTITLE`, `VIDEO_CLIP`, `FINAL_VIDEO`, `QC_REPORT`, `EXPERIMENT_REPORT`, `OTHER`.

## 2. Strict Multi-Axis Trust & Verification States (Never Collapsed)

| Axis | Field | Allowed Values |
|---|---|---|
| Registration | `registration_status` | `REGISTERED` |
| Physical Presence | `physical_presence` | `PRESENT`, `MISSING` (checked live on disk) |
| Cryptographic Integrity | `integrity_status` | `UNVERIFIED`, `VERIFIED`, `MISMATCH`, `MISSING`, `CORRUPTED`, `UNSUPPORTED` |
| Semantic / Scientific Validation | `validation_status` | `UNVALIDATED`, `SEMANTICALLY_VALIDATED`, `SCIENTIFICALLY_VALIDATED`, `INVALID` |
| Reuse / Human Approval | `approval_status` | `NOT_APPROVED`, `APPROVED_FOR_REUSE`, `HUMAN_APPROVED`, `REJECTED` |
| Lifecycle | `lifecycle_status` | `CREATED`, `REGISTERED`, `VALIDATING`, `VALID`, `INVALID`, `ARCHIVED`, `DELETION_PENDING`, `DELETED` |

## 3. Typed Extensible Metadata

`ArtifactTypedMetadata` enforces `schema_version: "1.0"`, bounded string lengths, typed scientific counters (`claim_count`, `verified_claim_count`, `qa_verdict`), allow-listed scalar `attributes` (blocking `__proto__`/`prototype`/`constructor`), and dedicated discriminated union `ArtifactMediaMetadata` (`video` | `audio` | `image` | `subtitle`).
