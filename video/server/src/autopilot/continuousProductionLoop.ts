/**
 * ContinuousProductionLoop — permission-gated ticks.
 * Reuses M26 MasterOrchestrator; does not compete with DailyQuotaScheduler.
 * Never publishes. Never spends. Default ASSISTED.
 */
import { randomUUID } from "node:crypto";
import { MasterOrchestrator } from "../studio/masterOrchestrator.js";
import { assertAutopilotNoThirteenthAgent } from "./agentMapping.js";
import { autonomousCreativeDirector } from "./autonomousCreativeDirector.js";
import { autonomousProductionPlanner } from "./autonomousProductionPlanner.js";
import { autonomyPermissionGovernor } from "./autonomyPermissionGovernor.js";
import { attemptAutopilotRecovery } from "./m18RecoveryBridge.js";
import { assertDistributionGovernance } from "./m28DistributionGovernance.js";
import { runM29Feedback } from "./m29FeedbackBridge.js";
import { promptIntelligenceWiring } from "./promptIntelligenceWiring.js";
import { loadPolicy, savePackage } from "./store.js";
import type { AutopilotMode, AutopilotPackage, LoopTickResult } from "./types.js";

export class ContinuousProductionLoop {
  private orchestrator = new MasterOrchestrator();

  isActive(): boolean {
    return loadPolicy().loopActive === true;
  }

  start(): { loopActive: true; honestyNote: string } {
    const permission = autonomyPermissionGovernor.authorize("loop_start");
    if (!permission.allowed) {
      throw Object.assign(new Error(permission.reason), { statusCode: 403 });
    }
    autonomyPermissionGovernor.setLoopActive(true);
    return {
      loopActive: true,
      honestyNote:
        "Loop marked active locally — ticks remain permission-gated; publishing DISABLED; not a competing DailyQuotaScheduler",
    };
  }

  stop(): { loopActive: false; honestyNote: string } {
    autonomyPermissionGovernor.setLoopActive(false);
    return {
      loopActive: false,
      honestyNote: "Loop stopped — ASSISTED default still applies on next session unless policy mode changed",
    };
  }

  async tick(input?: {
    topic?: string;
    niche?: string;
    language?: string;
    mode?: AutopilotMode;
    approve?: boolean;
    composeCreative?: boolean;
    runStudio?: boolean;
    runBiFeedback?: boolean;
    applyPromptRollback?: boolean;
    persist?: boolean;
    fixture?: boolean;
    dryRunStudio?: boolean;
  }): Promise<LoopTickResult> {
    assertAutopilotNoThirteenthAgent();
    const policy = autonomyPermissionGovernor.snapshot();
    const mode = input?.mode || policy.mode;
    const approve = input?.approve === true;
    const topic = (input?.topic || "autopilot assisted topic").trim();
    const tickId = `tick-${randomUUID().slice(0, 8)}`;

    const distributionGovernance = assertDistributionGovernance();
    const promptSnap = promptIntelligenceWiring.snapshot();
    let rollbackApplied = false;
    if (input?.applyPromptRollback) {
      const rb = promptIntelligenceWiring.applyGuardedRollback({
        apply: true,
        approve: true,
      });
      rollbackApplied = rb.rollbackApplied;
    }

    // Plan is always attempted when read/plan allowed
    const planPermission = autonomyPermissionGovernor.authorize("plan", { mode });
    let plan = null;
    if (planPermission.allowed) {
      plan = await autonomousProductionPlanner.plan({
        topic,
        niche: input?.niche,
        language: input?.language,
        mode,
      });
    }

    if (plan?.emergencyStopped || plan?.opsPaused) {
      const permission = autonomyPermissionGovernor.authorize("orchestrate_dispatch", {
        mode,
        approve,
      });
      const result: LoopTickResult = {
        id: tickId,
        at: new Date().toISOString(),
        mode,
        approved: approve,
        permission: {
          ...permission,
          allowed: false,
          reason: plan.emergencyStopped
            ? "M18 emergencyStopped — autopilot mutating work denied"
            : "M18/globalPaused — autopilot mutating work denied",
        },
        plan,
        creative: null,
        studioProductionId: null,
        studioStatus: null,
        recovery: await attemptAutopilotRecovery({
          tickId,
          reason: plan.emergencyStopped ? "emergency_stopped" : "global_paused",
          forceRecordOnly: true,
        }),
        distributionGovernance: {
          publishingDisabled: true,
          publishedLive: false,
          honestyNote: distributionGovernance.honestyNote,
        },
        biFeedback: null,
        promptWiring: {
          activeVersion: promptSnap.activeVersion,
          rollbackApplied,
        },
        loopActive: this.isActive(),
        honestyNote: "Tick halted by M18 pause/emergency — no fabricated progress",
        spendCents: 0,
        fabricatedMetrics: false,
        fabricatedThroughputClaim: false,
      };
      if (input?.persist !== false) this.persist(result, topic, input?.fixture);
      return result;
    }

    // Diversity / quality hard blocks on first slot
    const first = plan?.slots[0];
    if (first && (first.diversity.decision === "block" || first.quality.decision === "block")) {
      const permission = autonomyPermissionGovernor.authorize("compose_creative", { mode });
      const result: LoopTickResult = {
        id: tickId,
        at: new Date().toISOString(),
        mode,
        approved: approve,
        permission: {
          ...permission,
          allowed: false,
          reason:
            first.diversity.decision === "block"
              ? first.diversity.honestyNote
              : first.quality.honestyNote,
        },
        plan,
        creative: null,
        studioProductionId: null,
        studioStatus: null,
        recovery: null,
        distributionGovernance: {
          publishingDisabled: true,
          publishedLive: false,
          honestyNote: distributionGovernance.honestyNote,
        },
        biFeedback: null,
        promptWiring: {
          activeVersion: promptSnap.activeVersion,
          rollbackApplied,
        },
        loopActive: this.isActive(),
        honestyNote: "Governor blocked tick — recommend revise topic/QA; no fabricated success",
        spendCents: 0,
        fabricatedMetrics: false,
        fabricatedThroughputClaim: false,
      };
      if (input?.persist !== false) this.persist(result, topic, input?.fixture);
      return result;
    }

    let creative = null;
    if (input?.composeCreative !== false && mode !== "OBSERVE") {
      const composePerm = autonomyPermissionGovernor.authorize("compose_creative", { mode });
      if (composePerm.allowed) {
        await promptIntelligenceWiring.resolveHints(topic, input?.language || "en");
        creative = await autonomousCreativeDirector.compose({
          topic: first?.topic || topic,
          language: input?.language,
          niche: input?.niche,
          usePromptIntelligence: true,
          qaReportId: first?.quality.qaReportId || undefined,
          persist: true,
        });
      }
    }

    let studioProductionId: string | null = null;
    let studioStatus: string | null = null;
    let recovery: LoopTickResult["recovery"] = null;
    const dispatchPerm = autonomyPermissionGovernor.authorize("orchestrate_dispatch", {
      mode,
      approve,
    });

    const shouldRunStudio = input?.runStudio !== false && mode !== "OBSERVE" && mode !== "MANUAL";
    if (shouldRunStudio) {
      try {
        if (dispatchPerm.allowed) {
          const prod = await this.orchestrator.orchestrate({
            brief: {
              topic: first?.topic || topic,
              niche: input?.niche,
              language: input?.language || "en",
              durationTargetSec: first?.durationTargetSec || 30,
            },
            mode: first?.studioMode || (mode === "AUTONOMOUS" ? "AUTONOMOUS" : "ASSISTED"),
            approve: true,
            dispatch: { dryRun: input?.dryRunStudio === true },
            persist: true,
          });
          if ("productions" in prod) {
            studioProductionId = prod.productions[0]?.id || null;
            studioStatus = prod.productions[0]?.status || null;
          } else {
            studioProductionId = prod.id;
            studioStatus = prod.status;
          }
        } else if (mode === "ASSISTED" && !approve) {
          // Plan-only studio call under ASSISTED without approve
          const prod = await this.orchestrator.orchestrate({
            brief: {
              topic: first?.topic || topic,
              niche: input?.niche,
              language: input?.language || "en",
              durationTargetSec: first?.durationTargetSec || 30,
            },
            mode: "ASSISTED",
            approve: false,
            persist: true,
          });
          if (!("productions" in prod)) {
            studioProductionId = prod.id;
            studioStatus = prod.status;
          }
        }
      } catch (e) {
        recovery = await attemptAutopilotRecovery({
          tickId,
          reason: e instanceof Error ? e.message : String(e),
          forceRecordOnly: true,
        });
        studioStatus = "failed";
      }
    }

    let biFeedback = null;
    if (input?.runBiFeedback) {
      const learnPerm = autonomyPermissionGovernor.authorize("learn_recommend", { mode });
      if (learnPerm.allowed) {
        biFeedback = await runM29Feedback(topic);
      }
    }

    // Hard assert: never publish
    autonomyPermissionGovernor.authorize("publish_live", { mode });

    const result: LoopTickResult = {
      id: tickId,
      at: new Date().toISOString(),
      mode,
      approved: approve,
      permission: shouldRunStudio ? dispatchPerm : autonomyPermissionGovernor.authorize("plan", { mode }),
      plan,
      creative,
      studioProductionId,
      studioStatus,
      recovery,
      distributionGovernance: {
        publishingDisabled: true,
        publishedLive: false,
        honestyNote: distributionGovernance.honestyNote,
      },
      biFeedback,
      promptWiring: {
        activeVersion: promptIntelligenceWiring.snapshot().activeVersion,
        rollbackApplied,
      },
      loopActive: this.isActive(),
      honestyNote:
        "ContinuousProductionLoop tick complete — reuses M26 orchestrator; no live publish; dailyTarget not a sustained claim",
      spendCents: 0,
      fabricatedMetrics: false,
      fabricatedThroughputClaim: false,
    };

    if (input?.persist !== false) this.persist(result, topic, input?.fixture);
    return result;
  }

  private persist(tick: LoopTickResult, topic: string, fixture?: boolean): AutopilotPackage {
    const now = new Date().toISOString();
    const pkg: AutopilotPackage = {
      id: `ap-${randomUUID().slice(0, 8)}`,
      createdAt: now,
      updatedAt: now,
      topic,
      tick,
      spendCents: 0,
      fabricatedMetrics: false,
      fixture: fixture === true ? true : undefined,
    };
    savePackage(pkg);
    return pkg;
  }
}

export const continuousProductionLoop = new ContinuousProductionLoop();
