/**
 * Analysis job history — append-only JSON files under outputs/analysis/.
 * Re-runs create new job ids; never overwrite prior completed reports.
 */
import fs from "node:fs";
import path from "node:path";
import { randomUUID } from "node:crypto";
import type { AnalysisJobRecord, LearningMemoryEntry } from "./types.js";
import { ANALYSIS_ENGINE_VERSION, ANALYSIS_PROMPT_VERSION } from "./types.js";
// ENGINE/PROMPT versions bumped in M15.3.1 calibration

function rootDir(): string {
  return path.resolve(process.cwd(), "outputs", "analysis");
}

function jobsDir(): string {
  return path.join(rootDir(), "jobs");
}

function memoryPath(): string {
  return path.join(rootDir(), "learning_memory.json");
}

function experimentsPath(): string {
  return path.join(rootDir(), "experiments.json");
}

export function ensureAnalysisDirs(): void {
  fs.mkdirSync(jobsDir(), { recursive: true });
}

export function newAnalysisJobId(): string {
  return `analysis-${Date.now()}-${randomUUID().slice(0, 8)}`;
}

export function jobPath(id: string): string {
  return path.join(jobsDir(), `${id}.json`);
}

export function saveJob(job: AnalysisJobRecord): void {
  ensureAnalysisDirs();
  const p = jobPath(job.id);
  // Never overwrite a completed job with a different id collision; same id updates in place during run only.
  const tmp = `${p}.${process.pid}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(job, null, 2), "utf8");
  fs.renameSync(tmp, p);
}

export function loadJob(id: string): AnalysisJobRecord | null {
  const p = jobPath(id);
  if (!fs.existsSync(p)) return null;
  try {
    return JSON.parse(fs.readFileSync(p, "utf8")) as AnalysisJobRecord;
  } catch {
    return null;
  }
}

export function listJobs(limit = 40): AnalysisJobRecord[] {
  ensureAnalysisDirs();
  const lim =
    typeof limit === "number" && Number.isFinite(limit) && limit > 0 ? Math.floor(limit) : 40;
  const files = fs
    .readdirSync(jobsDir())
    .filter((f) => f.endsWith(".json"))
    .sort()
    .reverse()
    .slice(0, lim);
  const out: AnalysisJobRecord[] = [];
  for (const f of files) {
    try {
      out.push(JSON.parse(fs.readFileSync(path.join(jobsDir(), f), "utf8")) as AnalysisJobRecord);
    } catch {
      /* skip corrupt */
    }
  }
  return out;
}

export function loadLearningMemory(): LearningMemoryEntry[] {
  ensureAnalysisDirs();
  if (!fs.existsSync(memoryPath())) return [];
  try {
    const raw = JSON.parse(fs.readFileSync(memoryPath(), "utf8")) as LearningMemoryEntry[];
    return Array.isArray(raw) ? raw : [];
  } catch {
    return [];
  }
}

export function appendLearningMemory(entries: LearningMemoryEntry[]): void {
  if (!entries.length) return;
  ensureAnalysisDirs();
  const cur = loadLearningMemory();
  const next = [...entries, ...cur].slice(0, 500);
  fs.writeFileSync(memoryPath(), JSON.stringify(next, null, 2), "utf8");
}

export function loadExperimentsFile(): unknown[] {
  ensureAnalysisDirs();
  if (!fs.existsSync(experimentsPath())) return [];
  try {
    const raw = JSON.parse(fs.readFileSync(experimentsPath(), "utf8"));
    return Array.isArray(raw) ? raw : [];
  } catch {
    return [];
  }
}

export function saveExperimentsFile(rows: unknown[]): void {
  ensureAnalysisDirs();
  fs.writeFileSync(experimentsPath(), JSON.stringify(rows, null, 2), "utf8");
}

export function emptyJobSkeleton(partial: Partial<AnalysisJobRecord> & { id: string; mode: AnalysisJobRecord["mode"] }): AnalysisJobRecord {
  const now = new Date().toISOString();
  return {
    id: partial.id,
    status: partial.status || "pending",
    mode: partial.mode,
    createdAt: partial.createdAt || now,
    updatedAt: now,
    engineVersion: ANALYSIS_ENGINE_VERSION,
    promptVersion: ANALYSIS_PROMPT_VERSION,
    modules: [],
    scores: {
      technical: null,
      editorial: null,
      fact: null,
      heuristicRetention: null,
      realPerformance: null,
      disclaimer:
        "Separate TECHNICAL / EDITORIAL / FACT / HEURISTIC retention / REAL PERFORMANCE scores. Heuristic ≠ watch time.",
    },
    recommendations: [],
    performance: {
      connected: false,
      status: "NOT_CONNECTED",
      source: "none",
      note: "No real performance metrics imported or entered.",
    },
    learning: [],
    demo: !!partial.demo,
    videoJobId: partial.videoJobId,
    workDir: partial.workDir,
    topic: partial.topic,
    language: partial.language,
    tenantUserId: partial.tenantUserId,
    historyParentId: partial.historyParentId,
  };
}
