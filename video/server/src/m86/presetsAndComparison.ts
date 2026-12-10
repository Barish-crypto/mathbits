/**
 * M8.6 — Schema-Validated Experiment Presets & Provenance-Preserving Multi-Run Comparison
 */
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { M86ExperimentController } from "./controller.js";
import { getM86ModelSummary, validateM86ParameterPatch } from "./parameterRegistry.js";
import {
  M86_SCHEMA_VERSION,
  type M86ComparisonRunProvenance,
  type M86ExperimentPreset,
  type M86MultiRunComparison,
} from "./types.js";

export class M86PresetStore {
  private readonly filePath: string;
  private presets: M86ExperimentPreset[] = [];

  constructor(persistPath?: string) {
    this.filePath = persistPath ?? path.resolve(process.cwd(), "data", "m86_presets.json");
    try {
      if (fs.existsSync(this.filePath)) {
        const parsed = JSON.parse(fs.readFileSync(this.filePath, "utf8"));
        if (Array.isArray(parsed)) this.presets = parsed;
      }
    } catch {
      this.presets = [];
    }
  }

  private saveToDisk() {
    try {
      fs.mkdirSync(path.dirname(this.filePath), { recursive: true });
      fs.writeFileSync(this.filePath, JSON.stringify(this.presets.slice(0, 200), null, 2), "utf8");
    } catch {
      // Non-fatal safeguard
    }
  }

  public list(modelId?: string): M86ExperimentPreset[] {
    const src = modelId ? this.presets.filter((p) => p.modelId === modelId) : this.presets;
    return structuredClone(src);
  }

  public get(presetId: string): M86ExperimentPreset | undefined {
    const found = this.presets.find((p) => p.presetId === presetId);
    return found ? structuredClone(found) : undefined;
  }

  public savePreset(params: {
    name: string;
    description?: string;
    modelId: string;
    modelVersion?: string;
    parameters: Record<string, unknown>;
    seed?: number;
    confirmOverwrite?: boolean;
  }): M86ExperimentPreset {
    const model = getM86ModelSummary(params.modelId);
    if (!model) throw new Error(`Cannot save preset: unknown modelId "${params.modelId}".`);
    if (params.modelVersion && params.modelVersion !== model.modelVersion) {
      throw new Error(`Preset modelVersion "${params.modelVersion}" is incompatible with current modelVersion "${model.modelVersion}".`);
    }

    const defaults: Record<string, unknown> = {};
    for (const p of model.parameters) defaults[p.id] = p.defaultValue;
    const valid = validateM86ParameterPatch(model, defaults, params.parameters);
    if (!valid.ok) {
      throw new Error(`Preset validation failed against schema "${model.modelId}": ${valid.errors.join(" ")}`);
    }

    const cleanName = params.name.trim();
    if (!cleanName) throw new Error("Preset name must be non-empty.");

    const existingIdx = this.presets.findIndex((p) => p.name.toLowerCase() === cleanName.toLowerCase() && p.modelId === model.modelId);
    if (existingIdx !== -1 && !params.confirmOverwrite) {
      throw new Error(`Preset "${cleanName}" already exists for "${model.modelId}". Pass confirmOverwrite=true to overwrite.`);
    }

    const now = new Date().toISOString();
    const record: M86ExperimentPreset = {
      schemaVersion: M86_SCHEMA_VERSION,
      presetId: existingIdx !== -1 ? this.presets[existingIdx]!.presetId : `m86-preset-${crypto.randomBytes(5).toString("hex")}`,
      name: cleanName,
      description: params.description?.trim() || "",
      modelId: model.modelId,
      modelVersion: model.modelVersion,
      parameters: valid.merged,
      seed: params.seed,
      createdAt: existingIdx !== -1 ? this.presets[existingIdx]!.createdAt : now,
      updatedAt: now,
    };

    if (existingIdx !== -1) this.presets[existingIdx] = record;
    else this.presets.unshift(record);
    this.saveToDisk();
    return structuredClone(record);
  }

  public duplicatePreset(presetId: string, newName?: string): M86ExperimentPreset {
    const orig = this.get(presetId);
    if (!orig) throw new Error(`Preset "${presetId}" not found.`);
    return this.savePreset({
      name: newName?.trim() || `${orig.name} (Copy ${crypto.randomBytes(2).toString("hex")})`,
      description: orig.description,
      modelId: orig.modelId,
      modelVersion: orig.modelVersion,
      parameters: orig.parameters,
      seed: orig.seed,
    });
  }

  public exportPreset(presetId: string): string {
    const orig = this.get(presetId);
    if (!orig) throw new Error(`Preset "${presetId}" not found.`);
    return JSON.stringify(orig, null, 2);
  }

  public importPreset(rawJson: string, confirmOverwrite = false): M86ExperimentPreset {
    let parsed: Record<string, unknown>;
    try {
      parsed = JSON.parse(rawJson) as Record<string, unknown>;
    } catch {
      throw new Error("Invalid preset JSON syntax.");
    }
    if (typeof parsed.modelId !== "string" || typeof parsed.name !== "string" || !parsed.parameters || typeof parsed.parameters !== "object") {
      throw new Error("Preset JSON missing required fields: name, modelId, parameters.");
    }
    return this.savePreset({
      name: parsed.name,
      description: typeof parsed.description === "string" ? parsed.description : "",
      modelId: parsed.modelId,
      modelVersion: typeof parsed.modelVersion === "string" ? parsed.modelVersion : undefined,
      parameters: parsed.parameters as Record<string, unknown>,
      seed: typeof parsed.seed === "number" ? parsed.seed : undefined,
      confirmOverwrite,
    });
  }
}

/**
 * Provenance-preserving multi-run comparison across 2+ configurations of the SAME model & version.
 */
export function compareM86Configurations(params: {
  modelId: string;
  modelVersion?: string;
  configurations: Array<{
    label: string;
    parameters: Record<string, unknown>;
    seed?: number;
    steps?: number;
  }>;
}): M86MultiRunComparison {
  const model = getM86ModelSummary(params.modelId);
  if (!model) throw new Error(`Cannot compare: unknown modelId "${params.modelId}".`);
  if (params.modelVersion && params.modelVersion !== model.modelVersion) {
    throw new Error(`Incompatible modelVersion "${params.modelVersion}" vs current "${model.modelVersion}".`);
  }
  if (!Array.isArray(params.configurations) || params.configurations.length < 2) {
    throw new Error("Multi-run comparison requires at least 2 configurations of the same model.");
  }

  const controller = new M86ExperimentController();
  const runs: M86ComparisonRunProvenance[] = [];

  for (const cfg of params.configurations) {
    const sess = controller.createSession({
      modelId: model.modelId,
      initialParameters: cfg.parameters,
      seed: cfg.seed,
    });
    const finalSess =
      cfg.steps && cfg.steps > 0
        ? controller.control(sess.sessionId, { action: "start", steps: cfg.steps })
        : sess;
    const pts = Array.isArray(finalSess.visualization?.points)
      ? (finalSess.visualization!.points as Array<{ x: number; y: number }>).map((p) => ({ x: p.x, y: p.y }))
      : undefined;
    runs.push({
      runId: finalSess.sessionId,
      label: cfg.label || finalSess.sessionId,
      modelId: model.modelId,
      modelVersion: model.modelVersion,
      revisionId: finalSess.activeRevision,
      seed: finalSess.seed,
      parameters: finalSess.currentValues,
      outputs: finalSess.outputs,
      durationMs: finalSess.lastComputeDurationMs,
      visualizationPoints: pts,
      executedAt: finalSess.updatedAt,
    });
  }

  const parameterDiffTable = model.parameters.map((p) => {
    const valuesByRun: Record<string, unknown> = {};
    for (const r of runs) valuesByRun[r.label] = r.parameters[p.id];
    const distinct = new Set(runs.map((r) => JSON.stringify(r.parameters[p.id])));
    return {
      parameterId: p.id,
      unit: p.unit,
      valuesByRun,
      differs: distinct.size > 1,
    };
  });

  const metricKeys = Array.from(new Set(runs.flatMap((r) => Object.keys(r.outputs))));
  const outputDiffTable = metricKeys.map((metricKey) => {
    const valuesByRun: Record<string, unknown> = {};
    for (const r of runs) valuesByRun[r.label] = r.outputs[metricKey];
    const distinct = new Set(runs.map((r) => JSON.stringify(r.outputs[metricKey])));
    return {
      metricKey,
      valuesByRun,
      differs: distinct.size > 1,
    };
  });

  const overlaySeries = runs
    .filter((r) => r.visualizationPoints && r.visualizationPoints.length > 0)
    .map((r) => ({ runId: r.runId, label: r.label, points: r.visualizationPoints! }));

  return {
    schemaVersion: M86_SCHEMA_VERSION,
    comparisonId: `m86-cmp-${crypto.randomBytes(5).toString("hex")}`,
    modelId: model.modelId,
    modelVersion: model.modelVersion,
    runs,
    parameterDiffTable,
    outputDiffTable,
    overlaySeries,
    provenanceVerified: runs.every((r) => r.modelId === model.modelId && r.modelVersion === model.modelVersion),
    createdAt: new Date().toISOString(),
  };
}

export const defaultM86PresetStore = new M86PresetStore();
