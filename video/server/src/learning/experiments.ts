/**
 * Learning experiments — IDs + controlled variables; never fake significance.
 */
import { randomUUID } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { LEARNING_DATA_ROOT } from "./store.js";
import type { LearningExperimentRecord, LearningExperimentVariant } from "./types.js";

function ensureDir(): void {
  fs.mkdirSync(LEARNING_DATA_ROOT, { recursive: true });
}

function experimentsPath(): string {
  ensureDir();
  return path.join(LEARNING_DATA_ROOT, "experiments.json");
}

function loadAll(): LearningExperimentRecord[] {
  const p = experimentsPath();
  if (!fs.existsSync(p)) return [];
  try {
    const raw = JSON.parse(fs.readFileSync(p, "utf8"));
    return Array.isArray(raw) ? (raw as LearningExperimentRecord[]) : [];
  } catch {
    return [];
  }
}

function saveAll(rows: LearningExperimentRecord[]): void {
  ensureDir();
  fs.writeFileSync(experimentsPath(), JSON.stringify(rows.slice(0, 200), null, 2), "utf8");
}

export function createLearningExperiment(input: {
  name: string;
  hypothesis: string;
  variants: Array<{ label: string; controlledVars: Record<string, string | number | boolean>; notes?: string }>;
  metricsSource?: "none" | "imported";
  promptVersion?: string;
}): LearningExperimentRecord {
  if (!input.variants || input.variants.length < 2) {
    throw new Error("Learning experiment requires at least 2 variants");
  }
  const variants: LearningExperimentVariant[] = input.variants.map((v) => ({
    id: `var-${randomUUID().slice(0, 8)}`,
    label: v.label,
    controlledVars: { ...v.controlledVars },
    notes: v.notes,
  }));
  const metricsSource = input.metricsSource || "none";
  const rec: LearningExperimentRecord = {
    id: `lexp-${randomUUID().slice(0, 8)}`,
    name: input.name,
    hypothesis: input.hypothesis,
    variants,
    createdAt: new Date().toISOString(),
    promptVersion: input.promptVersion,
    significance: metricsSource === "none" ? "NOT_APPLICABLE" : "INSUFFICIENT_DATA",
    significanceNote:
      metricsSource === "none"
        ? "No real performance metrics attached — significance not computed (never fabricated)."
        : "Metrics present but sample too small / no stats engine — INSUFFICIENT_DATA (no fake p-values).",
    metricsSource,
    fabricatedResults: false,
  };
  const all = loadAll();
  all.unshift(rec);
  saveAll(all);
  return rec;
}

export function listLearningExperiments(): LearningExperimentRecord[] {
  return loadAll();
}

export function suggestHookLearningExperiment(topic: string, promptVersion?: string): LearningExperimentRecord {
  return createLearningExperiment({
    name: `Learning hook A/B — ${topic.slice(0, 40)}`,
    hypothesis:
      "A concrete-pain hook outperforms a generic curiosity hook (to be validated with real imported metrics).",
    variants: [
      {
        label: "A",
        controlledVars: { hookStyle: "concrete_pain", topic },
        notes: "Concrete pain opener",
      },
      {
        label: "B",
        controlledVars: { hookStyle: "curiosity", topic },
        notes: "Curiosity opener",
      },
    ],
    metricsSource: "none",
    promptVersion,
  });
}
