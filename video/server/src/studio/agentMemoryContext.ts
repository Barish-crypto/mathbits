/**
 * AgentMemoryContext — per-production memory / handoff context.
 */
import { randomUUID } from "node:crypto";
import type { EvidenceStatus, MemoryEntry, StudioProduction } from "./types.js";

export class AgentMemoryContext {
  set(
    production: StudioProduction,
    key: string,
    value: unknown,
    opts?: { source?: string; evidenceStatus?: EvidenceStatus }
  ): MemoryEntry {
    const entry: MemoryEntry = {
      id: `mem-${randomUUID().slice(0, 8)}`,
      at: new Date().toISOString(),
      key,
      value,
      source: opts?.source || "studio",
      evidenceStatus: opts?.evidenceStatus || "VERIFIED",
    };
    // Replace same key
    production.memory = production.memory.filter((m) => m.key !== key);
    production.memory.push(entry);
    if (production.memory.length > 200) {
      production.memory.splice(0, production.memory.length - 200);
    }
    return entry;
  }

  get<T = unknown>(production: StudioProduction, key: string): T | undefined {
    const hit = production.memory.find((m) => m.key === key);
    return hit ? (hit.value as T) : undefined;
  }

  snapshot(production: StudioProduction): Record<string, unknown> {
    const out: Record<string, unknown> = {};
    for (const m of production.memory) {
      out[m.key] = m.value;
    }
    return out;
  }
}
