/**
 * M6.2 Phase K & O — Real Production Node Handlers.
 *
 * Connects M6.2 workflow nodes directly to existing verified M4.2 / M4.3 / M4.4 /
 * M4.5 / M5 / M6.1 modules without duplicating production logic.
 */
import fs from "node:fs";
import path from "node:path";
import { runDomainPipeline } from "../domains/index.js";
import { M5AutonomousIntelligenceSystem, buildExplanationPlan, runAutonomousResearch } from "../m5/index.js";
import type { M5AutonomousRunRecord } from "../m5/types.js";
import { validateTopicInput } from "../m6/securityGuard.js";
import { WorkflowExecutionError } from "./types.js";
import type { NodeHandlerContext, NodeHandlerResult, UniversalWorkflowEngine, WorkflowNodeHandler } from "./workflowEngine.js";

/** Per-execution in-memory cache of rich M5 run objects (persisted artifacts live in M6ArtifactRegistry). */
const runCacheByJobId = new Map<string, M5AutonomousRunRecord>();

export function registerRealProductionHandlers(engine: UniversalWorkflowEngine): void {
  const register = (key: string, fn: WorkflowNodeHandler) => engine.registerHandler(key, fn);

  register("topic_understanding", async (ctx: NodeHandlerContext): Promise<NodeHandlerResult> => {
    const v = validateTopicInput(ctx.inputs.topic);
    if (!v.ok || !v.topic) {
      throw new WorkflowExecutionError(v.error ?? "Invalid topic input", "VALIDATION");
    }
    const targetDurationSec = Number.isFinite(Number(ctx.inputs.targetDurationSec))
      ? Math.max(45, Math.min(60, Number(ctx.inputs.targetDurationSec)))
      : 52;

    if (ctx.controlPlane) {
      const job = ctx.controlPlane.getJob(ctx.jobId);
      if (job && job.status === "CREATED") {
        ctx.controlPlane.transition(ctx.jobId, "VALIDATING", "m62_workflow_engine", "Validated topic input via M6.2 workflow");
      }
    }

    return {
      output: {
        normalized_topic: v.topic,
        language: typeof ctx.inputs.language === "string" ? ctx.inputs.language : "vi",
        orientation: ctx.inputs.orientation === "landscape_16x9" ? "landscape_16x9" : "vertical_9x16",
        target_duration_sec: targetDurationSec,
      },
    };
  });

  register("research_plan", async (ctx: NodeHandlerContext): Promise<NodeHandlerResult> => {
    const topic = String(ctx.upstreamOutputs.topic_understanding?.normalized_topic ?? ctx.inputs.topic ?? "");
    if (ctx.controlPlane) {
      const job = ctx.controlPlane.getJob(ctx.jobId);
      if (job && job.status === "VALIDATING") {
        ctx.controlPlane.transition(ctx.jobId, "PLANNING", "m62_workflow_engine", "Created M6.2 research plan");
      }
    }
    return {
      output: {
        research_questions: [
          `Core scientific definition and equations for ${topic}`,
          `Key assumptions, boundary conditions, and teaching approximations for ${topic}`,
          `Deterministic visual state transitions for ${topic}`,
        ],
      },
    };
  });

  register("research_collection", async (ctx: NodeHandlerContext): Promise<NodeHandlerResult> => {
    const topic = String(ctx.inputs.topic ?? ctx.upstreamOutputs.topic_understanding?.normalized_topic ?? "");
    const research = runAutonomousResearch(topic);
    const verifiedCount = research.claims.filter(
      (c) => c.verificationStatus === "VERIFIED" || c.verificationStatus === "PARTIALLY_VERIFIED"
    ).length;

    const artifactIds: string[] = [];
    if (ctx.artifacts) {
      const art = ctx.artifacts.registerContent({
        logicalKey: `m62_research_${ctx.node.id}`,
        type: "research_document",
        jobId: ctx.jobId,
        ownerId: ctx.ownerId,
        producer: "m62:research_collection",
        content: research,
        provenance: `M6.2 execution ${ctx.executionId} node ${ctx.node.id}`,
      });
      artifactIds.push(art.artifactId);
    }

    return {
      output: {
        research_summary: {
          domainId: research.plan.domainId,
          conceptId: research.plan.conceptId,
          sourcesCount: research.sources.length,
          consultedSources: research.sources.filter((s) => s.consulted).length,
          claimsCount: research.claims.length,
        },
        verified_claims_count: verifiedCount,
      },
      artifactIds,
    };
  });

  register("domain_analysis", async (ctx: NodeHandlerContext): Promise<NodeHandlerResult> => {
    const topic = String(ctx.upstreamOutputs.topic_understanding?.normalized_topic ?? ctx.inputs.topic ?? "");
    const dom = runDomainPipeline(topic);
    if (!dom.ok || !dom.model) {
      throw new WorkflowExecutionError(
        `SCIENTIFIC: Domain plugin does not support topic "${topic}" (${dom.error ?? "unsupported domain"})`,
        "SCIENTIFIC"
      );
    }

    const artifactIds: string[] = [];
    if (ctx.artifacts) {
      const art = ctx.artifacts.registerContent({
        logicalKey: `m62_domain_model_${dom.model.conceptId}`,
        type: "knowledge_graph",
        jobId: ctx.jobId,
        ownerId: ctx.ownerId,
        producer: "m62:domain_analysis",
        content: {
          domainId: dom.model.domainId,
          conceptId: dom.model.conceptId,
          title: dom.model.title,
          assumptions: dom.model.assumptions,
          stateCount: dom.states.length,
        },
        provenance: `M6.2 execution ${ctx.executionId} node domain_analysis`,
      });
      artifactIds.push(art.artifactId);
    }

    return {
      output: {
        domain_id: dom.model.domainId,
        concept_id: dom.model.conceptId,
        domain_supported: true,
        state_count: dom.states.length,
      },
      artifactIds,
    };
  });

  register("evidence_validation", async (ctx: NodeHandlerContext): Promise<NodeHandlerResult> => {
    const topic = String(ctx.inputs.topic ?? "");
    const verifiedCount = Number(ctx.inputs.verified_claims_count ?? 0);
    const dom = runDomainPipeline(topic);

    if (!dom.ok || !dom.model || verifiedCount <= 0) {
      throw new WorkflowExecutionError(
        `SCIENTIFIC: Evidence validation failed for "${topic}" (verifiedClaims=${verifiedCount}, domainOk=${dom.ok})`,
        "SCIENTIFIC"
      );
    }

    if (ctx.controlPlane) {
      const job = ctx.controlPlane.getJob(ctx.jobId);
      if (job && job.status === "PLANNING") {
        ctx.controlPlane.transition(ctx.jobId, "RESEARCHING", "m62_workflow_engine", "Parallel research & domain analysis finished");
        ctx.controlPlane.transition(ctx.jobId, "KNOWLEDGE_VALIDATION", "m62_workflow_engine", "Verified scientific evidence & domain consistency");
      }
    }

    return {
      output: {
        scientific_valid: true,
        evidence_summary: `${verifiedCount} verified scientific claim(s) grounded against M4.2 ${dom.model.domainId}/${dom.model.conceptId}`,
      },
    };
  });

  register("explanation_planning", async (ctx: NodeHandlerContext): Promise<NodeHandlerResult> => {
    const topic = String(ctx.upstreamOutputs.topic_understanding?.normalized_topic ?? ctx.inputs.topic ?? "");
    const research = runAutonomousResearch(topic);
    const exp = buildExplanationPlan(research);

    if (ctx.controlPlane) {
      const job = ctx.controlPlane.getJob(ctx.jobId);
      if (job && job.status === "KNOWLEDGE_VALIDATION") {
        ctx.controlPlane.transition(ctx.jobId, "PRODUCTION_PLANNING", "m62_workflow_engine", `Explanation strategy=${exp.primaryStrategy}`);
      }
    }

    const artifactIds: string[] = [];
    if (ctx.artifacts) {
      const art = ctx.artifacts.registerContent({
        logicalKey: "m62_explanation_plan",
        type: "explanation_plan",
        jobId: ctx.jobId,
        ownerId: ctx.ownerId,
        producer: "m62:explanation_planning",
        content: exp,
        provenance: `M6.2 execution ${ctx.executionId} node explanation_planning`,
      });
      artifactIds.push(art.artifactId);
    }

    return {
      output: {
        explanation_strategy: exp.primaryStrategy,
        step_count: exp.steps.length,
      },
      artifactIds,
    };
  });

  register("production_and_render", async (ctx: NodeHandlerContext): Promise<NodeHandlerResult> => {
    const topic = String(ctx.upstreamOutputs.topic_understanding?.normalized_topic ?? ctx.inputs.topic ?? "");
    const language = String(ctx.upstreamOutputs.topic_understanding?.language ?? "vi");
    const orientation = ctx.upstreamOutputs.topic_understanding?.orientation === "landscape_16x9" ? "landscape_16x9" : "vertical_9x16";
    const targetDurationSec = Number(ctx.upstreamOutputs.topic_understanding?.target_duration_sec ?? 52);
    const runMediaRender = ctx.inputs.runMediaRender !== false;
    const enableRefinement = ctx.inputs.enableRefinement !== false;

    const job = ctx.controlPlane?.getJob(ctx.jobId);
    const baseWorkDir = job?.workDir ?? path.resolve(process.cwd(), "outputs", "m6", "workflows", "work", ctx.jobId);
    const isolatedM5Root = path.join(baseWorkDir, "m5");
    const isolatedM45Root = path.join(baseWorkDir, "m45");
    fs.mkdirSync(isolatedM5Root, { recursive: true });
    fs.mkdirSync(isolatedM45Root, { recursive: true });

    if (ctx.controlPlane && job && job.status === "PRODUCTION_PLANNING") {
      ctx.controlPlane.transition(ctx.jobId, "PRODUCING", "m62_workflow_engine", "Starting isolated M5/M4.5/M4.4/M4.3 production");
    }

    let renderLease = null;
    try {
      if (runMediaRender && ctx.scheduler) {
        renderLease = await ctx.scheduler.acquire(ctx.jobId, "render", job?.priority ?? "normal");
        if (ctx.controlPlane) {
          const cur = ctx.controlPlane.getJob(ctx.jobId);
          if (cur && cur.status === "PRODUCING") {
            ctx.controlPlane.transition(ctx.jobId, "RENDERING", "m62_workflow_engine", `Acquired bounded render lease ${renderLease.leaseId}`);
          }
        }
      }

      const m5 = new M5AutonomousIntelligenceSystem({
        rootDir: isolatedM5Root,
        m45RootDir: isolatedM45Root,
      });
      try {
        const run = await m5.runAutonomousWorkflow({
          topic,
          language,
          orientation,
          targetDurationSec,
          variantTypes: ["scientific"],
          runMediaRender,
          enableRefinement,
        });
        runCacheByJobId.set(ctx.jobId, run);

        if (run.status === "BLOCKED") {
          throw new WorkflowExecutionError(`SCIENTIFIC: ${run.error ?? "M5 production blocked"}`, "SCIENTIFIC");
        }
        if (run.status === "FAILED") {
          throw new WorkflowExecutionError(run.error ?? "M5 production failed", "PERMANENT");
        }

        const artifactIds: string[] = [];
        if (ctx.artifacts) {
          if (run.directorPlan) {
            const sbArt = ctx.artifacts.registerContent({
              logicalKey: "m62_director_storyboard",
              type: "storyboard",
              jobId: ctx.jobId,
              ownerId: ctx.ownerId,
              producer: "m62:production_and_render",
              content: run.directorPlan,
              provenance: `M6.2 execution ${ctx.executionId} via M5 ${run.jobId}`,
            });
            artifactIds.push(sbArt.artifactId);
          }
          if (run.finalVideo && fs.existsSync(run.finalVideo.mp4Path)) {
            const mp4Art = ctx.artifacts.registerExistingFile({
              logicalKey: "m62_final_mp4",
              type: "final_mp4",
              jobId: ctx.jobId,
              ownerId: ctx.ownerId,
              producer: "m44_ffmpeg_cpu",
              filePath: run.finalVideo.mp4Path,
              provenance: `Rendered MP4 for M6.2 execution ${ctx.executionId}`,
              retentionClass: "permanent",
            });
            artifactIds.push(mp4Art.artifactId);
          }
        }

        if (ctx.controlPlane) {
          const cur = ctx.controlPlane.getJob(ctx.jobId);
          if (cur) {
            cur.m5JobId = run.jobId;
            cur.domainId = run.domainId;
            cur.conceptId = run.conceptId;
            cur.finalVideo = run.finalVideo;
            cur.independentQaVerdict = run.independentQa?.overallAutomatedVerdict ?? null;
            for (const aid of artifactIds) {
              if (!cur.artifactIds.includes(aid)) cur.artifactIds.push(aid);
            }
            ctx.controlPlane.saveJob(cur);
          }
        }

        return {
          output: {
            production_status: run.status,
            m5_job_id: run.jobId,
            mp4_rendered: Boolean(run.finalVideo && fs.existsSync(run.finalVideo.mp4Path)),
            mp4_sha256: run.finalVideo?.sha256 ?? null,
            mp4_size_bytes: run.finalVideo?.sizeBytes ?? null,
            mp4_width: run.finalVideo?.width ?? null,
            mp4_height: run.finalVideo?.height ?? null,
            mp4_duration_sec: run.finalVideo?.durationSec ?? null,
          },
          artifactIds,
        };
      } finally {
        m5.close();
      }
    } finally {
      if (renderLease && ctx.scheduler) {
        ctx.scheduler.release(renderLease);
      }
    }
  });

  register("independent_qa", async (ctx: NodeHandlerContext): Promise<NodeHandlerResult> => {
    const run = runCacheByJobId.get(ctx.jobId);
    const job = ctx.controlPlane?.getJob(ctx.jobId);
    const verdict = run?.independentQa?.overallAutomatedVerdict ?? job?.independentQaVerdict ?? "NOT_VERIFIED";
    const humanReview = run?.independentQa?.humanReviewStatus ?? "NOT_VERIFIED";

    if (verdict === "FAILED") {
      throw new WorkflowExecutionError("Independent QA failed with hard blocker", "VALIDATION");
    }

    const artifactIds: string[] = [];
    if (ctx.artifacts && run?.independentQa) {
      const qaArt = ctx.artifacts.registerContent({
        logicalKey: "m62_independent_qa",
        type: "qc_report",
        jobId: ctx.jobId,
        ownerId: ctx.ownerId,
        producer: "m62:independent_qa",
        content: run.independentQa,
        provenance: `Independent QA for M6.2 execution ${ctx.executionId}`,
      });
      artifactIds.push(qaArt.artifactId);
    }

    if (ctx.controlPlane && job) {
      const fresh = ctx.controlPlane.getJob(ctx.jobId)!;
      for (const aid of artifactIds) {
        if (!fresh.artifactIds.includes(aid)) fresh.artifactIds.push(aid);
      }
      ctx.controlPlane.saveJob(fresh);
      if (fresh.status === "RENDERING" || fresh.status === "PRODUCING") {
        ctx.controlPlane.transition(ctx.jobId, "QUALITY_CONTROL", "m62_workflow_engine", `Independent QA verdict=${verdict}`);
      }
      const afterQc = ctx.controlPlane.getJob(ctx.jobId)!;
      if (afterQc.status === "QUALITY_CONTROL") {
        ctx.controlPlane.transition(ctx.jobId, "COMPLETED", "m62_workflow_engine", `M6.2 workflow completed (QA=${verdict})`, {
          requireRenderedMp4: Boolean(fresh.finalVideo),
        });
      }
    }

    return {
      output: {
        qa_verdict: verdict,
        human_review_status: humanReview,
      },
      artifactIds,
    };
  });
}
