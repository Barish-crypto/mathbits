# M6.7 — Template Schema Report

**Date:** 2026-12-09
**Source:** `C:/Project/video/server/src/m67/types.ts`

## 1. Strongly Typed `ProductionTemplate` Contract

Every template persisted and executed in M6.7 implements all 24 required contract fields:
`template_id`, `name`, `description`, `version` (strict semver `X.Y.Z`), `state`, `capability_status`, `category`, `supported_domains`, `supported_topics`, `required_capabilities`, `optional_capabilities`, `component_ids`, `input_schema`, `knowledge_policy`, `research_policy`, `explanation_strategy`, `script_strategy`, `storyboard_strategy`, `visual_strategy`, `animation_strategy`, `audio_strategy`, `rendering_strategy`, `quality_policy`, `resource_profile`, `workflow_definition`, `compatibility`, `validation_result`, and `metadata`.

## 2. Lifecycle States (`M67_TEMPLATE_STATES`)

| State | Meaning |
|-------|---------|
| `DRAFT` | Newly authored, not yet validated |
| `VALIDATING` | Under active 6-layer validation |
| `VALID` | Passed all critical gates, ready for activation |
| `ACTIVE` | Immutable executable production version |
| `DEPRECATED` | Superseded by a newer semver version; preserved for historical reproducibility |
| `DISABLED` | Explicitly non-executable (including all `UNSUPPORTED` domain templates) |
| `INCOMPATIBLE` | Failed one or more critical validation gates (blocked before job execution) |

## 3. Honest Capability Statuses (`M67_CAPABILITY_STATUSES`)

| Status | Meaning |
|--------|---------|
| `IMPLEMENTED` | Verified end-to-end M4.2 plugin + M4.4 visual board + local FFmpeg rendering |
| `PARTIAL` | Supported domain plugin with schematic/generic visual approximations (explicit limitations disclosed) |
| `EXPERIMENTAL` | Supported domain plugin with schematic approximation requiring extra scientific review |
| `UNSUPPORTED` | No domain plugin in M4.2 (`engineering`, `earth_science_geography`, `economics`); `executable=false` |

## 4. Enforcement Invariants

- Invalid templates (bad semver, broken DAG, missing component dependencies, disabled claim provenance, paid APIs enabled, GPU required on CPU-only host, or `UNSUPPORTED` domain claiming `IMPLEMENTED`) are rejected by `validateProductionTemplate()` before activation or execution.
- `quality_policy.human_review_default` is strictly typed to `"NOT_VERIFIED"`.
- `research_policy.allow_paid_apis` is strictly checked to be `false`.
