# M8.9 — Structured Package Schema (`m8.9.package.v1`)

## 1. Canonical Directory Layout

```
experience_structured_package.zip
├── manifest.json            # Versioned package manifest + SHA-256 checksum for every file
├── experience.json          # Scrubbed M8.7 Composed Experience (semantic, timeline, models)
├── scenes/
│   ├── scene_1.json
│   └── scene_N.json
├── models/
│   └── model_1_<modelId>.json
├── assets/
│   ├── scene_1.svg
│   └── scene_N.svg
├── audio/
│   └── audio_tracks.json
├── subtitles/
│   └── experience.srt
├── presets/
│   └── default_presets.json
├── reports/
│   └── quality_report.json  # Exact M8.8 Quality Report snapshot used to approve export
└── README.md
```

For `source_asset_package`, the archive additionally includes:
- `asset-inventory.json` (asset ID, relative path, type, size, SHA-256, license, origin)
- `dependencies.json` (exporter version, Node runtime requirement, model versions)
- `licenses.json`
- `runtime-requirements.json`
- `REPRODUCTION.md`

## 2. Manifest Schema (`M89PackageManifest`)

| Field | Type | Description |
|---|---|---|
| `packageSchemaVersion` | `"m8.9.package.v1"` | Semver-style schema identifier for migration & validation. |
| `exporterVersion` | `"m8.9.v1"` | Exporter version that produced the archive. |
| `experienceId`, `experienceVersion` | `string` | Traceable link to source M8.7 experience. |
| `qualityReportId`, `qualityGateDecision` | `string` | Traceable link to the exact M8.8 report (`APPROVED`). |
| `offlineCapabilities` | `object` | Explicitly lists `fullyOfflineCore`, `supportedOffline[]`, and `requiresExternalOrOS[]`. |
| `modelDependencies` | `array` | `modelId`, `modelVersion`, and `engineSource` for every bound model. |
| `files` | `array` | Relative path, byte size, and SHA-256 digest of every packaged file. |
