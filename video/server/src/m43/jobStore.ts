/**
 * M4.3 Persistent Job & Artifact Store — extends existing SQLite database (no second DB).
 * Guarantees stable artifact IDs, SHA256 integrity, monotonic versioning (no silent overwrite),
 * and checkpoint-aware resume.
 */
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import type { DatabaseSync } from "node:sqlite";
import { getDb } from "../db/index.js";
import type { DomainCapabilityStatus, DomainId } from "../domains/types.js";
import {
  M43_STAGE_DEPENDENCIES,
  M43_STAGE_ORDER,
  type M43ArtifactRecord,
  type M43ArtifactType,
  type M43CreateJobInput,
  type M43FinalVideoMetadata,
  type M43JobRecord,
  type M43JobStatus,
  type M43PipelineConfig,
  type M43StageId,
  type M43StageRecord,
} from "./types.js";

export function normalizeTopic(raw: string): string {
  return String(raw || "")
    .normalize("NFC")
    .replace(/\s+/g, " ")
    .trim();
}

export function computeFileSha256(filePath: string): { sha256: string; sizeBytes: number } {
  const buf = fs.readFileSync(filePath);
  const sha256 = crypto.createHash("sha256").update(buf).digest("hex");
  return { sha256, sizeBytes: buf.length };
}

export function verifyArtifactIntegrity(artifact: M43ArtifactRecord): {
  valid: boolean;
  reason?: string;
} {
  if (!artifact.filePath || !fs.existsSync(artifact.filePath)) {
    return { valid: false, reason: `artifact file missing: ${artifact.filePath}` };
  }
  try {
    const actual = computeFileSha256(artifact.filePath);
    if (actual.sha256 !== artifact.sha256) {
      return {
        valid: false,
        reason: `sha256 mismatch (expected ${artifact.sha256.slice(0, 12)}, got ${actual.sha256.slice(0, 12)})`,
      };
    }
    if (actual.sizeBytes !== artifact.sizeBytes) {
      return { valid: false, reason: `size mismatch (${artifact.sizeBytes} vs ${actual.sizeBytes})` };
    }
    return { valid: true };
  } catch (e) {
    return { valid: false, reason: e instanceof Error ? e.message : String(e) };
  }
}

export function defaultPipelineConfig(
  orientation: "vertical_9x16" | "landscape_16x9",
  overrides?: Partial<M43PipelineConfig>
): M43PipelineConfig {
  const isLand = orientation === "landscape_16x9";
  return {
    executionMode: overrides?.executionMode ?? "parallel_safe",
    maxRetriesPerStage:
      typeof overrides?.maxRetriesPerStage === "number" && Number.isFinite(overrides.maxRetriesPerStage)
        ? Math.max(0, Math.min(5, Math.floor(overrides.maxRetriesPerStage)))
        : 1,
    width: overrides?.width ?? (isLand ? 1920 : 1080),
    height: overrides?.height ?? (isLand ? 1080 : 1920),
    fps: overrides?.fps ?? 30,
    audioSampleRate: overrides?.audioSampleRate ?? 48000,
    audioMode: overrides?.audioMode ?? "voice_and_music",
    runMediaRender: overrides?.runMediaRender ?? true,
    renderEngine: overrides?.renderEngine ?? "m42_lavfi",
    directorOverrides: overrides?.directorOverrides,
    knowledgeDir: overrides?.knowledgeDir,
  };
}

function buildInitialStages(maxRetries: number): Record<M43StageId, M43StageRecord> {
  const out = {} as Record<M43StageId, M43StageRecord>;
  for (const stageId of M43_STAGE_ORDER) {
    const deps = [...M43_STAGE_DEPENDENCIES[stageId]];
    out[stageId] = {
      stageId,
      status: deps.length === 0 ? "READY" : "PENDING",
      dependencies: deps,
      startedAt: null,
      endedAt: null,
      durationMs: null,
      attempts: 0,
      maxRetries,
      inputSummary: {},
      outputSummary: {},
      artifactIds: [],
      error: null,
      validation: null,
    };
  }
  return out;
}

export class M43JobStore {
  private db: DatabaseSync;
  readonly baseOutputDir: string;

  constructor(opts?: { dbPath?: string; baseOutputDir?: string }) {
    this.db = getDb(opts?.dbPath || process.env.DATABASE_PATH || "./data/reel_factory.db");
    this.baseOutputDir = path.resolve(
      opts?.baseOutputDir || process.env.M43_OUTPUT_DIR || path.join(process.cwd(), "outputs", "m43")
    );
    this.ensureSchema();
  }

  close(): void {
    try {
      this.db.close();
    } catch {
      /* already closed */
    }
  }

  private ensureSchema(): void {
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS m43_production_jobs (
        job_id TEXT PRIMARY KEY,
        status TEXT NOT NULL,
        original_topic TEXT NOT NULL,
        normalized_topic TEXT NOT NULL,
        language TEXT NOT NULL DEFAULT 'vi',
        target_audience TEXT NOT NULL DEFAULT 'general',
        orientation TEXT NOT NULL DEFAULT 'vertical_9x16',
        target_duration_sec INTEGER NOT NULL DEFAULT 55,
        domain_id TEXT,
        concept_id TEXT,
        capability_status TEXT,
        work_dir TEXT NOT NULL,
        config_json TEXT NOT NULL,
        evidence_refs_json TEXT NOT NULL DEFAULT '[]',
        validation_summary_json TEXT NOT NULL DEFAULT '{}',
        final_video_json TEXT,
        error TEXT,
        cancel_requested INTEGER NOT NULL DEFAULT 0,
        execution_mode_label TEXT NOT NULL DEFAULT 'local_deterministic',
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        completed_at TEXT
      );

      CREATE TABLE IF NOT EXISTS m43_stage_runs (
        job_id TEXT NOT NULL,
        stage_id TEXT NOT NULL,
        status TEXT NOT NULL,
        dependencies_json TEXT NOT NULL,
        started_at TEXT,
        ended_at TEXT,
        duration_ms INTEGER,
        attempts INTEGER NOT NULL DEFAULT 0,
        max_retries INTEGER NOT NULL DEFAULT 1,
        input_summary_json TEXT NOT NULL DEFAULT '{}',
        output_summary_json TEXT NOT NULL DEFAULT '{}',
        artifact_ids_json TEXT NOT NULL DEFAULT '[]',
        error TEXT,
        validation_json TEXT,
        PRIMARY KEY (job_id, stage_id),
        FOREIGN KEY (job_id) REFERENCES m43_production_jobs(job_id) ON DELETE CASCADE
      );

      CREATE TABLE IF NOT EXISTS m43_artifacts (
        artifact_id TEXT NOT NULL,
        job_id TEXT NOT NULL,
        type TEXT NOT NULL,
        version INTEGER NOT NULL,
        file_path TEXT NOT NULL,
        sha256 TEXT NOT NULL,
        size_bytes INTEGER NOT NULL,
        produced_by_stage TEXT NOT NULL,
        dependencies_json TEXT NOT NULL DEFAULT '[]',
        created_at TEXT NOT NULL,
        metadata_json TEXT NOT NULL DEFAULT '{}',
        PRIMARY KEY (job_id, artifact_id, version),
        FOREIGN KEY (job_id) REFERENCES m43_production_jobs(job_id) ON DELETE CASCADE
      );
    `);
    try {
      this.db
        .prepare("INSERT OR IGNORE INTO schema_migrations (id) VALUES (?)")
        .run("2026-12-09-m43-orchestrator");
    } catch {
      // ignore on minimal test DBs
    }
  }

  createJob(input: M43CreateJobInput): M43JobRecord {
    const originalTopic = String(input.topic || "").trim();
    if (!originalTopic) {
      throw new Error("Topic is required to create an M4.3 production job");
    }
    const normalizedTopic = normalizeTopic(originalTopic);
    const language = (input.language || "vi").trim() || "vi";
    const targetAudience = (input.targetAudience || "high-school & general learners").trim();
    const orientation = input.orientation === "landscape_16x9" ? "landscape_16x9" : "vertical_9x16";
    const durRaw = input.targetDurationSec ?? 55;
    const targetDurationSec =
      typeof durRaw === "number" && Number.isFinite(durRaw)
        ? Math.min(120, Math.max(15, Math.round(durRaw)))
        : 55;
    const config = defaultPipelineConfig(orientation, input.config);
    const jobId = `m43-${Date.now()}-${crypto.randomBytes(3).toString("hex")}`;
    const workDir = path.join(this.baseOutputDir, jobId);
    fs.mkdirSync(workDir, { recursive: true });
    const now = new Date().toISOString();

    const validationSummary = {
      scientificOk: null,
      timelineOk: null,
      automatedQcVerdict: null,
      overallQcVerdict: null,
      warnings: [] as string[],
      limitations: [] as string[],
    };

    this.db
      .prepare(
        `INSERT INTO m43_production_jobs (
          job_id, status, original_topic, normalized_topic, language, target_audience,
          orientation, target_duration_sec, domain_id, concept_id, capability_status,
          work_dir, config_json, evidence_refs_json, validation_summary_json,
          final_video_json, error, cancel_requested, execution_mode_label,
          created_at, updated_at, completed_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, NULL, NULL, NULL, ?, ?, '[]', ?, NULL, NULL, 0, ?, ?, ?, NULL)`
      )
      .run(
        jobId,
        "PENDING",
        originalTopic,
        normalizedTopic,
        language,
        targetAudience,
        orientation,
        targetDurationSec,
        workDir,
        JSON.stringify(config),
        JSON.stringify(validationSummary),
        config.runMediaRender ? "local_deterministic" : "mock",
        now,
        now
      );

    const stages = buildInitialStages(config.maxRetriesPerStage);
    for (const s of Object.values(stages)) {
      this.upsertStageRun(jobId, s);
    }

    return this.getJob(jobId)!;
  }

  upsertStageRun(jobId: string, stage: M43StageRecord): void {
    this.db
      .prepare(
        `INSERT INTO m43_stage_runs (
          job_id, stage_id, status, dependencies_json, started_at, ended_at, duration_ms,
          attempts, max_retries, input_summary_json, output_summary_json, artifact_ids_json,
          error, validation_json
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT(job_id, stage_id) DO UPDATE SET
          status = excluded.status,
          started_at = excluded.started_at,
          ended_at = excluded.ended_at,
          duration_ms = excluded.duration_ms,
          attempts = excluded.attempts,
          max_retries = excluded.max_retries,
          input_summary_json = excluded.input_summary_json,
          output_summary_json = excluded.output_summary_json,
          artifact_ids_json = excluded.artifact_ids_json,
          error = excluded.error,
          validation_json = excluded.validation_json`
      )
      .run(
        jobId,
        stage.stageId,
        stage.status,
        JSON.stringify(stage.dependencies),
        stage.startedAt,
        stage.endedAt,
        stage.durationMs,
        stage.attempts,
        stage.maxRetries,
        JSON.stringify(stage.inputSummary || {}),
        JSON.stringify(stage.outputSummary || {}),
        JSON.stringify(stage.artifactIds || []),
        stage.error,
        stage.validation ? JSON.stringify(stage.validation) : null
      );
  }

  updateJob(
    jobId: string,
    patch: Partial<{
      status: M43JobStatus;
      domainId: DomainId | null;
      conceptId: string | null;
      capabilityStatus: DomainCapabilityStatus | "NOT_VERIFIED" | null;
      evidenceRefs: string[];
      validationSummary: M43JobRecord["validationSummary"];
      finalVideo: M43FinalVideoMetadata | null;
      error: string | null;
      cancelRequested: boolean;
      completedAt: string | null;
    }>
  ): void {
    const existing = this.getJob(jobId);
    if (!existing) throw new Error(`M4.3 job not found: ${jobId}`);
    const now = new Date().toISOString();
    this.db
      .prepare(
        `UPDATE m43_production_jobs SET
          status = ?,
          domain_id = ?,
          concept_id = ?,
          capability_status = ?,
          evidence_refs_json = ?,
          validation_summary_json = ?,
          final_video_json = ?,
          error = ?,
          cancel_requested = ?,
          updated_at = ?,
          completed_at = ?
        WHERE job_id = ?`
      )
      .run(
        patch.status ?? existing.status,
        patch.domainId !== undefined ? patch.domainId : existing.domainId,
        patch.conceptId !== undefined ? patch.conceptId : existing.conceptId,
        patch.capabilityStatus !== undefined ? patch.capabilityStatus : existing.capabilityStatus,
        JSON.stringify(patch.evidenceRefs ?? existing.evidenceRefs),
        JSON.stringify(patch.validationSummary ?? existing.validationSummary),
        patch.finalVideo !== undefined
          ? patch.finalVideo
            ? JSON.stringify(patch.finalVideo)
            : null
          : existing.finalVideo
            ? JSON.stringify(existing.finalVideo)
            : null,
        patch.error !== undefined ? patch.error : existing.error,
        (patch.cancelRequested ?? existing.cancelRequested) ? 1 : 0,
        now,
        patch.completedAt !== undefined ? patch.completedAt : existing.completedAt,
        jobId
      );
  }

  requestCancel(jobId: string): M43JobRecord {
    const job = this.getJob(jobId);
    if (!job) throw new Error(`M4.3 job not found: ${jobId}`);
    this.updateJob(jobId, { cancelRequested: true });
    if (job.status === "PENDING") {
      this.updateJob(jobId, { status: "CANCELLED", completedAt: new Date().toISOString() });
    }
    return this.getJob(jobId)!;
  }

  isCancelRequested(jobId: string): boolean {
    const row = this.db
      .prepare("SELECT cancel_requested FROM m43_production_jobs WHERE job_id = ?")
      .get(jobId) as { cancel_requested: number } | undefined;
    return !!row?.cancel_requested;
  }

  /**
   * Register an artifact with stable ID, monotonic version (no silent overwriting),
   * and verified SHA256 digest computed directly from disk.
   */
  registerArtifact(opts: {
    jobId: string;
    artifactId: string;
    type: M43ArtifactType;
    filePath: string;
    producedByStage: M43StageId;
    dependencies?: string[];
    metadata?: Record<string, unknown>;
  }): M43ArtifactRecord {
    if (!fs.existsSync(opts.filePath)) {
      throw new Error(`Cannot register missing artifact file: ${opts.filePath}`);
    }
    const { sha256, sizeBytes } = computeFileSha256(opts.filePath);
    const prev = this.db
      .prepare(
        `SELECT MAX(version) AS max_ver FROM m43_artifacts WHERE job_id = ? AND artifact_id = ?`
      )
      .get(opts.jobId, opts.artifactId) as { max_ver: number | null } | undefined;
    const version = (prev?.max_ver ?? 0) + 1;
    const createdAt = new Date().toISOString();

    this.db
      .prepare(
        `INSERT INTO m43_artifacts (
          artifact_id, job_id, type, version, file_path, sha256, size_bytes,
          produced_by_stage, dependencies_json, created_at, metadata_json
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        opts.artifactId,
        opts.jobId,
        opts.type,
        version,
        path.resolve(opts.filePath),
        sha256,
        sizeBytes,
        opts.producedByStage,
        JSON.stringify(opts.dependencies || []),
        createdAt,
        JSON.stringify(opts.metadata || {})
      );

    return {
      artifactId: opts.artifactId,
      jobId: opts.jobId,
      type: opts.type,
      version,
      filePath: path.resolve(opts.filePath),
      sha256,
      sizeBytes,
      producedByStage: opts.producedByStage,
      dependencies: opts.dependencies || [],
      createdAt,
      metadata: opts.metadata || {},
    };
  }

  /** Helper: write JSON to a versioned file path so prior versions are never overwritten. */
  writeVersionedJsonArtifact(opts: {
    jobId: string;
    workDir: string;
    artifactId: string;
    type: M43ArtifactType;
    producedByStage: M43StageId;
    payload: unknown;
    dependencies?: string[];
    metadata?: Record<string, unknown>;
  }): M43ArtifactRecord {
    const prev = this.db
      .prepare(
        `SELECT MAX(version) AS max_ver FROM m43_artifacts WHERE job_id = ? AND artifact_id = ?`
      )
      .get(opts.jobId, opts.artifactId) as { max_ver: number | null } | undefined;
    const nextVer = (prev?.max_ver ?? 0) + 1;
    const artifactsDir = path.join(opts.workDir, "artifacts");
    fs.mkdirSync(artifactsDir, { recursive: true });
    const safeName = opts.artifactId.replace(/[^a-zA-Z0-9_.-]/g, "_");
    const filePath = path.join(artifactsDir, `${safeName}.v${nextVer}.json`);
    fs.writeFileSync(filePath, JSON.stringify(opts.payload, null, 2), "utf-8");
    return this.registerArtifact({
      jobId: opts.jobId,
      artifactId: opts.artifactId,
      type: opts.type,
      filePath,
      producedByStage: opts.producedByStage,
      dependencies: opts.dependencies,
      metadata: opts.metadata,
    });
  }

  listArtifacts(jobId: string): M43ArtifactRecord[] {
    const rows = this.db
      .prepare(
        `SELECT * FROM m43_artifacts WHERE job_id = ? ORDER BY created_at ASC, version ASC`
      )
      .all(jobId) as Array<Record<string, unknown>>;
    return rows.map((r) => ({
      artifactId: String(r.artifact_id),
      jobId: String(r.job_id),
      type: r.type as M43ArtifactType,
      version: Number(r.version),
      filePath: String(r.file_path),
      sha256: String(r.sha256),
      sizeBytes: Number(r.size_bytes),
      producedByStage: r.produced_by_stage as M43StageId,
      dependencies: JSON.parse(String(r.dependencies_json || "[]")) as string[],
      createdAt: String(r.created_at),
      metadata: JSON.parse(String(r.metadata_json || "{}")) as Record<string, unknown>,
    }));
  }

  getLatestArtifact(jobId: string, artifactId: string): M43ArtifactRecord | null {
    const all = this.listArtifacts(jobId).filter((a) => a.artifactId === artifactId);
    if (!all.length) return null;
    all.sort((a, b) => b.version - a.version);
    return all[0]!;
  }

  getStageRuns(jobId: string): Record<M43StageId, M43StageRecord> {
    const rows = this.db
      .prepare(`SELECT * FROM m43_stage_runs WHERE job_id = ?`)
      .all(jobId) as Array<Record<string, unknown>>;
    const map = {} as Record<M43StageId, M43StageRecord>;
    for (const r of rows) {
      const stageId = r.stage_id as M43StageId;
      map[stageId] = {
        stageId,
        status: r.status as M43StageRecord["status"],
        dependencies: JSON.parse(String(r.dependencies_json || "[]")) as M43StageId[],
        startedAt: r.started_at ? String(r.started_at) : null,
        endedAt: r.ended_at ? String(r.ended_at) : null,
        durationMs: r.duration_ms != null ? Number(r.duration_ms) : null,
        attempts: Number(r.attempts || 0),
        maxRetries: Number(r.max_retries || 1),
        inputSummary: JSON.parse(String(r.input_summary_json || "{}")),
        outputSummary: JSON.parse(String(r.output_summary_json || "{}")),
        artifactIds: JSON.parse(String(r.artifact_ids_json || "[]")),
        error: r.error ? String(r.error) : null,
        validation: r.validation_json ? JSON.parse(String(r.validation_json)) : null,
      };
    }
    return map;
  }

  getJob(jobId: string): M43JobRecord | null {
    const row = this.db
      .prepare(`SELECT * FROM m43_production_jobs WHERE job_id = ?`)
      .get(jobId) as Record<string, unknown> | undefined;
    if (!row) return null;
    return {
      jobId: String(row.job_id),
      status: row.status as M43JobStatus,
      originalTopic: String(row.original_topic),
      normalizedTopic: String(row.normalized_topic),
      language: String(row.language),
      targetAudience: String(row.target_audience),
      orientation: row.orientation as M43JobRecord["orientation"],
      targetDurationSec: Number(row.target_duration_sec),
      domainId: (row.domain_id as DomainId) || null,
      conceptId: row.concept_id ? String(row.concept_id) : null,
      capabilityStatus: (row.capability_status as DomainCapabilityStatus | "NOT_VERIFIED") || null,
      workDir: String(row.work_dir),
      config: JSON.parse(String(row.config_json)),
      stages: this.getStageRuns(jobId),
      artifacts: this.listArtifacts(jobId),
      evidenceRefs: JSON.parse(String(row.evidence_refs_json || "[]")),
      validationSummary: JSON.parse(String(row.validation_summary_json || "{}")),
      finalVideo: row.final_video_json ? JSON.parse(String(row.final_video_json)) : null,
      error: row.error ? String(row.error) : null,
      cancelRequested: !!row.cancel_requested,
      executionModeLabel: (row.execution_mode_label as "local_deterministic" | "mock") || "local_deterministic",
      createdAt: String(row.created_at),
      updatedAt: String(row.updated_at),
      completedAt: row.completed_at ? String(row.completed_at) : null,
    };
  }

  listJobs(limit = 30): M43JobRecord[] {
    const n = Math.min(100, Math.max(1, Math.floor(limit)));
    const rows = this.db
      .prepare(`SELECT job_id FROM m43_production_jobs ORDER BY created_at DESC LIMIT ?`)
      .all(n) as Array<{ job_id: string }>;
    return rows.map((r) => this.getJob(r.job_id)).filter((j): j is M43JobRecord => Boolean(j));
  }
}
