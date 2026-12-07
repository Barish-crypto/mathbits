/**
 * Persist BI packages under data/business_intelligence/.
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import type { BiPackage } from "./types.js";

const HERE = path.dirname(fileURLToPath(import.meta.url));
export const BI_DATA_ROOT = path.resolve(HERE, "../../data/business_intelligence");

function ensureDir(d: string): void {
  fs.mkdirSync(d, { recursive: true });
}

export function packagesDir(): string {
  const d = path.join(BI_DATA_ROOT, "packages");
  ensureDir(d);
  return d;
}

export function savePackage(pkg: BiPackage): string {
  const out = path.join(packagesDir(), `${pkg.id}.json`);
  fs.writeFileSync(out, JSON.stringify(pkg, null, 2), "utf8");
  const indexPath = path.join(packagesDir(), "index.json");
  let index: Array<{ id: string; createdAt: string; topic?: string; fixture?: boolean }> = [];
  if (fs.existsSync(indexPath)) {
    try {
      index = JSON.parse(fs.readFileSync(indexPath, "utf8")) as typeof index;
    } catch {
      index = [];
    }
  }
  index = [
    {
      id: pkg.id,
      createdAt: pkg.createdAt,
      topic: pkg.topic,
      fixture: pkg.fixture,
    },
    ...index.filter((x) => x.id !== pkg.id),
  ].slice(0, 200);
  fs.writeFileSync(indexPath, JSON.stringify(index, null, 2), "utf8");
  return out;
}

export function loadPackage(id: string): BiPackage | null {
  const p = path.join(packagesDir(), `${id}.json`);
  if (!fs.existsSync(p)) return null;
  try {
    return JSON.parse(fs.readFileSync(p, "utf8")) as BiPackage;
  } catch {
    return null;
  }
}

export function listPackages(limit = 40): Array<{
  id: string;
  createdAt: string;
  topic?: string;
  fixture?: boolean;
}> {
  const indexPath = path.join(packagesDir(), "index.json");
  if (!fs.existsSync(indexPath)) return [];
  try {
    const index = JSON.parse(fs.readFileSync(indexPath, "utf8")) as Array<{
      id: string;
      createdAt: string;
      topic?: string;
      fixture?: boolean;
    }>;
    const n =
      typeof limit === "number" && Number.isFinite(limit) && limit > 0 ? Math.floor(limit) : 40;
    return index.slice(0, n);
  } catch {
    return [];
  }
}
