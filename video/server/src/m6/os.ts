/**
 * M6 — Universal Knowledge-to-Video Operating System (`M6KnowledgeToVideoOS`).
 *
 * Unifies:
 * - Job Control Plane (Phase B)
 * - Reusable DAG Workflow Engine (Phase C)
 * - Central Resource Scheduler with measured CPU/RAM backpressure (Phase D)
 * - Universal Content-Addressed Artifact Registry (Phase E)
 * - End-to-End 10-Link Knowledge Traceability (Phase F)
 * - Multi-Job Isolated Execution (Phase G)
 * - 10-Category Versioned Production Templates (Phase H)
 * - Centralized Secret-Redacted Observability (Phase I)
 * - Controlled Recovery & Stale Lock Healing (Phase J)
 * - M5 Experiment Memory Strategy Reuse (Phase K)
 * - Security & Ownership Isolation (Phase M)
 */
import fs from "node:fs";
import path from "node:path";
import { M5AutonomousIntelligenceSystem, M5ExperimentMemoryStore } from "../m5/index.js";
import type { M5AutonomousRunRecord } from "../m5/types.js";
import { M6ArtifactRegistry } from "./artifactRegistry.js";
import { M6JobControlPlane } from "./jobControlPlane.js";
import { M6ObservabilityHub } from "./observability.js";
import { M6RecoveryEngine, classifyRetryableFailure } from "./recoveryEngine.js";
import { M6ResourceScheduler } from "./resourceScheduler.js";
import { validateTopicInput } from "./securityGuard.js";
import { selectReusableStrategy } from "./strategyReuse.js";
import { getTemplateById, listProductionTemplates } from "./templateSystem.js";
import { buildKnowledgeTraceabilityGraph } from "./traceabilityEngine.js";
import type {
  M6DiagnosticBundle,
  M6ExecutionOutcome,
  M6JobRecord,
  M6ResourceBudgetConfig,
  M6ResourceLease,
  M6SubmitJobInput,
  M6TraceabilityGraph,
  M6WorkflowDefinition,
} from "./types.js";
import { M6WorkflowEngine } from "./workflowEngine.js";

const DEFAULT_M6_ROOT = path.resolve(process.cwd(), "outputs", "m6");

export const M6_DEFAULT_WORKFLOW_DEFINITION: M6WorkflowDefinition = {
  workflowId: "wf-knowledge-to-video",
  version: "6.0.0",
  description: "Universal Knowledge-to-Video DAG: validate -> strategy+template -> research/produce (isolated M5) -> artifact+traceability -> independent QC.",
  nodes: [
    {
      nodeId: "validate_input",
      name: "Input & Domain Support Validation",
      inputContract: "M6SubmitJobInput",
      outputContract: "ValidatedJobSpec",
      dependencies: [],
      executionMode: "sequential",
      timeoutMs: 10_000,
      retryPolicy: { maxAttempts: 1, backoffMs: 0, retryPermanentScientificFailure: false },
      resourceRequirements: { cpuUnits: 1, ramMb: 32 },
      failureBehavior: "block_workflow",
      validationRules: ["safe_topic", "domain_support_check"],
    },
    {
      nodeId: "select_strategy",
      name: "Historical Strategy & Template Reuse",
      inputContract: "ValidatedJobSpec",
      outputContract: "M6StrategySelectionDecision",
      dependencies: ["validate_input"],
      executionMode: "parallel_eligible",
      timeoutMs: 10_000,
      retryPolicy: { maxAttempts: 1, backoffMs: 0, retryPermanentScientificFailure: false },
      resourceRequirements: { cpuUnits: 1, ramMb: 32 },
      failureBehavior: "fail_workflow",
      validationRules: ["no_obsolete_strategy"],
    },
    {
      nodeId: "prepare_isolation",
      name: "Isolated Workspace & Temp Provisioning",
      inputContract: "ValidatedJobSpec",
      outputContract: "IsolatedJobDirectories",
      dependencies: ["validate_input"],
      executionMode: "parallel_eligible",
      timeoutMs: 10_000,
      retryPolicy: { maxAttempts: 2, backoffMs: 100, retryPermanentScientificFailure: false },
      resourceRequirements: { cpuUnits: 1, ramMb: 16 },
      failureBehavior: "fail_workflow",
      validationRules: ["isolated_workdir_exists"],
    },
    {
      nodeId: "execute_production",
      name: "Autonomous Research, Direction, Rendering & Refinement (M5)",
      inputContract: "M6StrategySelectionDecision + IsolatedJobDirectories",
      outputContract: "M5AutonomousRunRecord",
      dependencies: ["select_strategy", "prepare_isolation"],
      executionMode: "sequential",
      timeoutMs: 600_000,
      retryPolicy: { maxAttempts: 2, backoffMs: 500, retryPermanentScientificFailure: false },
      resourceRequirements: { cpuUnits: 4, ramMb: 512, requiresRenderSlot: true },
      failureBehavior: "fail_workflow",
      validationRules: ["scientific_non_blocking", "mp4_integrity_if_rendered"],
    },
    {
      nodeId: "register_artifacts_and_trace",
      name: "Universal Artifact Registry & 10-Link Knowledge Traceability",
      inputContract: "M5AutonomousRunRecord",
      outputContract: "M6TraceabilityGraph",
      dependencies: ["execute_production"],
      executionMode: "sequential",
      timeoutMs: 30_000,
      retryPolicy: { maxAttempts: 1, backoffMs: 0, retryPermanentScientificFailure: false },
      resourceRequirements: { cpuUnits: 1, ramMb: 64 },
      failureBehavior: "fail_workflow",
      validationRules: ["sha256_verified", "all_scenes_grounded"],
    },
    {
      nodeId: "final_quality_gate",
      name: "Independent OS Quality Gate & Completion",
      inputContract: "M6TraceabilityGraph + M5IndependentQaReport",
      outputContract: "CompletedM6JobRecord",
      dependencies: ["register_artifacts_and_trace"],
      executionMode: "sequential",
      timeoutMs: 15_000,
      retryPolicy: { maxAttempts: 1, backoffMs: 0, retryPermanentScientificFailure: false },
      resourceRequirements: { cpuUnits: 1, ramMb: 32 },
      failureBehavior: "fail_workflow",
      validationRules: ["independent_qa_non_failed", "artifact_integrity_verified"],
    },
  ],
};

export class M6KnowledgeToVideoOS {
  public readonly rootDir: string;
  public readonly controlPlane: M6JobControlPlane;
  public readonly workflowEngine: M6WorkflowEngine;
  public readonly scheduler: M6ResourceScheduler;
  public readonly artifacts: M6ArtifactRegistry;
  public readonly observability: M6ObservabilityHub;
  public readonly recovery: M6RecoveryEngine;
  public readonly sharedM5Memory: M5ExperimentMemoryStore;
  private cancelledJobs = new Set<string>();
  private pausedJobs = new Set<string>();

  constructor(opts?: { rootDir?: string; schedulerConfig?: Partial<M6ResourceBudgetConfig>; m5MemoryRootDir?: string }) {
    this.rootDir = opts?.rootDir ?? DEFAULT_M6_ROOT;
    fs.mkdirSync(this.rootDir, { recursive: true });
    this.controlPlane = new M6JobControlPlane(this.rootDir);
    this.workflowEngine = new M6WorkflowEngine();
    this.scheduler = new M6ResourceScheduler(opts?.schedulerConfig);
    this.artifacts = new M6ArtifactRegistry(this.rootDir);
    this.observability = new M6ObservabilityHub(this.rootDir);
    this.recovery = new M6RecoveryEngine(this.rootDir, this.controlPlane, this.observability);
    this.sharedM5Memory = new M5ExperimentMemoryStore(opts?.m5MemoryRootDir ?? path.resolve(process.cwd(), "outputs", "m5"));
  }

  listTemplates() {
    return listProductionTemplates();
  }

  getDiagnostics(): M6DiagnosticBundle {
    return this.observability.buildDiagnosticBundle({
      jobs: this.controlPlane.listJobs(),
      scheduler: this.scheduler.getSnapshot(),
      artifactCount: this.artifacts.listAll().length,
      recoveryEventsCount: this.recovery.listEvents().length,
    });
  }

  getTraceability(jobId: string): M6TraceabilityGraph | null {
    const job = this.controlPlane.getJob(jobId);
    if (!job || !job.traceabilityId) return null;
    const art = this.artifacts.listByJob(jobId).find((a) => a.type === "traceability_graph");
    if (!art || !fs.existsSync(art.filePath)) return null;
    try {
      return JSON.parse(fs.readFileSync(art.filePath, "utf8")) as M6TraceabilityGraph;
    } catch {
      return null;
    }
  }

  pauseJob(jobId: string, actor = "operator"): M6JobRecord {
    this.pausedJobs.add(jobId);
    return this.controlPlane.transition(jobId, "PAUSED", actor, "Paused by operator");
  }

  cancelJob(jobId: string, actor = "operator"): M6JobRecord {
    this.cancelledJobs.add(jobId);
    this.scheduler.cancelQueuedForJob(jobId);
    const cur = this.controlPlane.getJob(jobId);
    if (!cur) throw new Error(`Job not found: ${jobId}`);
    if (cur.status === "COMPLETED" || cur.status === "CANCELLED") return cur;
    if (cur.status !== "CANCELLING") {
      this.controlPlane.transition(jobId, "CANCELLING", actor, "Cancellation requested");
    }
    const cancelled = this.controlPlane.transition(jobId, "CANCELLED", actor, "Job cancelled cleanly");
    this.controlPlane.releaseLock(jobId);
    return cancelled;
  }

  /**
   * Create and execute an isolated Knowledge-to-Video OS job through the full
   * Resource Scheduler, DAG Workflow Engine, Artifact Registry, Traceability,
   * Observability, and Independent QA gates.
   */
  async submitAndRunJob(input: M6SubmitJobInput): Promise<M6ExecutionOutcome> {
    const topicCheck = validateTopicInput(input.topic);
    if (!topicCheck.ok || !topicCheck.topic) {
      const err = new Error(topicCheck.error ?? "Invalid topic");
      (err as Error & { statusCode?: number }).statusCode = 400;
      throw err;
    }

    const { job, deduplicated } = this.controlPlane.createJob(
      { ...input, topic: topicCheck.topic },
      M6_DEFAULT_WORKFLOW_DEFINITION.version
    );
    if (deduplicated) {
      this.observability.log("INFO", "job_control_plane", `Idempotent hit returned existing job ${job.jobId}`, { jobId: job.jobId });
      return {
        job,
        m5Run: null,
        traceability: this.getTraceability(job.jobId),
        qaReport: null,
      };
    }

    return this.executeExistingJob(job.jobId, {
      runMediaRender: input.runMediaRender ?? true,
      enableRefinement: input.enableRefinement ?? true,
    });
  }

  /**
   * Run multiple independent jobs through the central bounded Resource Scheduler
   * concurrently (up to `maxConcurrentJobs` / `maxConcurrentRenders`), proving
   * fair queueing, strict per-job isolation, and failure isolation.
   */
  async runMultiJobBatch(inputs: M6SubmitJobInput[]): Promise<M6ExecutionOutcome[]> {
    return Promise.all(inputs.map((inp) => this.submitAndRunJob(inp)));
  }

  async executeExistingJob(
    jobId: string,
    opts?: { runMediaRender?: boolean; enableRefinement?: boolean }
  ): Promise<M6ExecutionOutcome> {
    const runMediaRender = opts?.runMediaRender ?? true;
    const enableRefinement = opts?.enableRefinement ?? true;
    const job = this.controlPlane.getJob(jobId);
    if (!job) throw new Error(`Job not found: ${jobId}`);

    if (!this.controlPlane.acquireLock(jobId)) {
      throw new Error(`Job ${jobId} is already locked by another active worker`);
    }

    const tStart = Date.now();
    this.controlPlane.transition(jobId, "WAITING_FOR_RESOURCE", "m6_scheduler", "Waiting for job lease");
    const jobLease = await this.scheduler.acquire(jobId, "job", job.priority);
    const updatedAfterLease = this.controlPlane.getJob(jobId)!;
    updatedAfterLease.queueWaitMs += jobLease.waitMs;
    this.controlPlane.saveJob(updatedAfterLease);

    let m5Run: M5AutonomousRunRecord | null = null as M5AutonomousRunRecord | null;
    let traceability: M6TraceabilityGraph | null = null as M6TraceabilityGraph | null;
    let renderLease: Awaited<ReturnType<M6ResourceScheduler["acquire"]>> | null = null;

    try {
      const ctx: Record<string, unknown> = { jobId };

      const wfResult = await this.workflowEngine.execute({
        definition: M6_DEFAULT_WORKFLOW_DEFINITION,
        jobId,
        context: ctx,
        isCancelled: () => this.cancelledJobs.has(jobId) || this.pausedJobs.has(jobId),
        handlers: {
          validate_input: async () => {
            this.controlPlane.transition(jobId, "VALIDATING", "m6_os", "Validating input and domain support");
            return { topic: job.topic, valid: true };
          },
          select_strategy: async () => {
            this.controlPlane.transition(jobId, "PLANNING", "m6_os", "Selecting reusable strategy and domain template");
            const decision = selectReusableStrategy({ topic: job.topic, memoryStore: this.sharedM5Memory });
            const j = this.controlPlane.getJob(jobId)!;
            j.domainId = decision.domainId;
            j.templateId = decision.selectedTemplateId;
            j.strategyDecision = decision;
            this.controlPlane.saveJob(j);

            if (decision.selectedTemplateId) {
              const tpl = getTemplateById(decision.selectedTemplateId);
              if (tpl && tpl.domainSupportStatus === "UNSUPPORTED") {
                throw new Error(`BLOCKED: Template ${tpl.templateId} domain "${tpl.domainId}" is UNSUPPORTED`);
              }
            }
            return decision;
          },
          prepare_isolation: async () => {
            const j = this.controlPlane.getJob(jobId)!;
            fs.mkdirSync(j.workDir, { recursive: true });
            fs.mkdirSync(j.isolatedTempDir, { recursive: true });
            return { workDir: j.workDir, isolatedTempDir: j.isolatedTempDir };
          },
          execute_production: async () => {
            const curBefore = this.controlPlane.getJob(jobId)!;
            if (curBefore.status === "PLANNING") {
              this.controlPlane.transition(jobId, "RESEARCHING", "m6_os", "Launching isolated M5 research & planning");
              this.controlPlane.transition(jobId, "KNOWLEDGE_VALIDATION", "m6_os", "Validating claims & knowledge gaps");
              this.controlPlane.transition(jobId, "PRODUCTION_PLANNING", "m6_os", "Building M5 production plan");
              this.controlPlane.transition(jobId, "PRODUCING", "m6_os", "Acquiring bounded render slot");
            }

            let localRenderLease: M6ResourceLease | null = null;
            try {
              const j = this.controlPlane.getJob(jobId)!;
              if (runMediaRender) {
                localRenderLease = await this.scheduler.acquire(jobId, "render", j.priority);
                renderLease = localRenderLease;
                const fresh = this.controlPlane.getJob(jobId)!;
                fresh.queueWaitMs += localRenderLease.waitMs;
                this.controlPlane.saveJob(fresh);
                if (fresh.status !== "RENDERING") {
                  this.controlPlane.transition(
                    jobId,
                    "RENDERING",
                    "m6_os",
                    `Acquired render lease ${localRenderLease.leaseId} (wait=${localRenderLease.waitMs}ms)`
                  );
                }
              }

              // Strictly isolated per-job M5 workspace so concurrent jobs NEVER collide!
              const freshJob = this.controlPlane.getJob(jobId)!;
              const isolatedM5Root = path.join(freshJob.workDir, "m5");
              const isolatedM45Root = path.join(freshJob.workDir, "m45");
              const m5 = new M5AutonomousIntelligenceSystem({
                rootDir: isolatedM5Root,
                m45RootDir: isolatedM45Root,
              });
              try {
                const run = await m5.runAutonomousWorkflow({
                  topic: freshJob.topic,
                  language: freshJob.language,
                  orientation: freshJob.orientation,
                  targetDurationSec: freshJob.targetDurationSec,
                  variantTypes: freshJob.strategyDecision?.selectedVariantTypes ?? ["scientific"],
                  runMediaRender,
                  enableRefinement,
                });
                m5Run = run;

                // Copy verified experiment memory record into shared immutable M5 store
                if (run.status === "COMPLETED" || run.status === "BLOCKED") {
                  const localMem = m5.memory.listAll();
                  for (const rec of localMem) {
                    this.sharedM5Memory.record({
                      experimentId: rec.experimentId,
                      jobId: freshJob.jobId,
                      topic: rec.topic,
                      domainId: rec.domainId,
                      conceptId: rec.conceptId,
                      researchQuestion: rec.researchQuestion,
                      hypothesis: rec.hypothesis,
                      productionConfig: rec.productionConfig,
                      inputArtifacts: rec.inputArtifacts,
                      outputArtifacts: rec.outputArtifacts,
                      evaluationCriteria: rec.evaluationCriteria,
                      outcome: rec.outcome,
                      qaVerdict: rec.qaVerdict,
                      sha256: rec.sha256,
                      failures: rec.failures,
                      limitations: rec.limitations,
                      evidenceBackedLessons: rec.evidenceBackedLessons,
                    });
                  }
                }

                const curJob = this.controlPlane.getJob(jobId)!;
                curJob.m5JobId = run.jobId;
                curJob.domainId = run.domainId;
                curJob.conceptId = run.conceptId;
                curJob.finalVideo = run.finalVideo;
                curJob.independentQaVerdict = run.independentQa?.overallAutomatedVerdict ?? null;
                this.controlPlane.saveJob(curJob);

                if (run.status === "BLOCKED") {
                  throw new Error(`BLOCKED: ${run.error ?? "Scientific knowledge gap blocked production"}`);
                }
                if (run.status === "FAILED") {
                  const cls = classifyRetryableFailure(run.error ?? "");
                  if (!cls.retryable) {
                    this.recovery.recordEvent({
                      jobId,
                      category: "permanent_failure_not_retried",
                      detail: `${cls.reason} (${run.error ?? "unknown"})`,
                      success: true,
                    });
                  }
                  throw new Error(run.error ?? "M5 production failed");
                }
                return run;
              } finally {
                m5.close();
              }
            } finally {
              if (localRenderLease) {
                this.scheduler.release(localRenderLease);
                if (renderLease?.leaseId === localRenderLease.leaseId) {
                  renderLease = null;
                }
              }
            }
          },
          register_artifacts_and_trace: async () => {
            if (!m5Run) throw new Error("Missing M5 run for artifact registration");
            this.controlPlane.transition(jobId, "QUALITY_CONTROL", "m6_os", "Registering content-addressed artifacts & building traceability graph");
            const j = this.controlPlane.getJob(jobId)!;
            const regIds: string[] = [];

            const reg = (logicalKey: string, type: Parameters<M6ArtifactRegistry["registerContent"]>[0]["type"], content: object, deps: string[] = []) => {
              const art = this.artifacts.registerContent({
                logicalKey,
                type,
                jobId,
                ownerId: j.ownerId,
                producer: "m6_os",
                content,
                dependencies: deps,
                provenance: `Produced by M6 job ${jobId} via M5 ${m5Run!.jobId}`,
              });
              regIds.push(art.artifactId);
              return art.artifactId;
            };

            const resId = m5Run.research ? reg("research_package", "research_document", m5Run.research) : null;
            const expId = m5Run.explanation ? reg("explanation_plan", "explanation_plan", m5Run.explanation, resId ? [resId] : []) : null;
            const dirId = m5Run.directorPlan ? reg("director_storyboard", "storyboard", m5Run.directorPlan, expId ? [expId] : []) : null;

            let mp4ArtId: string | null = null;
            if (m5Run.finalVideo && fs.existsSync(m5Run.finalVideo.mp4Path)) {
              const mp4Art = this.artifacts.registerExistingFile({
                logicalKey: "final_mp4",
                type: "final_mp4",
                jobId,
                ownerId: j.ownerId,
                producer: "m44_ffmpeg_cpu",
                filePath: m5Run.finalVideo.mp4Path,
                dependencies: dirId ? [dirId] : [],
                provenance: `Rendered MP4 for M6 job ${jobId}`,
                retentionClass: "permanent",
              });
              mp4ArtId = mp4Art.artifactId;
              regIds.push(mp4ArtId);
            }

            traceability = buildKnowledgeTraceabilityGraph(jobId, m5Run);
            const traceArtId = reg("knowledge_traceability", "traceability_graph", traceability, [
              ...(resId ? [resId] : []),
              ...(mp4ArtId ? [mp4ArtId] : []),
            ]);

            if (m5Run.independentQa) {
              reg("independent_qa", "qc_report", m5Run.independentQa, [traceArtId]);
            }

            j.traceabilityId = traceability.traceabilityId;
            for (const id of regIds) {
              if (!j.artifactIds.includes(id)) j.artifactIds.push(id);
            }
            this.controlPlane.saveJob(j);
            return traceability;
          },
          final_quality_gate: async () => {
            const artVerify = this.artifacts.verifyJobArtifacts(jobId);
            if (!artVerify.ok) {
              throw new Error(`Artifact integrity verification failed: ${artVerify.failures.join("; ")}`);
            }
            if (traceability && !traceability.allScenesGrounded) {
              throw new Error(`BLOCKED: Traceability flagged ${traceability.flaggedSceneCount} scene(s) with unsupported claims`);
            }
            const cur = this.controlPlane.getJob(jobId)!;
            cur.executionDurationMs = Date.now() - tStart;
            this.controlPlane.saveJob(cur);

            this.controlPlane.transition(
              jobId,
              "COMPLETED",
              "m6_independent_qa",
              `Verified ${artVerify.checked} artifacts & Independent QA verdict=${cur.independentQaVerdict}`,
              { requireRenderedMp4: runMediaRender }
            );
            return { verifiedArtifacts: artVerify.checked };
          },
        },
        onNodeComplete: (res) => {
          this.controlPlane.addCheckpoint(jobId, {
            stage: res.nodeId,
            status: res.status === "COMPENSATED" ? "FAILED" : res.status,
            timestamp: res.endedAt,
            durationMs: res.durationMs,
            artifactIds: [],
            error: res.error,
          });
          this.observability.log(
            res.status === "FAILED" ? "ERROR" : "INFO",
            "workflow_engine",
            `Node ${res.nodeId} -> ${res.status} (${res.durationMs}ms)`,
            { jobId }
          );
        },
      });

      const finalJob = this.controlPlane.getJob(jobId)!;
      finalJob.executionDurationMs = Date.now() - tStart;
      this.controlPlane.saveJob(finalJob);

      if (wfResult.status === "BLOCKED" && finalJob.status !== "BLOCKED") {
        const failedNode = Object.values(wfResult.nodeResults).find((r) => r.status === "FAILED");
        finalJob.error = failedNode?.error ?? "Blocked by scientific/domain gate";
        this.controlPlane.saveJob(finalJob);
        this.controlPlane.transition(jobId, "BLOCKED", "m6_os", finalJob.error);
      } else if (wfResult.status === "FAILED" && finalJob.status !== "FAILED") {
        const failedNode = Object.values(wfResult.nodeResults).find((r) => r.status === "FAILED");
        finalJob.error = failedNode?.error ?? "Workflow failed";
        this.controlPlane.saveJob(finalJob);
        this.controlPlane.transition(jobId, "FAILED", "m6_os", finalJob.error);
      } else if (wfResult.status === "CANCELLED" && finalJob.status !== "CANCELLED" && finalJob.status !== "PAUSED") {
        this.controlPlane.transition(jobId, "CANCELLED", "m6_os", "Workflow cancelled");
      }

      const resolvedM5: M5AutonomousRunRecord | null = m5Run;
      return {
        job: this.controlPlane.getJob(jobId)!,
        m5Run: resolvedM5,
        traceability,
        qaReport: resolvedM5?.independentQa ?? null,
      };
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      const cur = this.controlPlane.getJob(jobId);
      if (cur && cur.status !== "COMPLETED" && cur.status !== "CANCELLED" && cur.status !== "BLOCKED" && cur.status !== "FAILED") {
        cur.error = msg;
        cur.executionDurationMs = Date.now() - tStart;
        this.controlPlane.saveJob(cur);
        this.controlPlane.transition(jobId, /BLOCKED/i.test(msg) ? "BLOCKED" : "FAILED", "m6_os", msg);
      }
      const resolvedM5: M5AutonomousRunRecord | null = m5Run;
      return {
        job: this.controlPlane.getJob(jobId)!,
        m5Run: resolvedM5,
        traceability,
        qaReport: resolvedM5?.independentQa ?? null,
      };
    } finally {
      if (renderLease) this.scheduler.release(renderLease);
      this.scheduler.release(jobLease);
      this.controlPlane.releaseLock(jobId);
    }
  }
}
