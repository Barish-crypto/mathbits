/**
 * Research cache / versioned job persistence under data/research/.
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import type { ResearchJob } from "./types.js";

const HERE = path.dirname(fileURLToPath(import.meta.url));
export const RESEARCH_DATA_ROOT = path.resolve(HERE, "../../data/research");

function ensureDir(d: string): void {
  fs.mkdirSync(d, { recursive: true });
}

export function jobsDir(): string {
  const d = path.join(RESEARCH_DATA_ROOT, "jobs");
  ensureDir(d);
  return d;
}

export function saveResearchJob(job: ResearchJob): string {
  const out = path.join(jobsDir(), `${job.jobId}.json`);
  fs.writeFileSync(out, JSON.stringify(job, null, 2), "utf8");
  const indexPath = path.join(jobsDir(), "index.json");
  let index: Array<{ jobId: string; query: string; status: string; updatedAt: string }> = [];
  if (fs.existsSync(indexPath)) {
    try {
      index = JSON.parse(fs.readFileSync(indexPath, "utf8")) as typeof index;
    } catch {
      index = [];
    }
  }
  index = [
    { jobId: job.jobId, query: job.query, status: job.status, updatedAt: job.updatedAt },
    ...index.filter((x) => x.jobId !== job.jobId),
  ].slice(0, 200);
  fs.writeFileSync(indexPath, JSON.stringify(index, null, 2), "utf8");
  return out;
}

export function loadResearchJob(jobId: string): ResearchJob | null {
  const p = path.join(jobsDir(), `${jobId}.json`);
  if (!fs.existsSync(p)) return null;
  try {
    return JSON.parse(fs.readFileSync(p, "utf8")) as ResearchJob;
  } catch {
    return null;
  }
}

export function listResearchJobs(): Array<{
  jobId: string;
  query: string;
  status: string;
  updatedAt: string;
}> {
  const indexPath = path.join(jobsDir(), "index.json");
  if (!fs.existsSync(indexPath)) return [];
  try {
    return JSON.parse(fs.readFileSync(indexPath, "utf8")) as Array<{
      jobId: string;
      query: string;
      status: string;
      updatedAt: string;
    }>;
  } catch {
    return [];
  }
}

/** Cache is not permanently current — expose ages for UI. */
export function jobCacheAgeMs(job: ResearchJob, now = Date.now()): number {
  const t = Date.parse(job.updatedAt);
  return Number.isFinite(t) ? Math.max(0, now - t) : 0;
}
