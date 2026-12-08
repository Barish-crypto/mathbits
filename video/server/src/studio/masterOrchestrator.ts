/**
 * MasterOrchestrator — User Brief → understand → plan → dispatch → validate → complete.
 * Functionally owned by ManagerAgent — NOT a 13th BaseAgent.
 */
import { randomUUID } from "node:crypto";
import { assertStudioNoThirteenthAgent, studioAgentMappingRecord } from "./agentMapping.js";
import { RequestUnderstanding } from "./requestUnderstanding.js";
import { ProductionPlanning } from "./productionPlanning.js";
import { StudioAgentRegistry } from "./agentRegistry.js";
import { AgentDispatcher, type DispatchOptions } from "./agentDispatcher.js";
import { CommunicationBus } from "./communicationBus.js";
import { AgentMemoryContext } from "./agentMemoryContext.js";
import { ResultValidation } from "./resultValidation.js";
import { ConflictResolution } from "./conflictResolution.js";
import { ProductionCompletion } from "./productionCompletion.js";
import { AgentReliability } from "./agentReliability.js";
import { saveBatch, saveProduction } from "./store.js";
import {
  STUDIO_ENGINE_VERSION,
  STUDIO_PACKAGE_VERSION,
  type StudioBatchResult,
  type StudioMode,
  type StudioProduction,
  type UserBrief,
} from "./types.js";

const SECRET_LIKE =
  /(api[_-]?key|secret|password|token|authorization|bearer\s+[a-z0-9]|sk-[a-z0-9])/i;

export interface OrchestrateInput {
  brief: UserBrief;
  mode?: StudioMode;
  /** ASSISTED: set true to allow dispatch. */
  approve?: boolean;
  /** Existing production to resume / approve. */
  productionId?: string;
  dispatch?: DispatchOptions;
  jobId?: string;
  tryHeal?: boolean;
  persist?: boolean;
  /** BATCH/SERIES: override briefs list (defaults to count clones / numbered series). */
  briefs?: UserBrief[];
}

export class MasterOrchestrator {
  private understanding = new RequestUnderstanding();
  private planning = new ProductionPlanning();
  private registry = new StudioAgentRegistry();
  private dispatcher = new AgentDispatcher();
  private bus = new CommunicationBus();
  private memory = new AgentMemoryContext();
  private validation = new ResultValidation();
  private conflicts = new ConflictResolution();
  private completion = new ProductionCompletion();
  private reliability = new AgentReliability();

  assertNoSecrets(input: unknown): void {
    const raw = JSON.stringify(input ?? {});
    if (SECRET_LIKE.test(raw)) {
      throw new Error("Studio refused input that looks like it contains secrets");
    }
  }

  async orchestrate(input: OrchestrateInput): Promise<StudioProduction | StudioBatchResult> {
    assertStudioNoThirteenthAgent();
    this.assertNoSecrets(input);

    const mode: StudioMode = normalizeMode(input.mode);

    if (mode === "BATCH" || mode === "SERIES") {
      return this.runBatchOrSeries(input, mode);
    }

    return this.runOne(input, mode);
  }

  private async runOne(input: OrchestrateInput, mode: StudioMode): Promise<StudioProduction> {
    let production: StudioProduction;

    if (input.productionId) {
      const { loadProduction } = await import("./store.js");
      const existing = loadProduction(input.productionId);
      if (!existing) throw new Error(`Studio production not found: ${input.productionId}`);
      production = existing;
      if (input.approve) {
        production.approved = true;
        for (const n of production.dag.nodes) {
          if (n.status === "awaiting_approval" || n.status === "pending") {
            n.status = n.dependsOn.length === 0 ? "ready" : "pending";
          }
        }
        this.planning.refreshReady(production.dag);
      }
    } else {
      production = this.createProduction(input.brief, mode);
      if (input.approve) production.approved = true;
    }

    this.bus.publish(production, {
      fromGroup: "system",
      toGroup: "broadcast",
      kind: "orchestration_start",
      payload: { mode, agentCount: this.registry.count() },
    });
    this.memory.set(production, "mode", mode, { source: "MasterOrchestrator" });
    this.memory.set(production, "agent_count", this.registry.count(), {
      source: "StudioAgentRegistry",
    });

    if (mode === "MANUAL") {
      production.status = "planned";
      production.validation = this.validation.validate(production);
      production.completion = this.completion.complete(production, production.validation);
      production.updatedAt = new Date().toISOString();
      if (input.persist !== false) saveProduction(production);
      return production;
    }

    if (mode === "ASSISTED" && !production.approved) {
      production.status = "awaiting_approval";
      for (const n of production.dag.nodes) {
        if (n.status !== "completed") n.status = "awaiting_approval";
      }
      production.validation = this.validation.validate(production);
      production.completion = this.completion.complete(production, production.validation);
      production.updatedAt = new Date().toISOString();
      if (input.persist !== false) saveProduction(production);
      return production;
    }

    // AUTONOMOUS (and ASSISTED after approval)
    await this.dispatcher.dispatchReady(production, input.dispatch);
    await this.conflicts.resolve(production, {
      tryHeal: !!input.tryHeal,
      jobId: input.jobId,
    });

    production.status = "validating";
    production.validation = this.validation.validate(production);
    production.completion = this.completion.complete(production, production.validation, {
      learningPackageId: production.groupPackages.learning,
      qaReportId: production.groupPackages.qa_recovery,
    });
    production.status = production.completion.status;
    production.reliabilityDelta = this.reliability.record(production);
    production.updatedAt = new Date().toISOString();

    this.bus.publish(production, {
      fromGroup: "system",
      toGroup: "broadcast",
      kind: "orchestration_complete",
      payload: {
        status: production.status,
        verifiedPipeline: production.completion.verifiedPipeline,
        fabricatedStatus: false,
      },
    });

    if (input.persist !== false) saveProduction(production);
    return production;
  }

  private async runBatchOrSeries(
    input: OrchestrateInput,
    mode: "BATCH" | "SERIES"
  ): Promise<StudioBatchResult> {
    const base = input.brief;
    const count = Math.max(1, Math.min(20, base.count || input.briefs?.length || 1));
    const briefs: UserBrief[] =
      input.briefs && input.briefs.length
        ? input.briefs.slice(0, 20)
        : Array.from({ length: count }, (_, i) => ({
            ...base,
            topic:
              mode === "SERIES"
                ? `${base.topic} — episode ${i + 1}`
                : count > 1
                  ? `${base.topic} #${i + 1}`
                  : base.topic,
            seriesTitle: mode === "SERIES" ? base.seriesTitle || base.topic : base.seriesTitle,
            count: 1,
          }));

    const batchId = `${mode.toLowerCase()}-${randomUUID().slice(0, 10)}`;
    const productions: StudioProduction[] = [];

    // BATCH: parallel; SERIES: sequential
    if (mode === "BATCH") {
      const results = await Promise.all(
        briefs.map((brief, i) =>
          this.runOne(
            {
              brief,
              mode: "AUTONOMOUS",
              dispatch: input.dispatch,
              persist: input.persist,
              tryHeal: input.tryHeal,
              jobId: input.jobId,
            },
            "AUTONOMOUS"
          ).then((p) => {
            p.batchIndex = i;
            p.parentBatchId = batchId;
            p.mode = "BATCH";
            p.dag.mode = "BATCH";
            if (input.persist !== false) saveProduction(p);
            return p;
          })
        )
      );
      productions.push(...results);
    } else {
      for (let i = 0; i < briefs.length; i++) {
        const p = await this.runOne(
          {
            brief: briefs[i],
            mode: "AUTONOMOUS",
            dispatch: input.dispatch,
            persist: input.persist,
            tryHeal: input.tryHeal,
            jobId: input.jobId,
          },
          "AUTONOMOUS"
        );
        p.seriesIndex = i;
        p.parentBatchId = batchId;
        p.mode = "SERIES";
        p.dag.mode = "SERIES";
        if (input.persist !== false) saveProduction(p);
        productions.push(p);
      }
    }

    const batch: StudioBatchResult = {
      id: batchId,
      mode,
      createdAt: new Date().toISOString(),
      productions,
      spendCents: 0,
    };
    if (input.persist !== false) saveBatch(batch);
    return batch;
  }

  private createProduction(brief: UserBrief, mode: StudioMode): StudioProduction {
    const request = this.understanding.understand(brief);
    const dag = this.planning.plan({ request, mode, includePublish: false });
    const now = new Date().toISOString();
    return {
      id: `studio-${randomUUID().slice(0, 10)}`,
      engineVersion: STUDIO_ENGINE_VERSION,
      packageVersion: STUDIO_PACKAGE_VERSION,
      createdAt: now,
      updatedAt: now,
      mode,
      status: "understood",
      request,
      dag,
      messages: [],
      memory: [],
      validation: null,
      conflicts: [],
      completion: null,
      reliabilityDelta: null,
      agentMapping: studioAgentMappingRecord(),
      groupPackages: {},
      approved: false,
      limitations: [
        "Maps onto existing 9 pipeline agents — no 10th BaseAgent",
        "Publisher never auto-publishes to TikTok",
        "Rendering group uses cinematic plan-only unless free-produce encodes",
        "QA without videoPath is mocked=true — not production media truth",
        "$0 spend; no fabricated task status",
      ],
      spendCents: 0,
      tikTokAutoPublish: false,
      fabricatedStatus: false,
    };
  }
}

function normalizeMode(mode?: string): StudioMode {
  const m = String(mode || "AUTONOMOUS").toUpperCase();
  if (
    m === "MANUAL" ||
    m === "ASSISTED" ||
    m === "AUTONOMOUS" ||
    m === "BATCH" ||
    m === "SERIES"
  ) {
    return m;
  }
  return "AUTONOMOUS";
}
