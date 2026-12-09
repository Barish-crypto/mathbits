/**
 * M6.7.1 — M4 × M6 Unified Create Integration Barrel Exports & Shared Runtime.
 */
import { M671UnifiedCreateService, type M671ServiceOptions } from "./service.js";

export * from "./types.js";
export * from "./validation.js";
export * from "./m4Adapter.js";
export * from "./workflow.js";
export * from "./service.js";

let sharedM671Service: M671UnifiedCreateService | null = null;

export function getSharedM671Service(opts?: M671ServiceOptions): M671UnifiedCreateService {
  if (!sharedM671Service) {
    sharedM671Service = new M671UnifiedCreateService(opts);
  }
  return sharedM671Service;
}
