/**
 * M6.8 — Universal Observability & Autonomous Recovery Engine Barrel & Shared Singleton.
 */
import path from "node:path";
import { getDb } from "../db/index.js";
import { getSharedM62WorkflowRuntime } from "../m62/index.js";
import { getSharedM64Registry } from "../m64/index.js";
import { getSharedM65Engine } from "../m65/index.js";
import { getSharedM66Engine } from "../m66/index.js";
import { getSharedM67Engine } from "../m67/index.js";
import { M68ObservabilityRecoveryService, defaultM68LogDir } from "./service.js";

export * from "./types.js";
export * from "./telemetryStore.js";
export * from "./metricsCollector.js";
export * from "./healthMonitor.js";
export * from "./incidentRca.js";
export * from "./resourceProtector.js";
export * from "./recoveryEngine.js";
export * from "./service.js";

let sharedM68Service: M68ObservabilityRecoveryService | null = null;

export function getSharedM68Service(): M68ObservabilityRecoveryService {
  if (!sharedM68Service) {
    const db = getDb(process.env.DATABASE_PATH || "./data/reel_factory.db");
    const m62 = getSharedM62WorkflowRuntime();
    sharedM68Service = new M68ObservabilityRecoveryService({
      db,
      logDir: defaultM68LogDir(),
      storageRootDir: path.resolve(process.cwd(), "outputs"),
      controlPlane: m62.controlPlane,
      workflowEngine: m62.engine,
      scheduler: m62.scheduler,
      artifactRegistry: getSharedM64Registry(),
      traceabilityEngine: getSharedM65Engine(),
      multiJobEngine: getSharedM66Engine(),
      templateEngine: getSharedM67Engine(),
    });
  }
  return sharedM68Service;
}
