/**
 * M6.8 Phases H & I — Incident Management Lifecycle & Evidence-Based Root Cause Analysis.
 *
 * - Full incident lifecycle: DETECTED -> TRIAGED -> INVESTIGATING -> MITIGATING -> RECOVERING -> RESOLVED -> CLOSED
 * - Severity: P0, P1, P2, P3
 * - Incident correlation preserves EVERY recurrence (`occurrence_count` + timestamped evidence entries)
 * - 20-category deterministic evidence-based RCA:
 *   CONFIRMED strictly requires direct runtime/physical evidence; never guesses or fabricates certainty.
 */
import crypto from "node:crypto";
import type { DatabaseSync } from "node:sqlite";
import { redactSensitiveText } from "./telemetryStore.js";
import type {
  DiagnosisCauseCategory,
  DiagnosisReport,
  DiagnosisStatus,
  IncidentRecord,
  IncidentSeverity,
  IncidentStatus,
} from "./types.js";

export interface DiagnosisInput {
  error_message: string;
  stage?: string | null;
  job_id?: string | null;
  workflow_id?: string | null;
  worker_id?: string | null;
  artifact_id?: string | null;
  direct_evidence?: {
    cpu_pct?: number | null;
    ram_used_pct?: number | null;
    free_ram_mb?: number | null;
    disk_free_gb?: number | null;
    ffmpeg_exit_code?: number | null;
    ffprobe_failed?: boolean;
    sha256_mismatch?: boolean;
    expected_sha256?: string | null;
    actual_sha256?: string | null;
    worker_exit_code?: number | null;
    heartbeat_missed_ms?: number | null;
    scientific_contradiction?: boolean;
    missing_evidence?: boolean;
    unsupported_domain?: boolean;
    http_status?: number | null;
  };
}

const VALID_INCIDENT_TRANSITIONS: Record<IncidentStatus, IncidentStatus[]> = {
  DETECTED: ["TRIAGED", "INVESTIGATING", "MITIGATING", "RECOVERING", "RESOLVED", "CLOSED"],
  TRIAGED: ["INVESTIGATING", "MITIGATING", "RECOVERING", "RESOLVED", "CLOSED"],
  INVESTIGATING: ["MITIGATING", "RECOVERING", "RESOLVED", "CLOSED"],
  MITIGATING: ["RECOVERING", "RESOLVED", "CLOSED", "INVESTIGATING"],
  RECOVERING: ["RESOLVED", "MITIGATING", "INVESTIGATING", "CLOSED"],
  RESOLVED: ["CLOSED", "INVESTIGATING"],
  CLOSED: ["INVESTIGATING"],
};

export class M68IncidentAndRcaEngine {
  private readonly db: DatabaseSync;

  constructor(db: DatabaseSync) {
    this.db = db;
    this.ensureSchema();
  }

  private ensureSchema(): void {
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS m68_incidents (
        incident_id TEXT PRIMARY KEY,
        fingerprint TEXT NOT NULL,
        severity TEXT NOT NULL,
        status TEXT NOT NULL,
        category TEXT NOT NULL,
        title TEXT NOT NULL,
        affected_jobs_json TEXT NOT NULL,
        affected_workflows_json TEXT NOT NULL,
        affected_workers_json TEXT NOT NULL,
        affected_artifacts_json TEXT NOT NULL,
        first_observed TEXT NOT NULL,
        last_observed TEXT NOT NULL,
        occurrence_count INTEGER NOT NULL DEFAULT 1,
        evidence_json TEXT NOT NULL,
        suspected_cause TEXT NOT NULL,
        confirmed_cause TEXT,
        mitigation TEXT,
        recovery_action TEXT,
        resolution_evidence TEXT,
        diagnosis_id TEXT,
        updated_at TEXT NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_m68_inc_fp ON m68_incidents(fingerprint, status);
      CREATE INDEX IF NOT EXISTS idx_m68_inc_sev ON m68_incidents(severity, status);

      CREATE TABLE IF NOT EXISTS m68_diagnoses (
        diagnosis_id TEXT PRIMARY KEY,
        created_at TEXT NOT NULL,
        status TEXT NOT NULL,
        category TEXT NOT NULL,
        payload_json TEXT NOT NULL
      );
    `);
  }

  // ── Phase I: Evidence-Based Root Cause Analysis (20 Failure Classes) ───────

  diagnose(input: DiagnosisInput): DiagnosisReport {
    const msg = redactSensitiveText(input.error_message || "");
    const ev = input.direct_evidence ?? {};
    const supporting: string[] = [];
    const contradicting: string[] = [];
    const unknowns: string[] = [];
    const components: string[] = [];
    if (input.stage) components.push(input.stage);

    let category: DiagnosisCauseCategory = "UNKNOWN";
    let status: DiagnosisStatus = "UNKNOWN";
    let suspectedCause = "Insufficient direct evidence to confirm root cause";
    let recommendedAction = "Inspect structured logs, trace spans, and stage diagnostics before manual intervention.";
    let confidence = 0.25;
    let autoEligible = false;
    let refusalReason: string | null = "Unclassified failure — blind retry forbidden.";

    // 1. Scientific contradiction (NEVER auto-retry / NEVER bypass!)
    if (ev.scientific_contradiction || /CONTRADICT|SCIENTIFIC_BLOCKER|SCIENTIFIC_CONTRADICTION/i.test(msg)) {
      category = "SCIENTIFIC_CONTRADICTION";
      status = ev.scientific_contradiction ? "CONFIRMED" : "STRONGLY_SUSPECTED";
      suspectedCause = "Scientific claim contradiction blocked by mandatory fact-check hard gate";
      supporting.push(ev.scientific_contradiction ? "Direct scientific validation gate reported contradicted claim" : `Error message indicates scientific contradiction: ${msg}`);
      components.push("M4_VALIDATION", "M6_KNOWLEDGE");
      recommendedAction = "Resolve conflicting scientific evidence in M3/M6.5 knowledge store; never bypass scientific gate.";
      confidence = ev.scientific_contradiction ? 0.99 : 0.85;
      autoEligible = false;
      refusalReason = "Policy hard rule: scientific contradictions must NEVER be auto-retried or bypassed.";
    }
    // 2. Missing evidence
    else if (ev.missing_evidence || /EVIDENCE_VALIDATION_FAILED|MISSING_EVIDENCE|NO_VERIFIED_CLAIMS/i.test(msg)) {
      category = "MISSING_EVIDENCE";
      status = ev.missing_evidence ? "CONFIRMED" : "STRONGLY_SUSPECTED";
      suspectedCause = "Required scientific evidence or consulted sources are missing";
      supporting.push(ev.missing_evidence ? "Direct evidence validation check found zero verified claims/sources" : msg);
      components.push("M4_RESEARCH", "M4_VALIDATION");
      recommendedAction = "Add verifiable primary/textbook sources before re-running production.";
      confidence = ev.missing_evidence ? 0.96 : 0.8;
      autoEligible = false;
      refusalReason = "Policy hard rule: missing scientific evidence cannot be auto-bypassed.";
    }
    // 3. Unsupported domain
    else if (ev.unsupported_domain || /UNSUPPORTED_DOMAIN/i.test(msg)) {
      category = "UNSUPPORTED_DOMAIN";
      status = ev.unsupported_domain ? "CONFIRMED" : "STRONGLY_SUSPECTED";
      suspectedCause = "Requested educational domain does not have a verified M4.2 scientific model";
      supporting.push(ev.unsupported_domain ? "M4.2 domain registry confirmed domain UNSUPPORTED" : msg);
      components.push("M4_VISUALIZATION", "M6_TEMPLATE");
      recommendedAction = "Select a supported domain or implement a verified M4.2 plugin for this discipline.";
      confidence = ev.unsupported_domain ? 0.99 : 0.85;
      autoEligible = false;
      refusalReason = "Unsupported domain is a permanent capability boundary, not a transient fault.";
    }
    // 4. Artifact corruption (SHA256 mismatch)
    else if (ev.sha256_mismatch || /SHA256|ARTIFACT_INTEGRITY_FAILED|CORRUPT/i.test(msg)) {
      category = "ARTIFACT_CORRUPTION";
      status = ev.sha256_mismatch ? "CONFIRMED" : "STRONGLY_SUSPECTED";
      suspectedCause = "Stored artifact content failed SHA256 integrity verification";
      if (ev.expected_sha256 && ev.actual_sha256) {
        supporting.push(`Direct SHA256 mismatch: expected=${ev.expected_sha256.slice(0, 16)}... actual=${ev.actual_sha256.slice(0, 16)}...`);
      } else {
        supporting.push(msg);
      }
      components.push("M6_ARTIFACT");
      recommendedAction = "Mark corrupted artifact invalid, preserve immutable history, and rebuild temporary/regenerable output cleanly.";
      confidence = ev.sha256_mismatch ? 0.99 : 0.82;
      autoEligible = true;
      refusalReason = null;
    }
    // 5. Worker crash / heartbeat loss
    else if (ev.worker_exit_code != null || ev.heartbeat_missed_ms != null || /WORKER_CRASH|HEARTBEAT_LOST|SIGKILL|EPIPE/i.test(msg)) {
      category = "WORKER_CRASH";
      status = ev.worker_exit_code != null || ev.heartbeat_missed_ms != null ? "CONFIRMED" : "STRONGLY_SUSPECTED";
      suspectedCause = "Production worker exited unexpectedly or stopped emitting heartbeats";
      if (ev.worker_exit_code != null) supporting.push(`Observed unexpected worker exit code=${ev.worker_exit_code}`);
      if (ev.heartbeat_missed_ms != null) supporting.push(`Worker heartbeat absent for ${Math.round(ev.heartbeat_missed_ms)}ms`);
      if (supporting.length === 0) supporting.push(msg);
      components.push("INFRASTRUCTURE", "M6_SCHEDULER");
      recommendedAction = "Restart isolated worker, release stale locks, validate checkpoints, and resume safely.";
      confidence = status === "CONFIRMED" ? 0.96 : 0.8;
      autoEligible = true;
      refusalReason = null;
    }
    // 6. Worker timeout
    else if (/WORKER_TIMEOUT|ETIMEDOUT|TIMED OUT|TIMEOUT/i.test(msg)) {
      category = "WORKER_TIMEOUT";
      status = "STRONGLY_SUSPECTED";
      suspectedCause = "Stage or worker exceeded execution timeout bound";
      supporting.push(msg);
      components.push("M6_WORKFLOW");
      recommendedAction = "Requeue eligible workflow node with bounded exponential backoff.";
      confidence = 0.82;
      autoEligible = true;
      refusalReason = null;
    }
    // 7. FFmpeg failure
    else if (ev.ffmpeg_exit_code != null && ev.ffmpeg_exit_code !== 0 || /FFMPEG|RENDER_FAILED/i.test(msg)) {
      category = "FFMPEG_FAILURE";
      status = ev.ffmpeg_exit_code != null && ev.ffmpeg_exit_code !== 0 ? "CONFIRMED" : "STRONGLY_SUSPECTED";
      suspectedCause = "FFmpeg media encoding/composition subprocess returned non-zero exit";
      if (ev.ffmpeg_exit_code != null) supporting.push(`Observed FFmpeg exit code=${ev.ffmpeg_exit_code}`);
      supporting.push(msg);
      components.push("M4_RENDER", "INFRASTRUCTURE");
      recommendedAction = "Release render lease, verify upstream checkpoints, and retry render with CPU fallback within retry budget.";
      confidence = status === "CONFIRMED" ? 0.95 : 0.8;
      autoEligible = !/PERMANENT_INVALID_CODEC|CORRUPT_SOURCE_PERMANENT/i.test(msg);
      refusalReason = autoEligible ? null : "Permanent FFmpeg input/codec configuration error.";
    }
    // 8. FFprobe failure
    else if (ev.ffprobe_failed || /FFPROBE|moov atom not found/i.test(msg)) {
      category = "FFPROBE_FAILURE";
      status = ev.ffprobe_failed ? "CONFIRMED" : "STRONGLY_SUSPECTED";
      suspectedCause = "FFprobe media metadata inspection failed or output MP4 container is truncated";
      supporting.push(msg);
      components.push("M4_QC", "M6_ARTIFACT");
      recommendedAction = "Verify output file integrity and re-render affected output if checkpoint is valid.";
      confidence = ev.ffprobe_failed ? 0.95 : 0.82;
      autoEligible = true;
      refusalReason = null;
    }
    // 9. Audio generation failure
    else if (/AUDIO_FAILED|edge-tts|TTS|narration audio|SAPI/i.test(msg)) {
      category = "AUDIO_GENERATION_FAILURE";
      status = "STRONGLY_SUSPECTED";
      suspectedCause = "Narration TTS synthesis or FFmpeg audio mixing failed";
      supporting.push(msg);
      components.push("M4_AUDIO");
      recommendedAction = "Preserve verified visual artifacts and retry only the audio node with local fallback.";
      confidence = 0.84;
      autoEligible = true;
      refusalReason = null;
    }
    // 10. Subtitle timing failure
    else if (/SUBTITLE|SRT|cue_past_media|timing mismatch/i.test(msg)) {
      category = "SUBTITLE_TIMING_FAILURE";
      status = "STRONGLY_SUSPECTED";
      suspectedCause = "Subtitle generation failed or cues exceeded audio/video duration bounds";
      supporting.push(msg);
      components.push("M4_SUBTITLES");
      recommendedAction = "Re-run subtitle alignment node and re-validate timeline sync.";
      confidence = 0.82;
      autoEligible = true;
      refusalReason = null;
    }
    // 11. CPU saturation
    else if ((ev.cpu_pct != null && ev.cpu_pct >= 90) || /CPU_SATURATION|CPU pressure/i.test(msg)) {
      category = "CPU_SATURATION";
      status = ev.cpu_pct != null && ev.cpu_pct >= 90 ? "CONFIRMED" : "POSSIBLE";
      suspectedCause = "Host CPU utilization reached saturation threshold";
      if (ev.cpu_pct != null) supporting.push(`Measured CPU utilization=${ev.cpu_pct}%`);
      supporting.push(msg);
      components.push("M6_SCHEDULER", "INFRASTRUCTURE");
      recommendedAction = "Reduce render concurrency, pause low-priority jobs, and wait for cooldown.";
      confidence = status === "CONFIRMED" ? 0.94 : 0.65;
      autoEligible = true;
      refusalReason = null;
    }
    // 12. RAM exhaustion
    else if ((ev.ram_used_pct != null && ev.ram_used_pct >= 90) || (ev.free_ram_mb != null && ev.free_ram_mb < 256) || /ENOMEM|RAM|Out of memory|Backpressure: free RAM/i.test(msg)) {
      category = "RAM_EXHAUSTION";
      status = ev.ram_used_pct != null || ev.free_ram_mb != null ? "CONFIRMED" : "STRONGLY_SUSPECTED";
      suspectedCause = "Available host memory dropped below safe production threshold";
      if (ev.free_ram_mb != null) supporting.push(`Measured free RAM=${ev.free_ram_mb}MB`);
      if (ev.ram_used_pct != null) supporting.push(`Measured RAM usage=${ev.ram_used_pct}%`);
      supporting.push(msg);
      components.push("M6_SCHEDULER", "INFRASTRUCTURE");
      recommendedAction = "Stop admitting new jobs temporarily, pause low-priority jobs, and re-check memory after cooldown.";
      confidence = status === "CONFIRMED" ? 0.96 : 0.82;
      autoEligible = true;
      refusalReason = null;
    }
    // 13. VRAM exhaustion / GPU unavailable
    else if (/VRAM|CUDA|NVENC|GPU.*unavailable|allow_cpu_fallback/i.test(msg)) {
      category = "VRAM_EXHAUSTION";
      status = "STRONGLY_SUSPECTED";
      suspectedCause = "GPU/VRAM unavailable or exhausted on host";
      supporting.push(msg);
      components.push("INFRASTRUCTURE", "M6_SCHEDULER");
      recommendedAction = "Switch to verified CPU fallback when allowed by Create request policy.";
      confidence = 0.85;
      autoEligible = !/allow_cpu_fallback.*false/i.test(msg);
      refusalReason = autoEligible ? null : "Caller explicitly disallowed CPU fallback.";
    }
    // 14. Disk full
    else if ((ev.disk_free_gb != null && ev.disk_free_gb < 1) || /ENOSPC|DISK_FULL|no space left/i.test(msg)) {
      category = "DISK_FULL";
      status = ev.disk_free_gb != null && ev.disk_free_gb < 1 ? "CONFIRMED" : "STRONGLY_SUSPECTED";
      suspectedCause = "Storage partition critically low on free disk space";
      if (ev.disk_free_gb != null) supporting.push(`Measured free disk=${ev.disk_free_gb}GB`);
      supporting.push(msg);
      components.push("INFRASTRUCTURE", "M6_ARTIFACT");
      recommendedAction = "Halt new job admission immediately and alert operator (never delete historical artifacts).";
      confidence = status === "CONFIRMED" ? 0.97 : 0.85;
      autoEligible = false;
      refusalReason = "Disk exhaustion requires operator storage cleanup; destructive artifact deletion is forbidden.";
    }
    // 15. Database interruption
    else if (/SQLITE|database is not open|SQLITE_BUSY|SQLITE_LOCKED/i.test(msg)) {
      category = "DATABASE_INTERRUPTION";
      status = "STRONGLY_SUSPECTED";
      suspectedCause = "SQLite database lock contention or handle interruption";
      supporting.push(msg);
      components.push("INFRASTRUCTURE", "M6_JOB_CONTROL");
      recommendedAction = "Retry transient SQLITE_BUSY with backoff or inspect DB handle lifecycle.";
      confidence = 0.86;
      autoEligible = /BUSY|LOCKED/i.test(msg);
      refusalReason = autoEligible ? null : "Closed/corrupted DB handle requires service inspection.";
    }
    // 16. Storage failure
    else if (/EACCES|EPERM|ENOENT.*storage|STORAGE_FAILURE/i.test(msg)) {
      category = "STORAGE_FAILURE";
      status = "STRONGLY_SUSPECTED";
      suspectedCause = "Filesystem permission or missing storage path error";
      supporting.push(msg);
      components.push("INFRASTRUCTURE", "M6_ARTIFACT");
      recommendedAction = "Verify storage directory permissions and recreate isolated temporary working directory.";
      confidence = 0.8;
      autoEligible = /ENOENT/i.test(msg);
      refusalReason = autoEligible ? null : "Permission failure requires host ACL fix.";
    }
    // 17. Invalid workflow
    else if (/INVALID_WORKFLOW|CYCLE|DAG.*invalid|INVALID_CREATE_REQUEST/i.test(msg)) {
      category = "INVALID_WORKFLOW";
      status = "STRONGLY_SUSPECTED";
      suspectedCause = "Workflow definition or Create request failed structural validation";
      supporting.push(msg);
      components.push("M6_WORKFLOW");
      recommendedAction = "Fix request/workflow validation errors before resubmitting.";
      confidence = 0.9;
      autoEligible = false;
      refusalReason = "Invalid workflow/request cannot be fixed by retrying.";
    }
    // 18. Authentication failure
    else if (ev.http_status === 401 || /UNAUTHORIZED|JWT|Authentication required/i.test(msg)) {
      category = "AUTHENTICATION_FAILURE";
      status = ev.http_status === 401 ? "CONFIRMED" : "STRONGLY_SUSPECTED";
      suspectedCause = "Missing, invalid, or expired authentication credential";
      supporting.push(ev.http_status === 401 ? "Observed HTTP 401 Unauthorized" : msg);
      components.push("INFRASTRUCTURE");
      recommendedAction = "Re-authenticate or remint valid JWT token; never disable auth checks.";
      confidence = ev.http_status === 401 ? 0.98 : 0.85;
      autoEligible = false;
      refusalReason = "Security failures are never bypassed or auto-retried blindly.";
    }
    // 19. Permission failure
    else if (ev.http_status === 403 || /FORBIDDEN|Access denied|viewer role/i.test(msg)) {
      category = "PERMISSION_FAILURE";
      status = ev.http_status === 403 ? "CONFIRMED" : "STRONGLY_SUSPECTED";
      suspectedCause = "Caller lacks RBAC role or resource ownership permission";
      supporting.push(ev.http_status === 403 ? "Observed HTTP 403 Forbidden" : msg);
      components.push("INFRASTRUCTURE");
      recommendedAction = "Use an authorized owner/admin identity; never weaken ownership boundaries.";
      confidence = ev.http_status === 403 ? 0.98 : 0.85;
      autoEligible = false;
      refusalReason = "Authorization denials are permanent security boundaries.";
    }
    // 20. Local model unavailable
    else if (/OLLAMA|LOCAL_MODEL|model.*unavailable|ECONNREFUSED.*11434/i.test(msg)) {
      category = "LOCAL_MODEL_UNAVAILABLE";
      status = "STRONGLY_SUSPECTED";
      suspectedCause = "Optional local LLM runtime (Ollama) is unreachable or model not pulled";
      supporting.push(msg);
      components.push("INFRASTRUCTURE");
      recommendedAction = "Continue using verified deterministic local M4/M5 engines or start Ollama service.";
      confidence = 0.84;
      autoEligible = false;
      refusalReason = "Missing local model runtime requires service startup or deterministic fallback.";
    } else {
      unknowns.push("No direct hardware, exit-code, checksum, or known error signature matched.");
      supporting.push(msg || "Empty diagnostic message");
    }

    if (status !== "CONFIRMED" && unknowns.length === 0) {
      unknowns.push("Diagnosis inferred from runtime error message; direct OS/hardware counter confirmation not attached.");
    }

    const report: DiagnosisReport = {
      diagnosis_id: `diag-${Date.now()}-${crypto.randomBytes(4).toString("hex")}`,
      created_at: new Date().toISOString(),
      status,
      category,
      suspected_cause: suspectedCause,
      supporting_evidence: supporting,
      contradicting_evidence: contradicting,
      affected_components: Array.from(new Set(components)),
      affected_jobs: input.job_id ? [input.job_id] : [],
      confidence,
      unknown_information: unknowns,
      recommended_action: recommendedAction,
      auto_recovery_eligible: autoEligible,
      refusal_reason: refusalReason,
    };

    this.db
      .prepare(
        `INSERT INTO m68_diagnoses (diagnosis_id, created_at, status, category, payload_json)
         VALUES (?, ?, ?, ?, ?)`
      )
      .run(report.diagnosis_id, report.created_at, report.status, report.category, JSON.stringify(report));

    return report;
  }

  getDiagnosis(diagnosisId: string): DiagnosisReport | null {
    const r = this.db
      .prepare(`SELECT payload_json FROM m68_diagnoses WHERE diagnosis_id = ?`)
      .get(diagnosisId) as { payload_json: string } | undefined;
    return r ? (JSON.parse(r.payload_json) as DiagnosisReport) : null;
  }

  listDiagnoses(limit = 50): DiagnosisReport[] {
    const rows = this.db
      .prepare(`SELECT payload_json FROM m68_diagnoses ORDER BY created_at DESC LIMIT ?`)
      .all(Math.min(200, Math.max(1, limit))) as Array<{ payload_json: string }>;
    return rows.map((r) => JSON.parse(r.payload_json) as DiagnosisReport);
  }

  // ── Phase H: Incident Lifecycle & Non-Suppressing Correlation ───────────────

  openOrCorrelateIncident(input: {
    severity: IncidentSeverity;
    category: DiagnosisCauseCategory;
    title: string;
    suspected_cause: string;
    confirmed_cause?: string | null;
    job_id?: string | null;
    workflow_id?: string | null;
    worker_id?: string | null;
    artifact_id?: string | null;
    evidence_source: string;
    evidence_detail: string;
    diagnosis_id?: string | null;
  }): IncidentRecord {
    const now = new Date().toISOString();
    const fp = `${input.category}|${input.job_id ?? "global"}|${input.worker_id ?? ""}|${input.artifact_id ?? ""}`;
    const safeDetail = redactSensitiveText(input.evidence_detail);

    // Correlate with an OPEN incident having the same fingerprint, WITHOUT suppressing recurrence:
    // increment occurrence_count, update last_observed, and append new timestamped evidence!
    const existingRow = this.db
      .prepare(
        `SELECT * FROM m68_incidents
         WHERE fingerprint = ? AND status NOT IN ('RESOLVED', 'CLOSED')
         ORDER BY last_observed DESC LIMIT 1`
      )
      .get(fp) as Record<string, any> | undefined;

    if (existingRow) {
      const inc = this.mapIncidentRow(existingRow);
      inc.last_observed = now;
      inc.updated_at = now;
      inc.occurrence_count += 1;
      if (input.job_id && !inc.affected_jobs.includes(input.job_id)) inc.affected_jobs.push(input.job_id);
      if (input.workflow_id && !inc.affected_workflows.includes(input.workflow_id)) inc.affected_workflows.push(input.workflow_id);
      if (input.worker_id && !inc.affected_workers.includes(input.worker_id)) inc.affected_workers.push(input.worker_id);
      if (input.artifact_id && !inc.affected_artifacts.includes(input.artifact_id)) inc.affected_artifacts.push(input.artifact_id);
      inc.evidence.push({ timestamp: now, source: input.evidence_source, detail: safeDetail });
      if (input.confirmed_cause) inc.confirmed_cause = redactSensitiveText(input.confirmed_cause);
      if (input.diagnosis_id) inc.diagnosis_id = input.diagnosis_id;
      this.saveIncident(inc);
      return inc;
    }

    const inc: IncidentRecord = {
      incident_id: `inc-${Date.now()}-${crypto.randomBytes(4).toString("hex")}`,
      fingerprint: fp,
      severity: input.severity,
      status: "DETECTED",
      category: input.category,
      title: redactSensitiveText(input.title),
      affected_jobs: input.job_id ? [input.job_id] : [],
      affected_workflows: input.workflow_id ? [input.workflow_id] : [],
      affected_workers: input.worker_id ? [input.worker_id] : [],
      affected_artifacts: input.artifact_id ? [input.artifact_id] : [],
      first_observed: now,
      last_observed: now,
      occurrence_count: 1,
      evidence: [{ timestamp: now, source: input.evidence_source, detail: safeDetail }],
      suspected_cause: redactSensitiveText(input.suspected_cause),
      confirmed_cause: input.confirmed_cause ? redactSensitiveText(input.confirmed_cause) : null,
      mitigation: null,
      recovery_action: null,
      resolution_evidence: null,
      diagnosis_id: input.diagnosis_id ?? null,
      updated_at: now,
    };
    this.saveIncident(inc);
    return inc;
  }

  transitionIncident(
    incidentId: string,
    nextStatus: IncidentStatus,
    update?: {
      confirmed_cause?: string;
      mitigation?: string;
      recovery_action?: string;
      resolution_evidence?: string;
      evidence_note?: string;
    }
  ): IncidentRecord {
    const inc = this.getIncident(incidentId);
    if (!inc) throw new Error(`Incident not found: ${incidentId}`);
    if (inc.status !== nextStatus && !VALID_INCIDENT_TRANSITIONS[inc.status].includes(nextStatus)) {
      throw new Error(`Invalid incident transition ${inc.status} -> ${nextStatus}`);
    }
    const now = new Date().toISOString();
    inc.status = nextStatus;
    inc.updated_at = now;
    if (update?.confirmed_cause) inc.confirmed_cause = redactSensitiveText(update.confirmed_cause);
    if (update?.mitigation) inc.mitigation = redactSensitiveText(update.mitigation);
    if (update?.recovery_action) inc.recovery_action = redactSensitiveText(update.recovery_action);
    if (update?.resolution_evidence) inc.resolution_evidence = redactSensitiveText(update.resolution_evidence);
    if (update?.evidence_note) {
      inc.evidence.push({ timestamp: now, source: "incident_transition", detail: redactSensitiveText(update.evidence_note) });
    }
    this.saveIncident(inc);
    return inc;
  }

  getIncident(incidentId: string): IncidentRecord | null {
    const r = this.db
      .prepare(`SELECT * FROM m68_incidents WHERE incident_id = ?`)
      .get(incidentId) as Record<string, any> | undefined;
    return r ? this.mapIncidentRow(r) : null;
  }

  listIncidents(filter?: {
    severity?: IncidentSeverity;
    status?: IncidentStatus;
    category?: DiagnosisCauseCategory;
    job_id?: string;
    limit?: number;
  }): IncidentRecord[] {
    const clauses: string[] = [];
    const params: Array<string | number> = [];
    if (filter?.severity) {
      clauses.push("severity = ?");
      params.push(filter.severity);
    }
    if (filter?.status) {
      clauses.push("status = ?");
      params.push(filter.status);
    }
    if (filter?.category) {
      clauses.push("category = ?");
      params.push(filter.category);
    }
    if (filter?.job_id) {
      clauses.push("affected_jobs_json LIKE ?");
      params.push(`%"${filter.job_id}"%`);
    }
    const where = clauses.length ? `WHERE ${clauses.join(" AND ")}` : "";
    const limit = Math.min(200, Math.max(1, filter?.limit ?? 50));
    params.push(limit);

    const rows = this.db
      .prepare(`SELECT * FROM m68_incidents ${where} ORDER BY last_observed DESC LIMIT ?`)
      .all(...params) as Array<Record<string, any>>;

    return rows.map((r) => this.mapIncidentRow(r));
  }

  private saveIncident(inc: IncidentRecord): void {
    this.db
      .prepare(
        `INSERT INTO m68_incidents (
          incident_id, fingerprint, severity, status, category, title,
          affected_jobs_json, affected_workflows_json, affected_workers_json,
          affected_artifacts_json, first_observed, last_observed, occurrence_count,
          evidence_json, suspected_cause, confirmed_cause, mitigation,
          recovery_action, resolution_evidence, diagnosis_id, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT(incident_id) DO UPDATE SET
          severity = excluded.severity,
          status = excluded.status,
          affected_jobs_json = excluded.affected_jobs_json,
          affected_workflows_json = excluded.affected_workflows_json,
          affected_workers_json = excluded.affected_workers_json,
          affected_artifacts_json = excluded.affected_artifacts_json,
          last_observed = excluded.last_observed,
          occurrence_count = excluded.occurrence_count,
          evidence_json = excluded.evidence_json,
          confirmed_cause = excluded.confirmed_cause,
          mitigation = excluded.mitigation,
          recovery_action = excluded.recovery_action,
          resolution_evidence = excluded.resolution_evidence,
          diagnosis_id = excluded.diagnosis_id,
          updated_at = excluded.updated_at`
      )
      .run(
        inc.incident_id,
        inc.fingerprint,
        inc.severity,
        inc.status,
        inc.category,
        inc.title,
        JSON.stringify(inc.affected_jobs),
        JSON.stringify(inc.affected_workflows),
        JSON.stringify(inc.affected_workers),
        JSON.stringify(inc.affected_artifacts),
        inc.first_observed,
        inc.last_observed,
        inc.occurrence_count,
        JSON.stringify(inc.evidence),
        inc.suspected_cause,
        inc.confirmed_cause,
        inc.mitigation,
        inc.recovery_action,
        inc.resolution_evidence,
        inc.diagnosis_id,
        inc.updated_at
      );
  }

  private mapIncidentRow(r: Record<string, any>): IncidentRecord {
    return {
      incident_id: r.incident_id,
      fingerprint: r.fingerprint,
      severity: r.severity,
      status: r.status,
      category: r.category,
      title: r.title,
      affected_jobs: JSON.parse(r.affected_jobs_json || "[]"),
      affected_workflows: JSON.parse(r.affected_workflows_json || "[]"),
      affected_workers: JSON.parse(r.affected_workers_json || "[]"),
      affected_artifacts: JSON.parse(r.affected_artifacts_json || "[]"),
      first_observed: r.first_observed,
      last_observed: r.last_observed,
      occurrence_count: Number(r.occurrence_count ?? 1),
      evidence: JSON.parse(r.evidence_json || "[]"),
      suspected_cause: r.suspected_cause,
      confirmed_cause: r.confirmed_cause,
      mitigation: r.mitigation,
      recovery_action: r.recovery_action,
      resolution_evidence: r.resolution_evidence,
      diagnosis_id: r.diagnosis_id,
      updated_at: r.updated_at,
    };
  }
}
