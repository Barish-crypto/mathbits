# M8.9 — Universal Experience Exporter Architecture

## 1. End-to-End Pipeline

```
M8.7 Composed Experience (Scenes · Models · Audio · Subtitles · Timeline)
  → M8.8 Quality Gate Check (Hard Block on CRITICAL / FAIL — Non-Bypassable)
  → M8.9 Export Job Lifecycle (QUEUED → PREPARING → RENDERING → PACKAGING → VALIDATING → COMPLETED | FAILED | CANCELLED)
      ├── Format Registry (8 Formats across 7 Categories)
      ├── Export Profile Registry (10 Defaults + Safe User CRUD)
      ├── Secret Scrubbing & Path Safety Boundary (security.ts)
      ├── Zero-Dependency PKZIP 2.0 + Deflate Engine (zipArchive.ts)
      ├── Multi-Format Generators (Web, Offline, OOXML PPTX, HTML5, PDF 1.4, Structured, Source)
      ├── Local FFmpeg 9.1 Video Exporter (videoExporter.ts)
      └── Independent Artifact Validators (VM runtime, FFprobe + frame decode, OOXML, PDF 1.4, SHA-256)
  → Authorized Download & Persistent History Store (M6.9 API v1 /api/v1/exports/* + Dashboard UI)
```

## 2. Core Modules (`video/server/src/m89/`)

| Module | Role |
|---|---|
| `types.ts` | Canonical `m8.9.v1` job, artifact, validation, format, profile, and `m8.9.package.v1` manifest schemas. |
| `security.ts` | Zip-Slip path rejection, root-containment validation, multi-tenant `assertTenantOwnership`, secret/token/host-path scrubbing, size limits, and internal-path redaction. |
| `zipArchive.ts` | Zero-dependency PKZIP 2.0 writer (CRC-32 + Deflate) & independent reader/verifier with Zip-Slip enforcement. |
| `formatRegistry.ts` | Declares all 8 formats (`NATIVE` vs `LOSSY_RENDERED` vs `LOSSY_STATIC`), supported/transformed/unsupported features, MIME types, and option validation. |
| `profileRegistry.ts` | 10 reusable default profiles + user profile save/duplicate/edit/delete/restore with overwrite confirmation protection. |
| `videoExporter.ts` | Local FFmpeg 9.1 multi-aspect MP4 renderer (`9:16`, `16:9`, `1:1`) + real FFprobe 9.1 stream/duration/frame-decode validator + SRT builder. |
| `generators.ts` | Interactive Web & Standalone Offline portable runtime generator, OOXML `.pptx` builder, print-ready `.html` report, valid multi-page `%PDF-1.4` binary writer, Structured Package, and Source/Asset Package builders. |
| `validators.ts` | Independent verification for every non-MP4 format (isolated `node:vm` execution of exported pure-JS SHA-256 & physics kernels, offline URL scanner, OOXML slide text check, PDF xref/text check, manifest SHA-256 parity). |
| `exportManager.ts` | Full state machine, M8.8 quality gate enforcement, safe cancellation + partial-file cleanup, download authorization, and persistent history (`m89_export_history.json`). |

## 3. API & UI Integration

- **M6.9 API v1 (`router.ts`, `openapi.ts`)**: 11 OpenAPI-synced `/api/v1/exports/*` routes with RBAC (`viewer` read-only, `owner`/`admin` write) and strict cross-tenant 403 enforcement.
- **Dashboard UI (`dashboard/src/components/M89UniversalExperienceExporter.tsx`)**: Mounted in `dashboard/src/app/visual/page.tsx` showing format compatibility matrices, M8.8 gate status, real stage progress, and validation-gated download links.
