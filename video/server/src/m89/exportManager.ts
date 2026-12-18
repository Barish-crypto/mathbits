/**
 * M8.9 — Universal Experience Export Job Manager & History Store
 *
 * Orchestrates:
 *  - M8.8 quality gate enforcement (critical failures ALWAYS block export)
 *  - Full job lifecycle: QUEUED -> PREPARING -> RENDERING -> PACKAGING -> VALIDATING -> COMPLETED | FAILED | CANCELLED
 *  - Safe cancellation & temp artifact cleanup
 *  - Multi-tenant ownership checks & path-contained artifact download resolution
 *  - Persistent export history store
 */
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { getSharedM87Composer, type M87ComposedExperience, type M87ExperienceComposerEngine } from "../m87/index.js";
import { getSharedM88QualityEngine, type M88InteractiveExperienceQualityEngine, type M88QualityReport } from "../m88/index.js";
import {
  M89_SCHEMA_VERSION,
  type M89ExportArtifactRef,
  type M89ExportFormatId,
  type M89ExportJob,
  type M89ExportJobStatus,
  type M89ExportOptions,
  type M89ExportQualityGateSnapshot,
} from "./types.js";
import { getM89Format, listM89Formats, validateFormatOptions } from "./formatRegistry.js";
import { M89ExportProfileRegistry } from "./profileRegistry.js";
import {
  assertContainedPath,
  assertSizeWithinLimit,
  assertTenantOwnership,
  DEFAULT_MAX_ARTIFACT_BYTES,
  sanitizePublicJob,
} from "./security.js";
import { buildZipArchive } from "./zipArchive.js";
import {
  buildEducationalHtmlReport,
  buildEducationalPdfReport,
  buildInteractiveWebEntries,
  buildPptxArchive,
  buildSourceAssetPackageEntries,
  buildStructuredPackageEntries,
} from "./generators.js";
import { renderExperienceToMp4, validateExportedMp4 } from "./videoExporter.js";
import {
  validateHtmlReportFile,
  validatePdfReportFile,
  validatePptxFile,
  validateStructuredOrSourceZip,
  validateWebBundleZip,
} from "./validators.js";

function sha256File(filePath: string): string {
  return crypto.createHash("sha256").update(fs.readFileSync(filePath)).digest("hex");
}

export class M89UniversalExperienceExporter {
  private readonly exportRootDir: string;
  private readonly historyPath: string;
  private readonly jobs = new Map<string, M89ExportJob>();
  private readonly cancelFlags = new Set<string>();
  public readonly profiles: M89ExportProfileRegistry;
  private readonly composer: M87ExperienceComposerEngine;
  private readonly qualityEngine: M88InteractiveExperienceQualityEngine;

  constructor(opts?: {
    exportRootDir?: string;
    composer?: M87ExperienceComposerEngine;
    qualityEngine?: M88InteractiveExperienceQualityEngine;
  }) {
    this.exportRootDir = path.resolve(opts?.exportRootDir ?? path.resolve(process.cwd(), "data", "m89_exports"));
    fs.mkdirSync(this.exportRootDir, { recursive: true });
    this.historyPath = path.join(this.exportRootDir, "m89_export_history.json");
    this.profiles = new M89ExportProfileRegistry(path.join(this.exportRootDir, "m89_export_profiles.json"));
    this.composer = opts?.composer ?? getSharedM87Composer();
    this.qualityEngine = opts?.qualityEngine ?? getSharedM88QualityEngine();
    this.loadHistory();
  }

  private loadHistory(): void {
    if (!fs.existsSync(this.historyPath)) return;
    try {
      const parsed = JSON.parse(fs.readFileSync(this.historyPath, "utf8")) as M89ExportJob[];
      if (Array.isArray(parsed)) {
        for (const j of parsed) {
          if (j && j.jobId) this.jobs.set(j.jobId, j);
        }
      }
    } catch {
      /* ignore corrupt history */
    }
  }

  private persistHistory(): void {
    fs.mkdirSync(this.exportRootDir, { recursive: true });
    fs.writeFileSync(this.historyPath, JSON.stringify([...this.jobs.values()], null, 2), "utf8");
  }

  private transition(job: M89ExportJob, status: M89ExportJobStatus, progressPct: number, message: string): void {
    job.status = status;
    job.progressPct = progressPct;
    job.stageHistory.push({
      status,
      progressPct,
      timestamp: new Date().toISOString(),
      message,
    });
    this.persistHistory();
  }

  listFormats() {
    return listM89Formats();
  }

  listJobs(actor: { id: string; role: string }): M89ExportJob[] {
    return [...this.jobs.values()]
      .filter((j) => actor.role === "admin" || j.ownerId === actor.id)
      .sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1))
      .map((j) => sanitizePublicJob(j));
  }

  getJob(jobId: string, actor: { id: string; role: string }): M89ExportJob | undefined {
    const job = this.jobs.get(jobId);
    if (!job) return undefined;
    assertTenantOwnership(actor, job.ownerId, `export job "${jobId}"`);
    return sanitizePublicJob(job);
  }

  cancelJob(jobId: string, actor: { id: string; role: string }): M89ExportJob {
    const job = this.jobs.get(jobId);
    if (!job) throw new Error(`RESOURCE_NOT_FOUND: Export job "${jobId}" not found.`);
    assertTenantOwnership(actor, job.ownerId, `export job "${jobId}"`);
    if (["COMPLETED", "FAILED", "CANCELLED"].includes(job.status)) {
      return sanitizePublicJob(job);
    }
    this.cancelFlags.add(jobId);
    job.cancelledBy = actor.id;
    job.completedAt = new Date().toISOString();
    this.transition(job, "CANCELLED", job.progressPct, `Cancelled by ${actor.id}`);
    return sanitizePublicJob(job);
  }

  resolveAuthorizedDownload(params: {
    jobId: string;
    artifactId?: string;
    actor: { id: string; role: string };
  }): { filePath: string; fileName: string; mimeType: string; sizeBytes: number } {
    const job = this.jobs.get(params.jobId);
    if (!job) throw new Error(`RESOURCE_NOT_FOUND: Export job "${params.jobId}" not found.`);
    assertTenantOwnership(params.actor, job.ownerId, `export job "${params.jobId}"`);
    if (job.status !== "COMPLETED" || !job.validation?.valid) {
      throw new Error(`EXPORT_NOT_READY: Export job "${params.jobId}" has not completed verified validation.`);
    }
    const art = params.artifactId
      ? job.artifacts.find((a) => a.artifactId === params.artifactId)
      : job.artifacts[0];
    if (!art) throw new Error(`RESOURCE_NOT_FOUND: Artifact not found on export job "${params.jobId}".`);
    const safePath = assertContainedPath(this.exportRootDir, art.internalPath);
    if (!fs.existsSync(safePath)) {
      throw new Error(`ARTIFACT_MISSING: Artifact "${art.fileName}" is missing from storage.`);
    }
    return {
      filePath: safePath,
      fileName: art.fileName,
      mimeType: art.mimeType,
      sizeBytes: art.sizeBytes,
    };
  }

  /**
   * Executes a full M8.9 export job:
   *  1. Resolves experience (by experienceId or direct object).
   *  2. Runs/retrieves M8.8 Quality Report and strictly enforces critical release gates.
   *  3. Runs stage pipeline (QUEUED -> PREPARING -> RENDERING -> PACKAGING -> VALIDATING -> COMPLETED | FAILED | CANCELLED).
   *  4. Independently validates every generated artifact before exposing download links.
   */
  async exportExperience(params: {
    ownerId: string;
    experience?: M87ComposedExperience;
    experienceId?: string;
    formatId?: M89ExportFormatId;
    profileId?: string;
    options?: M89ExportOptions;
    qualityReport?: M88QualityReport;
    /** Optional testing hook to simulate cancellation mid-job */
    simulateCancelAtStage?: "PREPARING" | "RENDERING";
    /** AbortSignal từ M8.11 (cancel/timeout tổng): giết ffmpeg/python đang render. */
    signal?: AbortSignal;
  }): Promise<M89ExportJob> {
    const startMs = performance.now();
    const exp =
      params.experience ??
      (params.experienceId ? this.composer.getExperience(params.experienceId) : undefined);
    if (!exp) {
      throw new Error(`RESOURCE_NOT_FOUND: Experience "${params.experienceId ?? ""}" not found.`);
    }

    // Resolve profile + format + validated options
    let formatId = params.formatId;
    let mergedOptions: M89ExportOptions = { ...(params.options ?? {}) };
    if (params.profileId) {
      const prof = this.profiles.get(params.profileId);
      if (!prof) throw new Error(`RESOURCE_NOT_FOUND: Export profile "${params.profileId}" not found.`);
      if (formatId && formatId !== prof.formatId) {
        throw new Error(`PROFILE_MISMATCH: Profile "${prof.profileId}" targets "${prof.formatId}", not "${formatId}".`);
      }
      formatId = prof.formatId;
      mergedOptions = { ...prof.options, ...mergedOptions };
    }
    if (!formatId) {
      throw new Error("VALIDATION_ERROR: Either formatId or profileId is required.");
    }
    const fmt = getM89Format(formatId);
    if (!fmt) throw new Error(`UNSUPPORTED_FORMAT: Format "${formatId}" is not supported.`);
    const validatedOptions = validateFormatOptions(formatId, mergedOptions);
    const maxBytes = Number(validatedOptions.maxArtifactBytes ?? DEFAULT_MAX_ARTIFACT_BYTES);

    // Mandatory M8.8 Quality Gate Evaluation (cannot be bypassed!)
    const qReport = params.qualityReport ?? this.qualityEngine.evaluateExperience(exp, { persist: true });
    const notTestedCount = qReport.categoryScores.filter((c) => c.status === "NOT_TESTED").length +
      qReport.validatorResults.reduce((sum, v) => sum + v.untestedChecks.length, 0);

    const gateSnapshot: M89ExportQualityGateSnapshot = {
      qualityReportId: qReport.reportId,
      qualitySchemaVersion: qReport.schemaVersion,
      overallStatus: qReport.overallStatus,
      releaseGateDecision: qReport.releaseGate.decision,
      weightedScore: qReport.weightedScore,
      evidenceCoverage: qReport.overallEvidenceCoverage,
      criticalIssuesCount: qReport.criticalIssues.length,
      warningsCount: qReport.warnings.length,
      notTestedCount,
      warningsVisible: qReport.warnings.map((w) => `[${w.code}] ${w.message}`),
    };

    const jobId = `m89-expjob-${crypto.randomBytes(5).toString("hex")}`;
    const createdAt = new Date().toISOString();
    const job: M89ExportJob = {
      schemaVersion: M89_SCHEMA_VERSION,
      jobId,
      ownerId: params.ownerId,
      experienceId: exp.experienceId,
      experienceVersion: exp.schemaVersion,
      topic: exp.topic,
      domain: exp.domain,
      formatId,
      profileId: params.profileId,
      options: validatedOptions,
      status: "QUEUED",
      stageHistory: [{ status: "QUEUED", progressPct: 0, timestamp: createdAt, message: "Export job queued" }],
      progressPct: 0,
      createdAt,
      qualityGate: gateSnapshot,
      artifacts: [],
    };
    this.jobs.set(jobId, job);
    this.persistHistory();

    // Enforce M8.8 hard release gate BEFORE generating any output artifact
    if (qReport.releaseGate.decision === "BLOCKED" || qReport.overallStatus === "BLOCKED" || qReport.overallStatus === "FAIL") {
      job.completedAt = new Date().toISOString();
      job.durationMs = Number((performance.now() - startMs).toFixed(2));
      job.error = {
        code: "QUALITY_GATE_BLOCKED",
        message: `Export blocked by M8.8 Quality Gate (${qReport.reportId}): ${qReport.releaseGate.reason || qReport.overallStatus}`,
      };
      this.transition(job, "FAILED", 10, job.error.message);
      return sanitizePublicJob(job);
    }

    const jobDir = assertContainedPath(this.exportRootDir, path.join(this.exportRootDir, jobId));
    fs.mkdirSync(jobDir, { recursive: true });
    job.startedAt = new Date().toISOString();

    const checkCancelled = () => this.cancelFlags.has(jobId) || Boolean(params.signal?.aborted);

    try {
      this.transition(job, "PREPARING", 20, `Preparing ${fmt.displayName} with M8.8 report ${qReport.reportId}`);
      if (params.simulateCancelAtStage === "PREPARING" || checkCancelled()) {
        this.cancelFlags.add(jobId);
        throw new Error("EXPORT_CANCELLED: Cancelled during PREPARING stage.");
      }

      this.transition(job, "RENDERING", 50, `Generating ${formatId} output artifacts`);
      if (params.simulateCancelAtStage === "RENDERING" || checkCancelled()) {
        this.cancelFlags.add(jobId);
        throw new Error("EXPORT_CANCELLED: Cancelled during RENDERING stage.");
      }

      const artifacts: M89ExportArtifactRef[] = [];
      const registerArtifact = (filePath: string, mimeType: string, entryPoint?: string): M89ExportArtifactRef => {
        const safePath = assertContainedPath(this.exportRootDir, filePath);
        const st = fs.statSync(safePath);
        assertSizeWithinLimit(st.size, maxBytes);
        const ref: M89ExportArtifactRef = {
          artifactId: `art-${crypto.randomBytes(4).toString("hex")}`,
          fileName: path.basename(safePath),
          relativePath: path.relative(this.exportRootDir, safePath).replace(/\\/g, "/"),
          internalPath: safePath,
          mimeType,
          sizeBytes: st.size,
          sha256: sha256File(safePath),
          entryPoint,
        };
        artifacts.push(ref);
        return ref;
      };

      let validationResult;

      if (formatId === "interactive_web" || formatId === "standalone_offline") {
        const { entries } = buildInteractiveWebEntries({
          experience: exp,
          qualityReport: qReport,
          offlineMode: formatId === "standalone_offline",
        });
        this.transition(job, "PACKAGING", 75, "Packaging portable web bundle ZIP & extracted directory");
        const zipBuf = buildZipArchive(entries, maxBytes);
        const zipPath = path.join(jobDir, `${formatId}_${exp.experienceId}.zip`);
        fs.writeFileSync(zipPath, zipBuf);
        // Also write runnable unpacked directory alongside ZIP for immediate local inspection
        const unpackedDir = path.join(jobDir, "web_app");
        for (const e of entries) {
          const outFile = assertContainedPath(unpackedDir, path.join(unpackedDir, e.path));
          fs.mkdirSync(path.dirname(outFile), { recursive: true });
          fs.writeFileSync(outFile, e.content);
        }
        registerArtifact(zipPath, "application/zip", "web_app/index.html");

        this.transition(job, "VALIDATING", 90, "Running independent ZIP, offline URL, and VM runtime validation");
        validationResult = validateWebBundleZip({ zipPath, formatId });
      } else if (formatId === "video_mp4") {
        const videoOut = await renderExperienceToMp4({
          experience: exp,
          outputDir: jobDir,
          options: validatedOptions,
          recentMusicHistoryPath: path.join(this.exportRootDir, "recent_music_tracks.json"),
          isCancelled: checkCancelled,
          signal: params.signal,
        });
        this.transition(job, "PACKAGING", 75, "Finalizing rendered MP4, SRT subtitles, and decoded preview frame");
        registerArtifact(videoOut.mp4Path, "video/mp4");
        if (videoOut.srtPath) registerArtifact(videoOut.srtPath, "application/x-subrip");
        registerArtifact(videoOut.framePreviewPath, "image/png");

        this.transition(job, "VALIDATING", 90, "Probing MP4 streams with FFprobe and verifying frame decode");
        validationResult = await validateExportedMp4({
          mp4Path: videoOut.mp4Path,
          srtPath: videoOut.srtPath,
          framePreviewPath: videoOut.framePreviewPath,
          expectedWidth: videoOut.width,
          expectedHeight: videoOut.height,
          expectedDurationSec: videoOut.expectedDurationSec,
          expectAudio: validatedOptions.includeAudio !== false,
          audioMode: videoOut.audioMode,
          musicTrackTitle: videoOut.musicTrackTitle,
          musicProvider: videoOut.musicProvider,
          musicAuthor: videoOut.musicAuthor,
          musicLicense: videoOut.musicLicense,
          musicLicenseUrl: videoOut.musicLicenseUrl,
          musicSourceUrl: videoOut.musicSourceUrl,
          loudnormApplied: videoOut.loudnormApplied,
          loudnormTargetLufs: videoOut.loudnormTargetLufs,
          loudnessBeforeLufs: videoOut.loudnessBeforeLufs,
          loudnessAfterLufs: videoOut.loudnessAfterLufs,
          tiktokSafeZoneCompliant: videoOut.tiktokSafeZoneCompliant,
          p1VerificationSummary: videoOut.p1VerificationSummary,
          sceneDurationsSec: videoOut.sceneDurationsSec,
          narrationSource: videoOut.narrationSource,
          captionSource: videoOut.captionSource,
          renderBinding: videoOut.renderBinding,
          voiceUsed: videoOut.voiceUsed,
          voiceAvailable: videoOut.voiceAvailable,
          musicAvailable: videoOut.musicAvailable,
          fallbackReason: videoOut.fallbackReason ?? null,
          requestedAudioMode: videoOut.requestedAudioMode,
          audioValidation: videoOut.audioValidation,
        });
      } else if (formatId === "presentation_pptx") {
        const { buffer } = buildPptxArchive({ experience: exp, qualityReport: qReport });
        this.transition(job, "PACKAGING", 75, "Packaging OOXML .pptx deck");
        const pptxPath = path.join(jobDir, `${exp.experienceId}_presentation.pptx`);
        assertSizeWithinLimit(buffer.length, maxBytes);
        fs.writeFileSync(pptxPath, buffer);
        registerArtifact(pptxPath, fmt.mimeType);

        this.transition(job, "VALIDATING", 90, "Independently parsing PPTX OOXML structure and slides");
        validationResult = validatePptxFile(pptxPath);
      } else if (formatId === "document_html") {
        const html = buildEducationalHtmlReport({ experience: exp, qualityReport: qReport });
        this.transition(job, "PACKAGING", 75, "Writing print-ready HTML5 report");
        const htmlPath = path.join(jobDir, `${exp.experienceId}_report.html`);
        assertSizeWithinLimit(Buffer.byteLength(html, "utf8"), maxBytes);
        fs.writeFileSync(htmlPath, html, "utf8");
        registerArtifact(htmlPath, "text/html");

        this.transition(job, "VALIDATING", 90, "Validating HTML5 structure, embedded SVGs, and secret hygiene");
        validationResult = validateHtmlReportFile(htmlPath);
      } else if (formatId === "document_pdf") {
        const { buffer } = buildEducationalPdfReport({ experience: exp, qualityReport: qReport });
        this.transition(job, "PACKAGING", 75, "Writing multi-page PDF 1.4 report");
        const pdfPath = path.join(jobDir, `${exp.experienceId}_report.pdf`);
        assertSizeWithinLimit(buffer.length, maxBytes);
        fs.writeFileSync(pdfPath, buffer);
        registerArtifact(pdfPath, "application/pdf");

        this.transition(job, "VALIDATING", 90, "Validating PDF 1.4 header, xref table, page count, and extractable text");
        validationResult = validatePdfReportFile(pdfPath);
      } else if (formatId === "structured_package") {
        const { entries } = buildStructuredPackageEntries({ experience: exp, qualityReport: qReport });
        this.transition(job, "PACKAGING", 75, "Packaging canonical m8.9.package.v1 ZIP archive");
        const zipBuf = buildZipArchive(entries, maxBytes);
        const zipPath = path.join(jobDir, `${exp.experienceId}_structured_package.zip`);
        fs.writeFileSync(zipPath, zipBuf);
        registerArtifact(zipPath, "application/zip");

        this.transition(job, "VALIDATING", 90, "Verifying manifest schema, SHA-256 checksums, and secret hygiene");
        validationResult = validateStructuredOrSourceZip({ zipPath, formatId });
      } else {
        const { entries } = buildSourceAssetPackageEntries({ experience: exp, qualityReport: qReport });
        this.transition(job, "PACKAGING", 75, "Packaging Source & Asset Reproducibility Archive");
        const zipBuf = buildZipArchive(entries, maxBytes);
        const zipPath = path.join(jobDir, `${exp.experienceId}_source_assets.zip`);
        fs.writeFileSync(zipPath, zipBuf);
        registerArtifact(zipPath, "application/zip");

        this.transition(job, "VALIDATING", 90, "Verifying asset inventory, licenses, SHA-256 hashes, and secret scrubbing");
        validationResult = validateStructuredOrSourceZip({ zipPath, formatId: "source_asset_package" });
      }

      job.artifacts = artifacts;
      job.validation = validationResult;
      job.completedAt = new Date().toISOString();
      job.durationMs = Number((performance.now() - startMs).toFixed(2));

      if (!validationResult.valid) {
        job.error = {
          code: "EXPORT_VALIDATION_FAILED",
          message: validationResult.checksFailed.join("; "),
        };
        this.transition(job, "FAILED", 95, `Validation failed: ${job.error.message}`);
      } else {
        this.transition(job, "COMPLETED", 100, `Export validated and ready (${artifacts[0]?.fileName})`);
      }

      return sanitizePublicJob(job);
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      const isCancel = msg.startsWith("EXPORT_CANCELLED") || checkCancelled();
      // Clean up partial output directory on failure or cancellation
      try {
        fs.rmSync(jobDir, { recursive: true, force: true });
      } catch {
        /* ignore cleanup errors */
      }
      job.artifacts = [];
      job.completedAt = new Date().toISOString();
      job.durationMs = Number((performance.now() - startMs).toFixed(2));
      if (isCancel) {
        job.cancelledBy = params.ownerId;
        this.transition(job, "CANCELLED", job.progressPct, msg);
      } else {
        job.error = {
          code: (err as Error & { code?: string }).code ?? "EXPORT_FAILED",
          message: msg,
        };
        this.transition(job, "FAILED", job.progressPct, msg);
      }
      return sanitizePublicJob(job);
    } finally {
      this.cancelFlags.delete(jobId);
    }
  }
}

let sharedExporter: M89UniversalExperienceExporter | null = null;

export function getSharedM89ExportManager(): M89UniversalExperienceExporter {
  if (!sharedExporter) {
    sharedExporter = new M89UniversalExperienceExporter();
  }
  return sharedExporter;
}
