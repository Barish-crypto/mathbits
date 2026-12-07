/**
 * AutonomousProductionPlanner — plans slots for MasterOrchestrator; does not reimplement DAG.
 */
import { randomUUID } from "node:crypto";
import { autonomousOperationsCore } from "../ops/autonomousOperationsCore.js";
import { assertAutopilotNoThirteenthAgent } from "./agentMapping.js";
import { autonomyPermissionGovernor } from "./autonomyPermissionGovernor.js";
import { contentDiversityGovernor } from "./contentDiversityGovernor.js";
import { creativeQualityGovernor } from "./creativeQualityGovernor.js";
import type { AutopilotMode, PlannedSlot, ProductionPlan } from "./types.js";

function studioModeFor(autopilotMode: AutopilotMode): PlannedSlot["studioMode"] {
  if (autopilotMode === "AUTONOMOUS") return "AUTONOMOUS";
  if (autopilotMode === "MANUAL" || autopilotMode === "OBSERVE") return "MANUAL";
  return "ASSISTED";
}

export class AutonomousProductionPlanner {
  async plan(input: {
    topic: string;
    niche?: string;
    language?: string;
    durationTargetSec?: number;
    count?: number;
    mode?: AutopilotMode;
    qaReportId?: string;
  }): Promise<ProductionPlan> {
    assertAutopilotNoThirteenthAgent();
    const policy = autonomyPermissionGovernor.snapshot();
    const mode = input.mode || policy.mode;
    const topic = (input.topic || "").trim() || "autopilot topic";
    const niche = (input.niche || "general").trim();
    const language = input.language || "en";
    const durationTargetSec = input.durationTargetSec || 30;
    const count = Math.max(
      1,
      Math.min(10, typeof input.count === "number" && Number.isFinite(input.count) ? Math.floor(input.count) : 1)
    );

    let opsPaused = false;
    let emergencyStopped = false;
    try {
      const snap = await autonomousOperationsCore.snapshot();
      opsPaused = Boolean(snap.globalPaused);
      emergencyStopped = Boolean(snap.emergencyStopped);
    } catch {
      opsPaused = false;
      emergencyStopped = false;
    }

    const slots: PlannedSlot[] = [];
    for (let i = 0; i < count; i++) {
      const slotTopic = count > 1 ? `${topic} #${i + 1}` : topic;
      const diversity = contentDiversityGovernor.evaluate(slotTopic, niche);
      const quality = creativeQualityGovernor.evaluate({
        qaReportId: input.qaReportId,
        topic: slotTopic,
      });
      const awaitingApproval = mode === "ASSISTED" || mode === "MANUAL" || mode === "OBSERVE";
      slots.push({
        id: `slot-${randomUUID().slice(0, 8)}`,
        topic: slotTopic,
        niche,
        language,
        durationTargetSec,
        studioMode: studioModeFor(mode),
        awaitingApproval,
        diversity,
        quality,
        evidence: [...diversity.evidence, ...quality.evidence],
      });
    }

    return {
      id: `plan-${randomUUID().slice(0, 8)}`,
      createdAt: new Date().toISOString(),
      mode,
      dailyTarget: policy.dailyTarget,
      dailyTargetIsClaim: false,
      slots,
      opsPaused,
      emergencyStopped,
      honestyNote:
        "Planner emits briefs for M26 MasterOrchestrator — does not duplicate orchestration; dailyTarget is not a sustained capacity claim",
      spendCents: 0,
      fabricatedMetrics: false,
    };
  }
}

export const autonomousProductionPlanner = new AutonomousProductionPlanner();
