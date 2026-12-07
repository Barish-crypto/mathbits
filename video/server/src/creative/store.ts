/**
 * Persist creative packages under data/creative/.
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import type { CreativePackage } from "./types.js";

const HERE = path.dirname(fileURLToPath(import.meta.url));
export const CREATIVE_DATA_ROOT = path.resolve(HERE, "../../data/creative");

function ensureDir(d: string): void {
  fs.mkdirSync(d, { recursive: true });
}

export function packagesDir(): string {
  const d = path.join(CREATIVE_DATA_ROOT, "packages");
  ensureDir(d);
  return d;
}

export function savePackage(pkg: CreativePackage): string {
  const out = path.join(packagesDir(), `${pkg.id}.json`);
  fs.writeFileSync(out, JSON.stringify(pkg, null, 2), "utf8");
  const indexPath = path.join(packagesDir(), "index.json");
  let index: Array<{
    id: string;
    createdAt: string;
    topic: string;
    genre: string;
    method: string;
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
      id: pkg.id,
      createdAt: pkg.createdAt,
      topic: pkg.brief.topic,
      genre: pkg.brief.genre,
      method: pkg.adaptivePlan.method,
    },
    ...index.filter((x) => x.id !== pkg.id),
  ].slice(0, 200);
  fs.writeFileSync(indexPath, JSON.stringify(index, null, 2), "utf8");
  return out;
}

export function loadPackage(id: string): CreativePackage | null {
  const p = path.join(packagesDir(), `${id}.json`);
  if (!fs.existsSync(p)) return null;
  try {
    return JSON.parse(fs.readFileSync(p, "utf8")) as CreativePackage;
  } catch {
    return null;
  }
}

export function listPackages(limit = 40): Array<{
  id: string;
  createdAt: string;
  topic: string;
  genre: string;
  method: string;
}> {
  const indexPath = path.join(packagesDir(), "index.json");
  if (!fs.existsSync(indexPath)) return [];
  try {
    const index = JSON.parse(fs.readFileSync(indexPath, "utf8")) as Array<{
      id: string;
      createdAt: string;
      topic: string;
      genre: string;
      method: string;
    }>;
    return index.slice(0, Math.max(1, Math.min(limit, 200)));
  } catch {
    return [];
  }
}
