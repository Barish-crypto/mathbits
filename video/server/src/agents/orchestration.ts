/**
 * Light orchestration helpers for the free-produce agent path.
 */
import {
  createCollaborationContext,
  recordHandoff,
  type CollaborationContext,
} from "./collaboration.js";
import { AGENT_CATALOG, expectedAgentCount } from "./agentRegistry.js";
import { assertZeroCostRouting, routeTableForAllAgents } from "./modelRouting.js";
import { recordAndPatch, type SelfImproveReport } from "./selfImprove.js";

export function beginOrchestration(seed: {
  jobId: string;
  workflowId: string;
  topic: string;
  language: string;
  mode: string;
  durationTargetSec: number;
}): {
  collab: CollaborationContext;
  routes: ReturnType<typeof routeTableForAllAgents>;
  agentCount: number;
} {
  assertZeroCostRouting();
  return {
    collab: createCollaborationContext(seed),
    routes: routeTableForAllAgents(),
    agentCount: expectedAgentCount(),
  };
}

export function markStageReady(
  collab: CollaborationContext,
  opts: {
    fromAgent: string;
    toAgent: string;
    key: string;
    payload?: unknown;
    skipped?: boolean;
    note?: string;
  }
): CollaborationContext {
  return recordHandoff(collab, {
    fromAgent: opts.fromAgent,
    toAgent: opts.toAgent,
    key: opts.key,
    status: opts.skipped ? "skipped" : "ready",
    payload: opts.payload,
    note: opts.note,
  });
}

export function applySelfImproveFromQa(opts: {
  jobId: string;
  qaPassed: boolean;
  results: Array<{ checkType?: string; details?: string; passed?: boolean }>;
}): SelfImproveReport | null {
  if (opts.qaPassed) return null;
  const fails = opts.results.filter((r) => r.passed === false);
  if (!fails.length) return null;
  return recordAndPatch({ jobId: opts.jobId, fails });
}

export function catalogStages(): string[] {
  return AGENT_CATALOG.map((a) => a.stage);
}
