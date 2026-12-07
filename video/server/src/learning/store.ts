/**
 * Persist learning packages + memory under data/learning/.
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import type { LearningMemoryEntry, LearningPackage, PromptVersionSnapshot } from "./types.js";

const HERE = path.dirname(fileURLToPath(import.meta.url));
export const LEARNING_DATA_ROOT = path.resolve(HERE, "../../data/learning");

function ensureDir(d: string): void {
  fs.mkdirSync(d, { recursive: true });
}

export function packagesDir(): string {
  const d = path.join(LEARNING_DATA_ROOT, "packages");
  ensureDir(d);
  return d;
}

function memoryPath(): string {
  ensureDir(LEARNING_DATA_ROOT);
  return path.join(LEARNING_DATA_ROOT, "learning_memory.json");
}

function promptOverridePath(): string {
  ensureDir(LEARNING_DATA_ROOT);
  return path.join(LEARNING_DATA_ROOT, "prompt_version_override.json");
}

export function savePackage(pkg: LearningPackage): string {
  const out = path.join(packagesDir(), `${pkg.id}.json`);
  fs.writeFileSync(out, JSON.stringify(pkg, null, 2), "utf8");
  const indexPath = path.join(packagesDir(), "index.json");
  let index: Array<{
    id: string;
    createdAt: string;
    topic: string;
    mode: string;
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
    },
    ...index.filter((x) => x.id !== pkg.id),
  ].slice(0, 200);
  fs.writeFileSync(indexPath, JSON.stringify(index, null, 2), "utf8");
  return out;
}

export function loadPackage(id: string): LearningPackage | null {
  const p = path.join(packagesDir(), `${id}.json`);
  if (!fs.existsSync(p)) return null;
  try {
    return JSON.parse(fs.readFileSync(p, "utf8")) as LearningPackage;
  } catch {
    return null;
  }
}

export function listPackages(limit = 40): Array<{
  id: string;
  createdAt: string;
  topic: string;
  mode: string;
}> {
  const indexPath = path.join(packagesDir(), "index.json");
  if (!fs.existsSync(indexPath)) return [];
  try {
    const index = JSON.parse(fs.readFileSync(indexPath, "utf8")) as Array<{
      id: string;
      createdAt: string;
      topic: string;
      mode: string;
    }>;
    return index.slice(0, Math.max(1, Math.min(limit, 200)));
  } catch {
    return [];
  }
}

export function loadLearningMemory(): LearningMemoryEntry[] {
  const p = memoryPath();
  if (!fs.existsSync(p)) return [];
  try {
    const raw = JSON.parse(fs.readFileSync(p, "utf8")) as LearningMemoryEntry[];
    return Array.isArray(raw) ? raw : [];
  } catch {
    return [];
  }
}

export function appendLearningMemory(entries: LearningMemoryEntry[]): void {
  if (!entries.length) return;
  const cur = loadLearningMemory();
  const next = [...entries, ...cur].slice(0, 500);
  fs.writeFileSync(memoryPath(), JSON.stringify(next, null, 2), "utf8");
}

export interface PromptOverrideState {
  activeVersion: string;
  previousVersion: string | null;
  updatedAt: string;
  reason: string;
}

export function loadPromptOverride(): PromptOverrideState | null {
  const p = promptOverridePath();
  if (!fs.existsSync(p)) return null;
  try {
    return JSON.parse(fs.readFileSync(p, "utf8")) as PromptOverrideState;
  } catch {
    return null;
  }
}

export function savePromptOverride(state: PromptOverrideState): void {
  fs.writeFileSync(promptOverridePath(), JSON.stringify(state, null, 2), "utf8");
}

export function clearPromptOverride(): void {
  const p = promptOverridePath();
  if (fs.existsSync(p)) fs.unlinkSync(p);
}

export function defaultPromptSnapshotNote(): string {
  return "Prompt templates only — no model weight training. Rollback selects a frozen historical template version.";
}

export function snapshotFromOverride(
  catalogActive: string,
  history: readonly string[],
  override: PromptOverrideState | null
): PromptVersionSnapshot {
  const active = override?.activeVersion || catalogActive;
  return {
    activeVersion: active,
    history: [...history],
    overriddenByLearning: !!override,
    rollbackAvailable: history.length > 1,
    previousVersion: override?.previousVersion ?? null,
    note: defaultPromptSnapshotNote(),
    modelWeightTraining: false,
  };
}
