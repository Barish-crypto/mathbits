/**
 * M4.3 Phase B — Universal Topic-to-Video Orchestrator.
 *
 * Coordinates existing M3 KnowledgeService, M4.2 DomainPlugin registry/renderers,
 * M4.1.1 encode/subtitle/audio/QC modules, and SQLite job+artifact persistence
 * through one unified 16-stage dependency-aware pipeline.
 *
 * Supports:
 * - Sequential and dependency-aware safe parallel execution
 * - Bounded per-stage retries
 * - Checkpoint resume (reuses valid SHA256-verified artifacts without regenerating)
 * - Cooperative cancellation
 * - Full execution trace
 */
import { execFile } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { promisify } from "node:util";
import { getFFmpegCommand } from "../utils/platform.js";
import type { DomainModel, DomainSceneFrame, DomainState, DomainTimeline } from "../domains/types.js";
import { domainFrameToLavfi } from "../domains/render/domainLavfi.js";
const brandWatermarkFilter = (..._args: unknown[]) => "";
import { encodeProfileFor } from "../rendering/encodeProfiles.js";
import { resolveTrendEpicMusic } from "../audio/musicLibrary.js";
import { ProviderManager } from "../providers/providerManager.js";
import { loadPriorProductions } from "../content/priorProductions.js";
import { getDb } from "../db/index.js";
import {
  M43_STAGE_DEPENDENCIES,
  M43_STAGE_ORDER,
  type M43AuthoritativeTimeline,
  type M43CreateJobInput,
  type M43JobRecord,
  type M43QualityReport,
  type M43StageId,
  type M43TraceabilityManifest,
} from "./types.js";
import { M43JobStore, computeFileSha256, verifyArtifactIntegrity } from "./jobStore.js";
import { detectM43Domain, type M43DomainDetectionResult } from "./domainAdapter.js";
import {
  buildAndValidateResearchWithM3,
  buildTraceabilityManifest,
  type ResearchBundle,
} from "./knowledgeBridge.js";
import {
  buildAuthoritativeTimeline,
  buildM43EducationalScript,
  buildM43Storyboard,
  buildM43VideoConcept,
  renderSubtitlesFromTimeline,
  validateAuthoritativeTimeline,
  type M43EducationalScript,
  type M43Storyboard,
  type M43VideoConcept,
} from "./timelineEngine.js";
import { probeMediaFile, runM43QualityGates } from "./qualityGates.js";
import { M44AssetManager } from "../m44/assetManager.js";
import { buildScientificMotionScene } from "../m44/scientificMotion.js";
import { renderM44SceneToMp4 } from "../m44/renderer.js";
import { runM44VisualAndScientificQc } from "../m44/qualityIntegration.js";
import type { M44DynamicSceneSpec, M44EvaluatedScene, M44RenderMetrics, M44VisualQcReport } from "../m44/types.js";

const execFileAsync = promisify(execFile);

function resolveFontPath(): string | null {
  if (process.env.FFMPEG_DRAWTEXT_FONT && fs.existsSync(process.env.FFMPEG_DRAWTEXT_FONT)) {
    return process.env.FFMPEG_DRAWTEXT_FONT;
  }
  const candidates = [
    "C:/Windows/Fonts/arial.ttf",
    "C:/Windows/Fonts/segoeui.ttf",
    "/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf",
  ];
  return candidates.find((p) => fs.existsSync(p)) || null;
}

function escapeAssFilterPath(p: string): string {
  return path.resolve(p).replace(/\\/g, "/").replace(/:/g, "\\:").replace(/'/g, "\\'");
}

/** Optional test hook to inject transient failures or inspect stage execution order. */
export interface M43RunHooks {
  beforeStage?: (stageId: M43StageId, attempt: number, job: M43JobRecord) => Promise<void> | void;
  afterStage?: (stageId: M43StageId, job: M43JobRecord) => Promise<void> | void;
}

interface StageContext {
  job: M43JobRecord;
  detection?: M43DomainDetectionResult;
  model?: DomainModel;
  states?: DomainState[];
  frames?: DomainSceneFrame[];
  domainTimeline?: DomainTimeline;
  scientificValidation?: { ok: boolean; issues: Array<{ severity: "error" | "warning" | "info"; code: string; message: string; stateId?: string }> };
  research?: ResearchBundle;
  concept?: M43VideoConcept;
  script?: M43EducationalScript;
  storyboard?: M43Storyboard;
  timeline?: M43AuthoritativeTimeline;
  traceability?: M43TraceabilityManifest;
  voiceAudioPath?: string | null;
  mixedAudioPath?: string | null;
  audioDurationSec?: number | null;
  srtPath?: string | null;
  assPath?: string | null;
  assContent?: string | null;
  intermediateClipPath?: string | null;
  finalMp4Path?: string | null;
  qcReport?: M43QualityReport;
  m44Spec?: M44DynamicSceneSpec;
  m44EvaluatedSamples?: M44EvaluatedScene[];
  m44RenderMetrics?: M44RenderMetrics;
  m44QcReport?: M44VisualQcReport;
}

const M43_VIETNAMESE_DIACRITICS_RE =
  /[àáạảãâầấậẩẫăằắặẳẵèéẹẻẽêềếệểễìíịỉĩòóọỏõôồốộổỗơờớợởỡùúụủũưừứựửữỳýỵỷỹđ]/i;

/**
 * When an English video (`language: "en"`) uses an M4.2 domain plugin whose default
 * labels are Vietnamese, localize the rendered frame titles/captions/disclaimers so
 * English jobs never stamp Vietnamese board copy on top of English narration.
 */
function localizeDomainFramesForLanguage(
  frames: DomainSceneFrame[],
  language: string,
  topic: string
): DomainSceneFrame[] {
  if (!/^en\b/i.test(String(language || "").trim())) return frames;
  const safeTopic = String(topic || "").trim();
  return frames.map((f) => {
    const rawTitle = String(f.title || "");
    const title = M43_VIETNAMESE_DIACRITICS_RE.test(rawTitle) && safeTopic ? safeTopic : rawTitle;
    const status = f.status
      ? M43_VIETNAMESE_DIACRITICS_RE.test(f.status)
        ? safeTopic || f.status
        : f.status.replace(/_/g, " ")
      : undefined;
    const caption =
      f.caption && !M43_VIETNAMESE_DIACRITICS_RE.test(f.caption) ? f.caption : undefined;
    const simplificationNote = f.simplificationNote
      ? M43_VIETNAMESE_DIACRITICS_RE.test(f.simplificationNote)
        ? "Illustrative teaching model — simplified for visual clarity."
        : f.simplificationNote
      : undefined;
    const equationLines = f.equationLines?.filter((line) => !M43_VIETNAMESE_DIACRITICS_RE.test(line));
    const primitives = f.primitives.map((p) => {
      if (p.text && M43_VIETNAMESE_DIACRITICS_RE.test(p.text)) {
        return { ...p, text: p.text.trim() === f.title.trim() ? title : undefined };
      }
      return p;
    });
    return {
      ...f,
      title,
      status,
      caption,
      simplificationNote,
      equationLines: equationLines && equationLines.length > 0 ? equationLines : undefined,
      primitives,
    };
  });
}

/**
 * Render M4.2 DomainSceneFrames to a crisp intermediate H.264 MP4 at target width/height/fps.
 * Renders each unique frame PNG once, then concatenates with exact per-frame durations
 * so 45–65s vertical 1080×1920@30fps renders stay deterministic and fast.
 */
async function renderM43DomainIntermediateClip(opts: {
  frames: DomainSceneFrame[];
  workDir: string;
  outMp4Path: string;
  width: number;
  height: number;
  fps: number;
  durationSec: number;
}): Promise<{ mp4Path: string; framePngPaths: string[] }> {
  const framesDir = path.join(opts.workDir, "frames");
  fs.mkdirSync(framesDir, { recursive: true });
  const font = resolveFontPath();
  const framePngPaths: string[] = [];

  for (let i = 0; i < opts.frames.length; i++) {
    const png = path.join(framesDir, `frame_${String(i).padStart(4, "0")}.png`);
    const vf = domainFrameToLavfi(opts.frames[i]!, opts.width, opts.height, font);
    await execFileAsync(
      getFFmpegCommand(),
      [
        "-y",
        "-f",
        "lavfi",
        "-i",
        `color=c=0x020617:s=${opts.width}x${opts.height}:d=0.04`,
        "-vf",
        vf,
        "-frames:v",
        "1",
        png,
      ],
      { maxBuffer: 16 * 1024 * 1024 }
    );
    framePngPaths.push(png);
  }

  // Build ffmpeg concat list so total duration matches `durationSec` accurately
  const perFrame = opts.durationSec / Math.max(1, framePngPaths.length);
  const concatPath = path.join(framesDir, "concat.txt");
  const lines: string[] = [];
  for (const p of framePngPaths) {
    lines.push(`file '${p.replace(/\\/g, "/").replace(/'/g, "'\\''")}'`);
    lines.push(`duration ${perFrame.toFixed(4)}`);
  }
  // FFmpeg concat demuxer requires the final file listed once more without duration
  const last = framePngPaths[framePngPaths.length - 1]!;
  lines.push(`file '${last.replace(/\\/g, "/").replace(/'/g, "'\\''")}'`);
  fs.writeFileSync(concatPath, lines.join("\n") + "\n", "utf-8");

  // Add subtle continuous animated progress bar at bottom above watermark so frames have real motion continuity
  const barY = Math.round(opts.height * 0.91);
  const progressVf = `fps=${opts.fps},format=yuv420p,drawbox=x=48:y=${barY}:w=${opts.width - 96}:h=6:color=0x1e293b@0.85:t=fill,drawbox=x=48:y=${barY}:w='max(8,(${opts.width - 96})*min(1,t/${opts.durationSec.toFixed(2)}))':h=6:color=0x38bdf8@0.95:t=fill`;

  await execFileAsync(
    getFFmpegCommand(),
    [
      "-y",
      "-f",
      "concat",
      "-safe",
      "0",
      "-i",
      concatPath,
      "-vf",
      progressVf,
      "-t",
      opts.durationSec.toFixed(2),
      "-c:v",
      "libx264",
      "-preset",
      "fast",
      "-crf",
      "18",
      "-pix_fmt",
      "yuv420p",
      "-an",
      opts.outMp4Path,
    ],
    { maxBuffer: 16 * 1024 * 1024 }
  );

  if (!fs.existsSync(opts.outMp4Path) || fs.statSync(opts.outMp4Path).size < 1024) {
    throw new Error(`M4.3 intermediate clip failed: ${opts.outMp4Path}`);
  }
  return { mp4Path: opts.outMp4Path, framePngPaths };
}

export class M43TopicToVideoOrchestrator {
  readonly store: M43JobStore;
  private dbPath?: string;

  constructor(opts?: { dbPath?: string; baseOutputDir?: string }) {
    this.dbPath = opts?.dbPath;
    this.store = new M43JobStore(opts);
  }

  createJob(input: M43CreateJobInput): M43JobRecord {
    return this.store.createJob(input);
  }

  getJob(jobId: string): M43JobRecord | null {
    return this.store.getJob(jobId);
  }

  listJobs(limit = 30): M43JobRecord[] {
    return this.store.listJobs(limit);
  }

  cancelJob(jobId: string): M43JobRecord {
    return this.store.requestCancel(jobId);
  }

  /**
   * Execute (or resume) a job from its last valid checkpoint.
   * Already-completed stages whose persisted artifacts pass SHA256 verification are skipped.
   */
  async runJob(jobId: string, hooks?: M43RunHooks): Promise<M43JobRecord> {
    let job = this.store.getJob(jobId);
    if (!job) throw new Error(`M4.3 job not found: ${jobId}`);
    if (job.cancelRequested || job.status === "CANCELLED") {
      this.markRemainingCancelled(job);
      return this.store.getJob(jobId)!;
    }

    // Clear cancel flag only if explicitly resuming a failed/partial job; keep cancel if requested
    this.store.updateJob(jobId, { status: "RUNNING", error: null });
    job = this.store.getJob(jobId)!;

    const ctx: StageContext = { job };
    this.hydrateContextFromValidArtifacts(ctx);

    const completed = new Set<M43StageId>();
    for (const stageId of M43_STAGE_ORDER) {
      const st = job.stages[stageId];
      if (st?.status === "COMPLETED" && this.stageArtifactsValid(job, stageId)) {
        completed.add(stageId);
      }
    }

    const pending = new Set<M43StageId>(
      M43_STAGE_ORDER.filter((s) => !completed.has(s))
    );

    while (pending.size > 0) {
      if (this.store.isCancelRequested(jobId)) {
        this.markRemainingCancelled(this.store.getJob(jobId)!);
        return this.store.getJob(jobId)!;
      }

      const ready = [...pending].filter((s) =>
        M43_STAGE_DEPENDENCIES[s].every((dep) => completed.has(dep))
      );

      if (ready.length === 0) {
        // Deadlock or upstream failure
        break;
      }

      // Parallel execution where safe (when executionMode === "parallel_safe" and >1 independent ready stages)
      const batch =
        job.config.executionMode === "parallel_safe" && ready.length > 1
          ? ready
          : [ready[0]!];

      const results = await Promise.all(
        batch.map(async (stageId) => {
          const outcome = await this.executeStageWithRetry(ctx, stageId, hooks);
          return { stageId, outcome };
        })
      );

      let stopRun = false;
      for (const { stageId, outcome } of results) {
        pending.delete(stageId);
        if (outcome === "COMPLETED") {
          completed.add(stageId);
        } else if (outcome === "UNSUPPORTED") {
          // Mark remaining stages SKIPPED honestly
          for (const rem of pending) {
            const st = this.store.getJob(jobId)!.stages[rem];
            this.store.upsertStageRun(jobId, {
              ...st,
              status: "SKIPPED",
              error: "Upstream domain detection returned UNSUPPORTED.",
            });
          }
          pending.clear();
          this.store.updateJob(jobId, {
            status: "UNSUPPORTED",
            completedAt: new Date().toISOString(),
          });
          stopRun = true;
          break;
        } else if (outcome === "CANCELLED") {
          this.markRemainingCancelled(this.store.getJob(jobId)!);
          stopRun = true;
          break;
        } else {
          // Stage FAILED after retries — stop downstream dependent stages
          for (const rem of pending) {
            const st = this.store.getJob(jobId)!.stages[rem];
            if (st.status === "PENDING" || st.status === "READY") {
              this.store.upsertStageRun(jobId, {
                ...st,
                status: "SKIPPED",
                error: `Blocked by failed upstream stage: ${stageId}`,
              });
            }
          }
          this.store.updateJob(jobId, {
            status: "FAILED",
            error: `Stage ${stageId} failed`,
            completedAt: new Date().toISOString(),
          });
          stopRun = true;
          break;
        }
      }

      if (stopRun) break;
    }

    const finalJob = this.store.getJob(jobId)!;
    if (finalJob.status === "RUNNING") {
      const allCompleted = M43_STAGE_ORDER.every((s) => finalJob.stages[s]?.status === "COMPLETED");
      const qcFail = finalJob.validationSummary.automatedQcVerdict === "FAILED";
      const nextStatus = allCompleted
        ? qcFail
          ? "PARTIAL"
          : "COMPLETED"
        : "PARTIAL";
      this.store.updateJob(jobId, {
        status: nextStatus,
        completedAt: new Date().toISOString(),
      });
    }

    return this.store.getJob(jobId)!;
  }

  private stageArtifactsValid(job: M43JobRecord, stageId: M43StageId): boolean {
    const st = job.stages[stageId];
    if (!st || !st.artifactIds.length) return false;
    for (const artId of st.artifactIds) {
      const latest = this.store.getLatestArtifact(job.jobId, artId);
      if (!latest) return false;
      if (!verifyArtifactIntegrity(latest).valid) return false;
    }
    return true;
  }

  private hydrateContextFromValidArtifacts(ctx: StageContext): void {
    const job = ctx.job;
    const readJson = <T>(artifactId: string): T | null => {
      const a = this.store.getLatestArtifact(job.jobId, artifactId);
      if (!a || !verifyArtifactIntegrity(a).valid) return null;
      try {
        return JSON.parse(fs.readFileSync(a.filePath, "utf-8")) as T;
      } catch {
        return null;
      }
    };

    if (job.normalizedTopic) {
      ctx.detection = detectM43Domain(job.normalizedTopic);
    }
    const model = readJson<DomainModel>("domain_model");
    if (model) ctx.model = model;
    const states = readJson<{ states: DomainState[]; validation?: StageContext["scientificValidation"] }>(
      "simulation_states"
    );
    if (states?.states) {
      ctx.states = states.states;
      if (states.validation) ctx.scientificValidation = states.validation;
    }
    const frames = readJson<{ frames: DomainSceneFrame[]; timeline?: DomainTimeline }>("visualization_frames");
    if (frames?.frames) {
      ctx.frames = frames.frames;
      if (frames.timeline) ctx.domainTimeline = frames.timeline;
    }
    const research = readJson<ResearchBundle>("research_report");
    if (research) ctx.research = research;
    const concept = readJson<M43VideoConcept>("video_concept");
    if (concept) ctx.concept = concept;
    const script = readJson<M43EducationalScript>("script");
    if (script) ctx.script = script;
    const storyboard = readJson<M43Storyboard>("storyboard");
    if (storyboard) ctx.storyboard = storyboard;
    const timeline = readJson<M43AuthoritativeTimeline>("timeline");
    if (timeline) ctx.timeline = timeline;
    const trace = readJson<M43TraceabilityManifest>("traceability_manifest");
    if (trace) ctx.traceability = trace;

    const audioArt = this.store.getLatestArtifact(job.jobId, "audio_mix");
    if (audioArt && verifyArtifactIntegrity(audioArt).valid) {
      ctx.mixedAudioPath = audioArt.filePath;
      if (typeof audioArt.metadata.durationSec === "number") {
        ctx.audioDurationSec = audioArt.metadata.durationSec;
      }
    }
    const assArt = this.store.getLatestArtifact(job.jobId, "subtitles_ass");
    if (assArt && verifyArtifactIntegrity(assArt).valid) {
      ctx.assPath = assArt.filePath;
      ctx.assContent = fs.readFileSync(assArt.filePath, "utf-8");
    }
    const clipArt = this.store.getLatestArtifact(job.jobId, "intermediate_clip");
    if (clipArt && verifyArtifactIntegrity(clipArt).valid) {
      ctx.intermediateClipPath = clipArt.filePath;
    }
    const mp4Art = this.store.getLatestArtifact(job.jobId, "final_mp4");
    if (mp4Art && verifyArtifactIntegrity(mp4Art).valid) {
      ctx.finalMp4Path = mp4Art.filePath;
    }
  }

  private markRemainingCancelled(job: M43JobRecord): void {
    for (const s of M43_STAGE_ORDER) {
      const st = job.stages[s];
      if (st && (st.status === "PENDING" || st.status === "READY" || st.status === "RUNNING")) {
        this.store.upsertStageRun(job.jobId, {
          ...st,
          status: "CANCELLED",
          endedAt: new Date().toISOString(),
          error: "Cancelled by user",
        });
      }
    }
    this.store.updateJob(job.jobId, {
      status: "CANCELLED",
      cancelRequested: true,
      completedAt: new Date().toISOString(),
    });
  }

  private async executeStageWithRetry(
    ctx: StageContext,
    stageId: M43StageId,
    hooks?: M43RunHooks
  ): Promise<"COMPLETED" | "FAILED" | "UNSUPPORTED" | "CANCELLED"> {
    const jobId = ctx.job.jobId;
    const st = this.store.getJob(jobId)!.stages[stageId];
    const maxAttempts = Math.max(1, st.maxRetries + 1);

    for (let attempt = st.attempts + 1; attempt <= st.attempts + maxAttempts; attempt++) {
      if (this.store.isCancelRequested(jobId)) {
        return "CANCELLED";
      }
      const startedAt = new Date().toISOString();
      const t0 = Date.now();
      this.store.upsertStageRun(jobId, {
        ...st,
        status: "RUNNING",
        startedAt,
        attempts: attempt,
        error: null,
      });

      try {
        if (hooks?.beforeStage) {
          await hooks.beforeStage(stageId, attempt, this.store.getJob(jobId)!);
        }
        const res = await this.runSingleStage(ctx, stageId);
        const endedAt = new Date().toISOString();
        const durationMs = Date.now() - t0;

        if (res.unsupported) {
          this.store.upsertStageRun(jobId, {
            ...st,
            status: "PARTIAL",
            startedAt,
            endedAt,
            durationMs,
            attempts: attempt,
            inputSummary: res.inputSummary,
            outputSummary: res.outputSummary,
            artifactIds: res.artifactIds,
            error: res.unsupportedReason || "Unsupported domain/concept",
            validation: { ok: false, warnings: [], errors: [res.unsupportedReason || "UNSUPPORTED"] },
          });
          return "UNSUPPORTED";
        }

        // Non-negotiable: no stage may claim COMPLETED without producing >=1 registered artifact
        if (!res.artifactIds.length) {
          throw new Error(`Stage ${stageId} produced no registered artifact`);
        }

        this.store.upsertStageRun(jobId, {
          ...st,
          status: "COMPLETED",
          startedAt,
          endedAt,
          durationMs,
          attempts: attempt,
          inputSummary: res.inputSummary,
          outputSummary: res.outputSummary,
          artifactIds: res.artifactIds,
          error: null,
          validation: res.validation || { ok: true, warnings: [], errors: [] },
        });
        if (hooks?.afterStage) {
          await hooks.afterStage(stageId, this.store.getJob(jobId)!);
        }
        return "COMPLETED";
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        const endedAt = new Date().toISOString();
        const durationMs = Date.now() - t0;
        const isLast = attempt >= st.attempts + maxAttempts;
        this.store.upsertStageRun(jobId, {
          ...st,
          status: isLast ? "FAILED" : "READY",
          startedAt,
          endedAt,
          durationMs,
          attempts: attempt,
          error: msg,
          validation: { ok: false, warnings: [], errors: [msg] },
        });
        if (isLast) return "FAILED";
      }
    }
    return "FAILED";
  }

  private async runSingleStage(
    ctx: StageContext,
    stageId: M43StageId
  ): Promise<{
    inputSummary: Record<string, unknown>;
    outputSummary: Record<string, unknown>;
    artifactIds: string[];
    validation?: { ok: boolean; warnings: string[]; errors: string[] };
    unsupported?: boolean;
    unsupportedReason?: string;
  }> {
    const job = this.store.getJob(ctx.job.jobId)!;
    const { jobId, workDir } = job;

    switch (stageId) {
      case "topic_understanding": {
        const payload = {
          originalTopic: job.originalTopic,
          normalizedTopic: job.normalizedTopic,
          language: job.language,
          targetAudience: job.targetAudience,
          orientation: job.orientation,
          targetDurationSec: job.targetDurationSec,
        };
        const art = this.store.writeVersionedJsonArtifact({
          jobId,
          workDir,
          artifactId: "topic_understanding",
          type: "research_report",
          producedByStage: stageId,
          payload,
        });
        return {
          inputSummary: { originalTopic: job.originalTopic },
          outputSummary: payload,
          artifactIds: [art.artifactId],
        };
      }

      case "domain_detection": {
        const det = detectM43Domain(job.normalizedTopic);
        ctx.detection = det;
        const art = this.store.writeVersionedJsonArtifact({
          jobId,
          workDir,
          artifactId: "domain_detection",
          type: "domain_model",
          producedByStage: stageId,
          dependencies: ["topic_understanding"],
          payload: det.supported
            ? {
                supported: true,
                domainId: det.domainId,
                conceptId: det.conceptId,
                capability: det.capability,
                limitations: det.limitations,
              }
            : det,
        });
        if (!det.supported) {
          this.store.updateJob(jobId, {
            domainId: det.detectedDomain,
            conceptId: null,
            capabilityStatus: "UNSUPPORTED",
            error: det.reason,
            validationSummary: {
              ...job.validationSummary,
              limitations: [det.reason],
            },
          });
          return {
            inputSummary: { normalizedTopic: job.normalizedTopic },
            outputSummary: { supported: false, reason: det.reason },
            artifactIds: [art.artifactId],
            unsupported: true,
            unsupportedReason: det.reason,
          };
        }
        this.store.updateJob(jobId, {
          domainId: det.domainId,
          conceptId: det.conceptId,
          capabilityStatus: det.capability,
          validationSummary: {
            ...job.validationSummary,
            limitations: [...det.limitations],
          },
        });
        return {
          inputSummary: { normalizedTopic: job.normalizedTopic },
          outputSummary: { domainId: det.domainId, conceptId: det.conceptId, capability: det.capability },
          artifactIds: [art.artifactId],
        };
      }

      case "research_plan": {
        const det = ctx.detection;
        if (!det || !det.supported) throw new Error("Domain detection missing before research_plan");
        const model = det.plugin.buildModel({ topic: job.normalizedTopic, conceptId: det.conceptId });
        const states = det.plugin.generateStates(model, { stepCount: 16 });
        const frames = det.plugin.buildVisualization(model, states);
        const sciVal = det.plugin.validateScientificConsistency(model, states, frames);
        const domTl = det.plugin.buildTimeline(model, frames, job.targetDurationSec);
        ctx.model = model;
        ctx.states = states;
        ctx.frames = frames;
        ctx.scientificValidation = sciVal;
        ctx.domainTimeline = domTl;

        const modelArt = this.store.writeVersionedJsonArtifact({
          jobId,
          workDir,
          artifactId: "domain_model",
          type: "domain_model",
          producedByStage: stageId,
          dependencies: ["domain_detection"],
          payload: model,
        });
        const planArt = this.store.writeVersionedJsonArtifact({
          jobId,
          workDir,
          artifactId: "research_plan",
          type: "research_report",
          producedByStage: stageId,
          dependencies: [modelArt.artifactId],
          payload: {
            domainId: det.domainId,
            conceptId: det.conceptId,
            modelTitle: model.title,
            assumptions: model.assumptions,
            units: model.units,
            stateCount: states.length,
          },
        });
        return {
          inputSummary: { domainId: det.domainId, conceptId: det.conceptId },
          outputSummary: { modelTitle: model.title, assumptionsCount: model.assumptions.length },
          artifactIds: [modelArt.artifactId, planArt.artifactId],
        };
      }

      case "source_collection": {
        const det = ctx.detection;
        if (!det || !det.supported || !ctx.model || !ctx.states || !ctx.scientificValidation) {
          throw new Error("Upstream model/states missing before source_collection");
        }
        const knowledgeDir = job.config.knowledgeDir || path.join(workDir, "m3_knowledge");
        const bundle = await buildAndValidateResearchWithM3({
          jobId,
          topic: job.normalizedTopic,
          domainId: det.domainId,
          conceptId: det.conceptId,
          model: ctx.model,
          states: ctx.states,
          scientificValidationOk: ctx.scientificValidation.ok,
          knowledgeDir,
        });
        ctx.research = bundle;
        const art = this.store.writeVersionedJsonArtifact({
          jobId,
          workDir,
          artifactId: "research_report",
          type: "research_report",
          producedByStage: stageId,
          dependencies: ["research_plan"],
          payload: bundle,
        });
        return {
          inputSummary: { domainId: det.domainId, conceptId: det.conceptId },
          outputSummary: {
            m3Connected: bundle.m3Connected,
            sourcesCount: bundle.sources.length,
            consultedSources: bundle.sources.filter((s) => s.consulted).length,
          },
          artifactIds: [art.artifactId],
        };
      }

      case "knowledge_validation": {
        if (!ctx.research || !ctx.scientificValidation) {
          throw new Error("Research bundle missing before knowledge_validation");
        }
        const claimsArt = this.store.writeVersionedJsonArtifact({
          jobId,
          workDir,
          artifactId: "scientific_claims",
          type: "scientific_claims",
          producedByStage: stageId,
          dependencies: ["research_report"],
          payload: {
            m3Connected: ctx.research.m3Connected,
            knowledgeStorePath: ctx.research.knowledgeStorePath,
            scientificValidation: ctx.scientificValidation,
            claims: ctx.research.claims,
            contradictions: ctx.research.contradictions,
          },
        });
        const evArt = this.store.writeVersionedJsonArtifact({
          jobId,
          workDir,
          artifactId: "evidence_manifest",
          type: "evidence_manifest",
          producedByStage: stageId,
          dependencies: ["research_report", claimsArt.artifactId],
          payload: {
            sources: ctx.research.sources,
            verifiedClaims: ctx.research.claims.filter((c) => c.verificationStatus === "VERIFIED").length,
            partiallyVerifiedClaims: ctx.research.claims.filter((c) => c.verificationStatus === "PARTIALLY_VERIFIED").length,
            unverifiedClaims: ctx.research.claims.filter((c) => c.verificationStatus === "UNVERIFIED").length,
            contradictions: ctx.research.contradictions.length,
          },
        });
        this.store.updateJob(jobId, {
          evidenceRefs: ctx.research.sources.map((s) => s.sourceId),
          validationSummary: {
            ...job.validationSummary,
            scientificOk: ctx.scientificValidation.ok,
          },
        });
        return {
          inputSummary: { claimCount: ctx.research.claims.length },
          outputSummary: {
            scientificOk: ctx.scientificValidation.ok,
            m3Connected: ctx.research.m3Connected,
            claims: ctx.research.claims.length,
          },
          artifactIds: [claimsArt.artifactId, evArt.artifactId],
          validation: {
            ok: ctx.scientificValidation.ok,
            warnings: ctx.scientificValidation.issues.filter((i) => i.severity === "warning").map((i) => i.message),
            errors: ctx.scientificValidation.issues.filter((i) => i.severity === "error").map((i) => i.message),
          },
        };
      }

      case "video_concept": {
        const det = ctx.detection;
        if (!det || !det.supported || !ctx.model) throw new Error("Domain model missing");
        const concept = buildM43VideoConcept({
          topic: job.normalizedTopic,
          domainId: det.domainId,
          conceptId: det.conceptId,
          model: ctx.model,
          language: job.language,
          targetAudience: job.targetAudience,
          targetDurationSec: job.targetDurationSec,
        });
        ctx.concept = concept;
        const art = this.store.writeVersionedJsonArtifact({
          jobId,
          workDir,
          artifactId: "video_concept",
          type: "script",
          producedByStage: stageId,
          dependencies: ["scientific_claims"],
          payload: concept,
        });
        return {
          inputSummary: { topic: job.normalizedTopic },
          outputSummary: { learningObjectives: concept.learningObjectives.length },
          artifactIds: [art.artifactId],
        };
      }

      case "educational_script": {
        if (!ctx.concept || !ctx.model || !ctx.research) throw new Error("Concept/research missing");
        const script = buildM43EducationalScript({
          jobId,
          concept: ctx.concept,
          model: ctx.model,
          claims: ctx.research.claims,
        });
        ctx.script = script;
        const art = this.store.writeVersionedJsonArtifact({
          jobId,
          workDir,
          artifactId: "script",
          type: "script",
          producedByStage: stageId,
          dependencies: ["video_concept", "scientific_claims"],
          payload: script,
        });
        return {
          inputSummary: { targetDurationSec: job.targetDurationSec },
          outputSummary: {
            segments: script.segments.length,
            chars: script.fullNarrationText.length,
            excludedClaims: script.excludedClaimIds.length,
          },
          artifactIds: [art.artifactId],
        };
      }

      case "storyboard": {
        const det = ctx.detection;
        if (!det || !det.supported || !ctx.script) throw new Error("Script missing");
        const storyboard = buildM43Storyboard({
          jobId,
          script: ctx.script,
          aspectRatio: job.orientation === "landscape_16x9" ? "16:9" : "9:16",
          domainId: det.domainId,
          conceptId: det.conceptId,
        });
        ctx.storyboard = storyboard;
        const art = this.store.writeVersionedJsonArtifact({
          jobId,
          workDir,
          artifactId: "storyboard",
          type: "storyboard",
          producedByStage: stageId,
          dependencies: ["script"],
          payload: storyboard,
        });
        return {
          inputSummary: { segments: ctx.script.segments.length },
          outputSummary: { scenes: storyboard.scenes.length, aspectRatio: storyboard.aspectRatio },
          artifactIds: [art.artifactId],
        };
      }

      case "domain_visualization": {
        if (!ctx.model || !ctx.states || !ctx.frames || !ctx.domainTimeline) {
          throw new Error("Domain visualization inputs missing");
        }
        const statesArt = this.store.writeVersionedJsonArtifact({
          jobId,
          workDir,
          artifactId: "simulation_states",
          type: "simulation_states",
          producedByStage: stageId,
          dependencies: ["domain_model", "storyboard"],
          payload: {
            states: ctx.states,
            validation: ctx.scientificValidation,
          },
        });
        const framesArt = this.store.writeVersionedJsonArtifact({
          jobId,
          workDir,
          artifactId: "visualization_frames",
          type: "visualization_frames",
          producedByStage: stageId,
          dependencies: [statesArt.artifactId],
          payload: {
            frameCount: ctx.frames.length,
            frames: ctx.frames,
            timeline: ctx.domainTimeline,
          },
        });
        return {
          inputSummary: { stateCount: ctx.states.length },
          outputSummary: { frameCount: ctx.frames.length },
          artifactIds: [statesArt.artifactId, framesArt.artifactId],
        };
      }

      case "animation_simulation": {
        if (!ctx.frames?.length) throw new Error("Visualization frames missing");
        const clipPath = path.join(workDir, "intermediate_domain.mp4");
        const useM44 = job.config.renderEngine === "m44_cinematic" && Boolean(ctx.model && ctx.states);
        const extraArtifactIds: string[] = [];

        if (useM44 && ctx.model && ctx.states) {
          const m44Spec = buildScientificMotionScene({
            sceneId: `${jobId}-m44`,
            model: ctx.model,
            states: ctx.states,
            frames: ctx.frames,
            aspectRatio: job.orientation === "landscape_16x9" ? "landscape_16x9" : "vertical_9x16",
            durationSec: job.targetDurationSec,
            fps: job.config.fps,
            directorOverrides: job.config.directorOverrides,
          });
          ctx.m44Spec = m44Spec;
          const sgArt = this.store.writeVersionedJsonArtifact({
            jobId,
            workDir,
            artifactId: "m44_scene_graph",
            type: "visualization_frames",
            producedByStage: stageId,
            dependencies: ["visualization_frames"],
            payload: m44Spec.scene,
          });
          extraArtifactIds.push(sgArt.artifactId);

          if (job.config.runMediaRender) {
            const m44Assets = new M44AssetManager(path.join(workDir, "m44_assets"));
            const rendered = await renderM44SceneToMp4(m44Spec, {
              outMp4Path: clipPath,
              workDir: path.join(workDir, "m44_render"),
              renderScale: 0.5,
              outFps: job.config.fps,
              motionFps: 24,
              assetManager: m44Assets,
            });
            ctx.m44EvaluatedSamples = rendered.evaluatedSamples;
            ctx.m44RenderMetrics = rendered.metrics;
            const metricsArt = this.store.writeVersionedJsonArtifact({
              jobId,
              workDir,
              artifactId: "m44_render_metrics",
              type: "qc_report",
              producedByStage: stageId,
              dependencies: [sgArt.artifactId],
              payload: {
                metrics: rendered.metrics,
                svgSamplePaths: rendered.svgSamplePaths,
                assetAudit: m44Assets.auditIntegrity(),
              },
            });
            extraArtifactIds.push(metricsArt.artifactId);
          } else {
            fs.writeFileSync(clipPath, JSON.stringify({ mockClip: true, engine: "m44_cinematic", frames: ctx.frames.length }), "utf-8");
          }
        } else if (job.config.runMediaRender) {
          await renderM43DomainIntermediateClip({
            frames: localizeDomainFramesForLanguage(
              ctx.frames,
              job.language,
              job.originalTopic || job.normalizedTopic
            ),
            workDir,
            outMp4Path: clipPath,
            width: job.config.width,
            height: job.config.height,
            fps: job.config.fps,
            durationSec: job.targetDurationSec,
          });
        } else {
          // Control-plane unit test mode (explicitly labeled mock in job.executionModeLabel)
          fs.writeFileSync(clipPath, JSON.stringify({ mockClip: true, frames: ctx.frames.length }), "utf-8");
        }
        ctx.intermediateClipPath = clipPath;
        const art = this.store.registerArtifact({
          jobId,
          artifactId: "intermediate_clip",
          type: "intermediate_clip",
          filePath: clipPath,
          producedByStage: stageId,
          dependencies: ["visualization_frames"],
          metadata: {
            width: job.config.width,
            height: job.config.height,
            fps: job.config.fps,
            durationSec: job.targetDurationSec,
            realRender: job.config.runMediaRender,
            renderEngine: useM44 ? "m44_cinematic" : "m42_lavfi",
          },
        });
        return {
          inputSummary: { frames: ctx.frames.length, renderEngine: useM44 ? "m44_cinematic" : "m42_lavfi" },
          outputSummary: { clipPath, sizeBytes: art.sizeBytes, realRender: job.config.runMediaRender },
          artifactIds: [...extraArtifactIds, art.artifactId],
        };
      }

      case "narration_audio": {
        if (!ctx.script) throw new Error("Script missing before narration_audio");
        const audioDir = path.join(workDir, "audio");
        fs.mkdirSync(audioDir, { recursive: true });
        const mixedPath = path.join(audioDir, "mixed_audio.m4a");
        let audioDurationSec = job.targetDurationSec;
        let voiceProvider = "none";
        let musicProvider = "none";

        if (job.config.runMediaRender) {
          // Rotate local music away from recent jobs so no two videos reuse the same track
          const priorMusic = loadPriorProductions(getDb(this.dbPath), { limit: 12 })
            .map((r) => r.musicTrack)
            .filter((t): t is string => Boolean(t));
          const bedPath = path.join(audioDir, "bgm.mp3");
          const music = await resolveTrendEpicMusic(bedPath, job.targetDurationSec + 1, {
            excludeTracks: priorMusic,
            seed: jobId,
          });
          musicProvider = music.provider;

          let voicePath: string | null = null;
          if (job.config.audioMode === "voice_and_music") {
            try {
              const pm = new ProviderManager(this.dbPath);
              const voiceOut = path.join(audioDir, "voice.mp3");
              const v = await pm.generateVoice(ctx.script.fullNarrationText, voiceOut, job.language);
              if (fs.existsSync(v.localPath) && fs.statSync(v.localPath).size > 500) {
                voicePath = v.localPath;
                voiceProvider = v.provider;
              }
            } catch {
              voicePath = null;
              voiceProvider = "fallback_music_only";
            }
          }

          const sr = job.config.audioSampleRate || 48000;
          const durStr = job.targetDurationSec.toFixed(2);
          if (voicePath) {
            // Pad voice to exact targetDurationSec and mix cleanly over ducked music at 48kHz AAC
            await execFileAsync(
              getFFmpegCommand(),
              [
                "-y",
                "-i",
                voicePath,
                "-i",
                music.localPath,
                "-filter_complex",
                `[0:a]aresample=${sr},apad=whole_dur=${durStr},atrim=0:${durStr},volume=1.15[v];[1:a]aresample=${sr},atrim=0:${durStr},volume=0.22[m];[v][m]amix=inputs=2:duration=first:dropout_transition=2,alimiter=limit=0.92[aout]`,
                "-map",
                "[aout]",
                "-t",
                durStr,
                "-c:a",
                "aac",
                "-b:a",
                "192k",
                "-ar",
                String(sr),
                mixedPath,
              ],
              { maxBuffer: 16 * 1024 * 1024 }
            );
          } else {
            await execFileAsync(
              getFFmpegCommand(),
              [
                "-y",
                "-i",
                music.localPath,
                "-af",
                `aresample=${sr},apad=whole_dur=${durStr},atrim=0:${durStr},alimiter=limit=0.92`,
                "-t",
                durStr,
                "-c:a",
                "aac",
                "-b:a",
                "192k",
                "-ar",
                String(sr),
                mixedPath,
              ],
              { maxBuffer: 16 * 1024 * 1024 }
            );
          }
          const probed = await probeMediaFile(mixedPath);
          audioDurationSec = probed.audioDurationSec ?? probed.containerDurationSec ?? job.targetDurationSec;
          ctx.voiceAudioPath = voicePath;
        } else {
          fs.writeFileSync(mixedPath, JSON.stringify({ mockAudio: true, durationSec: job.targetDurationSec }), "utf-8");
          voiceProvider = "mock";
          musicProvider = "mock";
        }

        ctx.mixedAudioPath = mixedPath;
        ctx.audioDurationSec = audioDurationSec;
        const art = this.store.registerArtifact({
          jobId,
          artifactId: "audio_mix",
          type: "audio",
          filePath: mixedPath,
          producedByStage: stageId,
          dependencies: ["script"],
          metadata: {
            voiceProvider,
            musicProvider,
            durationSec: audioDurationSec,
            sampleRate: job.config.audioSampleRate,
          },
        });
        return {
          inputSummary: { audioMode: job.config.audioMode },
          outputSummary: { voiceProvider, musicProvider, durationSec: audioDurationSec },
          artifactIds: [art.artifactId],
        };
      }

      case "subtitle_generation": {
        if (!ctx.script || !ctx.storyboard || !ctx.domainTimeline) {
          throw new Error("Script/storyboard/domainTimeline missing before subtitle_generation");
        }
        const prelimTimeline = buildAuthoritativeTimeline({
          jobId,
          language: job.language,
          fps: job.config.fps,
          script: ctx.script,
          storyboard: ctx.storyboard,
          domainTimeline: ctx.domainTimeline,
          actualDurationSec: job.targetDurationSec,
        });
        const { srt, ass } = renderSubtitlesFromTimeline(prelimTimeline);
        const subDir = path.join(workDir, "subtitles");
        fs.mkdirSync(subDir, { recursive: true });
        const srtPath = path.join(subDir, "captions.srt");
        const assPath = path.join(subDir, "captions.ass");
        fs.writeFileSync(srtPath, srt, "utf-8");
        fs.writeFileSync(assPath, ass, "utf-8");
        ctx.srtPath = srtPath;
        ctx.assPath = assPath;
        ctx.assContent = ass;
        ctx.timeline = prelimTimeline;

        const srtArt = this.store.registerArtifact({
          jobId,
          artifactId: "subtitles_srt",
          type: "subtitles",
          filePath: srtPath,
          producedByStage: stageId,
          dependencies: ["audio_mix", "script"],
          metadata: { cueCount: prelimTimeline.subtitles.length },
        });
        const assArt = this.store.registerArtifact({
          jobId,
          artifactId: "subtitles_ass",
          type: "subtitles",
          filePath: assPath,
          producedByStage: stageId,
          dependencies: [srtArt.artifactId],
          metadata: { cueCount: prelimTimeline.subtitles.length, format: "ass" },
        });
        return {
          inputSummary: { segments: ctx.script.segments.length },
          outputSummary: { cueCount: prelimTimeline.subtitles.length },
          artifactIds: [srtArt.artifactId, assArt.artifactId],
        };
      }

      case "timeline_synchronization": {
        if (!ctx.script || !ctx.storyboard || !ctx.domainTimeline || !ctx.research) {
          throw new Error("Upstream artifacts missing before timeline_synchronization");
        }
        const timeline = buildAuthoritativeTimeline({
          jobId,
          language: job.language,
          fps: job.config.fps,
          script: ctx.script,
          storyboard: ctx.storyboard,
          domainTimeline: ctx.domainTimeline,
          actualDurationSec: job.targetDurationSec,
        });
        const tlVal = validateAuthoritativeTimeline(timeline);
        if (!tlVal.ok) {
          throw new Error(`Authoritative timeline invalid: ${tlVal.errors.join("; ")}`);
        }
        ctx.timeline = timeline;

        const trace = buildTraceabilityManifest({
          jobId,
          topic: job.normalizedTopic,
          domainId: job.domainId,
          conceptId: job.conceptId,
          research: ctx.research,
          timeline,
        });
        ctx.traceability = trace;

        const tlArt = this.store.writeVersionedJsonArtifact({
          jobId,
          workDir,
          artifactId: "timeline",
          type: "timeline",
          producedByStage: stageId,
          dependencies: ["storyboard", "intermediate_clip", "audio_mix", "subtitles_ass"],
          payload: timeline,
        });
        const trArt = this.store.writeVersionedJsonArtifact({
          jobId,
          workDir,
          artifactId: "traceability_manifest",
          type: "traceability_manifest",
          producedByStage: stageId,
          dependencies: ["scientific_claims", tlArt.artifactId],
          payload: trace,
        });
        this.store.updateJob(jobId, {
          validationSummary: {
            ...job.validationSummary,
            timelineOk: tlVal.ok,
          },
        });
        return {
          inputSummary: { scenes: timeline.scenes.length },
          outputSummary: {
            totalDurationSec: timeline.totalDurationSec,
            tracedLinks: trace.links.length,
          },
          artifactIds: [tlArt.artifactId, trArt.artifactId],
          validation: tlVal,
        };
      }

      case "video_rendering": {
        if (!ctx.intermediateClipPath || !ctx.mixedAudioPath || !ctx.timeline) {
          throw new Error("Render inputs missing before video_rendering");
        }
        const finalMp4Path = path.join(workDir, "final.mp4");
        const profile = encodeProfileFor(job.orientation, job.config.fps);

        if (job.config.runMediaRender) {
          const filters: string[] = [];
          if (ctx.assPath && fs.existsSync(ctx.assPath)) {
            filters.push(`ass='${escapeAssFilterPath(ctx.assPath)}'`);
          }
          const wm = brandWatermarkFilter(profile.height);
          if (wm) filters.push(wm);
          filters.push("format=yuv420p");

          const vf = filters.join(",");
          await execFileAsync(
            getFFmpegCommand(),
            [
              "-y",
              "-i",
              ctx.intermediateClipPath,
              "-i",
              ctx.mixedAudioPath,
              "-vf",
              vf,
              "-t",
              ctx.timeline.totalDurationSec.toFixed(2),
              "-r",
              String(profile.fps),
              "-c:v",
              profile.videoCodec,
              "-preset",
              "medium",
              "-crf",
              String(profile.crf),
              "-maxrate",
              profile.maxrate,
              "-bufsize",
              profile.bufsize,
              "-pix_fmt",
              profile.pixFmt,
              "-c:a",
              profile.audioCodec,
              "-b:a",
              profile.audioBitrate,
              "-ar",
              String(profile.audioSampleRate),
              "-movflags",
              "+faststart",
              "-shortest",
              finalMp4Path,
            ],
            { maxBuffer: 16 * 1024 * 1024 }
          );

          const probed = await probeMediaFile(finalMp4Path);
          const digest = computeFileSha256(finalMp4Path);
          this.store.updateJob(jobId, {
            finalVideo: {
              mp4Path: finalMp4Path,
              sha256: digest.sha256,
              sizeBytes: digest.sizeBytes,
              width: probed.width ?? profile.width,
              height: probed.height ?? profile.height,
              fps: probed.fps ?? profile.fps,
              durationSec: probed.containerDurationSec ?? ctx.timeline.totalDurationSec,
              videoCodec: probed.videoCodec ?? "h264",
              audioCodec: probed.audioCodec,
              audioSampleRate: probed.audioSampleRate,
              bitrateKbps: probed.bitrateKbps,
            },
          });
        } else {
          fs.writeFileSync(finalMp4Path, JSON.stringify({ mockFinalMp4: true, jobId }), "utf-8");
        }

        ctx.finalMp4Path = finalMp4Path;
        const art = this.store.registerArtifact({
          jobId,
          artifactId: "final_mp4",
          type: "final_mp4",
          filePath: finalMp4Path,
          producedByStage: stageId,
          dependencies: ["intermediate_clip", "audio_mix", "subtitles_ass", "timeline"],
          metadata: {
            profile: profile.id,
            realRender: job.config.runMediaRender,
          },
        });
        return {
          inputSummary: { profile: profile.id },
          outputSummary: { finalMp4Path, sha256: art.sha256, sizeBytes: art.sizeBytes },
          artifactIds: [art.artifactId],
        };
      }

      case "automated_qc": {
        if (!ctx.timeline || !ctx.traceability || !ctx.scientificValidation) {
          throw new Error("Timeline/traceability missing before automated_qc");
        }
        let qcReport: M43QualityReport;
        if (job.config.runMediaRender) {
          qcReport = await runM43QualityGates({
            jobId,
            mp4Path: ctx.finalMp4Path ?? null,
            orientation: job.orientation,
            targetDurationSec: job.targetDurationSec,
            expectedFps: job.config.fps,
            expectedSampleRate: job.config.audioSampleRate,
            timeline: ctx.timeline,
            traceability: ctx.traceability,
            scientificValidation: ctx.scientificValidation,
            assSubtitleContent: ctx.assContent ?? undefined,
          });
        } else {
          // Honest non-media QC: timeline + scientific checks run; media checks marked NOT_VERIFIED
          const tlVal = validateAuthoritativeTimeline(ctx.timeline);
          const checks = [
            {
              id: "timeline_consistency",
              category: "timeline" as const,
              status: tlVal.ok ? ("PASS" as const) : ("FAILED" as const),
              detail: tlVal.ok ? "Authoritative timeline valid" : tlVal.errors.join("; "),
              automated: true,
            },
            {
              id: "scientific_domain_validator",
              category: "scientific" as const,
              status: ctx.scientificValidation.ok ? ("PASS" as const) : ("FAILED" as const),
              detail: ctx.scientificValidation.ok ? "Domain invariants passed" : "Domain invariants failed",
              automated: true,
            },
            {
              id: "media_render_skipped_mock",
              category: "video" as const,
              status: "NOT_VERIFIED" as const,
              detail: "runMediaRender=false (control-plane test only — no real MP4 encoded).",
              automated: true,
            },
            {
              id: "human_voice_quality",
              category: "human" as const,
              status: "NOT_VERIFIED" as const,
              detail: "Human review not performed.",
              automated: false,
            },
          ];
          qcReport = {
            version: "m4.3",
            jobId,
            outputPath: ctx.finalMp4Path ?? null,
            checks,
            automatedVerdict: tlVal.ok && ctx.scientificValidation.ok ? "NOT_VERIFIED" : "FAILED",
            overallVerdict: "NOT_VERIFIED",
            warnings: [],
            failures: checks.filter((c) => c.status === "FAILED").map((c) => `${c.id}: ${c.detail}`),
            notVerifiedItems: checks.filter((c) => c.status === "NOT_VERIFIED").map((c) => `${c.id}: ${c.detail}`),
            ffprobe: null,
            generatedAt: new Date().toISOString(),
          };
        }

        ctx.qcReport = qcReport;
        if (ctx.m44Spec) {
          const m44Qc = runM44VisualAndScientificQc({
            spec: ctx.m44Spec,
            evaluatedSamples: ctx.m44EvaluatedSamples,
            renderMetrics: ctx.m44RenderMetrics,
          });
          ctx.m44QcReport = m44Qc;
          qcReport.checks.push(...m44Qc.checks);
          qcReport.warnings.push(...m44Qc.warnings);
          qcReport.failures.push(...m44Qc.failures);
          qcReport.notVerifiedItems.push(...m44Qc.notVerifiedItems);
          if (m44Qc.failures.length > 0) {
            qcReport.automatedVerdict = "FAILED";
            qcReport.overallVerdict = "FAILED";
          }
        }
        const art = this.store.writeVersionedJsonArtifact({
          jobId,
          workDir,
          artifactId: "qc_report",
          type: "qc_report",
          producedByStage: stageId,
          dependencies: ["final_mp4", "timeline", "traceability_manifest"],
          payload: qcReport,
        });
        this.store.updateJob(jobId, {
          validationSummary: {
            ...job.validationSummary,
            automatedQcVerdict: qcReport.automatedVerdict,
            overallQcVerdict: qcReport.overallVerdict,
            warnings: qcReport.warnings,
          },
        });
        return {
          inputSummary: { outputPath: ctx.finalMp4Path },
          outputSummary: {
            automatedVerdict: qcReport.automatedVerdict,
            overallVerdict: qcReport.overallVerdict,
            warnings: qcReport.warnings.length,
            failures: qcReport.failures.length,
          },
          artifactIds: [art.artifactId],
          validation: {
            ok: qcReport.failures.length === 0,
            warnings: qcReport.warnings,
            errors: qcReport.failures,
          },
        };
      }

      case "final_video_package": {
        const refreshed = this.store.getJob(jobId)!;
        const pkg = {
          version: "m4.3",
          jobId,
          topic: refreshed.originalTopic,
          normalizedTopic: refreshed.normalizedTopic,
          domainId: refreshed.domainId,
          conceptId: refreshed.conceptId,
          executionModeLabel: refreshed.executionModeLabel,
          finalVideo: refreshed.finalVideo,
          qcSummary: {
            automatedVerdict: refreshed.validationSummary.automatedQcVerdict,
            overallVerdict: refreshed.validationSummary.overallQcVerdict,
            warnings: refreshed.validationSummary.warnings,
            limitations: refreshed.validationSummary.limitations,
          },
          artifacts: refreshed.artifacts.map((a) => ({
            artifactId: a.artifactId,
            type: a.type,
            version: a.version,
            filePath: a.filePath,
            sha256: a.sha256,
            sizeBytes: a.sizeBytes,
          })),
          packagedAt: new Date().toISOString(),
        };
        const art = this.store.writeVersionedJsonArtifact({
          jobId,
          workDir,
          artifactId: "final_package",
          type: "final_package",
          producedByStage: stageId,
          dependencies: ["final_mp4", "qc_report", "traceability_manifest"],
          payload: pkg,
        });
        return {
          inputSummary: { artifactsCount: refreshed.artifacts.length },
          outputSummary: { packagePath: art.filePath, sha256: art.sha256 },
          artifactIds: [art.artifactId],
        };
      }
    }
  }
}

export const m43Orchestrator = new M43TopicToVideoOrchestrator();
