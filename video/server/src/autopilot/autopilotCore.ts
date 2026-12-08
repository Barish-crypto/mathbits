/**
 * M30 Creative Autopilot core — facade; not a 13th agent.
 */
import { expectedAgentCount } from "../agents/agentRegistry.js";
import { autonomousOperationsCore } from "../ops/autonomousOperationsCore.js";
import { assertAutopilotNoThirteenthAgent, autopilotAgentMappingRecord } from "./agentMapping.js";
import { autonomousCreativeDirector } from "./autonomousCreativeDirector.js";
import { autonomousProductionPlanner } from "./autonomousProductionPlanner.js";
import { autonomyPermissionGovernor } from "./autonomyPermissionGovernor.js";
import { continuousProductionLoop } from "./continuousProductionLoop.js";
import { listPackages, loadPackage } from "./store.js";
import {
  AUTOPILOT_ENGINE_VERSION,
  AUTOPILOT_PACKAGE_VERSION,
  type AutopilotMode,
  type AutopilotWorkspaceSnapshot,
} from "./types.js";

function refuseSecrets(payload: unknown): void {
  const s = JSON.stringify(payload ?? {});
  if (/(api[_-]?key|secret|password|token|bearer\s+[a-z0-9])/i.test(s)) {
    throw new Error("Creative Autopilot refuses secret-like payloads");
  }
}

export class AutopilotCore {
  status() {
    assertAutopilotNoThirteenthAgent();
    const policy = autonomyPermissionGovernor.snapshot();
    return {
      milestone: "M30" as const,
      engineVersion: AUTOPILOT_ENGINE_VERSION,
      packageVersion: AUTOPILOT_PACKAGE_VERSION,
      agentCount: expectedAgentCount(),
      agentMapping: autopilotAgentMappingRecord(),
      policy,
      loopActive: continuousProductionLoop.isActive(),
      spendCents: 0 as const,
      fabricatedMetrics: false as const,
      publishingDisabled: true as const,
      financialOpsDisabled: true as const,
      freeProduceEntry: "/create" as const,
      doesNotCompeteWithFreeProduce: true as const,
      reuses: [
        "M17.1",
        "M18",
        "M20",
        "M21",
        "M22",
        "M25",
        "M26",
        "M27",
        "M28",
        "M29",
      ] as const,
      features: {
        autonomousCreativeDirector: true,
        autonomousProductionPlanner: true,
        continuousProductionLoop: true,
        creativeQualityGovernor: true,
        contentDiversityGovernor: true,
        promptIntelligenceWiring: true,
        autonomyPermissionGovernor: true,
        m18RecoveryBridge: true,
        m28DistributionGovernance: true,
        m29FeedbackBridge: true,
        creatorStudioAutopilotControlCenter: true,
        noThirteenthAgent: true,
        noFabricatedThroughputClaim: true,
      },
      defaultMode: "ASSISTED" as const,
      dailyTargetHonesty: policy.dailyTargetHonesty,
    };
  }

  policy() {
    return autonomyPermissionGovernor.snapshot();
  }

  setPolicy(input: { mode?: AutopilotMode; dailyTarget?: number }) {
    refuseSecrets(input);
    if (input.mode) autonomyPermissionGovernor.setMode(input.mode);
    if (typeof input.dailyTarget === "number") {
      autonomyPermissionGovernor.setDailyTarget(input.dailyTarget);
    }
    return this.policy();
  }

  async workspace(): Promise<AutopilotWorkspaceSnapshot> {
    assertAutopilotNoThirteenthAgent();
    const policy = autonomyPermissionGovernor.snapshot();
    let ops = { globalPaused: false, emergencyStopped: false };
    try {
      const snap = await autonomousOperationsCore.snapshot();
      ops = {
        globalPaused: Boolean(snap.globalPaused),
        emergencyStopped: Boolean(snap.emergencyStopped),
      };
    } catch {
      /* honest defaults */
    }
    const recent = listPackages(12);
    const last = recent[0] ? loadPackage(recent[0].id) : null;
    return {
      milestone: "M30",
      engineVersion: AUTOPILOT_ENGINE_VERSION,
      policy,
      loopActive: continuousProductionLoop.isActive(),
      lastTick: last?.tick || null,
      recentPackages: recent,
      ops,
      reuses: ["M17.1", "M18", "M20", "M21", "M22", "M25", "M26", "M27", "M28", "M29"],
      freeProduceEntry: "/create",
      doesNotCompeteWithFreeProduce: true,
      agentCount: expectedAgentCount(),
      fabricatedMetrics: false,
      spendCents: 0,
      publishingDisabled: true,
      financialOpsDisabled: true,
      dailyTargetHonesty: policy.dailyTargetHonesty,
    };
  }

  async plan(input: {
    topic: string;
    niche?: string;
    language?: string;
    count?: number;
    mode?: AutopilotMode;
  }) {
    refuseSecrets(input);
    const permission = autonomyPermissionGovernor.authorize("plan", { mode: input.mode });
    if (!permission.allowed) {
      throw Object.assign(new Error(permission.reason), { statusCode: 403 });
    }
    return autonomousProductionPlanner.plan(input);
  }

  async composeCreative(input: {
    topic: string;
    language?: string;
    niche?: string;
  }) {
    refuseSecrets(input);
    const permission = autonomyPermissionGovernor.authorize("compose_creative");
    if (!permission.allowed) {
      throw Object.assign(new Error(permission.reason), { statusCode: 403 });
    }
    return autonomousCreativeDirector.compose(input);
  }

  async tick(input?: Parameters<typeof continuousProductionLoop.tick>[0]) {
    refuseSecrets(input);
    return continuousProductionLoop.tick(input);
  }

  loop(action: "start" | "stop" | "status") {
    if (action === "start") return { ...continuousProductionLoop.start(), action };
    if (action === "stop") return { ...continuousProductionLoop.stop(), action };
    return {
      action: "status" as const,
      loopActive: continuousProductionLoop.isActive(),
      honestyNote: "Loop status only — not a throughput claim",
    };
  }

  listPackages(limit = 40) {
    return listPackages(limit);
  }

  getPackage(id: string) {
    return loadPackage(id);
  }
}

export const autopilotCore = new AutopilotCore();
