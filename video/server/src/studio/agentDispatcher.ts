/**
 * AgentDispatcher — mode-aware dispatch of responsibility groups onto M21–M25/M20 cores.
 * Never fabricates success; records real package ids or failures.
 */
import { CommunicationBus } from "./communicationBus.js";
import { AgentMemoryContext } from "./agentMemoryContext.js";
import { ProductionPlanning } from "./productionPlanning.js";
import type { DagNode, StudioProduction } from "./types.js";

export interface DispatchOptions {
  /** When true, skip live core invokes and mark skipped with UNAVAILABLE evidence. */
  dryRun?: boolean;
  learningMode?: "OBSERVE" | "RECOMMEND" | "GUARDED";
}

export class AgentDispatcher {
  private bus = new CommunicationBus();
  private memory = new AgentMemoryContext();
  private planning = new ProductionPlanning();

  async dispatchReady(production: StudioProduction, opts?: DispatchOptions): Promise<StudioProduction> {
    if (production.mode === "MANUAL") {
      this.bus.publish(production, {
        fromGroup: "system",
        toGroup: "broadcast",
        kind: "dispatch_skipped_manual",
        payload: { reason: "MANUAL mode plans only — no automatic dispatch" },
      });
      return production;
    }
    if (production.mode === "ASSISTED" && !production.approved) {
      this.bus.publish(production, {
        fromGroup: "system",
        toGroup: "broadcast",
        kind: "dispatch_awaiting_approval",
        payload: { reason: "ASSISTED requires approval before dispatch" },
      });
      for (const n of production.dag.nodes) {
        if (n.status !== "completed" && n.status !== "failed" && n.status !== "skipped") {
          n.status = "awaiting_approval";
        }
      }
      production.status = "awaiting_approval";
      return production;
    }

    production.status = "dispatching";
    this.planning.refreshReady(production.dag);

    // Topological waves: dispatch all currently ready, refresh, repeat.
    let guard = 0;
    while (guard++ < 20) {
      const ready = production.dag.nodes.filter((n) => n.status === "ready");
      if (!ready.length) break;
      for (const node of ready) {
        await this.dispatchNode(production, node, opts);
      }
      this.planning.refreshReady(production.dag);
    }

    return production;
  }

  private async dispatchNode(
    production: StudioProduction,
    node: DagNode,
    opts?: DispatchOptions
  ): Promise<void> {
    node.status = "running";
    node.startedAt = new Date().toISOString();
    this.bus.publish(production, {
      fromGroup: "orchestrate",
      toGroup: node.group,
      kind: "dispatch_start",
      payload: { nodeId: node.id, ownerAgent: node.ownerAgent },
    });

    if (opts?.dryRun) {
      node.status = "skipped";
      node.finishedAt = new Date().toISOString();
      node.evidence.push({
        source: "agent_dispatcher",
        detail: "dryRun — node skipped without fabricating success",
        status: "UNAVAILABLE",
        at: node.finishedAt,
      });
      return;
    }

    try {
      const packageId = await this.invokeGroup(production, node.group, opts);
      if (packageId) {
        node.packageId = packageId;
        production.groupPackages[node.group] = packageId;
        node.status = "completed";
        node.evidence.push({
          source: `group:${node.group}`,
          detail: `packageId=${packageId}`,
          status: "VERIFIED",
          at: new Date().toISOString(),
        });
        this.memory.set(production, `${node.group}_package_id`, packageId, {
          source: node.ownerAgent,
          evidenceStatus: "VERIFIED",
        });
      } else {
        node.status = "skipped";
        node.evidence.push({
          source: `group:${node.group}`,
          detail: "No package produced — marked skipped (not fabricated success)",
          status: "UNAVAILABLE",
          at: new Date().toISOString(),
        });
      }
    } catch (err) {
      node.status = "failed";
      node.error = err instanceof Error ? err.message : String(err);
      node.evidence.push({
        source: `group:${node.group}`,
        detail: node.error,
        status: "INSUFFICIENT_EVIDENCE",
        at: new Date().toISOString(),
      });
      this.bus.publish(production, {
        fromGroup: node.group,
        toGroup: "orchestrate",
        kind: "dispatch_failed",
        payload: { nodeId: node.id, error: node.error },
      });
    }

    node.finishedAt = new Date().toISOString();
    if (node.status === "completed") {
      this.bus.publish(production, {
        fromGroup: node.group,
        toGroup: "orchestrate",
        kind: "dispatch_completed",
        payload: { nodeId: node.id, packageId: node.packageId },
      });
    }
  }

  private async invokeGroup(
    production: StudioProduction,
    group: DagNode["group"],
    opts?: DispatchOptions
  ): Promise<string | null> {
    const topic = production.request.normalizedTopic;
    const language = production.request.language;
    const durationTargetSec = production.request.durationTargetSec;

    switch (group) {
      case "research": {
        const { ContentIntelligenceCore } = await import("../strategy/contentIntelligenceCore.js");
        const pkg = await new ContentIntelligenceCore().analyze({
          topic,
          language,
          category: production.request.niche,
          depth: "QUICK",
          persist: true,
        });
        this.memory.set(production, "angled_topic", pkg.seedTopic || topic, {
          source: "ResearchAgent",
        });
        return pkg.id;
      }
      case "creative": {
        const { IntelligentCreativeDirector } = await import(
          "../creative/intelligentCreativeDirector.js"
        );
        const pkg = await new IntelligentCreativeDirector().compose({
          topic,
          language,
          durationTargetSec,
          audience: production.request.niche,
          goal: production.request.goal,
          persist: true,
        });
        return pkg.id;
      }
      case "continuity": {
        const { ContinuityCore } = await import("../continuity/continuityCore.js");
        const pkg = await new ContinuityCore().resolve({
          topic,
          language,
          persist: true,
        });
        return pkg.id;
      }
      case "rendering": {
        const { CinematicRenderCore } = await import("../cinematic/cinematicRenderCore.js");
        const pkg = await new CinematicRenderCore().compose({
          topic,
          language,
          preset: "PREVIEW",
          executeRender: false,
          persist: true,
        });
        return pkg.id;
      }
      case "qa_recovery": {
        // Honest mocked QA when studio has no video path yet — never claim real media gates.
        const { ProductionQualityIntelligenceCore } = await import(
          "../productionQa/productionQualityIntelligenceCore.js"
        );
        const report = await new ProductionQualityIntelligenceCore().run({
          mocked: true,
          script: topic,
          expectedDurationSec: durationTargetSec,
          applySafeFixes: false,
        });
        return report.id;
      }
      case "learning": {
        const { runStudioLearningFeedback } = await import("./learningFeedbackHooks.js");
        const feedback = await runStudioLearningFeedback({
          topic,
          mode: opts?.learningMode || "OBSERVE",
          productionSuccess: null,
          strategyPackageId: production.groupPackages.research,
          creativePackageId: production.groupPackages.creative,
          continuityPackageId: production.groupPackages.continuity,
          cinematicPackageId: production.groupPackages.rendering,
          persist: true,
        });
        if (feedback.error && !feedback.learningPackageId) {
          throw new Error(feedback.error);
        }
        return feedback.learningPackageId;
      }
      case "publish": {
        // Never auto-publish
        return null;
      }
      default:
        return null;
    }
  }
}
