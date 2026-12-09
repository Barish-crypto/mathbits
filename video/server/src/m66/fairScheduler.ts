/**
 * M6.6 Phases E & F — Fair Multi-Job Scheduler & Global Concurrency Defaults.
 *
 * Supports FIFO, PRIORITY, FAIR_SHARE, RESOURCE_AWARE, and DEADLINE_AWARE
 * scheduling with starvation-preventing priority aging and explainable decisions.
 */
import crypto from "node:crypto";
import { measureHostResources } from "../m6/resourceScheduler.js";
import type { M6JobPriority } from "../m6/types.js";
import type {
  GlobalConcurrencyLimits,
  JobExecutionContext,
  M66SchedulerDecision,
  M66SchedulingPolicy,
  MultiJobPolicy,
  PerJobResourceBudget,
} from "./types.js";

const PRIORITY_WEIGHT: Record<M6JobPriority, number> = {
  urgent: 4,
  high: 3,
  normal: 2,
  low: 1,
};

/**
 * Computes conservative, host-measured safe concurrency limits.
 * Never claims GPU workers when host is CPU-only (`gpuAvailable === false`).
 */
export function computeSafeGlobalConcurrencyLimits(
  overrides?: Partial<GlobalConcurrencyLimits>
): GlobalConcurrencyLimits {
  const host = measureHostResources();
  const safeJobs = Math.max(1, Math.min(4, Math.floor(host.cpuCores / 2)));
  const safeRenders = host.cpuCores >= 8 && host.freeRamMb >= 4096 ? 2 : 1;
  const safeCpu = Math.max(2, Math.min(8, host.cpuCores));
  return {
    active_jobs: overrides?.active_jobs ?? safeJobs,
    active_workflows: overrides?.active_workflows ?? safeJobs,
    workflow_nodes: overrides?.workflow_nodes ?? Math.max(2, safeJobs * 2),
    research_workers: overrides?.research_workers ?? Math.max(2, safeJobs),
    ai_agent_workers: overrides?.ai_agent_workers ?? Math.max(2, safeJobs),
    cpu_workers: overrides?.cpu_workers ?? safeCpu,
    gpu_workers: overrides?.gpu_workers ?? (host.gpuAvailable ? 1 : 0),
    render_workers: overrides?.render_workers ?? safeRenders,
    audio_workers: overrides?.audio_workers ?? Math.max(1, safeRenders),
    model_inference_workers: overrides?.model_inference_workers ?? Math.max(1, Math.min(2, safeJobs)),
  };
}

export function defaultPerJobBudget(overrides?: Partial<PerJobResourceBudget>): PerJobResourceBudget {
  return {
    max_cpu_units: overrides?.max_cpu_units ?? 4,
    max_ram_mb: overrides?.max_ram_mb ?? 1024,
    max_vram_mb: overrides?.max_vram_mb ?? 0,
    max_render_workers: overrides?.max_render_workers ?? 1,
    max_parallel_nodes: overrides?.max_parallel_nodes ?? 2,
  };
}

export function defaultMultiJobPolicy(overrides?: Partial<MultiJobPolicy>): MultiJobPolicy {
  const limits = computeSafeGlobalConcurrencyLimits();
  return {
    max_active_jobs: overrides?.max_active_jobs ?? limits.active_jobs,
    max_queued_jobs: overrides?.max_queued_jobs ?? 32,
    max_workflows_per_job: overrides?.max_workflows_per_job ?? 1,
    max_parallel_nodes_per_job: overrides?.max_parallel_nodes_per_job ?? 2,
    max_global_workers: overrides?.max_global_workers ?? limits.cpu_workers,
    per_job_resource_budget: defaultPerJobBudget(overrides?.per_job_resource_budget),
    priority_policy: overrides?.priority_policy ?? "FAIR_SHARE",
    fairness_policy: overrides?.fairness_policy ?? "TENANT_FAIR",
    failure_isolation_policy: overrides?.failure_isolation_policy ?? "CONTINUE_OTHER_JOBS",
    aging_seconds_per_boost: overrides?.aging_seconds_per_boost ?? 20,
  };
}

export interface RankCandidateInput {
  candidates: JobExecutionContext[];
  policy: M66SchedulingPolicy;
  agingSecondsPerBoost: number;
  activeJobsByOwner: Record<string, number>;
  availableRamMb: number;
  availableCpuUnits: number;
  nowMs?: number;
}

export interface RankedCandidate {
  job: JobExecutionContext;
  decision: M66SchedulerDecision;
}

/**
 * Ranks queued/waiting jobs under the chosen scheduling policy with
 * starvation-preventing priority aging and human-readable explanations.
 */
export function rankQueuedJobs(input: RankCandidateInput): RankedCandidate[] {
  const now = input.nowMs ?? Date.now();
  const agingDivisorMs = Math.max(1, input.agingSecondsPerBoost) * 1000;

  const ranked = input.candidates.map((job) => {
    const createdMs = Date.parse(job.created_at) || now;
    const waitMs = Math.max(0, now - createdMs);
    const baseWeight = PRIORITY_WEIGHT[job.priority] ?? 2;
    const agingBoost = Number((waitMs / agingDivisorMs).toFixed(3));
    const activeForOwner = input.activeJobsByOwner[job.owner_id] ?? 0;
    const fairnessPenalty =
      input.policy === "FAIR_SHARE"
        ? Number((activeForOwner * 1.5).toFixed(3))
        : Number((activeForOwner * 0.25).toFixed(3));

    let effectiveScore = 0;
    let explanation = "";

    switch (input.policy) {
      case "FIFO": {
        effectiveScore = Number((waitMs / 1000).toFixed(3));
        explanation = `FIFO order: waited ${Math.round(waitMs)}ms (created ${job.created_at})`;
        break;
      }
      case "PRIORITY": {
        effectiveScore = Number((baseWeight + agingBoost).toFixed(3));
        explanation = `PRIORITY (${job.priority}=${baseWeight}) + aging (+${agingBoost} after ${Math.round(waitMs)}ms wait)`;
        break;
      }
      case "FAIR_SHARE": {
        effectiveScore = Number((baseWeight + agingBoost - fairnessPenalty).toFixed(3));
        explanation = `FAIR_SHARE: base=${baseWeight} + aging=${agingBoost} - owner_active_penalty=${fairnessPenalty} (active=${activeForOwner})`;
        break;
      }
      case "RESOURCE_AWARE": {
        const fitsRam = job.resource_budget.max_ram_mb <= input.availableRamMb;
        const fitsCpu = job.resource_budget.max_cpu_units <= input.availableCpuUnits;
        const fitBonus = fitsRam && fitsCpu ? 3.0 : -5.0;
        const sizePenalty = Number((job.resource_budget.max_ram_mb / 2048).toFixed(3));
        effectiveScore = Number((baseWeight + agingBoost + fitBonus - sizePenalty).toFixed(3));
        explanation = `RESOURCE_AWARE: fits=(cpu:${fitsCpu},ram:${fitsRam}), size_penalty=${sizePenalty}, aging=${agingBoost}`;
        break;
      }
      case "DEADLINE_AWARE": {
        let urgencyBonus = 0;
        if (job.deadline_at) {
          const remainingMs = Date.parse(job.deadline_at) - now;
          urgencyBonus = remainingMs <= 0 ? 10 : Number(Math.min(8, 60000 / Math.max(1000, remainingMs)).toFixed(3));
        }
        effectiveScore = Number((baseWeight + agingBoost + urgencyBonus).toFixed(3));
        explanation = `DEADLINE_AWARE: base=${baseWeight} + deadline_urgency=${urgencyBonus} + aging=${agingBoost}`;
        break;
      }
    }

    const decision: M66SchedulerDecision = {
      decision_id: `sdec-${Date.now()}-${crypto.randomBytes(3).toString("hex")}`,
      job_id: job.job_id,
      policy: input.policy,
      outcome: "SELECTED",
      effective_score: effectiveScore,
      base_priority_weight: baseWeight,
      aging_boost: agingBoost,
      fairness_penalty: fairnessPenalty,
      queue_wait_ms: waitMs,
      explanation,
      decided_at: new Date(now).toISOString(),
    };
    return { job, decision };
  });

  ranked.sort((a, b) => {
    if (b.decision.effective_score !== a.decision.effective_score) {
      return b.decision.effective_score - a.decision.effective_score;
    }
    return a.job.created_at.localeCompare(b.job.created_at);
  });

  return ranked;
}
