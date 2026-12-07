/**
 * Persist Production QA reports + evidence indexes under data/production_qa/.
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import type { ProductionQaReport } from "./types.js";
import { ensureDir } from "./helpers.js";

const HERE = path.dirname(fileURLToPath(import.meta.url));
export const PRODUCTION_QA_DATA_ROOT = path.resolve(HERE, "../../data/production_qa");

export function reportsDir(): string {
  const d = path.join(PRODUCTION_QA_DATA_ROOT, "reports");
  ensureDir(d);
  return d;
}

export function evidenceDir(reportId: string): string {
  const d = path.join(PRODUCTION_QA_DATA_ROOT, "evidence", reportId);
  ensureDir(d);
  return d;
}

export function fixturesDir(): string {
  const d = path.join(PRODUCTION_QA_DATA_ROOT, "fixtures");
  ensureDir(d);
  return d;
}

export function saveReport(report: ProductionQaReport): string {
  const out = path.join(reportsDir(), `${report.id}.json`);
  fs.writeFileSync(out, JSON.stringify(report, null, 2), "utf8");
  const indexPath = path.join(reportsDir(), "index.json");
  let index: Array<{ id: string; createdAt: string; overallStatus: string; videoPath?: string }> = [];
  if (fs.existsSync(indexPath)) {
    try {
      index = JSON.parse(fs.readFileSync(indexPath, "utf8")) as typeof index;
    } catch {
      index = [];
    }
  }
  index = [
    {
      id: report.id,
      createdAt: report.createdAt,
      overallStatus: report.overallStatus,
      videoPath: report.videoPath,
    },
    ...index.filter((x) => x.id !== report.id),
  ].slice(0, 200);
  fs.writeFileSync(indexPath, JSON.stringify(index, null, 2), "utf8");
  return out;
}

export function loadReport(id: string): ProductionQaReport | null {
  const p = path.join(reportsDir(), `${id}.json`);
  if (!fs.existsSync(p)) return null;
  try {
    return JSON.parse(fs.readFileSync(p, "utf8")) as ProductionQaReport;
  } catch {
    return null;
  }
}

export function listReports(limit = 40): Array<{
  id: string;
  createdAt: string;
  overallStatus: string;
  videoPath?: string;
}> {
  const indexPath = path.join(reportsDir(), "index.json");
  if (!fs.existsSync(indexPath)) return [];
  try {
    const index = JSON.parse(fs.readFileSync(indexPath, "utf8")) as Array<{
      id: string;
      createdAt: string;
      overallStatus: string;
      videoPath?: string;
    }>;
    return index.slice(0, Math.max(1, Math.min(limit, 200)));
  } catch {
    return [];
  }
}
