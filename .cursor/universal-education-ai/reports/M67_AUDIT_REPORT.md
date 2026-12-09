# M6.7 Template Baseline Audit Report

**Version:** M6.7 (Phase A Audit)  
**Date:** 2026-12-09  
**Scope:** `C:/Project/video/server/src/{domains,m43,m44,m45,m5,m6,m62,m64,m65,m66,api}` & `C:/Project/video/dashboard/src/`

## 1. Audited Systems on Disk

| Subsystem | Actual Source Path | Verified Capabilities | Template Gaps Identified |
|---|---|---|---|
| **M6.0 Static Templates** | `video/server/src/m6/templateSystem.ts` | 10 static readonly templates (`tpl-algorithm-v1`..`tpl-economics-v1`) | Not persisted in SQLite, no version history, no rollback, no executable workflow DAG contract, no multi-layer validation |
| **M6.2 Workflow Templates** | `video/server/src/m62/templates.ts` | 8 domain workflow DAGs + 3 reusable subworkflows (`subwf-research-v1`, `subwf-scientific-validation-v1`, `subwf-independent-qa-v1`) | Separate from `m6/templateSystem.ts` (duplicate definitions), coarse 1-per-domain granularity, no component composition |
| **M4.2 Domain Plugins** | `video/server/src/domains/registry.ts` + `plugins/*.ts` | Real deterministic `detectDomain()`, `domainCapabilityMatrix()`, `runDomainPipeline()` across 10 domains | Exact concept support is narrower than 68 sub-domain templates — honest `IMPLEMENTED`/`PARTIAL`/`EXPERIMENTAL`/`UNSUPPORTED` mapping required |
| **M4.3/M4.4/M4.5/M5 Production** | `src/m43`, `src/m44`, `src/m45`, `src/m5`, `src/m6/os.ts` | Real CPU FFmpeg H.264/AAC rendering, Edge-TTS/SAPI narration, AI Director planning, 6-dim independent QA | Hardcoded default scene counts / render profiles without unified adaptive template planning |
| **M6.4 Artifact Registry** | `src/m64/registry.ts` | SQLite CAS, SHA-256, FFprobe, dependency DAG | Ready to persist immutable template snapshots as versioned artifacts |
| **M6.5 Knowledge Traceability** | `src/m65/traceabilityEngine.ts` | 18 entities, 15 relations, scientific review gates, provenance | Ready to enforce template `knowledge_policy` & `quality_policy` |
| **M6.6 Multi-Job Engine** | `src/m66/multiJobEngine.ts` | Atomic dispatch, fair scheduling, batch control, isolation | Ready to execute instantiated template workflows via `workflow_template_id` |

## 2. Duplicate / Hardcoded Assumptions Found
- Two unlinked static template lists existed (`m6/templateSystem.ts` vs `m62/templates.ts`).
- `m6/templateSystem.ts` hardcoded `language: "vi"`, `1080×1920`, `30fps`, `h264/aac` across all 10 entries without adaptive planning for orientation (`16:9` vs `9:16`), complexity, duration, or host resources.
- No persisted template registry, immutable version lifecycle (`DRAFT` → `VALIDATING` → `VALID` → `ACTIVE` → `DEPRECATED`/`DISABLED`/`INCOMPATIBLE`), performance tracking, or evidence-based recommendation engine existed prior to M6.7.
