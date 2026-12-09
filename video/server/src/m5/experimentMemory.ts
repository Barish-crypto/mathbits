/**
 * M5 Phase I — Persistent, Versioned Experiment & Knowledge Memory.
 *
 * Append-only versioned storage (`outputs/m5/memory/experiments.json`):
 * - Never silently overwrites historical records.
 * - Failed experiments remain permanently preserved for failure-pattern analysis.
 * - Supports search, similar-topic matching, failure pattern extraction, and config reuse.
 */
import fs from "node:fs";
import path from "node:path";
import type { DomainId } from "../domains/types.js";
import type { M5ExperimentMemoryRecord } from "./types.js";

export class M5ExperimentMemoryStore {
  public readonly filePath: string;

  constructor(rootDir?: string) {
    const dir = path.join(rootDir ?? path.resolve(process.cwd(), "outputs", "m5"), "memory");
    fs.mkdirSync(dir, { recursive: true });
    this.filePath = path.join(dir, "experiments.json");
  }

  listAll(): M5ExperimentMemoryRecord[] {
    if (!fs.existsSync(this.filePath)) return [];
    try {
      return JSON.parse(fs.readFileSync(this.filePath, "utf8")) as M5ExperimentMemoryRecord[];
    } catch {
      return [];
    }
  }

  /**
   * Append a new immutable versioned experiment record. If an experimentId already
   * exists, creates memoryVersion = prev + 1 while keeping every prior revision intact.
   */
  record(entry: Omit<M5ExperimentMemoryRecord, "memoryVersion" | "recordedAt">): M5ExperimentMemoryRecord {
    const all = this.listAll();
    const prior = all.filter((e) => e.experimentId === entry.experimentId);
    const nextVer = prior.length > 0 ? Math.max(...prior.map((p) => p.memoryVersion)) + 1 : 1;
    const saved: M5ExperimentMemoryRecord = {
      ...entry,
      memoryVersion: nextVer,
      recordedAt: new Date().toISOString(),
    };
    all.push(saved);
    fs.writeFileSync(this.filePath, JSON.stringify(all, null, 2), "utf8");
    return saved;
  }

  search(query: { topicContains?: string; domainId?: DomainId; outcome?: M5ExperimentMemoryRecord["outcome"] }): M5ExperimentMemoryRecord[] {
    const q = query.topicContains?.toLowerCase().trim();
    return this.listAll().filter((rec) => {
      if (query.domainId && rec.domainId !== query.domainId) return false;
      if (query.outcome && rec.outcome !== query.outcome) return false;
      if (q && !rec.topic.toLowerCase().includes(q) && !(rec.conceptId ?? "").toLowerCase().includes(q)) return false;
      return true;
    });
  }

  findValidatedConfigForDomain(domainId: DomainId): Record<string, unknown> | null {
    const matches = this.listAll()
      .filter((r) => r.domainId === domainId && r.outcome === "SUCCESS" && r.qaVerdict === "PASS")
      .reverse();
    return matches[0]?.productionConfig ?? null;
  }

  getKnownFailurePatterns(): Array<{ failure: string; occurrences: number; jobIds: string[] }> {
    const map = new Map<string, Set<string>>();
    for (const rec of this.listAll()) {
      for (const f of rec.failures) {
        const set = map.get(f) ?? new Set<string>();
        set.add(rec.jobId);
        map.set(f, set);
      }
    }
    return Array.from(map.entries())
      .map(([failure, ids]) => ({ failure, occurrences: ids.size, jobIds: Array.from(ids) }))
      .sort((a, b) => b.occurrences - a.occurrences);
  }
}
