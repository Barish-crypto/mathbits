/**
 * Persist autopilot packages + policy under data/autopilot/.
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import type { AutopilotMode, AutopilotPackage } from "./types.js";
import { DEFAULT_DAILY_TARGET } from "./types.js";

const HERE = path.dirname(fileURLToPath(import.meta.url));
export const AUTOPILOT_DATA_ROOT = path.resolve(HERE, "../../data/autopilot");

function ensureDir(d: string): void {
  fs.mkdirSync(d, { recursive: true });
}

export function packagesDir(): string {
  const d = path.join(AUTOPILOT_DATA_ROOT, "packages");
  ensureDir(d);
  return d;
}

export interface PersistedPolicy {
  mode: AutopilotMode;
  dailyTarget: number;
  loopActive: boolean;
  updatedAt: string;
}

export function policyPath(): string {
  ensureDir(AUTOPILOT_DATA_ROOT);
  return path.join(AUTOPILOT_DATA_ROOT, "policy.json");
}

export function loadPolicy(): PersistedPolicy {
  const p = policyPath();
  if (!fs.existsSync(p)) {
    return {
      mode: "ASSISTED",
      dailyTarget: DEFAULT_DAILY_TARGET,
      loopActive: false,
      updatedAt: new Date().toISOString(),
    };
  }
  try {
    const raw = JSON.parse(fs.readFileSync(p, "utf8")) as Partial<PersistedPolicy>;
    const mode =
      raw.mode === "MANUAL" ||
      raw.mode === "ASSISTED" ||
      raw.mode === "AUTONOMOUS" ||
      raw.mode === "OBSERVE"
        ? raw.mode
        : "ASSISTED";
    const dailyTarget =
      typeof raw.dailyTarget === "number" &&
      Number.isFinite(raw.dailyTarget) &&
      raw.dailyTarget > 0
        ? Math.min(500, Math.floor(raw.dailyTarget))
        : DEFAULT_DAILY_TARGET;
    return {
      mode,
      dailyTarget,
      loopActive: Boolean(raw.loopActive),
      updatedAt: typeof raw.updatedAt === "string" ? raw.updatedAt : new Date().toISOString(),
    };
  } catch {
    return {
      mode: "ASSISTED",
      dailyTarget: DEFAULT_DAILY_TARGET,
      loopActive: false,
      updatedAt: new Date().toISOString(),
    };
  }
}

export function savePolicy(policy: PersistedPolicy): void {
  fs.writeFileSync(policyPath(), JSON.stringify(policy, null, 2), "utf8");
}

export function savePackage(pkg: AutopilotPackage): string {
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

export function loadPackage(id: string): AutopilotPackage | null {
  const p = path.join(packagesDir(), `${id}.json`);
  if (!fs.existsSync(p)) return null;
  try {
    return JSON.parse(fs.readFileSync(p, "utf8")) as AutopilotPackage;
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

export function recentTopics(limit = 40): string[] {
  const pkgs = listPackages(limit);
  const topics: string[] = [];
  for (const row of pkgs) {
    const full = loadPackage(row.id);
    const t = full?.topic || full?.tick?.plan?.slots?.[0]?.topic;
    if (t) topics.push(t);
  }
  return topics;
}
