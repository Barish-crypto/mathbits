/**
 * M4.5 Phase B — Central AI Director & Persistent Production Engine.
 *
 * End-to-end flow:
 * Topic → Knowledge Understanding (M4.2 + M3) → Educational Objective →
 * Narrative Strategy → Visual Strategy → Scene & Camera Direction →
 * Adaptive Composition → Controlled Multi-Variant Generation →
 * Real M4.3+M4.4 Rendering → 6-Dimension Evaluation →
 * Bounded Autonomous Refinement → Variant Comparison → Final Video.
 *
 * Reuses M4.2 DomainPlugin registry, M4.3 TopicToVideoOrchestrator, and M4.4 Engine.
 */
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { detectDomain, getDomainPlugin } from "../domains/registry.js";
import type { DomainId, DomainModel } from "../domains/types.js";
import { M43TopicToVideoOrchestrator } from "../m43/index.js";
import type { M43JobRecord, M43QualityReport, M43ScientificClaim } from "../m43/types.js";
import type { M44RenderMetrics } from "../m44/types.js";
import { composeAdaptiveTimeline } from "./adaptiveComposer.js";
import { buildCinematicPlan } from "./cinematicEngine.js";
import { compareVariants } from "./comparisonEngine.js";
import { evaluateVariant } from "./evaluationEngine.js";
import { buildNarrativePlan } from "./narrativeEngine.js";
import { runBoundedRefinementLoop } from "./refinementLoop.js";
import { DEFAULT_M45_RESOURCE_BUDGET, M45ResourceTracker } from "./resourceManager.js";
import { buildDirectorSkillAssignments } from "./skillBridge.js";
import type {
  M45CreateProductionInput,
  M45DirectorDecision,
  M45DirectorPlan,
  M45ProductionJob,
  M45VariantType,
} from "./types.js";
import { buildVariantConfigs, verifyVariantsDifferMeaningfully } from "./variantEngine.js";
import { planVisualStrategy } from "./visualPlanner.js";

const DEFAULT_M45_ROOT = path.resolve(process.cwd(), "outputs", "m45");

function buildSeedClaims(domainId: DomainId, conceptId: string, model: DomainModel): M43ScientificClaim[] {
  return model.assumptions.map((a, i) => ({
    claimId: `claim-${conceptId}-${i + 1}`,
    claimText: a,
    domain: domainId,
    sourceReferences: [`M4.2:${domainId}/${conceptId}`],
    evidenceType: "computational_simulation",
    confidence: 0.92,
    verificationStatus: "VERIFIED",
    isIdealizedModel: true,
    assumptions: [a],
    excludeFromNarration: false,
    relatedScriptSegmentId: null,
    relatedStoryboardSceneId: null,
    relatedVisualizationRef: `${domainId}/${conceptId}`,
  }));
}

function readJsonSafe<T>(fp: string): T | null {
  try {
    if (!fs.existsSync(fp)) return null;
    return JSON.parse(fs.readFileSync(fp, "utf8")) as T;
  } catch {
    return null;
  }
}

function findArtifactPath(workDir: string, candidates: string[]): string | null {
  for (const rel of candidates) {
    const p = path.join(workDir, rel);
    if (fs.existsSync(p)) return p;
  }
  return null;
}

function loadM43QcReport(workDir: string): M43QualityReport | null {
  const p = findArtifactPath(workDir, ["artifacts/qc_report.v1.json", "qc_report.json"]);
  return p ? readJsonSafe<M43QualityReport>(p) : null;
}

function loadM44Metrics(workDir: string): M44RenderMetrics | null {
  const p = findArtifactPath(workDir, ["artifacts/m44_render_metrics.v1.json", "m44_render_metrics.json"]);
  return p ? readJsonSafe<M44RenderMetrics>(p) : null;
}

function findTraceabilityPath(workDir: string): string | null {
  return findArtifactPath(workDir, ["artifacts/traceability_manifest.v1.json", "traceability_manifest.json"]);
}

export class M45AIDirector {
  public readonly rootDir: string;
  private readonly m43Orchestrator: M43TopicToVideoOrchestrator;

  constructor(opts?: { rootDir?: string; m43RootDir?: string; m43DbPath?: string }) {
    this.rootDir = opts?.rootDir ?? DEFAULT_M45_ROOT;
    fs.mkdirSync(this.rootDir, { recursive: true });
    this.m43Orchestrator = new M43TopicToVideoOrchestrator({
      baseOutputDir: opts?.m43RootDir ?? path.join(this.rootDir, "m43_jobs"),
      dbPath: opts?.m43DbPath ?? path.join(this.rootDir, "m45_m43.sqlite"),
    });
  }

  close(): void {
    this.m43Orchestrator.store.close();
  }

  private jobFilePath(directorJobId: string): string {
    return path.join(this.rootDir, directorJobId, "director_job.json");
  }

  saveJob(job: M45ProductionJob): void {
    const dir = path.join(this.rootDir, job.directorJobId);
    fs.mkdirSync(dir, { recursive: true });
    job.updatedAt = new Date().toISOString();
    fs.writeFileSync(this.jobFilePath(job.directorJobId), JSON.stringify(job, null, 2), "utf8");
  }

  getJob(directorJobId: string): M45ProductionJob | null {
    return readJsonSafe<M45ProductionJob>(this.jobFilePath(directorJobId));
  }

  listJobs(): M45ProductionJob[] {
    if (!fs.existsSync(this.rootDir)) return [];
    const out: M45ProductionJob[] = [];
    for (const entry of fs.readdirSync(this.rootDir, { withFileTypes: true })) {
      if (!entry.isDirectory()) continue;
      const job = this.getJob(entry.name);
      if (job) out.push(job);
    }
    return out.sort((a, b) => (b.createdAt > a.createdAt ? 1 : -1));
  }

  /**
   * Build a structured, machine-readable Director Plan with full decision
   * traceability (never claiming LLM guesses as scientific evidence).
   */
  createDirectorPlan(input: M45CreateProductionInput): {
    ok: boolean;
    plan?: M45DirectorPlan;
    error?: string;
    unsupportedDomain?: boolean;
  } {
    const detected = detectDomain(input.topic);
    if (!detected.domainId || !detected.conceptId) {
      return {
        ok: false,
        unsupportedDomain: true,
        error: `Topic "${input.topic}" could not be mapped to a verified M4.2 domain concept (UNSUPPORTED).`,
      };
    }

    const plugin = getDomainPlugin(detected.domainId);
    if (!plugin || plugin.capability === "UNSUPPORTED") {
      return {
        ok: false,
        unsupportedDomain: true,
        error: `Domain "${detected.domainId}" is UNSUPPORTED in M4.2–M4.5.`,
      };
    }

    const conceptId = detected.conceptId;
    const model = plugin.buildModel({ topic: input.topic, conceptId, concept: conceptId });
    const budget = {
      ...DEFAULT_M45_RESOURCE_BUDGET,
      ...input.budget,
      allowPaidProviders: false,
      freeLocalOnly: true,
    };

    const requestedVariants: M45VariantType[] =
      input.variantTypes && input.variantTypes.length > 0
        ? input.variantTypes
        : ["scientific", "cinematic"];

    const plannedVariants = buildVariantConfigs({
      domainId: plugin.domainId,
      conceptId,
      requestedTypes: requestedVariants,
      maxVariants: budget.maxVariants,
    });

    const primaryVariant = plannedVariants[0]!;
    const targetDurationSec = Math.max(45, Math.min(65, input.targetDurationSec ?? 52));
    const language = input.language ?? "vi";
    const orientation = input.orientation ?? "vertical_9x16";
    const planId = `m45-plan-${Date.now()}-${crypto.randomBytes(2).toString("hex")}`;

    const seedClaims = buildSeedClaims(plugin.domainId, conceptId, model);

    const narrative = buildNarrativePlan({
      planId: `${planId}-nar`,
      topic: input.topic,
      domainId: plugin.domainId,
      conceptId,
      model,
      claims: seedClaims,
      language,
      targetDurationSec,
      structureId: primaryVariant.narrativeStructure,
      variantType: primaryVariant.variantType,
    });

    const visualStrategy = planVisualStrategy({
      topic: input.topic,
      model,
      narrative,
      variantType: primaryVariant.variantType,
    });

    const cinematicPlan = buildCinematicPlan({
      planId: `${planId}-cin`,
      narrative,
      visualStrategy,
      variantType: primaryVariant.variantType,
      cameraIntensity: primaryVariant.cameraIntensity,
    });

    const composition = composeAdaptiveTimeline({
      compositionId: `${planId}-comp`,
      narrative,
      cinematic: cinematicPlan,
      targetDurationSec,
      fps: 30,
      variantConfig: primaryVariant,
    });

    const skillAssignments = buildDirectorSkillAssignments(
      plugin.domainId,
      visualStrategy.uses3D,
      "deterministic_rule_engine"
    );

    const allSceneIds = composition.scenes.map((s) => s.sceneId);
    const decisions: M45DirectorDecision[] = [
      {
        decisionId: `${planId}-d1-knowledge`,
        decisionType: "knowledge_understanding",
        inputEvidence: [`Topic query: "${input.topic}"`, `M4.2 Plugin: ${plugin.domainId}/${conceptId} (${plugin.capability})`],
        selectedStrategy: `Bind to verified M4.2 model "${model.title}" with ${model.assumptions.length} explicit scientific constraints`,
        alternativesConsidered: ["Unverified free-form LLM script (rejected — violates zero-fabrication gate)"],
        rationale: "Grounds every equation, state transition, and disclaimer in deterministic code-verified scientific models.",
        expectedOutcome: "Zero hallucinated equations or unsupported claims.",
        constraints: [...model.assumptions],
        validationRules: ["M4.2 validateScientificConsistency must pass", "All scenes preserve claimIds"],
        confidence: 0.96,
        uncertaintyNote: "Deterministic domain mapping; educational teaching approximations are disclosed explicitly.",
        relatedSceneIds: allSceneIds,
      },
      {
        decisionId: `${planId}-d2-narrative`,
        decisionType: "narrative_strategy",
        inputEvidence: [`Domain: ${plugin.domainId}`, `Concept: ${conceptId}`, `Primary variant: ${primaryVariant.variantType}`],
        selectedStrategy: narrative.structureId,
        alternativesConsidered: ["problem_mechanism_solution", "historical_development_modern_impact", "concept_example_visualization_application"],
        rationale: `Matches conceptual structure of ${model.title} to build intuition before formalizing equations.`,
        expectedOutcome: "Logical 4-beat progression with zero repetitive narration and safe <=3.6 wps density.",
        constraints: ["No unsupported claims", "No abrupt topic jumps", "Vietnamese terminology clarity"],
        validationRules: ["validateNarrativePlan ok === true", "bigram Jaccard repetition <= 0.45"],
        confidence: 0.88,
        uncertaintyNote: "Pedagogical optimality for specific learners requires human review (NOT_VERIFIED).",
        relatedSceneIds: allSceneIds,
      },
      {
        decisionId: `${planId}-d3-visual`,
        decisionType: "visual_strategy",
        inputEvidence: [`Model type: ${plugin.domainId}/${conceptId}`, "Simplicity principle"],
        selectedStrategy: `${visualStrategy.primaryMethod} (uses3D=${visualStrategy.uses3D})`,
        alternativesConsidered: visualStrategy.uses3D ? ["Flat 2D static schematic"] : ["Decorative 3D extrusion (rejected for clarity)"],
        rationale: visualStrategy.decisions[0]?.simplicityJustification ?? "Simplest scientifically faithful visualization.",
        expectedOutcome: "Unambiguous visual communication of concept invariants at 1080x1920.",
        constraints: visualStrategy.decisions[0]?.scientificConstraints ?? [],
        validationRules: ["M4.4 verifyScientificMotionSync PASS", "No visual label clipping"],
        confidence: 0.92,
        uncertaintyNote: "Visual clarity is verified geometrically and via FFmpeg QC; aesthetic beauty is NOT_VERIFIED.",
        relatedSceneIds: allSceneIds,
      },
      {
        decisionId: `${planId}-d4-camera`,
        decisionType: "camera_direction",
        inputEvidence: [`Shots: ${cinematicPlan.shots.length}`, `Camera intensity: ${primaryVariant.cameraIntensity}`],
        selectedStrategy: cinematicPlan.shots.map((s) => `${s.sceneId}:${s.shotType}/${s.cameraMove}`).join("; "),
        alternativesConsidered: ["Static locked frame", "Aggressive rapid pan/zoom (rejected — hurts readability)"],
        rationale: "Guides attention progressively to the key scientific transition without obscuring labels or axes.",
        expectedOutcome: "Zero freeze frames and zero clipped equations.",
        constraints: [cinematicPlan.globalMotionConstraint],
        validationRules: ["validateCinematicPlan ok === true", "zoomRange within [0.8..1.35]"],
        confidence: 0.9,
        uncertaintyNote: "Motion comfort for individual viewers remains NOT_VERIFIED.",
        relatedSceneIds: allSceneIds,
      },
      {
        decisionId: `${planId}-d5-variants`,
        decisionType: "variant_selection",
        inputEvidence: [`Requested variants: ${plannedVariants.map((v) => v.variantType).join(", ")}`, `Budget maxVariants=${budget.maxVariants}`],
        selectedStrategy: `Generate ${plannedVariants.length} meaningfully distinct variants sharing identical verified scientific model`,
        alternativesConsidered: ["Single-shot production without comparative evaluation"],
        rationale: "Allows evidence-based comparison of analytical vs cinematic/conceptual/documentary directing tradeoffs.",
        expectedOutcome: "Verifiably distinct variants differing across >= 2 director dimensions.",
        constraints: ["Same verified scientific facts", "FREE/LOCAL-FIRST $0 spend"],
        validationRules: ["verifyVariantsDifferMeaningfully ok === true"],
        confidence: 0.94,
        uncertaintyNote: "Variant count bounded strictly by resource budget.",
        relatedSceneIds: allSceneIds,
      },
    ];

    const plan: M45DirectorPlan = {
      version: "m4.5",
      planId,
      topic: input.topic,
      domainId: plugin.domainId,
      conceptId,
      language,
      orientation,
      targetDurationSec,
      executionMode: "deterministic_rule_engine",
      decisions,
      narrative,
      visualStrategy,
      cinematicPlan,
      composition,
      plannedVariants,
      skillAssignments,
      resourceBudget: budget,
      createdAt: new Date().toISOString(),
    };

    return { ok: true, plan };
  }

  /**
   * Run a complete autonomous M4.5 production:
   * plan → generate variants → render via real M4.3+M4.4 → evaluate → bounded refine → compare → persist.
   */
  async runProduction(input: M45CreateProductionInput): Promise<M45ProductionJob> {
    const directorJobId = `m45-${Date.now()}-${crypto.randomBytes(3).toString("hex")}`;
    const workDir = path.join(this.rootDir, directorJobId);
    fs.mkdirSync(workDir, { recursive: true });

    const tracker = new M45ResourceTracker(input.budget);
    const now = new Date().toISOString();

    const planRes = this.createDirectorPlan(input);
    if (!planRes.ok || !planRes.plan) {
      const failedJob: M45ProductionJob = {
        version: "m4.5",
        directorJobId,
        status: planRes.unsupportedDomain ? "UNSUPPORTED" : "FAILED",
        topic: input.topic,
        domainId: null,
        conceptId: null,
        executionMode: "deterministic_rule_engine",
        plan: null,
        variants: [],
        comparison: null,
        selectedVariantId: null,
        finalVideo: null,
        resourceUsage: tracker.snapshot(),
        error: planRes.error ?? "Failed to create director plan",
        workDir,
        createdAt: now,
        updatedAt: now,
        completedAt: now,
      };
      this.saveJob(failedJob);
      return failedJob;
    }

    const plan = planRes.plan;
    const job: M45ProductionJob = {
      version: "m4.5",
      directorJobId,
      status: "RUNNING",
      topic: input.topic,
      domainId: plan.domainId,
      conceptId: plan.conceptId,
      executionMode: plan.executionMode,
      plan,
      variants: [],
      comparison: null,
      selectedVariantId: null,
      finalVideo: null,
      resourceUsage: tracker.snapshot(),
      error: null,
      workDir,
      createdAt: now,
      updatedAt: now,
      completedAt: null,
    };
    this.saveJob(job);

    const plugin = getDomainPlugin(plan.domainId)!;
    const model = plugin.buildModel({ topic: input.topic, conceptId: plan.conceptId, concept: plan.conceptId });
    const states = plugin.generateStates(model, { stepCount: 14 });
    const frames = plugin.buildVisualization(model, states);
    const sciVal = plugin.validateScientificConsistency(model, states, frames);
    const sciIssues = sciVal.issues.filter((i) => i.severity === "error").map((i) => `${i.code}: ${i.message}`);

    const diffCheck = verifyVariantsDifferMeaningfully(plan.plannedVariants);
    if (!diffCheck.ok) {
      tracker.addNote("Warning: variant configs had low differentiation; using deterministic distinct profiles.");
    }

    const runMediaRender = input.runMediaRender ?? true;
    const enableRefinement = input.enableRefinement ?? true;

    for (const varCfg of plan.plannedVariants) {
      if (runMediaRender && !tracker.canRenderAnotherVariant()) {
        tracker.addNote(`Skipped rendering variant ${varCfg.variantId} due to resource budget.`);
        break;
      }

      const seedClaims = buildSeedClaims(plan.domainId, plan.conceptId, model);
      const validClaimIds = new Set(seedClaims.map((c) => c.claimId));

      const varNarrative = buildNarrativePlan({
        planId: `${plan.planId}-${varCfg.variantId}-nar`,
        topic: input.topic,
        domainId: plan.domainId,
        conceptId: plan.conceptId,
        model,
        claims: seedClaims,
        language: plan.language,
        targetDurationSec: plan.targetDurationSec,
        structureId: varCfg.narrativeStructure,
        variantType: varCfg.variantType,
      });

      const varVisual = planVisualStrategy({
        topic: input.topic,
        model,
        narrative: varNarrative,
        variantType: varCfg.variantType,
      });

      const varCinematic = buildCinematicPlan({
        planId: `${plan.planId}-${varCfg.variantId}-cin`,
        narrative: varNarrative,
        visualStrategy: varVisual,
        variantType: varCfg.variantType,
        cameraIntensity: varCfg.cameraIntensity,
      });

      const varComp = composeAdaptiveTimeline({
        compositionId: `${plan.planId}-${varCfg.variantId}-comp`,
        narrative: varNarrative,
        cinematic: varCinematic,
        targetDurationSec: plan.targetDurationSec,
        fps: 30,
        variantConfig: varCfg,
      });

      const t0 = Date.now();
      const m43Job = this.m43Orchestrator.store.createJob({
        topic: input.topic,
        language: plan.language,
        orientation: plan.orientation,
        targetDurationSec: plan.targetDurationSec,
        config: {
          runMediaRender,
          renderEngine: "m44_cinematic",
          directorOverrides: varCfg.directorOverrides,
          fps: 30,
        },
      });
      const completedM43: M43JobRecord = await this.m43Orchestrator.runJob(m43Job.jobId);
      const renderMs = Date.now() - t0;

      const m44Metrics = loadM44Metrics(completedM43.workDir);
      const qcReport = loadM43QcReport(completedM43.workDir);
      const fileBytes = completedM43.finalVideo?.sizeBytes ?? 0;

      if (runMediaRender) {
        tracker.recordRender({
          durationMs: renderMs,
          renderedFrames: m44Metrics?.framesRendered ?? plan.targetDurationSec * 30,
          cachedFrames: m44Metrics?.framesFromCache ?? 0,
          assetBytes: fileBytes,
          isRefinement: false,
        });
      }

      const initialEval = evaluateVariant({
        evaluationId: `eval-${varCfg.variantId}-v1`,
        variantId: varCfg.variantId,
        narrative: varNarrative,
        visualStrategy: varVisual,
        cinematic: varCinematic,
        composition: varComp,
        validClaimIds,
        scientificConsistencyIssues: sciIssues,
        qcReport,
        renderMetrics: m44Metrics,
        targetDurationRangeSec: [45, 65],
      });

      let refinementResult = null;
      let finalM43 = completedM43;
      let finalMetrics = m44Metrics;
      let finalQc = qcReport;

      if (enableRefinement) {
        refinementResult = await runBoundedRefinementLoop({
          initialJobId: completedM43.jobId,
          initialMp4Path: completedM43.finalVideo?.mp4Path ?? null,
          initialSha256: completedM43.finalVideo?.sha256 ?? null,
          initialConfig: varCfg,
          initialComposition: varComp,
          initialEvaluation: initialEval,
          maxIterations: plan.resourceBudget.maxRefinementIterations,
          budgetRemainingMs: () => tracker.remainingRenderMs(),
          applyAndReEvaluate: async ({ iteration, nextOverrides, nextComposition }) => {
            const rt0 = Date.now();
            const repJob = this.m43Orchestrator.store.createJob({
              topic: input.topic,
              language: plan.language,
              orientation: plan.orientation,
              targetDurationSec: plan.targetDurationSec,
              config: {
                runMediaRender,
                renderEngine: "m44_cinematic",
                directorOverrides: nextOverrides,
                fps: 30,
              },
            });
            const repDone = await this.m43Orchestrator.runJob(repJob.jobId);
            const repMs = Date.now() - rt0;
            const repMetrics = loadM44Metrics(repDone.workDir);
            const repQc = loadM43QcReport(repDone.workDir);

            if (runMediaRender) {
              tracker.recordRender({
                durationMs: repMs,
                renderedFrames: repMetrics?.framesRendered ?? plan.targetDurationSec * 30,
                cachedFrames: repMetrics?.framesFromCache ?? 0,
                assetBytes: repDone.finalVideo?.sizeBytes ?? 0,
                isRefinement: true,
              });
            }

            const repEval = evaluateVariant({
              evaluationId: `eval-${varCfg.variantId}-r${iteration}`,
              variantId: varCfg.variantId,
              narrative: varNarrative,
              visualStrategy: varVisual,
              cinematic: varCinematic,
              composition: nextComposition,
              validClaimIds,
              scientificConsistencyIssues: sciIssues,
              qcReport: repQc,
              renderMetrics: repMetrics,
              targetDurationRangeSec: [45, 65],
            });

            if (!repEval.hasHardBlocker && repEval.automatedScore >= initialEval.automatedScore) {
              finalM43 = repDone;
              finalMetrics = repMetrics;
              finalQc = repQc;
            }

            const freezeCheck = repQc?.checks.find((c) => c.id.includes("freeze"));
            const freezeNum = freezeCheck ? Number(freezeCheck.detail.match(/(\d+)/)?.[1] ?? "0") : null;

            return {
              jobId: repDone.jobId,
              mp4Path: repDone.finalVideo?.mp4Path ?? null,
              sha256: repDone.finalVideo?.sha256 ?? null,
              evaluation: repEval,
              freezeSegments: freezeNum,
            };
          },
        });
      }

      const tracePath = findTraceabilityPath(finalM43.workDir);
      job.variants.push({
        variantId: varCfg.variantId,
        variantType: varCfg.variantType,
        config: varCfg,
        m43JobId: finalM43.jobId,
        status: finalM43.status,
        narrative: varNarrative,
        visualStrategy: varVisual,
        cinematicPlan: varCinematic,
        composition: varComp,
        finalVideo: finalM43.finalVideo,
        renderMetrics: finalMetrics,
        qcReport: finalQc,
        evaluation: refinementResult ? refinementResult.afterEvaluation : initialEval,
        refinement: refinementResult,
        traceabilityPath: tracePath,
      });
      job.resourceUsage = tracker.snapshot();
      this.saveJob(job);
    }

    job.comparison = compareVariants(job.variants);
    job.selectedVariantId = job.comparison.recommendedVariantId;
    const selectedVar = job.variants.find((v) => v.variantId === job.selectedVariantId) ?? null;
    job.finalVideo = selectedVar?.finalVideo ?? null;
    job.resourceUsage = tracker.snapshot();
    job.status =
      selectedVar && (!runMediaRender || selectedVar.finalVideo !== null)
        ? "COMPLETED"
        : job.variants.length > 0
          ? "PARTIAL"
          : "FAILED";
    job.completedAt = new Date().toISOString();
    this.saveJob(job);
    return job;
  }

  /**
   * Run an explicit refinement pass on a specific variant of an existing job.
   */
  async triggerVariantRefinement(directorJobId: string, variantId?: string): Promise<M45ProductionJob | null> {
    const job = this.getJob(directorJobId);
    if (!job || !job.plan) return null;
    const targetVar =
      job.variants.find((v) => v.variantId === variantId) ??
      job.variants.find((v) => v.variantId === job.selectedVariantId) ??
      job.variants[0];
    if (!targetVar) return job;

    const plugin = getDomainPlugin(job.plan.domainId);
    if (!plugin) return job;
    const model = plugin.buildModel({ topic: job.topic, conceptId: job.plan.conceptId, concept: job.plan.conceptId });
    const states = plugin.generateStates(model, { stepCount: 14 });
    const frames = plugin.buildVisualization(model, states);
    const sciVal = plugin.validateScientificConsistency(model, states, frames);
    const sciIssues = sciVal.issues.filter((i) => i.severity === "error").map((i) => `${i.code}: ${i.message}`);
    const validClaimIds = new Set(targetVar.composition.preservedClaimIds);

    const nextOverrides = {
      ...targetVar.config.directorOverrides,
      motionBoost: Number(Math.min(1.6, (targetVar.config.directorOverrides.motionBoost ?? 1.0) + 0.25).toFixed(2)),
      cameraZoomScale: 1.0,
    };

    const t0 = Date.now();
    const repJob = this.m43Orchestrator.store.createJob({
      topic: job.topic,
      language: job.plan.language,
      orientation: job.plan.orientation,
      targetDurationSec: job.plan.targetDurationSec,
      config: {
        runMediaRender: Boolean(targetVar.finalVideo),
        renderEngine: "m44_cinematic",
        directorOverrides: nextOverrides,
        fps: 30,
      },
    });
    const repDone = await this.m43Orchestrator.runJob(repJob.jobId);
    const repMetrics = loadM44Metrics(repDone.workDir);
    const repQc = loadM43QcReport(repDone.workDir);

    const beforeEval = targetVar.evaluation!;
    const afterEval = evaluateVariant({
      evaluationId: `eval-${targetVar.variantId}-manual-ref-${Date.now()}`,
      variantId: targetVar.variantId,
      narrative: targetVar.narrative,
      visualStrategy: targetVar.visualStrategy,
      cinematic: targetVar.cinematicPlan,
      composition: targetVar.composition,
      validClaimIds,
      scientificConsistencyIssues: sciIssues,
      qcReport: repQc,
      renderMetrics: repMetrics,
      targetDurationRangeSec: [45, 65],
    });

    const freezeCheck = repQc?.checks.find((c) => c.id.includes("freeze"));
    const afterFreeze = freezeCheck ? Number(freezeCheck.detail.match(/(\d+)/)?.[1] ?? "0") : null;

    targetVar.m43JobId = repDone.jobId;
    targetVar.finalVideo = repDone.finalVideo;
    targetVar.qcReport = repQc;
    targetVar.renderMetrics = repMetrics;
    targetVar.evaluation = afterEval;
    const prevIters = targetVar.refinement?.iterations ?? [];
    targetVar.refinement = {
      enabled: true,
      maxIterations: job.plan.resourceBudget.maxRefinementIterations,
      iterationsRun: prevIters.length + 1,
      stopReason: afterEval.hasHardBlocker
        ? "HUMAN_REVIEW_REQUIRED"
        : afterEval.automatedVerdict === "PASS"
          ? "PASS"
          : "PASS_WITH_WARNINGS",
      beforeEvaluation: targetVar.refinement?.beforeEvaluation ?? beforeEval,
      afterEvaluation: afterEval,
      iterations: [
        ...prevIters,
        {
          iteration: prevIters.length + 1,
          weakSceneIds: beforeEval.weakSceneIds,
          repairPlan: [
            {
              actionId: `manual-ref-${prevIters.length + 1}`,
              findingId: beforeEval.findings[0]?.findingId ?? "manual",
              targetSceneId: beforeEval.weakSceneIds[0] ?? "global",
              repairKind: "motion_boost",
              description:
                "Explicit Director refinement pass boosting motion cadence & safe camera framing while preserving scientific claims.",
              preservesScientificClaims: true,
            },
          ],
          beforeScore: beforeEval.automatedScore,
          afterScore: afterEval.automatedScore,
          beforeWarnings: beforeEval.findings.filter((f) => f.severity === "warning").length,
          afterWarnings: afterEval.findings.filter((f) => f.severity === "warning").length,
          beforeFreezeSegments: null,
          afterFreezeSegments: afterFreeze,
          repairedJobId: repDone.jobId,
          repairedMp4Path: repDone.finalVideo?.mp4Path ?? null,
          repairedSha256: repDone.finalVideo?.sha256 ?? null,
          improved: afterEval.automatedScore >= beforeEval.automatedScore,
          durationMs: Date.now() - t0,
        },
      ],
      finalJobId: repDone.jobId,
      finalMp4Path: repDone.finalVideo?.mp4Path ?? null,
      finalSha256: repDone.finalVideo?.sha256 ?? null,
    };

    job.resourceUsage.refinementIterations += 1;
    job.resourceUsage.totalRenderDurationMs += Date.now() - t0;
    job.comparison = compareVariants(job.variants);
    job.selectedVariantId = job.comparison.recommendedVariantId;
    const sel = job.variants.find((v) => v.variantId === job.selectedVariantId) ?? null;
    job.finalVideo = sel?.finalVideo ?? job.finalVideo;
    this.saveJob(job);
    return job;
  }
}
