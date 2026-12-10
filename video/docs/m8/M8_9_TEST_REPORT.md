# M8.9 — Verification & Test Report

## 1. Automated Test Suite

Command executed in `C:\Project\video\server`:

```bash
npx tsx --test src/m89/m89.test.ts src/m88/m88.test.ts src/m87/m87.test.ts src/m86/m86.test.ts src/m85/m85.test.ts src/m84/m84.test.ts src/m83/m83.test.ts src/m82/m82.test.ts src/m81/m81.test.ts src/m69/m69.test.ts src/m79/m79.test.ts src/m710/m710.test.ts src/m711/m711.test.ts src/domains/domains.test.ts src/pipeline/subtitleTiming.test.ts
```

- **Total Tests**: **137**
- **Passed**: **137**
- **Failed**: **0**
- **Suites**: **45**
- **Duration**: **6,698 ms**

Dashboard TypeScript verification (`npx tsc --noEmit` in `C:\Project\video\dashboard`): **PASS (0 errors)**.

## 2. M8.9 Test Coverage Breakdown (`src/m89/m89.test.ts`)

1. **Interactive Web & Standalone Offline Export**: Verifies ZIP archive creation, extracted runnable `web_app/index.html`, zero external CDN/API/dev-server URLs, and independent isolated `node:vm` execution of exported `app.js` proving NIST FIPS 180-4 SHA-256 and exact projectile physics (`v0=20, 45deg, g=10 -> 40m`).
2. **Real FFmpeg Video Export & FFprobe Verification**: Exports Physics Projectile Motion via `prof_tiktok_vertical` (`720x1280`), verifies H.264 video stream, AAC audio stream, duration, companion `.srt`, and decoded preview `.png`.
3. **PPTX, HTML, PDF 1.4, Structured & Source Packages**: Exports Neural Network Forward Propagation across all 5 formats and runs independent OOXML, HTML5/SVG, PDF 1.4 xref/text, and SHA-256 manifest validators.
4. **M8.8 Critical Quality Gate & Profile CRUD**: Verifies poisoned Bitcoin (neural-network substitution) is strictly blocked (`QUALITY_GATE_BLOCKED`, 0 artifacts even with `acknowledgeWarnings: true`); tests profile save, overwrite guard (`OVERWRITE_CONFIRMATION_REQUIRED`), confirmed update, duplication, and deletion.
5. **Security & Multi-Tenancy**: Verifies Zip-Slip (`../etc/passwd`, `C:\Windows\win.ini`, `.env.local`) rejection, secret & internal path scrubbing, artifact size limit (`ARTIFACT_SIZE_EXCEEDED`), cancellation cleanup (job directory removed), viewer `403`, cross-tenant Bob→Alice `403`, and owner Alice `200` download via live M6.9 API v1 router.

## 3. Defect Caught & Resolved During Testing

During the initial run of test 4 (`QUALITY_GATE_BLOCKED`), `exportManager.ts` referenced `qReport.releaseGate.blockingReasons` instead of `qReport.releaseGate.reason`, raising a `TypeError`. Updating it to `qReport.releaseGate.reason` resolved the failure cleanly (`137/137` PASS).

## 4. Regression Verification

- **M7.9, M7.10, M7.11**: PASS
- **M8.1–M8.8**: PASS
- **M6.9 API v1 & OpenAPI Exact Route Parity** (including all 11 new `/api/v1/exports/*` routes): PASS
- **M4.2 Domains & M14 Subtitle Timing**: PASS
