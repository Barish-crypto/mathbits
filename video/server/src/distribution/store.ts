/**
 * Persist distribution packages / calendar under data/distribution/.
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import type { CalendarEntry, PublishApproval, VariantPackage } from "./types.js";

const HERE = path.dirname(fileURLToPath(import.meta.url));
export const DISTRIBUTION_DATA_ROOT = path.resolve(HERE, "../../data/distribution");

function ensureDir(d: string): void {
  fs.mkdirSync(d, { recursive: true });
}

export function packagesDir(): string {
  const d = path.join(DISTRIBUTION_DATA_ROOT, "packages");
  ensureDir(d);
  return d;
}

export function variantsMediaDir(packageId: string): string {
  const d = path.join(DISTRIBUTION_DATA_ROOT, "media", packageId);
  ensureDir(d);
  return d;
}

export function calendarDir(): string {
  const d = path.join(DISTRIBUTION_DATA_ROOT, "calendar");
  ensureDir(d);
  return d;
}

export function approvalsDir(): string {
  const d = path.join(DISTRIBUTION_DATA_ROOT, "approvals");
  ensureDir(d);
  return d;
}

export function savePackage(pkg: VariantPackage): string {
  const out = path.join(packagesDir(), `${pkg.id}.json`);
  fs.writeFileSync(out, JSON.stringify(pkg, null, 2), "utf8");
  const indexPath = path.join(packagesDir(), "index.json");
  let index: Array<{
    id: string;
    createdAt: string;
    topic: string;
    variantCount: number;
    sourceJobId?: string;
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
      topic: pkg.topic,
      variantCount: pkg.variants.length,
      sourceJobId: pkg.sourceJobId,
    },
    ...index.filter((x) => x.id !== pkg.id),
  ].slice(0, 200);
  fs.writeFileSync(indexPath, JSON.stringify(index, null, 2), "utf8");
  return out;
}

export function loadPackage(id: string): VariantPackage | null {
  const p = path.join(packagesDir(), `${id}.json`);
  if (!fs.existsSync(p)) return null;
  try {
    return JSON.parse(fs.readFileSync(p, "utf8")) as VariantPackage;
  } catch {
    return null;
  }
}

export function listPackages(limit = 40): Array<{
  id: string;
  createdAt: string;
  topic: string;
  variantCount: number;
  sourceJobId?: string;
}> {
  const indexPath = path.join(packagesDir(), "index.json");
  if (!fs.existsSync(indexPath)) return [];
  try {
    const index = JSON.parse(fs.readFileSync(indexPath, "utf8")) as Array<{
      id: string;
      createdAt: string;
      topic: string;
      variantCount: number;
      sourceJobId?: string;
    }>;
    const n =
      typeof limit === "number" && Number.isFinite(limit) && limit > 0 ? Math.floor(limit) : 40;
    return index.slice(0, n);
  } catch {
    return [];
  }
}

export function saveCalendarEntry(entry: CalendarEntry): string {
  const out = path.join(calendarDir(), `${entry.id}.json`);
  fs.writeFileSync(out, JSON.stringify(entry, null, 2), "utf8");
  const indexPath = path.join(calendarDir(), "index.json");
  let index: Array<{
    id: string;
    platform: string;
    scheduledAt: string;
    status: string;
    title: string;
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
      id: entry.id,
      platform: entry.platform,
      scheduledAt: entry.scheduledAt,
      status: entry.status,
      title: entry.title,
    },
    ...index.filter((x) => x.id !== entry.id),
  ].slice(0, 400);
  fs.writeFileSync(indexPath, JSON.stringify(index, null, 2), "utf8");
  return out;
}

export function loadCalendarEntry(id: string): CalendarEntry | null {
  const p = path.join(calendarDir(), `${id}.json`);
  if (!fs.existsSync(p)) return null;
  try {
    return JSON.parse(fs.readFileSync(p, "utf8")) as CalendarEntry;
  } catch {
    return null;
  }
}

export function listCalendarEntries(limit = 80): Array<{
  id: string;
  platform: string;
  scheduledAt: string;
  status: string;
  title: string;
}> {
  const indexPath = path.join(calendarDir(), "index.json");
  if (!fs.existsSync(indexPath)) return [];
  try {
    const index = JSON.parse(fs.readFileSync(indexPath, "utf8")) as Array<{
      id: string;
      platform: string;
      scheduledAt: string;
      status: string;
      title: string;
    }>;
    const n =
      typeof limit === "number" && Number.isFinite(limit) && limit > 0 ? Math.floor(limit) : 80;
    return index
      .slice()
      .sort((a, b) => String(a.scheduledAt).localeCompare(String(b.scheduledAt)))
      .slice(0, n);
  } catch {
    return [];
  }
}

export function saveApproval(approval: PublishApproval): string {
  const out = path.join(approvalsDir(), `${approval.id}.json`);
  fs.writeFileSync(out, JSON.stringify(approval, null, 2), "utf8");
  return out;
}

export function loadApproval(id: string): PublishApproval | null {
  const p = path.join(approvalsDir(), `${id}.json`);
  if (!fs.existsSync(p)) return null;
  try {
    return JSON.parse(fs.readFileSync(p, "utf8")) as PublishApproval;
  } catch {
    return null;
  }
}
