/**
 * Persist studio productions under data/studio/.
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import type { ReliabilitySnapshot, StudioBatchResult, StudioProduction } from "./types.js";

const HERE = path.dirname(fileURLToPath(import.meta.url));
export const STUDIO_DATA_ROOT = path.resolve(HERE, "../../data/studio");

function ensureDir(d: string): void {
  fs.mkdirSync(d, { recursive: true });
}

export function productionsDir(): string {
  const d = path.join(STUDIO_DATA_ROOT, "productions");
  ensureDir(d);
  return d;
}

export function batchesDir(): string {
  const d = path.join(STUDIO_DATA_ROOT, "batches");
  ensureDir(d);
  return d;
}

function reliabilityPath(): string {
  ensureDir(STUDIO_DATA_ROOT);
  return path.join(STUDIO_DATA_ROOT, "reliability.json");
}

export function saveProduction(prod: StudioProduction): string {
  const out = path.join(productionsDir(), `${prod.id}.json`);
  fs.writeFileSync(out, JSON.stringify(prod, null, 2), "utf8");
  const indexPath = path.join(productionsDir(), "index.json");
  let index: Array<{
    id: string;
    createdAt: string;
    topic: string;
    mode: string;
    status: string;
  }> = [];
  if (fs.existsSync(indexPath)) {
    try {
      index = JSON.parse(fs.readFileSync(indexPath, "utf8")) as typeof index;
    } catch {
      index = [];
    }
  }
  index = [
    {
      id: prod.id,
      createdAt: prod.createdAt,
      topic: prod.request.normalizedTopic,
      mode: prod.mode,
      status: prod.status,
    },
    ...index.filter((x) => x.id !== prod.id),
  ].slice(0, 200);
  fs.writeFileSync(indexPath, JSON.stringify(index, null, 2), "utf8");
  return out;
}

export function loadProduction(id: string): StudioProduction | null {
  const p = path.join(productionsDir(), `${id}.json`);
  if (!fs.existsSync(p)) return null;
  try {
    return JSON.parse(fs.readFileSync(p, "utf8")) as StudioProduction;
  } catch {
    return null;
  }
}

export function listProductions(limit = 40): Array<{
  id: string;
  createdAt: string;
  topic: string;
  mode: string;
  status: string;
}> {
  const indexPath = path.join(productionsDir(), "index.json");
  if (!fs.existsSync(indexPath)) return [];
  try {
    const index = JSON.parse(fs.readFileSync(indexPath, "utf8")) as Array<{
      id: string;
      createdAt: string;
      topic: string;
      mode: string;
      status: string;
    }>;
    return index.slice(0, limit);
  } catch {
    return [];
  }
}

export function saveBatch(batch: StudioBatchResult): string {
  const out = path.join(batchesDir(), `${batch.id}.json`);
  fs.writeFileSync(out, JSON.stringify(batch, null, 2), "utf8");
  return out;
}

export function loadBatch(id: string): StudioBatchResult | null {
  const p = path.join(batchesDir(), `${id}.json`);
  if (!fs.existsSync(p)) return null;
  try {
    return JSON.parse(fs.readFileSync(p, "utf8")) as StudioBatchResult;
  } catch {
    return null;
  }
}

export function loadReliability(): ReliabilitySnapshot {
  const p = reliabilityPath();
  if (!fs.existsSync(p)) {
    return {
      productionsCompleted: 0,
      productionsFailed: 0,
      productionsPartial: 0,
      nodeSuccessByGroup: {},
      fabricated: false,
      honestyNote: "No studio productions recorded yet — counts are real zeros, not estimates",
    };
  }
  try {
    return JSON.parse(fs.readFileSync(p, "utf8")) as ReliabilitySnapshot;
  } catch {
    return {
      productionsCompleted: 0,
      productionsFailed: 0,
      productionsPartial: 0,
      nodeSuccessByGroup: {},
      fabricated: false,
      honestyNote: "Reliability file unreadable — reset to zeros",
    };
  }
}

export function saveReliability(snap: ReliabilitySnapshot): void {
  fs.writeFileSync(reliabilityPath(), JSON.stringify(snap, null, 2), "utf8");
}
