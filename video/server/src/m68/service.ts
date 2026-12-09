/**
 * M6.8 — Unified Universal Observability & Autonomous Recovery Service Facade.
 *
 * Connects:
 * - TelemetryStore (events, traces, structured logs, worker heartbeats)
 * - MetricsCollector (OS CPU/RAM/Disk/GPU-honest + M4 per-stage production metrics)
 * - HealthMonitor (27 probes across M6 + M4 + Infrastructure)
 * - IncidentAndRcaEngine (incident lifecycle + 20-class evidence-based RCA)
 * - ResourceProtector (M6.3 admission control + hysteresis + cooldown)
 * - AutonomousRecoveryEngine (8-precondition bounded recovery + checkpoint validation)
 */
import os from "node:os";
import path from "node:path";
import type { DatabaseSync } from "node:sqlite";
import type { M6JobControlPlane } from "../m6/jobControlPlane.js";
import type { M6ResourceScheduler } from "../m6/resourceScheduler.js";
import type { UniversalWorkflowEngine } from "../m62/index.js";
import type { UniversalArtifactRegistry } from "../m64/index.js";
import type { UniversalKnowledgeTraceabilityEngine } from "../m65/index.js";
import type { MultiJobAutonomousEngine } from "../m66/index.js";
import type { UniversalTemplateEngine } from "../m67/index.js";
import { M68HealthMonitor } from "./healthMonitor.js";
import { M68IncidentAndRcaEngine, type DiagnosisInput } from "./incidentRca.js";
import { M68MetricsCollector } from "./metricsCollector.js";
import { M68AutonomousRecoveryEngine, type RecoveryPolicyConfig } from "./recoveryEngine.js";
import { M68ResourceProtector } from "./resourceProtector.js";
import { M68TelemetryStore } from "./telemetryStore.js";
import type {
  DiagnosisReport,
  IncidentRecord,
  IncidentSeverity,
  M68JobObservabilityView,
  ResourcePressureDecision,
  ResourcePressureThresholds,
  SystemHealthSnapshot,
  SystemResourceSnapshot,
} from "./types.js";

export interface M68ServiceDeps {
  db: DatabaseSync;
  logDir: string;
  storageRootDir: string;
  controlPlane: M6JobControlPlane;
  workflowEngine: UniversalWorkflowEngine;
  scheduler: M6ResourceScheduler;
  artifactRegistry: UniversalArtifactRegistry;
  traceabilityEngine: UniversalKnowledgeTraceabilityEngine;
  multiJobEngine: MultiJobAutonomousEngine;
  templateEngine: UniversalTemplateEngine;
  recoveryPolicy?: Partial<RecoveryPolicyConfig>;
  pressureThresholds?: Partial<ResourcePressureThresholds>;
}

export class M68ObservabilityRecoveryService {
  public readonly telemetry: M68TelemetryStore;
  public readonly metrics: M68MetricsCollector;
  public readonly health: M68HealthMonitor;
  public readonly incidentRca: M68IncidentAndRcaEngine;
  public readonly resourceProtector: M68ResourceProtector;
  public readonly recovery: M68AutonomousRecoveryEngine;
  public readonly apiWorkerId: string;
  private readonly deps: M68ServiceDeps;

  constructor(deps: M68ServiceDeps) {
    this.deps = deps;
    this.telemetry = new M68TelemetryStore({ db: deps.db, logDir: deps.logDir });
    this.metrics = new M68MetricsCollector({
      db: deps.db,
      storageRootPath: deps.storageRootDir,
      artifactRegistry: deps.artifactRegistry,
    });
    this.health = new M68HealthMonitor({
      db: deps.db,
      storageRootDir: deps.storageRootDir,
      controlPlane: deps.controlPlane,
      workflowEngine: deps.workflowEngine,
      scheduler: deps.scheduler,
      artifactRegistry: deps.artifactRegistry,
      traceabilityEngine: deps.traceabilityEngine,
      multiJobEngine: deps.multiJobEngine,
      templateEngine: deps.templateEngine,
      telemetryStore: this.telemetry,
    });
    this.incidentRca = new M68IncidentAndRcaEngine(deps.db);
    this.resourceProtector = new M68ResourceProtector(deps.scheduler, deps.pressureThresholds);
    this.recovery = new M68AutonomousRecoveryEngine({
      db: deps.db,
      controlPlane: deps.controlPlane,
      workflowEngine: deps.workflowEngine,
      scheduler: deps.scheduler,
      artifactRegistry: deps.artifactRegistry,
      traceabilityEngine: deps.traceabilityEngine,
      templateEngine: deps.templateEngine,
      telemetryStore: this.telemetry,
      incidentRca: this.incidentRca,
      resourceProtector: this.resourceProtector,
      policy: deps.recoveryPolicy,
    });

    this.apiWorkerId = `m68-api-${os.hostname()}-${process.pid}`;
    this.telemetry.upsertWorker({
      worker_id: this.apiWorkerId,
      worker_type: "api",
      pid: process.pid,
      status: "ALIVE",
      current_job_id: null,
      meta: { node_version: process.version, platform: process.platform },
    });
  }

  /** Record failure, run evidence-based RCA, open/correlate Incident & emit telemetry + log. */
  reportFailureIncident(input: {
    severity: IncidentSeverity;
    title: string;
    error_message: string;
    stage?: string | null;
    job_id?: string | null;
    workflow_id?: string | null;
    worker_id?: string | null;
    artifact_id?: string | null;
    trace_id?: string | null;
    direct_evidence?: DiagnosisInput["direct_evidence"];
  }): { diagnosis: DiagnosisReport; incident: IncidentRecord } {
    const diagnosis = this.incidentRca.diagnose({
      error_message: input.error_message,
      stage: input.stage,
      job_id: input.job_id,
      workflow_id: input.workflow_id,
      worker_id: input.worker_id,
      artifact_id: input.artifact_id,
      direct_evidence: input.direct_evidence,
    });

    const incident = this.incidentRca.openOrCorrelateIncident({
      severity: input.severity,
      category: diagnosis.category,
      title: input.title,
      suspected_cause: diagnosis.suspected_cause,
      confirmed_cause: diagnosis.status === "CONFIRMED" ? diagnosis.suspected_cause : null,
      job_id: input.job_id,
      workflow_id: input.workflow_id,
      worker_id: input.worker_id,
      artifact_id: input.artifact_id,
      evidence_source: input.stage ?? "m68_observability",
      evidence_detail: `${input.error_message} | diagnosis=${diagnosis.status} (${diagnosis.category})`,
      diagnosis_id: diagnosis.diagnosis_id,
    });

    this.telemetry.recordEvent({
      event_type: "INCIDENT_EVENT",
      severity: input.severity === "P0" || input.severity === "P1" ? "CRITICAL" : "ERROR",
      source_component: "m68_incident_rca",
      subsystem: diagnosis.category === "SCIENTIFIC_CONTRADICTION" ? "M4_VALIDATION" : "INFRASTRUCTURE",
      job_id: input.job_id,
      workflow_execution_id: input.workflow_id,
      worker_id: input.worker_id,
      artifact_id: input.artifact_id,
      trace_id: input.trace_id,
      outcome: diagnosis.category === "SCIENTIFIC_CONTRADICTION" ? "BLOCKED" : "FAILURE",
      attributes: {
        incident_id: incident.incident_id,
        diagnosis_id: diagnosis.diagnosis_id,
        category: diagnosis.category,
        diagnosis_status: diagnosis.status,
        occurrence_count: incident.occurrence_count,
      },
    });

    this.telemetry.log({
      level: input.severity === "P0" || input.severity === "P1" ? "CRITICAL" : "ERROR",
      component: input.stage ?? "m68_incident_rca",
      message: `[${incident.incident_id}/${input.severity}] ${input.title}: ${input.error_message}`,
      job_id: input.job_id,
      workflow_id: input.workflow_id,
      worker_id: input.worker_id,
      artifact_id: input.artifact_id,
      trace_id: input.trace_id,
      error_category: diagnosis.category,
      is_audit: true,
    });

    return { diagnosis, incident };
  }

  /** Detect corrupted M6.4 artifacts for a job and open confirmed ARTIFACT_CORRUPTION incidents + impact map. */
  auditJobArtifactIntegrity(jobId: string, m6JobId?: string): {
    total_checked: number;
    verified_count: number;
    corrupted: Array<{
      artifact_id: string;
      logical_key: string;
      expected_hash: string;
      actual_hash: string | null;
      stale_downstream_ids: string[];
      incident_id: string;
    }>;
  } {
    const targetJob = m6JobId ?? jobId;
    const list = this.deps.artifactRegistry.listArtifacts({ job_id: targetJob, limit: 200 });
    const corrupted: Array<{
      artifact_id: string;
      logical_key: string;
      expected_hash: string;
      actual_hash: string | null;
      stale_downstream_ids: string[];
      incident_id: string;
    }> = [];
    let verifiedCount = 0;

    for (const art of list.artifacts) {
      const check = this.deps.artifactRegistry.verifyArtifact(art.id, "m68_integrity_audit");
      if (check.integrity_status === "VERIFIED" && check.physical_presence === "PRESENT") {
        verifiedCount += 1;
      } else {
        const impact = this.deps.artifactRegistry.analyzeStaleDownstream(art.id);
        const { incident } = this.reportFailureIncident({
          severity: "P1",
          title: `Artifact integrity failure: ${art.logical_key}`,
          error_message: `SHA256 mismatch or missing file for artifact ${art.id} (${check.integrity_status}: ${check.reason})`,
          stage: "ARTIFACT_INTEGRITY",
          job_id: jobId,
          artifact_id: art.id,
          direct_evidence: {
            sha256_mismatch: true,
            expected_sha256: art.content_hash,
            actual_sha256: check.actual_hash,
          },
        });
        corrupted.push({
          artifact_id: art.id,
          logical_key: art.logical_key,
          expected_hash: art.content_hash,
          actual_hash: check.actual_hash,
          stale_downstream_ids: impact.stale_downstream.map((s) => s.artifact_id),
          incident_id: incident.incident_id,
        });
      }
    }

    return {
      total_checked: list.artifacts.length,
      verified_count: verifiedCount,
      corrupted,
    };
  }

  evaluatePressureNow(): {
    resources: SystemResourceSnapshot;
    pressure: ResourcePressureDecision;
  } {
    this.telemetry.upsertWorker({
      worker_id: this.apiWorkerId,
      worker_type: "api",
      pid: process.pid,
      status: "ALIVE",
    });
    const workers = this.telemetry.listWorkers();
    const activeWorkers = workers.filter((w) => w.status === "ALIVE" || w.status === "RESTARTED").length;
    const resources = this.metrics.collectSystemResources({ activeWorkers, persist: true });
    const pressure = this.resourceProtector.evaluate(resources);
    return { resources, pressure };
  }

  getJobObservability(jobId: string, m6JobId?: string | null): M68JobObservabilityView {
    const { pressure } = this.evaluatePressureNow();
    const trace =
      this.telemetry.getTraceForJob(jobId) ??
      (m6JobId ? this.telemetry.getTraceForJob(m6JobId) : null);
    const incidents = [
      ...this.incidentRca.listIncidents({ job_id: jobId, limit: 30 }),
      ...(m6JobId && m6JobId !== jobId
        ? this.incidentRca.listIncidents({ job_id: m6JobId, limit: 30 })
        : []),
    ];
    const uniqueIncidents = Array.from(
      new Map(incidents.map((i) => [i.incident_id, i])).values()
    );
    const diagnoses = uniqueIncidents
      .map((i) => (i.diagnosis_id ? this.incidentRca.getDiagnosis(i.diagnosis_id) : null))
      .filter((d): d is DiagnosisReport => Boolean(d));
    const recoveryHistory = this.recovery.listRecoveryRuns({ job_id: jobId, limit: 25 });
    const prodMetrics =
      this.metrics.getM4ProductionMetrics(jobId) ??
      (m6JobId ? this.metrics.getM4ProductionMetrics(m6JobId) : null);
    const workers = this.telemetry.listWorkers();
    const workerState =
      workers.find((w) => w.current_job_id === jobId || (m6JobId && w.current_job_id === m6JobId)) ??
      workers.find((w) => w.worker_id === this.apiWorkerId) ??
      null;

    let recoveryStatus: M68JobObservabilityView["recovery_status"] = "NONE";
    const latestRec = recoveryHistory[0];
    if (latestRec) {
      if (latestRec.status === "EXECUTING" || latestRec.status === "PLANNED") recoveryStatus = "RECOVERING";
      else if (latestRec.status === "VERIFIED_RECOVERED") recoveryStatus = "VERIFIED_RECOVERED";
      else if (latestRec.status === "REFUSED") recoveryStatus = "RECOVERY_REFUSED";
      else if (latestRec.status === "FAILED") recoveryStatus = "RECOVERY_FAILED";
    }

    return {
      job_id: jobId,
      trace_id: trace?.trace_id ?? null,
      correlation_id: trace?.correlation_id ?? null,
      queue_wait_ms: trace?.total_queue_wait_ms ?? 0,
      execution_duration_ms: trace?.total_execution_ms ?? 0,
      retry_attempts: recoveryHistory.length,
      recovery_status: recoveryStatus,
      worker_state: workerState,
      resource_pressure: pressure,
      active_incidents: uniqueIncidents,
      diagnoses,
      recovery_history: recoveryHistory,
      trace_summary: trace,
      production_metrics: prodMetrics,
    };
  }

  /** Full Operations Dashboard payload covering all 15 required M6.8 views (Phase N). */
  getOperationsOverview(opts?: { forceHealthRefresh?: boolean }): {
    version: "M6.8";
    generated_at: string;
    health: SystemHealthSnapshot;
    resources: SystemResourceSnapshot;
    pressure: ResourcePressureDecision;
    scheduler: ReturnType<M6ResourceScheduler["getSnapshot"]>;
    workers: ReturnType<M68TelemetryStore["listWorkers"]>;
    recent_traces: ReturnType<M68TelemetryStore["listRecentTraces"]>;
    recent_events: ReturnType<M68TelemetryStore["queryEvents"]>;
    recent_logs: ReturnType<M68TelemetryStore["searchLogs"]>;
    m4_production_metrics: ReturnType<M68MetricsCollector["listRecentM4ProductionMetrics"]>;
    artifact_storage: ReturnType<UniversalArtifactRegistry["getStorageUsage"]>;
    traceability_overview: {
      totals: {
        entities: number;
        sources: number;
        evidence: number;
        claims: number;
        contradictions: number;
      };
    };
    incidents: IncidentRecord[];
    diagnoses: DiagnosisReport[];
    recovery_history: ReturnType<M68AutonomousRecoveryEngine["listRecoveryRuns"]>;
    historical_metrics: ReturnType<M68MetricsCollector["queryMetrics"]>;
  } {
    const { resources, pressure } = this.evaluatePressureNow();
    const health = this.health.checkAll({ forceRefresh: opts?.forceHealthRefresh });
    const claims = this.deps.traceabilityEngine.listClaims();
    const traceability_overview = {
      totals: {
        entities: this.deps.traceabilityEngine.listEntities().length,
        sources: this.deps.traceabilityEngine.listSources().length,
        evidence: this.deps.traceabilityEngine.listEvidence().length,
        claims: claims.length,
        contradictions: claims.filter((c) => c.verification_status === "CONTRADICTED").length,
      },
    };
    return {
      version: "M6.8",
      generated_at: new Date().toISOString(),
      health,
      resources,
      pressure,
      scheduler: this.deps.scheduler.getSnapshot(),
      workers: this.telemetry.listWorkers(),
      recent_traces: this.telemetry.listRecentTraces(20),
      recent_events: this.telemetry.queryEvents({ limit: 80 }),
      recent_logs: this.telemetry.searchLogs({ limit: 80 }),
      m4_production_metrics: this.metrics.listRecentM4ProductionMetrics(20),
      artifact_storage: this.deps.artifactRegistry.getStorageUsage(),
      traceability_overview,
      incidents: this.incidentRca.listIncidents({ limit: 50 }),
      diagnoses: this.incidentRca.listDiagnoses(50),
      recovery_history: this.recovery.listRecoveryRuns({ limit: 50 }),
      historical_metrics: this.metrics.queryMetrics({ limit: 120 }),
    };
  }
}

export function defaultM68LogDir(): string {
  return path.resolve(process.cwd(), "outputs", "m68_logs");
}
