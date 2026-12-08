/**
 * AutonomyPermissionGovernor — single source of truth for M30 permissions.
 * Default ASSISTED. Publishing DISABLED. Financial ops DISABLED. $0.
 */
import { expectedAgentCount } from "../agents/agentRegistry.js";
import { assertAutopilotNoThirteenthAgent } from "./agentMapping.js";
import { loadPolicy, savePolicy } from "./store.js";
import {
  DEFAULT_DAILY_TARGET,
  type AutopilotAction,
  type AutopilotMode,
  type AutonomyPolicySnapshot,
  type PermissionDecision,
} from "./types.js";

const DAILY_TARGET_HONESTY =
  "dailyTarget is a configurable quota hint only — not a sustained 20 videos/day capacity claim without benchmarks";

export class AutonomyPermissionGovernor {
  snapshot(): AutonomyPolicySnapshot {
    assertAutopilotNoThirteenthAgent();
    const p = loadPolicy();
    return {
      mode: p.mode,
      publishingDisabled: true,
      financialOpsDisabled: true,
      spendCents: 0,
      agentCount: expectedAgentCount(),
      dailyTarget: p.dailyTarget || DEFAULT_DAILY_TARGET,
      dailyTargetIsClaim: false,
      dailyTargetHonesty: DAILY_TARGET_HONESTY,
      defaultMode: "ASSISTED",
      freeProduceEntry: "/create",
      doesNotCompeteWithFreeProduce: true,
      fabricatedMetrics: false,
    };
  }

  setMode(mode: AutopilotMode): AutonomyPolicySnapshot {
    assertAutopilotNoThirteenthAgent();
    const p = loadPolicy();
    // Publishing / finance never follow mode elevation.
    savePolicy({
      ...p,
      mode,
      loopActive: mode === "OBSERVE" ? false : p.loopActive,
      updatedAt: new Date().toISOString(),
    });
    return this.snapshot();
  }

  setDailyTarget(dailyTarget: number): AutonomyPolicySnapshot {
    const p = loadPolicy();
    const next =
      typeof dailyTarget === "number" && Number.isFinite(dailyTarget) && dailyTarget > 0
        ? Math.min(500, Math.floor(dailyTarget))
        : DEFAULT_DAILY_TARGET;
    savePolicy({ ...p, dailyTarget: next, updatedAt: new Date().toISOString() });
    return this.snapshot();
  }

  setLoopActive(active: boolean): AutonomyPolicySnapshot {
    const p = loadPolicy();
    savePolicy({ ...p, loopActive: active, updatedAt: new Date().toISOString() });
    return this.snapshot();
  }

  authorize(
    action: AutopilotAction,
    opts?: { approve?: boolean; mode?: AutopilotMode }
  ): PermissionDecision {
    assertAutopilotNoThirteenthAgent();
    const mode = opts?.mode || loadPolicy().mode || "ASSISTED";
    const approve = opts?.approve === true;

    const base = {
      action,
      mode,
      publishingDisabled: true as const,
      financialOpsDisabled: true as const,
      spendCents: 0 as const,
    };

    if (action === "publish_live") {
      return {
        ...base,
        allowed: false,
        requiresApprove: true,
        reason: "Publishing DISABLED for Creative Autopilot (M30 hard rule)",
      };
    }
    if (action === "financial_mutate") {
      return {
        ...base,
        allowed: false,
        requiresApprove: true,
        reason: "Financial ops DISABLED for Creative Autopilot (M30 hard rule)",
      };
    }
    if (action === "free_produce") {
      return {
        ...base,
        allowed: false,
        requiresApprove: true,
        reason:
          "Autopilot does not invoke free-produce encodes — use /create; recommend-only from loop",
      };
    }
    if (action === "read" || action === "plan" || action === "distribution_plan") {
      return {
        ...base,
        allowed: true,
        requiresApprove: false,
        reason: "Read/plan actions allowed in all modes",
      };
    }
    if (action === "compose_creative" || action === "orchestrate_plan" || action === "learn_recommend") {
      if (mode === "OBSERVE") {
        return {
          ...base,
          allowed: false,
          requiresApprove: false,
          reason: "OBSERVE mode is read/recommend-only — compose/orchestrate denied",
        };
      }
      return {
        ...base,
        allowed: true,
        requiresApprove: false,
        reason: `${action} allowed under ${mode}`,
      };
    }
    if (action === "orchestrate_dispatch") {
      if (mode === "MANUAL" || mode === "OBSERVE") {
        return {
          ...base,
          allowed: false,
          requiresApprove: true,
          reason: `${mode} forbids orchestrate dispatch`,
        };
      }
      if (mode === "ASSISTED" && !approve) {
        return {
          ...base,
          allowed: false,
          requiresApprove: true,
          reason: "ASSISTED requires approve=true before MasterOrchestrator dispatch",
        };
      }
      return {
        ...base,
        allowed: true,
        requiresApprove: mode === "ASSISTED",
        reason:
          mode === "AUTONOMOUS"
            ? "AUTONOMOUS may dispatch via MasterOrchestrator (still no publish)"
            : "ASSISTED dispatch authorized with approve=true",
      };
    }
    if (action === "prompt_rollback") {
      if (!approve) {
        return {
          ...base,
          allowed: false,
          requiresApprove: true,
          reason: "Guarded prompt rollback requires explicit approve/applyPromptRollback",
        };
      }
      return {
        ...base,
        allowed: true,
        requiresApprove: true,
        reason: "Guarded prompt rollback authorized",
      };
    }
    if (action === "loop_start") {
      if (mode === "OBSERVE" || mode === "MANUAL") {
        return {
          ...base,
          allowed: false,
          requiresApprove: false,
          reason: `${mode} cannot start continuous mutating loop`,
        };
      }
      return {
        ...base,
        allowed: true,
        requiresApprove: false,
        reason: "Loop start allowed — ticks still permission-gated; publishing stays DISABLED",
      };
    }
    return {
      ...base,
      allowed: false,
      requiresApprove: true,
      reason: `Unknown or denied action: ${action}`,
    };
  }
}

export const autonomyPermissionGovernor = new AutonomyPermissionGovernor();
