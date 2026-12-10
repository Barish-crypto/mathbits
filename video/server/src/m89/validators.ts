/**
 * M8.9 — Independent Artifact Validators (Non-MP4 Formats)
 *
 * Independently parses and verifies every generated export artifact:
 *  - Interactive Web & Standalone Offline (ZIP CRC, JS syntax via node:vm, pure-JS SHA-256 vector, zero external URLs offline)
 *  - Presentation PPTX (OOXML structure, slide count, non-empty text runs)
 *  - Educational HTML Report (DOM structure, embedded SVGs, zero secret leakage)
 *  - Educational PDF 1.4 Report (%PDF-1.4 header, xref table, page count, readable text)
 *  - Structured Package & Source/Asset Package (manifest schema, SHA-256 parity, required dirs, zero secret leakage)
 */
import fs from "node:fs";
import vm from "node:vm";
import { M89_PACKAGE_SCHEMA_VERSION, type M89ExportFormatId, type M89ExportValidationResult, type M89PackageManifest } from "./types.js";
import { detectSecretLeakage } from "./security.js";
import { inspectZipArchive } from "./zipArchive.js";

export function validateWebBundleZip(params: {
  zipPath: string;
  formatId: "interactive_web" | "standalone_offline";
}): M89ExportValidationResult {
  const checksPassed: string[] = [];
  const checksFailed: string[] = [];
  const warnings: string[] = [];
  const metadata: Record<string, unknown> = {};

  const buf = fs.readFileSync(params.zipPath);
  const entries = inspectZipArchive(buf);
  const byPath = new Map(entries.map((e) => [e.path, e]));
  metadata.entryCount = entries.length;

  for (const req of ["index.html", "styles.css", "app.js", "experience-data.js", "manifest.json", "README.md"]) {
    if (byPath.has(req)) checksPassed.push(`Required web asset present: ${req}`);
    else checksFailed.push(`Missing required web asset: ${req}`);
  }

  const indexHtml = byPath.get("index.html")?.content.toString("utf8") ?? "";
  const appJs = byPath.get("app.js")?.content.toString("utf8") ?? "";

  // Independently verify zero external CDN/http/localhost dependencies in index.html & app.js
  if (/https?:\/\/|\/\/cdn\.|localhost:\d+/i.test(indexHtml) || /fetch\s*\(\s*["']https?:\/\//i.test(appJs)) {
    checksFailed.push("Exported web bundle references external network/dev-server URLs");
  } else {
    checksPassed.push("Verified zero external CDN, cloud API, or dev-server URL references (offline-safe)");
  }

  // Verify every SVG asset referenced in index.html exists in bundle
  const imgMatches = [...indexHtml.matchAll(/src="\.\/([^"]+)"/g)].map((m) => m[1]!);
  for (const rel of imgMatches) {
    if (byPath.has(rel)) checksPassed.push(`Referenced local relative asset verified: ./${rel}`);
    else checksFailed.push(`Broken relative asset reference in index.html: ./${rel}`);
  }

  // Independently execute app.js in an isolated Node VM sandbox to prove syntax & real pure-JS SHA-256 + model computation work!
  try {
    const sandbox: Record<string, unknown> = { globalThis: {} };
    sandbox.globalThis = sandbox;
    const script = new vm.Script(appJs, { filename: "exported-app.js" });
    script.runInNewContext(sandbox, { timeout: 2000 });
    const rt = sandbox.__M89_PORTABLE_RUNTIME__ as
      | { sha256Hex: (s: string) => string; computeModel: (m: string, v: Record<string, unknown>) => Record<string, unknown> }
      | undefined;
    if (!rt) {
      checksFailed.push("Exported app.js failed to register portable runtime");
    } else {
      const nistEmpty = rt.sha256Hex("");
      if (nistEmpty === "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855") {
        checksPassed.push("Independently executed exported app.js in isolated VM: pure-JS SHA-256 matches NIST FIPS 180-4 empty vector");
      } else {
        checksFailed.push(`Exported app.js SHA-256 mismatch: got ${nistEmpty}`);
      }
      const proj = rt.computeModel("phys_projectile_motion", { v0: 20, angleDeg: 45, g: 10 });
      if (Math.abs(Number(proj.rangeM) - 40) < 0.01) {
        checksPassed.push("Exported app.js projectile physics kernel independently verified (v0=20, 45deg, g=10 -> range=40m)");
      } else {
        checksFailed.push(`Exported app.js physics kernel mismatch: ${JSON.stringify(proj)}`);
      }
    }
  } catch (err) {
    checksFailed.push(`Exported app.js VM execution failed: ${err instanceof Error ? err.message : String(err)}`);
  }

  // Secret leakage scan across all text entries
  for (const e of entries) {
    const leaks = detectSecretLeakage(e.content.toString("utf8"));
    if (leaks.length > 0) checksFailed.push(`Secret/path leakage detected in ${e.path}: ${leaks.join("; ")}`);
  }
  if (!checksFailed.some((f) => f.includes("Secret/path leakage"))) {
    checksPassed.push("Zero secret, token, or internal host path leakage across all archive files");
  }

  if (params.formatId === "standalone_offline") {
    warnings.push("Cloud neural TTS is unavailable offline; local OS speechSynthesis and visual subtitles are used instead.");
  }

  return {
    valid: checksFailed.length === 0,
    formatId: params.formatId,
    validatedAt: new Date().toISOString(),
    checksPassed,
    checksFailed,
    warnings,
    metadata,
  };
}

export function validatePptxFile(pptxPath: string): M89ExportValidationResult {
  const checksPassed: string[] = [];
  const checksFailed: string[] = [];
  const warnings: string[] = [];
  const buf = fs.readFileSync(pptxPath);
  const entries = inspectZipArchive(buf);
  const byPath = new Map(entries.map((e) => [e.path, e]));

  for (const req of ["[Content_Types].xml", "_rels/.rels", "ppt/presentation.xml", "ppt/_rels/presentation.xml.rels"]) {
    if (byPath.has(req)) checksPassed.push(`OOXML required part verified: ${req}`);
    else checksFailed.push(`Missing OOXML required part: ${req}`);
  }

  const slideEntries = entries.filter((e) => /^ppt\/slides\/slide\d+\.xml$/.test(e.path));
  if (slideEntries.length >= 4) {
    checksPassed.push(`Parsed ${slideEntries.length} OOXML slides`);
  } else {
    checksFailed.push(`Expected >= 4 slides in PPTX, found ${slideEntries.length}`);
  }

  let emptySlides = 0;
  for (const s of slideEntries) {
    const xml = s.content.toString("utf8");
    const texts = [...xml.matchAll(/<a:t>([^<]+)<\/a:t>/g)].map((m) => m[1]!.trim()).filter(Boolean);
    if (texts.length < 2) emptySlides++;
  }
  if (emptySlides === 0) {
    checksPassed.push("All PPTX slides verified non-empty with title & body text runs");
  } else {
    checksFailed.push(`Detected ${emptySlides} empty or broken slide(s)`);
  }

  warnings.push("Presentation (.pptx) contains static slides; interactive controls require Web/Offline export.");

  return {
    valid: checksFailed.length === 0,
    formatId: "presentation_pptx",
    validatedAt: new Date().toISOString(),
    checksPassed,
    checksFailed,
    warnings,
    metadata: { slideCount: slideEntries.length, archiveEntries: entries.length },
  };
}

export function validateHtmlReportFile(htmlPath: string): M89ExportValidationResult {
  const checksPassed: string[] = [];
  const checksFailed: string[] = [];
  const html = fs.readFileSync(htmlPath, "utf8");

  if (html.includes("<!doctype html>") && html.includes("</html>")) checksPassed.push("Valid HTML5 document envelope verified");
  else checksFailed.push("Malformed HTML5 document structure");

  const svgCount = (html.match(/<svg\b/g) ?? []).length;
  if (svgCount >= 2) checksPassed.push(`Verified ${svgCount} embedded scene SVG diagrams`);
  else checksFailed.push("Expected embedded SVG diagrams missing from HTML report");

  const leaks = detectSecretLeakage(html);
  if (leaks.length === 0) checksPassed.push("Zero secret or internal path leakage in HTML report");
  else checksFailed.push(`Secret/path leakage: ${leaks.join("; ")}`);

  return {
    valid: checksFailed.length === 0,
    formatId: "document_html",
    validatedAt: new Date().toISOString(),
    checksPassed,
    checksFailed,
    warnings: ["Static HTML report; interactive sliders are available in the Web export."],
    metadata: { sizeBytes: Buffer.byteLength(html, "utf8"), embeddedSvgCount: svgCount },
  };
}

export function validatePdfReportFile(pdfPath: string): M89ExportValidationResult {
  const checksPassed: string[] = [];
  const checksFailed: string[] = [];
  const raw = fs.readFileSync(pdfPath, "latin1");

  if (raw.startsWith("%PDF-1.4")) checksPassed.push("Valid %PDF-1.4 header verified");
  else checksFailed.push("Invalid PDF header");

  if (raw.includes("xref") && raw.includes("trailer") && raw.trimEnd().endsWith("%%EOF")) {
    checksPassed.push("Valid PDF xref table, trailer, and %%EOF marker verified");
  } else {
    checksFailed.push("Missing PDF xref/trailer/%%EOF structure");
  }

  const pageMatches = raw.match(/\/Type \/Page\b/g) ?? [];
  if (pageMatches.length >= 1) checksPassed.push(`Verified ${pageMatches.length} PDF page(s)`);
  else checksFailed.push("PDF contains zero pages");

  const extractedTexts = [...raw.matchAll(/\(([^()]{4,})\)\s*Tj/g)].map((m) => m[1]!);
  if (extractedTexts.length >= 8) checksPassed.push(`Verified ${extractedTexts.length} extractable PDF text blocks`);
  else checksFailed.push("PDF text stream extraction yielded insufficient content");

  const leaks = detectSecretLeakage(raw);
  if (leaks.length === 0) checksPassed.push("Zero secret or internal path leakage in PDF report");
  else checksFailed.push(`Secret/path leakage: ${leaks.join("; ")}`);

  return {
    valid: checksFailed.length === 0,
    formatId: "document_pdf",
    validatedAt: new Date().toISOString(),
    checksPassed,
    checksFailed,
    warnings: ["Static PDF 1.4 report; interactive controls are available in the Web export."],
    metadata: { pageCount: pageMatches.length, textBlockCount: extractedTexts.length, sizeBytes: raw.length },
  };
}

export function validateStructuredOrSourceZip(params: {
  zipPath: string;
  formatId: "structured_package" | "source_asset_package";
}): M89ExportValidationResult {
  const checksPassed: string[] = [];
  const checksFailed: string[] = [];
  const buf = fs.readFileSync(params.zipPath);
  const entries = inspectZipArchive(buf);
  const byPath = new Map(entries.map((e) => [e.path, e]));

  const manifestEntry = byPath.get("manifest.json");
  if (!manifestEntry) {
    return {
      valid: false,
      formatId: params.formatId,
      validatedAt: new Date().toISOString(),
      checksPassed,
      checksFailed: ["Missing manifest.json in package"],
      warnings: [],
      metadata: {},
    };
  }

  const manifest = JSON.parse(manifestEntry.content.toString("utf8")) as M89PackageManifest;
  if (manifest.packageSchemaVersion === M89_PACKAGE_SCHEMA_VERSION) {
    checksPassed.push(`Package schema version verified: ${manifest.packageSchemaVersion}`);
  } else {
    checksFailed.push(`Unexpected package schema version: ${manifest.packageSchemaVersion}`);
  }

  for (const req of ["experience.json", "audio/audio_tracks.json", "subtitles/experience.srt", "presets/default_presets.json", "reports/quality_report.json", "README.md"]) {
    if (byPath.has(req)) checksPassed.push(`Required package file verified: ${req}`);
    else checksFailed.push(`Missing required package file: ${req}`);
  }

  if (params.formatId === "source_asset_package") {
    for (const req of ["asset-inventory.json", "dependencies.json", "licenses.json", "runtime-requirements.json", "REPRODUCTION.md"]) {
      if (byPath.has(req)) checksPassed.push(`Required source/asset metadata verified: ${req}`);
      else checksFailed.push(`Missing source/asset metadata: ${req}`);
    }
  }

  // Verify every SHA-256 hash listed in manifest matches actual ZIP contents
  let hashMismatches = 0;
  for (const f of manifest.files ?? []) {
    const actual = byPath.get(f.path);
    if (!actual || actual.sha256 !== f.sha256) hashMismatches++;
  }
  if (hashMismatches === 0) checksPassed.push(`All ${manifest.files.length} manifest SHA-256 checksums verified`);
  else checksFailed.push(`${hashMismatches} file(s) failed SHA-256 checksum verification`);

  for (const e of entries) {
    const leaks = detectSecretLeakage(e.content.toString("utf8"));
    if (leaks.length > 0) checksFailed.push(`Secret/path leakage in ${e.path}: ${leaks.join("; ")}`);
  }
  if (!checksFailed.some((f) => f.includes("Secret/path leakage"))) {
    checksPassed.push("Zero secret, API key, credential, or host path leakage verified");
  }

  return {
    valid: checksFailed.length === 0,
    formatId: params.formatId,
    validatedAt: new Date().toISOString(),
    checksPassed,
    checksFailed,
    warnings: [],
    metadata: { entryCount: entries.length, manifestFilesCount: manifest.files.length },
  };
}

export function getValidatorNameForFormat(formatId: M89ExportFormatId): string {
  switch (formatId) {
    case "interactive_web":
    case "standalone_offline":
      return "validateWebBundleZip (ZIP + VM + Offline URL Scanner)";
    case "video_mp4":
      return "validateExportedMp4 (FFprobe + Frame Decode + SRT)";
    case "presentation_pptx":
      return "validatePptxFile (OOXML ZIP + Slide Text Parser)";
    case "document_html":
      return "validateHtmlReportFile (HTML5 + Embedded SVG + Secret Scan)";
    case "document_pdf":
      return "validatePdfReportFile (PDF 1.4 Header + xref + Text Extractor)";
    case "structured_package":
    case "source_asset_package":
      return "validateStructuredOrSourceZip (Manifest SHA-256 + Schema + Secret Scan)";
  }
}
