/**
 * M8.9 — Export Format Registry
 *
 * Declares every supported format with explicit native vs. lossy honesty,
 * supported/transformed/unsupported features, MIME types, and validation rules.
 */
import type { M89ExportFormatId, M89ExportOptions, M89FormatDescriptor } from "./types.js";

export const M89_FORMAT_REGISTRY: readonly M89FormatDescriptor[] = [
  {
    formatId: "interactive_web",
    displayName: "Interactive Web Experience (.zip + standalone HTML/JS)",
    category: "interactive_web",
    fileExtension: ".zip",
    mimeType: "application/zip",
    supportLevel: "NATIVE",
    interactiveControlsPreserved: true,
    offlineCapable: true,
    supportedFeatures: [
      "Scene navigation & unified timeline",
      "2D SVG interactive visualization synchronized to real computation",
      "Real client-side algorithm & scientific kernels (SHA-256 PoW, NN forward pass, RK4 Projectile, A* pathfinding, DNA base pairing)",
      "Interactive parameter sliders, play/pause, step & reset",
      "Experiment presets & multi-run snapshot comparison",
      "Subtitles, narration text & browser speechSynthesis audio",
      "Keyboard navigation, ARIA labels & reduced-motion support",
    ],
    transformedFeatures: [
      "Server-side 3D WebGL shaders are transformed to zero-dependency interactive 2D/SVG canvas projections so no dev server or CDN is required",
    ],
    unsupportedFeatures: [
      "Live server-side cloud neural TTS synthesis without network",
    ],
    requiredDependencies: ["Modern HTML5 browser (ES2020 + SubtleCrypto/JS)"],
    defaultOptions: { includeSubtitles: true, includeAudio: true, includeQualityReport: true },
  },
  {
    formatId: "standalone_offline",
    displayName: "Standalone Offline Experience (.zip, zero network calls)",
    category: "standalone_offline",
    fileExtension: ".zip",
    mimeType: "application/zip",
    supportLevel: "NATIVE",
    interactiveControlsPreserved: true,
    offlineCapable: true,
    supportedFeatures: [
      "100% local relative asset paths (zero external CDNs, zero cloud APIs)",
      "Pure JS SHA-256 + NN + RK4 Projectile + A* + DNA runtime (works under file:// without HTTPS SubtleCrypto restriction)",
      "Complete local SVG scene graphics, JSON experience payload, subtitles & presets",
      "Offline startup validation & explicit compatibility README",
    ],
    transformedFeatures: [
      "Cloud TTS audio is replaced by local OS speechSynthesis fallback + synchronized visual subtitles",
    ],
    unsupportedFeatures: [
      "Online cloud TTS / live telemetry sync (explicitly marked unavailable offline)",
    ],
    requiredDependencies: ["Any local HTML5 browser (works offline via file:// or local static HTTP server)"],
    defaultOptions: { includeSubtitles: true, includeAudio: true, includeQualityReport: true },
  },
  {
    formatId: "video_mp4",
    displayName: "Rendered Video Export (.mp4 via FFmpeg)",
    category: "video",
    fileExtension: ".mp4",
    mimeType: "video/mp4",
    supportLevel: "LOSSY_RENDERED",
    interactiveControlsPreserved: false,
    offlineCapable: true,
    supportedFeatures: [
      "Vertical 9:16, Landscape 16:9, and Square 1:1 profiles",
      "Configurable resolution, frame rate (24/30/60 fps), and video bitrate",
      "Real experience scene states, model readouts & safe-zone framing",
      "Synchronized AAC stereo background music (music-only default, no voice/TTS) & companion SRT subtitle file",
      "Independent FFprobe + frame-decode stream validation",
    ],
    transformedFeatures: [
      "Interactive simulations are captured as sequential rendered video frames across actual scene durations",
    ],
    unsupportedFeatures: [
      "Interactive parameter sliders, live user step/pause controls, and preset switching (MP4 is a non-interactive rendered recording)",
    ],
    requiredDependencies: ["Local FFmpeg & FFprobe (M13–M15 infrastructure)"],
    defaultOptions: {
      aspectRatio: "16:9",
      width: 1920,
      height: 1080,
      fps: 60,
      bitrateKbps: 5500,
      includeSubtitles: true,
      includeAudio: true,
      audioMode: "music_only",
      locale: "vi",
    },
  },
  {
    formatId: "presentation_pptx",
    displayName: "Classroom Presentation (.pptx Office Open XML)",
    category: "presentation",
    fileExtension: ".pptx",
    mimeType: "application/vnd.openxmlformats-officedocument.presentationml.presentation",
    supportLevel: "LOSSY_STATIC",
    interactiveControlsPreserved: false,
    offlineCapable: true,
    supportedFeatures: [
      "Title slide, learning objectives & concept sequence",
      "Per-scene slides with real model readouts, equations & algorithm steps",
      "Scientific assumptions, limitations & provenance summary",
      "Conclusion slide & explicit notice pointing interactive labs to Web Export",
    ],
    transformedFeatures: [
      "Dynamic interactive scenes are exported as representative static slides with real computed outputs",
    ],
    unsupportedFeatures: [
      "Live interactive sliders, real-time animation playback, and embedded runtime simulations",
    ],
    requiredDependencies: ["PowerPoint, LibreOffice Impress, Keynote, or Google Slides"],
    defaultOptions: { includeQualityReport: true },
  },
  {
    formatId: "document_html",
    displayName: "Educational Report (.html Self-Contained Print-Ready)",
    category: "educational_document",
    fileExtension: ".html",
    mimeType: "text/html",
    supportLevel: "LOSSY_STATIC",
    interactiveControlsPreserved: false,
    offlineCapable: true,
    supportedFeatures: [
      "Complete topic overview, learning objectives & concept sequence",
      "Embedded SVG diagrams, mathematical notation & equations",
      "Real experiment outputs, scientific assumptions & M8.8 quality provenance",
      "Print-ready CSS with explicit @page breaks and readable typography",
    ],
    transformedFeatures: [
      "Interactive controls are represented as parameter specification tables and actual computed baseline results",
    ],
    unsupportedFeatures: [
      "Live parameter mutation (use Interactive Web or Standalone Offline format for interactive execution)",
    ],
    requiredDependencies: ["Any HTML5 browser or HTML-to-PDF print engine"],
    defaultOptions: { includeQualityReport: true },
  },
  {
    formatId: "document_pdf",
    displayName: "Scientific & Educational Report (.pdf 1.4)",
    category: "educational_document",
    fileExtension: ".pdf",
    mimeType: "application/pdf",
    supportLevel: "LOSSY_STATIC",
    interactiveControlsPreserved: false,
    offlineCapable: true,
    supportedFeatures: [
      "Multi-page valid PDF 1.4 document with clean typography and page breaks",
      "Topic, learning objectives, concept sequence, algorithm steps & formulas",
      "Actual computed experiment results, scientific assumptions & M8.8 quality gate summary",
      "Zero invented citations or fabricated experiment data",
    ],
    transformedFeatures: [
      "Interactive visualizations are summarized as structured numeric tables & textual figure descriptions",
    ],
    unsupportedFeatures: [
      "Interactive sliders, audio playback, and live animation",
    ],
    requiredDependencies: ["Any standard PDF reader"],
    defaultOptions: { includeQualityReport: true },
  },
  {
    formatId: "structured_package",
    displayName: "Structured Experience Package (.zip — m8.9.package.v1)",
    category: "structured_package",
    fileExtension: ".zip",
    mimeType: "application/zip",
    supportLevel: "NATIVE",
    interactiveControlsPreserved: true,
    offlineCapable: true,
    supportedFeatures: [
      "Versioned manifest.json with SHA-256 checksums for every file",
      "Canonical layout: experience.json, scenes/, models/, assets/, audio/, subtitles/, presets/, reports/, README.md",
      "Full semantic representation, parameter schemas, timeline & M8.8 quality report",
      "Zero secrets, credentials, API keys, or internal filesystem paths",
    ],
    transformedFeatures: [],
    unsupportedFeatures: [
      "Not directly double-clickable as a video (machine-readable interchange package)",
    ],
    requiredDependencies: ["Any ZIP reader + JSON schema consumer"],
    defaultOptions: { includeSubtitles: true, includeAudio: true, includeQualityReport: true },
  },
  {
    formatId: "source_asset_package",
    displayName: "Source & Asset Reproducibility Package (.zip)",
    category: "source_asset_package",
    fileExtension: ".zip",
    mimeType: "application/zip",
    supportLevel: "NATIVE",
    interactiveControlsPreserved: true,
    offlineCapable: true,
    supportedFeatures: [
      "Complete asset-inventory.json with per-file SHA-256 and license info",
      "Dependency manifest, model versions & runtime-requirements.json",
      "Scene SVG sources, SRT subtitles, model configs & REPRODUCTION.md",
      "Strict secret scrubbing & Zip-Slip safe archive structure",
    ],
    transformedFeatures: [],
    unsupportedFeatures: [
      "Private server credentials, .env files, database files, and unrelated workspace source code are intentionally excluded",
    ],
    requiredDependencies: ["Node.js 22+ or static web server to inspect/reproduce"],
    defaultOptions: { includeSubtitles: true, includeAudio: true, includeQualityReport: true },
  },
];

export function listM89Formats(): M89FormatDescriptor[] {
  return M89_FORMAT_REGISTRY.map((f) => structuredClone(f));
}

export function getM89Format(formatId: string): M89FormatDescriptor | undefined {
  const found = M89_FORMAT_REGISTRY.find((f) => f.formatId === formatId);
  return found ? structuredClone(found) : undefined;
}

export function validateFormatOptions(formatId: M89ExportFormatId, options: M89ExportOptions = {}): M89ExportOptions {
  const desc = getM89Format(formatId);
  if (!desc) {
    throw new Error(`UNSUPPORTED_FORMAT: Format "${formatId}" is not registered.`);
  }
  const merged: M89ExportOptions = { ...desc.defaultOptions, ...options };

  if (formatId === "video_mp4") {
    const ar = merged.aspectRatio ?? "16:9";
    if (!["9:16", "16:9", "1:1"].includes(ar)) {
      throw new Error(`VALIDATION_ERROR: Unsupported video aspectRatio "${ar}". Expected 9:16, 16:9, or 1:1.`);
    }
    if (!options.width || !options.height) {
      if (ar === "9:16") {
        merged.width = 1080;
        merged.height = 1920;
      } else if (ar === "1:1") {
        merged.width = 1080;
        merged.height = 1080;
      } else {
        merged.width = 1920;
        merged.height = 1080;
      }
    }
    const w = Number(merged.width);
    const h = Number(merged.height);
    if (!Number.isFinite(w) || !Number.isFinite(h) || w < 240 || h < 240 || w > 3840 || h > 3840 || w % 2 !== 0 || h % 2 !== 0) {
      throw new Error(`VALIDATION_ERROR: Video dimensions must be even integers between 240 and 3840 (got ${w}x${h}).`);
    }
    const fps = Number(merged.fps ?? 60);
    if (!Number.isFinite(fps) || fps < 12 || fps > 60) {
      throw new Error(`VALIDATION_ERROR: Video fps must be between 12 and 60 (got ${fps}).`);
    }
    const bitrate = Number(merged.bitrateKbps ?? 5500);
    if (!Number.isFinite(bitrate) || bitrate < 300 || bitrate > 20000) {
      throw new Error(`VALIDATION_ERROR: Video bitrateKbps must be between 300 and 20000 (got ${bitrate}).`);
    }
    const audioMode = merged.audioMode ?? "music_only";
    if (audioMode !== "music_only" && audioMode !== "voice_and_music" && audioMode !== "voice_only") {
          throw new Error(
            `VALIDATION_ERROR: Unsupported audioMode "${audioMode}". Expected music_only, voice_and_music or voice_only.`
          );
        }
    merged.audioMode = audioMode;
    const locale = merged.locale ?? "vi";
    if (locale !== "vi" && locale !== "en") {
      throw new Error(`VALIDATION_ERROR: Unsupported locale "${locale}". Expected vi or en.`);
    }
    merged.locale = locale;
  }
  return merged;
}
