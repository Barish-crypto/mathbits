/**
 * ProductionPlanning — persistent DAG of responsibility-group nodes.
 * Owned functionally by ManagerAgent.
 */
import { randomUUID } from "node:crypto";
import { GROUP_OWNER_AGENT } from "./agentMapping.js";
import type {
  DagNode,
  ProductionDag,
  ResponsibilityGroup,
  StudioMode,
  UnderstoodRequest,
} from "./types.js";

const CORE_GROUPS: ResponsibilityGroup[] = [
  "research",
  "creative",
  "continuity",
  "rendering",
  "qa_recovery",
  "learning",
];

function nodeId(group: ResponsibilityGroup): string {
  return `node-${group}`;
}

export class ProductionPlanning {
  /** Build a persistent DAG for one production episode. */
  plan(opts: {
    request: UnderstoodRequest;
    mode: StudioMode;
    includePublish?: boolean;
  }): ProductionDag {
    const now = new Date().toISOString();
    const groups = [...CORE_GROUPS];
    if (opts.includePublish) groups.push("publish");

    const nodes: DagNode[] = groups.map((group) => {
      const dependsOn =
        group === "research"
          ? []
          : group === "creative"
            ? [nodeId("research")]
            : group === "continuity"
              ? [nodeId("creative")]
              : group === "rendering"
                ? [nodeId("creative"), nodeId("continuity")]
                : group === "qa_recovery"
                  ? [nodeId("rendering")]
                  : group === "learning"
                    ? [nodeId("qa_recovery")]
                    : group === "publish"
                      ? [nodeId("qa_recovery")]
                      : [];

      return {
        id: nodeId(group),
        group,
        label: labelFor(group),
        dependsOn,
        status: "pending",
        ownerAgent: GROUP_OWNER_AGENT[group],
        evidence: [
          {
            source: "production_planning",
            detail: `Planned ${group} → ${GROUP_OWNER_AGENT[group]}`,
            status: "VERIFIED",
            at: now,
          },
        ],
      };
    });

    // MANUAL: all pending until explicit dispatch; ASSISTED marks ready after approval.
    if (opts.mode === "ASSISTED") {
      for (const n of nodes) {
        n.status = "awaiting_approval";
      }
    } else if (opts.mode === "AUTONOMOUS" || opts.mode === "BATCH" || opts.mode === "SERIES") {
      for (const n of nodes) {
        n.status = n.dependsOn.length === 0 ? "ready" : "pending";
      }
    } else {
      // MANUAL — plan only
      for (const n of nodes) {
        n.status = "pending";
      }
    }

    const edges = nodes.flatMap((n) => n.dependsOn.map((from) => ({ from, to: n.id })));

    return {
      id: `dag-${randomUUID().slice(0, 10)}`,
      createdAt: now,
      updatedAt: now,
      mode: opts.mode,
      nodes,
      edges,
      persistent: true,
    };
  }

  /** Recompute ready nodes from dependency completion (mutates dag). */
  refreshReady(dag: ProductionDag): ProductionDag {
    const byId = new Map(dag.nodes.map((n) => [n.id, n]));
    for (const n of dag.nodes) {
      if (n.status === "completed" || n.status === "failed" || n.status === "skipped") continue;
      if (n.status === "running" || n.status === "awaiting_approval" || n.status === "blocked") {
        continue;
      }
      const depsOk = n.dependsOn.every((d) => {
        const dep = byId.get(d);
        return dep && (dep.status === "completed" || dep.status === "skipped");
      });
      const depsFailed = n.dependsOn.some((d) => byId.get(d)?.status === "failed");
      if (depsFailed) {
        n.status = "blocked";
      } else if (depsOk) {
        n.status = "ready";
      } else {
        n.status = "pending";
      }
    }
    dag.updatedAt = new Date().toISOString();
    return dag;
  }
}

function labelFor(group: ResponsibilityGroup): string {
  switch (group) {
    case "research":
      return "Research (M22 Strategy)";
    case "creative":
      return "Creative (M21)";
    case "continuity":
      return "Continuity (M23)";
    case "rendering":
      return "Rendering (M24)";
    case "learning":
      return "Learning (M25)";
    case "qa_recovery":
      return "QA & Recovery (M20+M18)";
    case "publish":
      return "Publish (skipped on free path)";
    case "orchestrate":
      return "Orchestrate";
    case "metadata":
      return "Metadata";
    default:
      return group;
  }
}
