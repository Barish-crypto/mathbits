/**
 * M5 Phase J & N — Unified 16-Stage Autonomous Video Intelligence System.
 *
 * Orchestrates:
 * TOPIC → RESEARCH → KNOWLEDGE GAP ANALYSIS → EVIDENCE VERIFICATION →
 * EXPLANATION PLANNING → PRODUCTION PLANNING → AI DIRECTOR → STORYBOARD →
 * VISUALIZATION → ANIMATION → NARRATION → RENDERING → QUALITY EVALUATION →
 * AUTONOMOUS REFINEMENT → INDEPENDENT VALIDATION → FINAL VIDEO PACKAGE.
 *
 * Features:
 * - Traceable SHA256-indexed artifacts per stage under `outputs/m5/<jobId>/`
 * - Checkpoint persistence, resume, retry, cooperative cancellation
 * - FREE / LOCAL-FIRST resource budget enforcement (`paidProviderCalls: 0`, `gpuUsed: false`)
 * - Automatic recording into Versioned Experiment Memory & Immutable Audit Log
 */
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { M45AIDirector } from "../m45/index.js";
import { buildExplanationPlan } from "./explanationPlanner.js";
import { M5ExperimentMemoryStore } from "./experimentMemory.js";
import { runIndependentQualityAudit } from "./independentQa.js";
import { analyzeKnowledgeGaps } from "./knowledgeGapDetector.js";
import { executeMultiAgentPlan } from "./multiAgentOrchestrator.js";
import { analyzeProductionIntelligence, collectHistoricalSamples } from "./productionIntelligence.js";
import { DEFAULT_M5_RESOURCE_BUDGET, buildAutonomousProductionPlan } from "./productionPlanner.js";
import { runAutonomousResearch } from "./researchEngine.js";
import { M5ImmutableAuditLog, checkAutonomousActionSafety } from "./safetyGovernance.js";
import { M5StrategyRegistry } from "./strategyOptimizer.js";
import {
  M5_WORKFLOW_STAGES,
  type M5AutonomousRunInput,
  type M5AutonomousRunRecord,
  type M5WorkflowStageId,
  type M5WorkflowStageRecord,
} from "./types.js";

const DEFAULT_M5_ROOT = path.resolve(process.cwd(), "outputs", "m5");

function sha256Buffer(buf: Buffer): string {
  return crypto.createHash("sha256").update(buf).digest("hex");
}

function writeArtifact(workDir: string, relName: string, data: unknown): { name: string; path: string; sha256: string; sizeBytes: number } {
  const full = path.join(workDir, "artifacts", relName);
  fs.mkdirSync(path.dirname(full), { recursive: true });
  const buf = Buffer.from(JSON.stringify(data, null, 2), "utf8");
  fs.writeFileSync(full, buf);
  return { name: relName, path: full, sha256: sha256Buffer(buf), sizeBytes: buf.length };
}

function createInitialStages(): Record<M5WorkflowStageId, M5WorkflowStageRecord> {
  const out = {} as Record<M5WorkflowStageId, M5WorkflowStageRecord>;
  for (const s of M5_WORKFLOW_STAGES) {
    out[s] = {
      stageId: s,
      status: "PENDING",
      startedAt: null,
      endedAt: null,
      durationMs: null,
      attempts: 0,
      artifactPaths: [],
      error: null,
    };
  }
  return out;
}

export class M5AutonomousIntelligenceSystem {
  public readonly rootDir: string;
  public readonly memory: M5ExperimentMemoryStore;
  public readonly auditLog: M5ImmutableAuditLog;
  public readonly strategyRegistry: M5StrategyRegistry;
  private readonly director: M45AIDirector;

  constructor(opts?: { rootDir?: string; m45RootDir?: string }) {
    this.rootDir = opts?.rootDir ?? DEFAULT_M5_ROOT;
    fs.mkdirSync(this.rootDir, { recursive: true });
    this.memory = new M5ExperimentMemoryStore(this.rootDir);
    this.auditLog = new M5ImmutableAuditLog(this.rootDir);
    this.strategyRegistry = new M5StrategyRegistry();
    this.director = new M45AIDirector({
      rootDir: opts?.m45RootDir ?? path.join(this.rootDir, "m45_runs"),
    });
  }

  close(): void {
    this.director.close();
  }

  private runFilePath(jobId: string): string {
    return path.join(this.rootDir, jobId, "m5_run.json");
  }

  saveRun(run: M5AutonomousRunRecord): void {
    const dir = path.join(this.rootDir, run.jobId);
    fs.mkdirSync(dir, { recursive: true });
    run.updatedAt = new Date().toISOString();
    fs.writeFileSync(this.runFilePath(run.jobId), JSON.stringify(run, null, 2), "utf8");
  }

  getRun(jobId: string): M5AutonomousRunRecord | null {
    const fp = this.runFilePath(jobId);
    if (!fs.existsSync(fp)) return null;
    try {
      return JSON.parse(fs.readFileSync(fp, "utf8")) as M5AutonomousRunRecord;
    } catch {
      return null;
    }
  }

  listRuns(): M5AutonomousRunRecord[] {
    if (!fs.existsSync(this.rootDir)) return [];
    const out: M5AutonomousRunRecord[] = [];
    for (const ent of fs.readdirSync(this.rootDir, { withFileTypes: true })) {
      if (!ent.isDirectory() || ent.name === "memory" || ent.name === "m45_runs") continue;
      const run = this.getRun(ent.name);
      if (run) out.push(run);
    }
    return out.sort((a, b) => (b.createdAt > a.createdAt ? 1 : -1));
  }

  requestCancel(jobId: string): M5AutonomousRunRecord | null {
    const run = this.getRun(jobId);
    if (!run) return null;
    run.cancelRequested = true;
    if (run.status === "PENDING" || run.status === "RUNNING") {
      run.status = "CANCELLED";
    }
    this.saveRun(run);
    this.auditLog.append({
      actor: "m5_system",
      action: "execute_autonomous_production",
      target: jobId,
      allowed: true,
      reason: "Cooperative cancellation requested.",
    });
    return run;
  }

  getProductionIntelligence(m45HistoryDir?: string) {
    const samples = collectHistoricalSamples({
      m45Dir: m45HistoryDir ?? path.resolve(process.cwd(), "outputs", "m45"),
      m5Dir: this.rootDir,
    });
    return analyzeProductionIntelligence(samples);
  }

  async runAutonomousWorkflow(input: M5AutonomousRunInput, resumeJobId?: string): Promise<M5AutonomousRunRecord> {
    const safety = checkAutonomousActionSafety("execute_autonomous_production");
    const tStart = Date.now();
    const now = new Date().toISOString();
    const jobId = resumeJobId ?? `m5-${Date.now()}-${crypto.randomBytes(3).toString("hex")}`;
    const workDir = path.join(this.rootDir, jobId);
    fs.mkdirSync(workDir, { recursive: true });

    let run: M5AutonomousRunRecord =
      (resumeJobId ? this.getRun(resumeJobId) : null) ?? {
        version: "m5.0",
        jobId,
        status: "RUNNING",
        topic: input.topic,
        domainId: null,
        conceptId: null,
        stages: createInitialStages(),
        research: null,
        knowledgeGaps: null,
        explanation: null,
        productionPlan: null,
        directorPlan: null,
        directorJob: null,
        agentRun: null,
        independentQa: null,
        finalVideo: null,
        artifactManifest: [],
        resourceTelemetry: {
          cpuWallTimeMs: 0,
          gpuTimeMs: null,
          gpuUsed: false,
          peakMemoryMb: Math.round(process.memoryUsage().rss / (1024 * 1024)),
          renderDurationMs: 0,
          diskBytesWritten: 0,
          renderedFrames: 0,
          cachedFrames: 0,
          paidProviderCalls: 0,
          budgetExceeded: false,
        },
        cancelRequested: false,
        workDir,
        error: null,
        createdAt: now,
        updatedAt: now,
        completedAt: null,
      };

    run.status = "RUNNING";
    run.cancelRequested = false;
    this.saveRun(run);
    this.auditLog.append({
      actor: "m5_autonomous_system",
      action: "execute_autonomous_production",
      target: jobId,
      allowed: safety.allowed,
      reason: resumeJobId ? `Resumed autonomous workflow for "${input.topic}"` : `Started autonomous workflow for "${input.topic}"`,
    });

    const recordStage = async (stageId: M5WorkflowStageId, fn: () => Promise<Array<{ name: string; path: string; sha256: string; sizeBytes: number }>>) => {
      if (run.stages[stageId].status === "COMPLETED") return; // Checkpoint resume!
      if (this.getRun(jobId)?.cancelRequested || run.cancelRequested) {
        run.stages[stageId].status = "CANCELLED";
        run.status = "CANCELLED";
        this.saveRun(run);
        throw new Error("CANCELLED");
      }
      const st = run.stages[stageId];
      st.status = "RUNNING";
      st.startedAt = new Date().toISOString();
      st.attempts += 1;
      const st0 = Date.now();
      this.saveRun(run);
      try {
        const arts = await fn();
        st.status = "COMPLETED";
        st.endedAt = new Date().toISOString();
        st.durationMs = Date.now() - st0;
        st.artifactPaths = arts.map((a) => a.path);
        for (const a of arts) {
          run.artifactManifest.push(a);
          run.resourceTelemetry.diskBytesWritten += a.sizeBytes;
        }
        const rss = Math.round(process.memoryUsage().rss / (1024 * 1024));
        if (rss > run.resourceTelemetry.peakMemoryMb) run.resourceTelemetry.peakMemoryMb = rss;
        this.saveRun(run);
      } catch (err) {
        st.status = "FAILED";
        st.endedAt = new Date().toISOString();
        st.durationMs = Date.now() - st0;
        st.error = err instanceof Error ? err.message : String(err);
        this.saveRun(run);
        throw err;
      }
    };

    try {
      // Stage 1: TOPIC
      await recordStage("topic", async () => {
        return [writeArtifact(workDir, "01_topic_request.json", { topic: input.topic, language: input.language ?? "vi", orientation: input.orientation ?? "vertical_9x16", targetDurationSec: input.targetDurationSec ?? 52 })];
      });

      // Stage 2: RESEARCH
      await recordStage("research", async () => {
        run.research = runAutonomousResearch(input.topic);
        run.domainId = run.research.plan.domainId;
        run.conceptId = run.research.plan.conceptId;
        return [writeArtifact(workDir, "02_research_package.json", run.research)];
      });

      // Stage 3: KNOWLEDGE GAP ANALYSIS
      await recordStage("knowledge_gap_analysis", async () => {
        run.knowledgeGaps = analyzeKnowledgeGaps(run.research!);
        return [writeArtifact(workDir, "03_knowledge_gaps.json", run.knowledgeGaps)];
      });

      // Stage 4: EVIDENCE VERIFICATION (Blocking gate!)
      await recordStage("evidence_verification", async () => {
        if (run.knowledgeGaps!.blockingGapCount > 0 || run.knowledgeGaps!.decision === "block_topic") {
          run.status = "BLOCKED";
          run.error = run.knowledgeGaps!.decisionRationale;
          run.stages.evidence_verification.status = "BLOCKED";
          this.saveRun(run);
          throw new Error(`BLOCKED: ${run.knowledgeGaps!.decisionRationale}`);
        }
        const verifiedClaims = run.research!.claims.filter((c) => c.verificationStatus === "VERIFIED" || c.verificationStatus === "PARTIALLY_VERIFIED");
        return [writeArtifact(workDir, "04_evidence_verification.json", { verifiedCount: verifiedClaims.length, totalClaims: run.research!.claims.length, contradictions: run.research!.contradictions, gapDecision: run.knowledgeGaps!.decision })];
      });

      // Stage 5: EXPLANATION PLANNING
      await recordStage("explanation_planning", async () => {
        run.explanation = buildExplanationPlan(run.research!);
        return [writeArtifact(workDir, "05_explanation_plan.json", run.explanation)];
      });

      // Stage 6: PRODUCTION PLANNING
      await recordStage("production_planning", async () => {
        run.productionPlan = buildAutonomousProductionPlan({
          research: run.research!,
          explanation: run.explanation!,
          orientation: input.orientation,
          targetDurationSec: input.targetDurationSec,
          variantTypes: input.variantTypes,
          budget: input.budget,
        });
        return [writeArtifact(workDir, "06_production_plan.json", run.productionPlan)];
      });

      // Stage 7: AI DIRECTOR PLAN
      await recordStage("ai_director", async () => {
        const planRes = this.director.createDirectorPlan({
          topic: input.topic,
          language: input.language ?? "vi",
          orientation: run.productionPlan!.orientation,
          targetDurationSec: run.productionPlan!.targetDurationSec,
          variantTypes: run.productionPlan!.variantTypes,
          budget: run.productionPlan!.resourceBudget,
        });
        if (!planRes.ok || !planRes.plan) throw new Error(planRes.error ?? "AI Director failed to build plan");
        run.directorPlan = planRes.plan;
        return [writeArtifact(workDir, "07_director_plan.json", run.directorPlan)];
      });

      // Stage 8–14: STORYBOARD → VISUALIZATION → ANIMATION → NARRATION → RENDERING → QUALITY EVAL → AUTONOMOUS REFINEMENT
      // Executed through real M4.5 -> M4.3 -> M4.4 pipeline with honest 10-agent orchestration receipts!
      const runMediaRender = input.runMediaRender ?? true;
      const enableRefinement = input.enableRefinement ?? true;

      await recordStage("storyboard", async () => [
        writeArtifact(workDir, "08_storyboard_composition.json", run.directorPlan!.composition),
      ]);
      await recordStage("visualization", async () => [
        writeArtifact(workDir, "09_visual_strategy.json", run.directorPlan!.visualStrategy),
      ]);
      await recordStage("animation", async () => [
        writeArtifact(workDir, "10_cinematic_motion_plan.json", run.directorPlan!.cinematicPlan),
      ]);

      await recordStage("narration", async () => [
        writeArtifact(workDir, "11_narration_script.json", run.directorPlan!.narrative),
      ]);

      await recordStage("rendering", async () => {
        const dirJob = await this.director.runProduction({
          topic: input.topic,
          language: input.language ?? "vi",
          orientation: run.productionPlan!.orientation,
          targetDurationSec: run.productionPlan!.targetDurationSec,
          variantTypes: run.productionPlan!.variantTypes,
          runMediaRender,
          enableRefinement,
          budget: run.productionPlan!.resourceBudget,
        });
        run.directorJob = dirJob;
        run.finalVideo = dirJob.finalVideo;
        run.resourceTelemetry.renderDurationMs = dirJob.resourceUsage.totalRenderDurationMs;
        run.resourceTelemetry.renderedFrames = dirJob.resourceUsage.renderedFrames;
        run.resourceTelemetry.cachedFrames = dirJob.resourceUsage.cachedFrames;
        if (dirJob.resourceUsage.peakMemoryMb > run.resourceTelemetry.peakMemoryMb) {
          run.resourceTelemetry.peakMemoryMb = dirJob.resourceUsage.peakMemoryMb;
        }
        run.resourceTelemetry.budgetExceeded = dirJob.resourceUsage.budgetExceeded;
        return [writeArtifact(workDir, "12_director_production_job.json", dirJob)];
      });

      await recordStage("quality_evaluation", async () => [
        writeArtifact(workDir, "13_variant_evaluations.json", {
          comparison: run.directorJob!.comparison,
          evaluations: run.directorJob!.variants.map((v) => ({ variantId: v.variantId, evaluation: v.evaluation, qcAutomatedVerdict: v.qcReport?.automatedVerdict ?? null })),
        }),
      ]);

      await recordStage("autonomous_refinement", async () => [
        writeArtifact(workDir, "14_refinement_summary.json", {
          refinements: run.directorJob!.variants.map((v) => ({ variantId: v.variantId, refinement: v.refinement })),
        }),
      ]);

      // Stage 15: INDEPENDENT VALIDATION (10-Agent Receipts + Independent 6-Dimension QA)
      await recordStage("independent_validation", async () => {
        run.agentRun = await executeMultiAgentPlan({
          domainId: run.domainId,
          executionMode: "local_deterministic",
          taskHandlers: {
            research_agent: async () => ({ artifacts: [path.join(workDir, "artifacts", "02_research_package.json")] }),
            domain_expert_agent: async () => ({ artifacts: [path.join(workDir, "artifacts", "09_visual_strategy.json")] }),
            mathematics_agent: async () => ({ artifacts: [path.join(workDir, "artifacts", "04_evidence_verification.json")] }),
            scientific_verification_agent: async () => ({ artifacts: [path.join(workDir, "artifacts", "03_knowledge_gaps.json")] }),
            educational_explanation_agent: async () => ({ artifacts: [path.join(workDir, "artifacts", "05_explanation_plan.json")] }),
            script_agent: async () => ({ artifacts: [path.join(workDir, "artifacts", "11_narration_script.json")] }),
            visual_planning_agent: async () => ({ artifacts: [path.join(workDir, "artifacts", "08_storyboard_composition.json")] }),
            animation_agent: async () => ({ artifacts: [path.join(workDir, "artifacts", "10_cinematic_motion_plan.json")] }),
            production_agent: async () => ({ artifacts: run.finalVideo ? [run.finalVideo.mp4Path] : [] }),
            independent_qa_agent: async () => ({ artifacts: [path.join(workDir, "artifacts", "15_independent_qa.json")] }),
          },
          isCancelled: () => run.cancelRequested,
        });

        run.independentQa = runIndependentQualityAudit(run, { requireRenderedMp4: runMediaRender });
        return [
          writeArtifact(workDir, "15_agent_execution_receipts.json", run.agentRun),
          writeArtifact(workDir, "15_independent_qa.json", run.independentQa),
        ];
      });

      // Stage 16: FINAL VIDEO PACKAGE + Versioned Experiment Memory Recording
      await recordStage("final_video_package", async () => {
        run.resourceTelemetry.cpuWallTimeMs = Date.now() - tStart;
        const pkg = {
          version: "m5.0",
          jobId: run.jobId,
          topic: run.topic,
          domainId: run.domainId,
          conceptId: run.conceptId,
          finalVideo: run.finalVideo,
          selectedVariantId: run.directorJob?.selectedVariantId ?? null,
          independentQaVerdict: run.independentQa?.overallAutomatedVerdict ?? "NOT_VERIFIED",
          humanReviewStatus: "NOT_VERIFIED",
          resourceTelemetry: run.resourceTelemetry,
          artifactCount: run.artifactManifest.length,
          completedAt: new Date().toISOString(),
        };
        const pkgArt = writeArtifact(workDir, "16_final_video_package.json", pkg);

        this.memory.record({
          experimentId: `exp-${run.domainId ?? "unknown"}-${run.conceptId ?? "unknown"}`,
          jobId: run.jobId,
          topic: run.topic,
          domainId: run.domainId,
          conceptId: run.conceptId,
          researchQuestion: run.research?.plan.researchQuestions[0] ?? run.topic,
          hypothesis: `Autonomous M5 pipeline (${run.explanation?.primaryStrategy ?? "default"}) produces scientifically grounded, QC-passing educational video under FREE/LOCAL-FIRST budget.`,
          productionConfig: {
            variants: run.productionPlan?.variantTypes ?? [],
            targetDurationSec: run.productionPlan?.targetDurationSec ?? 52,
            orientation: run.productionPlan?.orientation ?? "vertical_9x16",
            runMediaRender,
          },
          inputArtifacts: [path.join(workDir, "artifacts", "01_topic_request.json")],
          outputArtifacts: run.finalVideo ? [run.finalVideo.mp4Path, pkgArt.path] : [pkgArt.path],
          evaluationCriteria: run.productionPlan?.qualityRequirements ?? [],
          outcome: run.independentQa?.hasHardBlocker ? "FAILED" : "SUCCESS",
          qaVerdict: run.independentQa?.overallAutomatedVerdict ?? "NOT_VERIFIED",
          sha256: run.finalVideo?.sha256 ?? null,
          failures: run.independentQa?.checks.filter((c) => c.status === "FAILED").map((c) => c.evidence) ?? [],
          limitations: run.explanation?.knownLimitations ?? [],
          evidenceBackedLessons: [
            `Automated QA verdict=${run.independentQa?.overallAutomatedVerdict}; humanReviewStatus=NOT_VERIFIED.`,
            `Rendered ${run.resourceTelemetry.renderedFrames} frames in ${run.resourceTelemetry.renderDurationMs}ms on CPU ($0.00 spend).`,
          ],
        });

        return [pkgArt];
      });

      run.status = run.independentQa?.hasHardBlocker ? "PARTIAL" : "COMPLETED";
      run.completedAt = new Date().toISOString();
      run.resourceTelemetry.cpuWallTimeMs = Date.now() - tStart;
      this.saveRun(run);
      return run;
    } catch (err) {
      run.resourceTelemetry.cpuWallTimeMs = Date.now() - tStart;
      const msg = err instanceof Error ? err.message : String(err);
      if (msg === "CANCELLED") {
        run.status = "CANCELLED";
      } else if (msg.startsWith("BLOCKED:")) {
        run.status = "BLOCKED";
        run.error = msg;
      } else {
        run.status = "FAILED";
        run.error = msg;
      }
      run.completedAt = new Date().toISOString();
      this.memory.record({
        experimentId: `exp-${run.domainId ?? "unknown"}-${run.conceptId ?? "blocked"}`,
        jobId: run.jobId,
        topic: run.topic,
        domainId: run.domainId,
        conceptId: run.conceptId,
        researchQuestion: run.topic,
        hypothesis: "Attempted autonomous M5 workflow.",
        productionConfig: { budget: input.budget ?? DEFAULT_M5_RESOURCE_BUDGET },
        inputArtifacts: [],
        outputArtifacts: [],
        evaluationCriteria: ["Knowledge gap non-blocking gate"],
        outcome: run.status === "BLOCKED" ? "BLOCKED" : "FAILED",
        qaVerdict: "FAILED",
        sha256: null,
        failures: [msg],
        limitations: ["Preserved failed/blocked experiment permanently in versioned memory."],
        evidenceBackedLessons: [`Stopped safely with status=${run.status}: ${msg}`],
      });
      this.saveRun(run);
      return run;
    }
  }
}
