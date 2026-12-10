# M8.9 — Universal Experience Exporter Audit

## 1. Existing Infrastructure Audited

| Subsystem | Inspected Paths | Reusable Capabilities |
|---|---|---|
| **M8.1–M8.5 Engines** | `server/src/m81/` – `server/src/m85/` | Visualization types, 15 simulations, 2D/3D spatial engine, 36 algorithms/math models, 17 science models. |
| **M8.6 Experiment Controller** | `server/src/m86/` | Parameter schemas, validation, revision tracking, presets, snapshots, and provenance comparisons. |
| **M8.7 Multi-Modal Composer** | `server/src/m87/` | Unified `M87ComposedExperience` (scenes, semantic context, model bindings, timeline, narration, subtitles, controller sessions). |
| **M8.8 Quality Engine** | `server/src/m88/` | 15 modular validators, evidence-separated scoring, non-overridable critical release gates, append-only report store. |
| **M13–M15 Media & Rendering** | `server/src/rendering/ffmpegRenderer.ts`, `server/src/utils/platform.ts`, `server/src/utils/trackedExec.ts` | Local **FFmpeg 9.1** & **FFprobe 9.1** binaries via `trackedExecFile` with cancellation & timeout guards; safe-zone filters; SRT subtitle formatting (`utils/srtTime.ts`). |
| **M6.9 API v1 & Security** | `server/src/m69/router.ts`, `openapi.ts`, `server/src/m6/` | JWT/role RBAC (`admin`, `owner`, `viewer`), safe ID validation (`isValidSafeId`), `res.sendFile`, exact OpenAPI route parity test. |
| **Runtime Dependencies** | `server/package.json` | Zero third-party runtime npm dependencies (`"dependencies": {}`); Node.js v22+ built-ins (`node:zlib`, `node:crypto`, `node:fs`, `node:vm`, `node:sqlite`) + local `ffmpeg`/`ffprobe`. |
| **Dashboard UI** | `dashboard/src/app/visual/page.tsx`, `dashboard/src/components/M87*.tsx`, `M88*.tsx` | One-click Create, composed experience preview, and M8.8 quality report inspection. |

## 2. Missing Capabilities Identified

1. **Unified Export Job Lifecycle** (`QUEUED → PREPARING → RENDERING → PACKAGING → VALIDATING → COMPLETED | FAILED | CANCELLED`) with safe cancellation, real stage progress, and persistent export history.
2. **Typed Format Registry & Profile Registry** declaring exact supported/transformed/unsupported features, MIME types, native vs. lossy classification, and reusable user-editable profiles (without overwriting existing user profiles without confirmation).
3. **Zero-Dependency Standards-Compliant Export Generators & Independent Validators:**
   - **Interactive Web (`interactive_web`)** & **Standalone Offline (`standalone_offline`)**: Self-contained HTML/CSS/JS/SVG bundles with embedded real JS algorithm/simulation kernels (SHA-256 PoW, NN forward pass, RK4 projectile, A\*, DNA base-pairing), zero dev-server dependency, zero external CDN/API calls.
   - **Real Video (`video_mp4`)**: Reuses local FFmpeg 9.1 (`trackedExecFile`) for Vertical 9:16, Landscape 16:9, and Square 1:1 MP4s with real experience scene visuals, synchronized audio track, SRT subtitles, and independent **FFprobe 9.1** + frame-decode verification.
   - **Presentation (`presentation_pptx`)**: Standards-compliant OOXML `.pptx` (ZIP + `[Content_Types].xml`, relationships, slide masters/layouts/theme, real per-scene slides, equations, scientific summaries, interactive-web notice) verified via independent ZIP/OOXML parser.
   - **Educational Documents (`document_html` & `document_pdf`)**: Print-ready self-contained `.html` report + valid multi-page PDF 1.4 binary (`%PDF-1.4` with real `xref` table, verified via text/page/header parser).
   - **Structured Experience Package (`structured_package`)**: Versioned `m8.9.package.v1` layout (`manifest.json`, `experience.json`, `scenes/`, `models/`, `assets/`, `audio/`, `subtitles/`, `presets/`, `reports/`, `README.md`) + SHA-256 checksums.
   - **Source & Asset Package (`source_asset_package`)**: Reproducible asset inventory, dependency manifest, model versions, licenses, runtime requirements, and reproduction instructions with strict secret scrubbing.
4. **M8.8 Quality Gate Enforcement Before Export**: Hard block on `BLOCKED` / `FAIL` critical issues (cannot be bypassed via export options), recording exact `qualityReportId` and `schemaVersion`.
5. **Multi-Tenant Ownership & Security Boundaries**: Strict `ownerId` isolation on export jobs & downloads, path-traversal / Zip-Slip rejection, file-size & execution-time limits, secret scrubbing, and temporary artifact cleanup.

## 3. Format Limitations & Honesty Boundaries

- **Video (`video_mp4`)** is explicitly marked **lossy / non-interactive** (`interactiveControlsPreserved: false`): rendered recording of actual scene states, audio, and subtitles.
- **Presentation (`presentation_pptx`)** and **Documents (`document_pdf`, `document_html`)** export representative static explanations, formulas, diagrams, and real experiment results, explicitly noting that live interactive sliders require the Web / Offline export.
- **Offline Audio TTS**: Browser `speechSynthesis` works offline if OS voices are installed; cloud neural TTS is explicitly marked as an online-only optional enhancement so offline readiness is never overstated.
- **Native 3D WebGL Shaders**: Exported standalone web/offline bundles render responsive 2D/SVG interactive canvases cleanly without bundling external CDN Three.js scripts; full WebGL 3D scene rendering remains available in the platform app or when Three.js is locally bundled.

## 4. Implementation Plan

1. Create modular `video/server/src/m89/` (`types.ts`, `security.ts`, `zipArchive.ts`, `formatRegistry.ts`, `profileRegistry.ts`, `generators.ts`, `videoExporter.ts`, `validators.ts`, `exportManager.ts`, `index.ts`).
2. Enforce M8.8 quality gates + owner-scoped multi-tenancy + download endpoints in M6.9 API v1 (`/api/v1/exports/*` + OpenAPI parity).
3. Build `<M89UniversalExperienceExporter />` UI component and mount in `dashboard/src/app/visual/page.tsx`.
4. Add comprehensive tests (`video/server/src/m89/m89.test.ts`) covering all 8 formats, independent validation, quality gates, security (cross-tenant, path traversal, Zip-Slip, secrets, size limits, cancellation/cleanup), and regression across M8.1–M8.8 & M6.9.
5. Run real end-to-end demonstrations (`video/server/scripts/m89-run-demos.mts`) exporting Bitcoin Proof of Work, Neural Network Forward Propagation, and Physics Projectile Motion across all supported formats, independently validating every artifact (including real FFprobe + frame decode of generated `.mp4` files and independent VM/HTML verification of offline web exports).
6. Complete all 7 required documentation files under `video/docs/m8/M8_9_*.md`.
