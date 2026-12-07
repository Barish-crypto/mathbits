/**
 * ConflictResolution — resolve group conflicts; optional M18 heal.
 */
import { randomUUID } from "node:crypto";
import type { ConflictRecord, ResponsibilityGroup, StudioProduction } from "./types.js";
import { attemptStudioRecovery } from "./recoveryHooks.js";

export class ConflictResolution {
  detect(production: StudioProduction): ConflictRecord[] {
    const conflicts: ConflictRecord[] = [];
    const failed = production.dag.nodes.filter((n) => n.status === "failed");
    for (const n of failed) {
      conflicts.push({
        id: `cnf-${randomUUID().slice(0, 8)}`,
        at: new Date().toISOString(),
        code: "GROUP_FAILURE",
        description: `${n.group} failed: ${n.error || "unknown"}`,
        groups: [n.group],
        resolution: "pending",
        healAttempted: false,
        resolved: false,
      });
    }

    // Creative vs continuity package mismatch (both completed but memory disagrees)
    const creative = production.groupPackages.creative;
    const continuity = production.groupPackages.continuity;
    const memTopic = production.memory.find((m) => m.key === "angled_topic")?.value;
    if (creative && continuity && memTopic == null) {
      conflicts.push({
        id: `cnf-${randomUUID().slice(0, 8)}`,
        at: new Date().toISOString(),
        code: "MISSING_SHARED_TOPIC",
        description: "Creative and continuity packages exist without shared angled_topic memory",
        groups: ["creative", "continuity"],
        resolution: "pending",
        healAttempted: false,
        resolved: false,
      });
    }

    return conflicts;
  }

  async resolve(
    production: StudioProduction,
    opts?: { tryHeal?: boolean; jobId?: string }
  ): Promise<ConflictRecord[]> {
    const detected = this.detect(production);
    const resolved: ConflictRecord[] = [];

    for (const c of detected) {
      let healAttempted = false;
      let healAction: string | undefined;
      let resolution = "recorded_only";
      let isResolved = false;

      if (opts?.tryHeal && c.code === "GROUP_FAILURE") {
        healAttempted = true;
        const heal = await attemptStudioRecovery({
          trigger: "qa",
          jobId: opts.jobId,
          reason: c.description,
          productionId: production.id,
        });
        healAction = heal.action;
        resolution = heal.ok ? `heal:${heal.action}` : `heal_failed:${heal.action}`;
        isResolved = heal.ok;
      } else if (c.code === "MISSING_SHARED_TOPIC") {
        resolution = "require_angled_topic_memory";
        isResolved = false;
      } else {
        resolution = "await_manual_or_retry";
        isResolved = false;
      }

      const record: ConflictRecord = {
        ...c,
        healAttempted,
        healAction,
        resolution,
        resolved: isResolved,
      };
      resolved.push(record);
      production.conflicts.push(record);
    }

    return resolved;
  }

  groupsInConflict(conflicts: ConflictRecord[]): ResponsibilityGroup[] {
    return [...new Set(conflicts.flatMap((c) => c.groups))];
  }
}
