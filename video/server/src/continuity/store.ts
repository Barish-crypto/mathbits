/**
 * Persist continuity packages under data/continuity/.
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import type { ContinuityPackage } from "./types.js";

const HERE = path.dirname(fileURLToPath(import.meta.url));
export const CONTINUITY_DATA_ROOT = path.resolve(HERE, "../../data/continuity");

function ensureDir(d: string): void {
  fs.mkdirSync(d, { recursive: true });
}

export function packagesDir(): string {
  const d = path.join(CONTINUITY_DATA_ROOT, "packages");
  ensureDir(d);
  return d;
}

export function savePackage(pkg: ContinuityPackage): string {
  const out = path.join(packagesDir(), `${pkg.id}.json`);
  fs.writeFileSync(out, JSON.stringify(pkg, null, 2), "utf8");
  const indexPath = path.join(packagesDir(), "index.json");
  let index: Array<{
    id: string;
    createdAt: string;
    topic: string;
    mode: string;
    characterCount: number;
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
      topic: pkg.seedTopic,
      mode: pkg.mode,
      characterCount: pkg.characters.length,
    },
    ...index.filter((x) => x.id !== pkg.id),
  ].slice(0, 200);
  fs.writeFileSync(indexPath, JSON.stringify(index, null, 2), "utf8");
  return out;
}

export function loadPackage(id: string): ContinuityPackage | null {
  const p = path.join(packagesDir(), `${id}.json`);
  if (!fs.existsSync(p)) return null;
  try {
    return JSON.parse(fs.readFileSync(p, "utf8")) as ContinuityPackage;
  } catch {
    return null;
  }
}

export function listPackages(limit = 40): Array<{
  id: string;
  createdAt: string;
  topic: string;
  mode: string;
  characterCount: number;
}> {
  const indexPath = path.join(packagesDir(), "index.json");
  if (!fs.existsSync(indexPath)) return [];
  try {
    const index = JSON.parse(fs.readFileSync(indexPath, "utf8")) as Array<{
      id: string;
      createdAt: string;
      topic: string;
      mode: string;
      characterCount: number;
    }>;
    return index.slice(0, Math.max(1, Math.min(limit, 200)));
  } catch {
    return [];
  }
}

export function loadRecentPackages(limit = 40): ContinuityPackage[] {
  return listPackages(limit)
    .map((s) => loadPackage(s.id))
    .filter((p): p is ContinuityPackage => !!p);
}
