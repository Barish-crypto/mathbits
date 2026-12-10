# M8.9 — Export Format Support & Honesty Matrix

| Format ID | Display Name | Extension | Support Level | Interactive Controls Preserved | Offline Capable | Independent Validator |
|---|---|---|---|---|---|---|
| `interactive_web` | Interactive Web Experience | `.zip` (+ `web_app/index.html`) | `NATIVE` | Yes | Yes | `validateWebBundleZip` (ZIP CRC + `node:vm` kernel test + local asset check) |
| `standalone_offline` | Standalone Offline Experience | `.zip` (+ `web_app/index.html`) | `NATIVE` | Yes | Yes (Zero external URLs) | `validateWebBundleZip` (+ zero CDN/cloud/localhost scanner) |
| `video_mp4` | Rendered Video Export (9:16, 16:9, 1:1) | `.mp4` (+ `.srt`, `.png`) | `LOSSY_RENDERED` | **No** (Rendered recording) | Yes | `validateExportedMp4` (FFprobe 9.1 stream check + decoded PNG frame + SRT) |
| `presentation_pptx` | Classroom Presentation (OOXML) | `.pptx` | `LOSSY_STATIC` | **No** (Static slides) | Yes | `validatePptxFile` (OOXML ZIP parts + slide count + non-empty text runs) |
| `document_html` | Print-Ready Educational Report | `.html` | `LOSSY_STATIC` | **No** (Static report) | Yes | `validateHtmlReportFile` (HTML5 envelope + embedded SVGs + secret scan) |
| `document_pdf` | Scientific & Educational Report | `.pdf` | `LOSSY_STATIC` | **No** (Static PDF 1.4) | Yes | `validatePdfReportFile` (`%PDF-1.4` header + `xref` + `%%EOF` + text blocks) |
| `structured_package` | Structured Experience Package | `.zip` | `NATIVE` | Metadata & schemas preserved | Yes | `validateStructuredOrSourceZip` (`m8.9.package.v1` + SHA-256 parity) |
| `source_asset_package` | Source & Asset Reproducibility Archive | `.zip` | `NATIVE` | Assets & versions preserved | Yes | `validateStructuredOrSourceZip` (inventory, licenses, dependencies, SHA-256) |

## Explicit Format Limitations

- **MP4 Video** never claims interactive controls; it exports sequential rendered scenes respecting actual scene order, durations, audio track, and SRT subtitles.
- **PPTX / HTML / PDF** export real computed outputs, formulas, concepts, and assumptions, explicitly noting that live interactive sliders require the Web or Offline export.
- **Standalone Offline** executes SHA-256 PoW, NN forward propagation, RK4 Projectile, and DNA base-pairing locally in pure JavaScript (working even under `file://` without HTTPS SubtleCrypto). Cloud neural TTS is explicitly listed as unavailable offline; OS `speechSynthesis` + synchronized subtitles are used instead.
- **3D WebGL Shaders**: Exported standalone web/offline bundles use zero-dependency responsive 2D/SVG interactive canvases rather than bundling external CDN WebGL frameworks.
