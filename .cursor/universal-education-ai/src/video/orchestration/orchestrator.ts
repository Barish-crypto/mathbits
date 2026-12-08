import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import {
  STAGE_TRANSITIONS,
  TERMINAL_STAGES,
  type AspectRatio,
  type AudienceLevel,
  type StageHistoryEntry,
  type VideoArtifact,
  type VideoJob,
  type VideoStage,
} from "../types.js";

export class VideoOrchestrationError extends Error {
  constructor(message: string, public code: string) {
    super(message);
    this.name = "VideoOrchestrationError";
  }
}

const STAGE_PROGRESS: Partial<Record<VideoStage, number>> = {
  CREATED: 0,
  RESEARCHING: 8,
  FACT_CHECKING: 16,
  CONCEPT_DESIGN: 24,
  SCRIPTING: 32,
  STORYBOARDING: 40,
  ASSET_PREPARATION: 48,
  ANIMATION: 58,
  AUDIO: 68,
  COMPOSITING: 78,
  RENDERING: 88,
  QUALITY_CONTROL: 94,
  COMPLETED: 100,
  NEEDS_REVIEW: 90,
  FAILED: 100,
  CANCELLED: 100,
};

export interface CreateVideoJobInput {
  topic: string;
  language?: string;
  target_duration?: number;
  aspect_ratio?: AspectRatio;
  output_resolution?: string;
  visual_style?: string;
  audience_level?: AudienceLevel;
  knowledge_package_id?: string;
  source_refs?: string[];
}

export class VideoProductionOrchestrator {
  jobs = new Map<string, VideoJob>();
  private log: string[] = [];
  dir: string;

  constructor(dir: string) {
    this.dir = dir;
    fs.mkdirSync(dir, { recursive: true });
  }

  createJob(input: CreateVideoJobInput): VideoJob {
    if (!input.topic.trim()) {
      throw new VideoOrchestrationError("topic required", "SCHEMA");
    }
    const now = new Date().toISOString();
    const job: VideoJob = {
      job_id: `vjob.${crypto.randomBytes(4).toString("hex")}`,
      topic: input.topic.trim(),
      language: input.language || "vi",
      target_duration: input.target_duration ?? 60,
      aspect_ratio: input.aspect_ratio || "16:9",
      output_resolution: input.output_resolution || "1920x1080",
      visual_style: input.visual_style || "modern scientific motion graphics",
      audience_level: input.audience_level || "intro",
      production_status: "CREATED",
      current_stage: "CREATED",
      stage_history: [{ stage: "CREATED", at: now, note: "Job created" }],
      artifacts: [],
      source_refs: input.source_refs || [],
      knowledge_package_id: input.knowledge_package_id,
      progress_pct: 0,
      created_at: now,
      updated_at: now,
      cancelled: false,
    };
    this.jobs.set(job.job_id, job);
    this.persist(job);
    this.appendLog(job.job_id, `CREATED topic=${job.topic}`);
    return job;
  }

  getJob(jobId: string): VideoJob | undefined {
    return this.jobs.get(jobId);
  }

  transition(jobId: string, to: VideoStage, note?: string, error?: string): VideoJob {
    const job = this.require(jobId);
    if (job.cancelled && to !== "CANCELLED") {
      throw new VideoOrchestrationError("Job cancelled", "CANCELLED");
    }
    const allowed = STAGE_TRANSITIONS[job.current_stage];
    if (!allowed.includes(to)) {
      throw new VideoOrchestrationError(
        `Illegal ${job.current_stage} → ${to}`,
        "TRANSITION"
      );
    }
    // COMPLETED only after QC explicitly requests it — never because RENDERING submitted
    if (to === "COMPLETED" && job.current_stage !== "QUALITY_CONTROL") {
      throw new VideoOrchestrationError(
        "COMPLETED only from QUALITY_CONTROL after validation",
        "GATE"
      );
    }
    const entry: StageHistoryEntry = {
      stage: to,
      at: new Date().toISOString(),
      note,
      error,
    };
    job.stage_history.push(entry);
    job.current_stage = to;
    job.production_status = to;
    job.progress_pct = STAGE_PROGRESS[to] ?? job.progress_pct;
    job.updated_at = entry.at;
    if (error) job.failure_class = error;
    this.persist(job);
    this.appendLog(jobId, `${entry.at} ${to} ${note || ""} ${error || ""}`.trim());
    return job;
  }

  cancel(jobId: string, reason: string): VideoJob {
    const job = this.require(jobId);
    if (TERMINAL_STAGES.has(job.current_stage) && job.current_stage !== "NEEDS_REVIEW") {
      throw new VideoOrchestrationError(`Cannot cancel from ${job.current_stage}`, "TERMINAL");
    }
    job.cancelled = true;
    return this.transition(jobId, "CANCELLED", reason);
  }

  retry(jobId: string, to: VideoStage, note: string): VideoJob {
    const job = this.require(jobId);
    if (job.current_stage !== "FAILED" && job.current_stage !== "NEEDS_REVIEW") {
      throw new VideoOrchestrationError("Retry only from FAILED/NEEDS_REVIEW", "RETRY");
    }
    return this.transition(jobId, to, `retry: ${note}`);
  }

  addArtifact(jobId: string, artifact: Omit<VideoArtifact, "artifact_id" | "created_at">): VideoArtifact {
    const job = this.require(jobId);
    const full: VideoArtifact = {
      ...artifact,
      artifact_id: `art.${crypto.randomBytes(3).toString("hex")}`,
      created_at: new Date().toISOString(),
    };
    if (!fs.existsSync(artifact.path) && !artifact.path.startsWith("memory://")) {
      throw new VideoOrchestrationError(
        `Artifact path missing: ${artifact.path}`,
        "MISSING_FILE"
      );
    }
    job.artifacts.push(full);
    job.updated_at = full.created_at;
    this.persist(job);
    return full;
  }

  getLogs(jobId: string): string[] {
    return this.log.filter((l) => l.startsWith(jobId));
  }

  private require(jobId: string): VideoJob {
    const job = this.jobs.get(jobId);
    if (!job) throw new VideoOrchestrationError(`Unknown job ${jobId}`, "MISSING");
    return job;
  }

  private persist(job: VideoJob): void {
    const file = path.join(this.dir, `${job.job_id}.json`);
    fs.writeFileSync(file, JSON.stringify(job, null, 2), "utf8");
  }

  private appendLog(jobId: string, line: string): void {
    this.log.push(`${jobId} ${line}`);
    const logFile = path.join(this.dir, "execution.log");
    fs.appendFileSync(logFile, `${jobId} ${line}\n`, "utf8");
  }
}
