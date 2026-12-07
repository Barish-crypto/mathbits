/**
 * Studio AgentReliability — track real success/fail rates from productions.
 * Does not invent metrics.
 */
import { loadReliability, saveReliability } from "./store.js";
import type { ReliabilitySnapshot, StudioProduction } from "./types.js";

export class AgentReliability {
  snapshot(): ReliabilitySnapshot {
    return loadReliability();
  }

  record(production: StudioProduction): ReliabilitySnapshot {
    const snap = loadReliability();
    const status = production.completion?.status || production.status;
    if (status === "completed") snap.productionsCompleted += 1;
    else if (status === "failed") snap.productionsFailed += 1;
    else if (status === "partial") snap.productionsPartial += 1;

    for (const n of production.dag.nodes) {
      const bucket = snap.nodeSuccessByGroup[n.group] || { ok: 0, fail: 0, skipped: 0 };
      if (n.status === "completed") bucket.ok += 1;
      else if (n.status === "failed" || n.status === "blocked") bucket.fail += 1;
      else if (n.status === "skipped") bucket.skipped += 1;
      snap.nodeSuccessByGroup[n.group] = bucket;
    }

    snap.fabricated = false;
    snap.honestyNote =
      "Counts increment only from persisted studio productions with real node statuses";
    saveReliability(snap);
    return snap;
  }
}
