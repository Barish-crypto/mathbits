# M6.7.1 — Unified Create API Report

**Version:** M6.7.1  
**Date:** 2026-12-10  
**Backend Implementation:** `C:/Project/video/server/src/m671/types.ts`, `validation.ts`, `service.ts`, `server/src/api/routes.ts`  
**Dashboard Proxies:** `C:/Project/video/dashboard/src/app/api/create/**`

## 1. Unified Request Contract (`CreateVideoRequest`)

All production requests from `/create` converge on a single strongly-typed `CreateVideoRequest` validated by `validateCreateVideoRequest`:

| Field | Type | Default | Validation / Honesty Rules |
|---|---|---|---|
| `request_id` | `string` | Auto-generated `req-<ts>-<hex>` | Included in idempotency key derivation |
| `topic` | `string` | Required (3–240 chars) | Normalized Unicode NFC; rejects empty / too-short topics |
| `description` | `string` | `""` | Optional context (max 1000 chars) |
| `domain` | `M671DomainCategory` (12 values + `auto`) | `"auto"` | Auto-detected via M4.2 `runDomainPipeline`; unsupported domains explicitly flagged |
| `learning_objectives` | `string[]` | `[]` | Trimmed, capped at 8 objectives |
| `target_audience` | `string` | `"High school / general STEM learners"` | Normalized string |
| `language` | `"vi" \| "en"` | `"vi"` | Strictly limited to implemented languages |
| `duration` | `number` | `52` | Clamped/validated within `15..120` seconds |
| `aspect_ratio` | `"vertical_9x16" \| "landscape_16x9"` | `"vertical_9x16"` | Only actually supported render aspect ratios |
| `resolution` | `"720p" \| "1080p"` | `"1080p"` | Rejects unsupported `"4k"` rather than pretending support |
| `visual_style` | 5 styles (`scientific_precision`, `cinematic_explainer`, `conceptual_board`, `technical_diagram`, `documentary_clean`) | `"scientific_precision"` | Maps 1:1 to M4.5 Director variant styles |
| `narration_preferences` | `{ enabled, audio_mode }` | `{ enabled: true, audio_mode: "voice_and_music" }` | Local/free TTS + synth music only |
| `subtitle_preferences` | `{ enabled, format }` | `{ enabled: true, format: "srt_and_ass" }` | Real SRT + ASS generation |
| `complexity` | `"beginner" \| "intermediate" \| "advanced"` | `"intermediate"` | Passed to M6.7 template selector |
| `template_preference` | `{ mode: "auto" \| "manual", template_id? }` | `{ mode: "auto" }` | Manual mode validates real M6.7 template existence |
| `production_mode` | `"full_video" \| "plan_and_evidence_only"` | `"full_video"` | `plan_and_evidence_only` honestly ends `PARTIAL` (no MP4) |
| `quality_requirements` | `{ tier, require_scientific_verification }` | `{ tier: "high", require_scientific_verification: true }` | Enforces M6.2/M4.2 scientific hard gate |
| `resource_preferences` | `{ priority, allow_cpu_fallback }` | `{ priority: "normal", allow_cpu_fallback: true }` | `allow_cpu_fallback: false` rejected with `RESOURCE_UNAVAILABLE` on CPU-only hosts |
| `metadata` | `Record<string, unknown>` | `{}` | Preserved on persisted M6 job |

## 2. Backend & Next.js Proxy Endpoints

| Method & Path | Next.js Proxy | Role |
|---|---|---|
| `GET /api/create/capabilities` | `dashboard/src/app/api/create/capabilities/route.ts` | Live 12-domain capability matrix, 68 M6.7 templates, host CPU/RAM/GPU probe, M6.3/M6.4/M6.6 snapshots |
| `POST /api/create/plan` | `dashboard/src/app/api/create/plan/route.ts` | Validates `CreateVideoRequest`, selects M6.7 template, resolves M6.2 conditional branches & M4.5 director preview |
| `GET /api/create/jobs` | `dashboard/src/app/api/create/jobs/route.ts` | Lists persisted M6.7.1 unified jobs filtered by caller ownership (`authorizeM6JobAccess`) |
| `POST /api/create/jobs` | `dashboard/src/app/api/create/jobs/route.ts` | Idempotent job creation (`computeCreateIdempotencyKey`) → M6.1 Job + M6.7 Template + M6.6 Context + M6.2 DAG dispatch |
| `GET /api/create/jobs/:id` | `dashboard/src/app/api/create/jobs/[id]/route.ts` | Authorized recovery of persisted job state, stage history, M6.4 artifacts, M6.5 traceability, QC & logs |
| `POST /api/create/jobs/:id/action` | `dashboard/src/app/api/create/jobs/[id]/action/route.ts` | Authorized `pause`, `resume`, `cancel`, `retry`, `retry_stage` controls |
| `GET /api/create/jobs/:id/video` | `dashboard/src/app/api/create/jobs/[id]/video/route.ts` | Binary streaming proxy (`proxyBinaryToBackend`) with `Range` support, ownership & SHA256 integrity gate |
| `GET /api/create/jobs/:id/download` | `dashboard/src/app/api/create/jobs/[id]/download/route.ts` | Binary download proxy with `Content-Disposition: attachment` & integrity gate |

## 3. Consistent Error Taxonomy (15 Categories)

All failures emit structured `M671ErrorDetail` objects (`stage`, `category`, `message`, `retry_eligible`, `affected_artifacts`, `recovery_recommendation`, `diagnostics`) across all 15 required categories (`INVALID_CREATE_REQUEST`, `UNSUPPORTED_DOMAIN`, `TEMPLATE_UNAVAILABLE`, `RESEARCH_FAILED`, `EVIDENCE_VALIDATION_FAILED`, `SCIENTIFIC_BLOCKER`, `RESOURCE_UNAVAILABLE`, `WORKFLOW_FAILED`, `AGENT_EXECUTION_FAILED`, `VISUALIZATION_FAILED`, `AUDIO_FAILED`, `RENDER_FAILED`, `ARTIFACT_REGISTRATION_FAILED`, `ARTIFACT_INTEGRITY_FAILED`, `QUALITY_CONTROL_FAILED`).
