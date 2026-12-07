/**
 * AdaptiveLearningCore — orchestrates M25 learning cycle.
 * OBSERVE / RECOMMEND / GUARDED. Real events only. $0. No weight training.
 */
import { randomUUID } from "node:crypto";
import { assertLearningNoThirteenthAgent, learningAgentMappingRecord } from "./agentMapping.js";
import { ProductionKnowledgeEngine } from "./productionKnowledge.js";
import { CreativeLearningEngine } from "./creativeLearning.js";
import { ProductionLearningEngine } from "./productionLearning.js";
import { AudienceLearningEngine } from "./audienceLearning.js";
import { FeedbackInterpretationEngine } from "./feedbackInterpretation.js";
import { LearningEvaluationEngine } from "./learningEvaluation.js";
import { AdaptiveOptimizationEngine } from "./adaptiveOptimization.js";
import { LearningMemoryEngine } from "./learningMemory.js";
import { LearningGovernanceEngine } from "./learningGovernance.js";
import { PromptVersionControl } from "./promptVersionControl.js";
import {
  collectMilestoneHooks,
  cinematicSignalsFromHooks,
  continuitySignalsFromHooks,
  strategySignalsFromHooks,
  type LearningHookInput,
} from "./hooks.js";
import { suggestHookLearningExperiment, listLearningExperiments } from "./experiments.js";
import { savePackage } from "./store.js";
import {
  LEARNING_ENGINE_VERSION,
  LEARNING_PACKAGE_VERSION,
  type LearningMode,
  type LearningPackage,
} from "./types.js";

export interface AdaptiveLearnInput {
  topic: string;
  mode?: LearningMode;
  jobId?: string;
  workflowId?: string;
  visualPassed?: boolean | null;
  audioPassed?: boolean | null;
  contentPassed?: boolean | null;
  qaOverall?: string | null;
  productionSuccess?: boolean | null;
  creativeFeedbackItems?: Array<{ code: string; message: string; suggestedAction?: string }>;
  importedAudienceMetrics?: {
    views?: number;
    likes?: number;
    comments?: number;
    shares?: number;
    completionRate?: number | null;
    source?: string;
  } | null;
  nicheHints?: string[];
  hooks?: LearningHookInput;
  createExperiment?: boolean;
  /** When mode=GUARDED, apply allowlisted prompt rollback if eligible. */
  applyGuardedPromptRollback?: boolean;
  guardedPromptTargetVersion?: string;
  persist?: boolean;
}

export class AdaptiveLearningCore {
  private knowledge = new ProductionKnowledgeEngine();
  private creative = new CreativeLearningEngine();
  private production = new ProductionLearningEngine();
  private audience = new AudienceLearningEngine();
  private feedback = new FeedbackInterpretationEngine();
  private evaluation = new LearningEvaluationEngine();
  private optimization = new AdaptiveOptimizationEngine();
  private memory = new LearningMemoryEngine();
  private governance = new LearningGovernanceEngine();
  private prompts = new PromptVersionControl();

  async learn(input: AdaptiveLearnInput): Promise<LearningPackage> {
    assertLearningNoThirteenthAgent();
    this.governance.assertNoSecrets(input);

    const mode: LearningMode =
      input.mode === "RECOMMEND" || input.mode === "GUARDED" || input.mode === "OBSERVE"
        ? input.mode
        : "OBSERVE";

    const governance = this.governance.decide(mode);
    const hooks = collectMilestoneHooks(input.hooks || {});
    const knowledge = this.knowledge.ingest({
      jobId: input.jobId,
      workflowId: input.workflowId,
      topic: input.topic,
      visualPassed: input.visualPassed,
      audioPassed: input.audioPassed,
      contentPassed: input.contentPassed,
      qaOverall: input.qaOverall,
      productionSuccess: input.productionSuccess,
      extraSources: hooks.flatMap((h) => h.signals).filter((s) => s.status !== "UNAVAILABLE"),
    });

    const creative = this.creative.learn({
      knowledge,
      creativeFeedbackItems: input.creativeFeedbackItems,
      strategySignals: strategySignalsFromHooks(hooks),
    });
    const production = this.production.learn({
      knowledge,
      cinematicSignals: cinematicSignalsFromHooks(hooks),
      continuitySignals: continuitySignalsFromHooks(hooks),
    });
    const audience = this.audience.learn({
      importedMetrics: input.importedAudienceMetrics,
      nicheHints: input.nicheHints,
    });

    const feedback = this.feedback.interpret({ knowledge, creative, production, audience });

    // Plan against pre-rollback snapshot so GUARDED actions remain visible.
    const promptVersionsBefore = this.prompts.snapshot();
    const optimization = this.optimization.plan({
      mode,
      feedback,
      promptVersions: promptVersionsBefore,
      allowPromptRollback: mode === "GUARDED" && !!input.applyGuardedPromptRollback,
    });

    if (mode === "GUARDED" && input.applyGuardedPromptRollback) {
      this.prompts.applyGuardedRollbackIfRequested({
        apply: true,
        targetVersion: input.guardedPromptTargetVersion,
      });
    }

    const promptVersions = this.prompts.snapshot();

    const packageId = `learn-${randomUUID().slice(0, 10)}`;
    const memoryAppended = this.memory.appendFromReports({
      packageId,
      jobId: input.jobId,
      creative,
      production,
      audience,
    });

    const evaluation = this.evaluation.evaluate({
      mode,
      knowledge,
      feedback,
      audience,
      memoryCount: this.memory.list(500).length,
    });

    const experiments =
      input.createExperiment === false
        ? listLearningExperiments().slice(0, 5)
        : [
            suggestHookLearningExperiment(input.topic, promptVersions.activeVersion),
            ...listLearningExperiments().slice(0, 4),
          ];

    const pkg: LearningPackage = {
      id: packageId,
      engineVersion: LEARNING_ENGINE_VERSION,
      packageVersion: LEARNING_PACKAGE_VERSION,
      createdAt: new Date().toISOString(),
      mode,
      seedTopic: input.topic,
      knowledge,
      creative,
      production,
      audience,
      feedback,
      evaluation,
      optimization,
      memoryAppended,
      governance,
      promptVersions,
      experiments: experiments.slice(0, 5),
      hooks,
      agentMapping: learningAgentMappingRecord(),
      limitations: [
        "No model weight training — prompt template version selection only",
        "TikTok analytics NOT_CONNECTED unless real imported metrics supplied",
        "GUARDED applies only allowlisted prompt rollback / memory pin",
        "Never fabricates engagement or experiment significance",
        "Publisher / TikTok auto-publish untouched",
      ],
      spendCents: 0,
      modelWeightTraining: false,
      trainingClaim: "none",
    };

    if (input.persist !== false) {
      savePackage(pkg);
    }
    return pkg;
  }
}
