/**
 * M8.2 — Experiment Manager (Create, Run, Persist, Repeat, Compare Side-by-Side, Export JSON/CSV)
 *
 * Uses local lightweight JSON persistence (zero paid cloud storage, zero auth schema changes).
 */
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { getSharedM82Runtime, M82SimulationRuntime } from "./runtime.js";
import {
  M82_SCHEMA_VERSION,
  type M82ExperimentComparison,
  type M82ExperimentRecord,
} from "./types.js";

const DEFAULT_STORE_PATH = path.resolve(process.cwd(), "data", "m82_experiments.json");
const MAX_STORED_EXPERIMENTS = 200;

export class M82ExperimentManager {
  private readonly storePath: string;
  private readonly runtime: M82SimulationRuntime;
  private records: M82ExperimentRecord[] = [];

  constructor(opts?: { storePath?: string; runtime?: M82SimulationRuntime }) {
    this.storePath = opts?.storePath ?? DEFAULT_STORE_PATH;
    this.runtime = opts?.runtime ?? getSharedM82Runtime();
    this.loadFromDisk();
  }

  private loadFromDisk(): void {
    try {
      if (fs.existsSync(this.storePath)) {
        const parsed = JSON.parse(fs.readFileSync(this.storePath, "utf-8"));
        if (Array.isArray(parsed)) this.records = parsed;
      }
    } catch {
      this.records = [];
    }
  }

  private saveToDisk(): void {
    try {
      fs.mkdirSync(path.dirname(this.storePath), { recursive: true });
      fs.writeFileSync(this.storePath, JSON.stringify(this.records.slice(-MAX_STORED_EXPERIMENTS), null, 2), "utf-8");
    } catch {
      // Non-fatal in read-only environments
    }
  }

  public createAndRunExperiment(opts: {
    name?: string;
    topic: string;
    parameters?: Record<string, number | string | boolean>;
    seed?: number;
    steps?: number;
  }): M82ExperimentRecord {
    const t0 = performance.now();
    const stepsRequested = Math.max(1, Math.min(2000, Math.round(Number(opts.steps ?? 20))));
    const session = this.runtime.createSession({
      topic: opts.topic,
      parameters: opts.parameters,
      seed: opts.seed,
      maxSteps: Math.min(500, stepsRequested),
    });

    const finalSession = session.validation.passed
      ? this.runtime.controlSession(session.sessionId, { action: "run_steps", steps: stepsRequested })
      : session;

    const record: M82ExperimentRecord = {
      schemaVersion: M82_SCHEMA_VERSION,
      experimentId: `m82-exp-${crypto.randomBytes(5).toString("hex")}`,
      name: opts.name?.trim() || `${finalSession.simulationId} (${new Date().toISOString().slice(11, 19)})`,
      topic: finalSession.topic,
      simulationId: finalSession.simulationId,
      simulationType: finalSession.simulationType,
      seed: finalSession.seed,
      stepsRequested,
      stepsExecuted: finalSession.stepIndex,
      parameters: finalSession.parameters,
      observableOutputs: finalSession.observableOutputs,
      validationStatus: finalSession.validation.status,
      durationMs: Number((performance.now() - t0).toFixed(3)),
      createdAt: new Date().toISOString(),
      transitionsCount: finalSession.transitions.length,
      summary: finalSession.visualScene.summary,
    };

    this.records.push(record);
    if (this.records.length > MAX_STORED_EXPERIMENTS) {
      this.records = this.records.slice(-MAX_STORED_EXPERIMENTS);
    }
    this.saveToDisk();
    return structuredClone(record);
  }

  public listExperiments(limit = 50): M82ExperimentRecord[] {
    return structuredClone(this.records.slice(-limit).reverse());
  }

  public getExperiment(experimentId: string): M82ExperimentRecord | null {
    const found = this.records.find((r) => r.experimentId === experimentId);
    return found ? structuredClone(found) : null;
  }

  public repeatExperiment(experimentId: string): M82ExperimentRecord {
    const orig = this.getExperiment(experimentId);
    if (!orig) throw new Error(`Experiment "${experimentId}" not found.`);
    return this.createAndRunExperiment({
      name: `${orig.name} (Repeat)`,
      topic: orig.topic,
      parameters: orig.parameters,
      seed: orig.seed,
      steps: orig.stepsRequested,
    });
  }

  public compareExperiments(leftId: string, rightId: string): M82ExperimentComparison {
    const left = this.getExperiment(leftId);
    const right = this.getExperiment(rightId);
    if (!left || !right) {
      throw new Error(`Cannot compare experiments: missing ${!left ? leftId : rightId}.`);
    }

    const paramKeys = Array.from(new Set([...Object.keys(left.parameters), ...Object.keys(right.parameters)]));
    const parameterDiffs = paramKeys
      .map((key) => ({
        key,
        leftValue: left.parameters[key],
        rightValue: right.parameters[key],
      }))
      .filter((d) => d.leftValue !== d.rightValue);

    const outKeys = Array.from(
      new Set([...Object.keys(left.observableOutputs), ...Object.keys(right.observableOutputs)])
    );
    const outputDiffs = outKeys.map((key) => {
      const lv = left.observableOutputs[key];
      const rv = right.observableOutputs[key];
      const numericDelta =
        typeof lv === "number" && typeof rv === "number" ? Number((rv - lv).toFixed(6)) : undefined;
      return { key, leftValue: lv, rightValue: rv, numericDelta };
    });

    const changedMetrics = outputDiffs.filter((d) => d.leftValue !== d.rightValue).map((d) => d.key);
    return {
      schemaVersion: M82_SCHEMA_VERSION,
      left,
      right,
      sameSimulationType: left.simulationType === right.simulationType,
      parameterDiffs,
      outputDiffs,
      summary: `Compared "${left.name}" vs "${right.name}": ${parameterDiffs.length} parameter diff(s), ${changedMetrics.length} output metric diff(s).`,
    };
  }

  public exportExperiment(
    experimentId: string,
    format: "json" | "csv"
  ): { contentType: string; filename: string; content: string } {
    const rec = this.getExperiment(experimentId);
    if (!rec) throw new Error(`Experiment "${experimentId}" not found.`);

    if (format === "json") {
      return {
        contentType: "application/json; charset=utf-8",
        filename: `${rec.experimentId}.json`,
        content: JSON.stringify(rec, null, 2),
      };
    }

    const esc = (v: unknown) => `"${String(v ?? "").replace(/"/g, '""')}"`;
    const rows: string[] = [
      "section,key,value",
      `meta,experimentId,${esc(rec.experimentId)}`,
      `meta,name,${esc(rec.name)}`,
      `meta,topic,${esc(rec.topic)}`,
      `meta,simulationId,${esc(rec.simulationId)}`,
      `meta,simulationType,${esc(rec.simulationType)}`,
      `meta,seed,${esc(rec.seed)}`,
      `meta,stepsExecuted,${esc(rec.stepsExecuted)}`,
      `meta,validationStatus,${esc(rec.validationStatus)}`,
      `meta,durationMs,${esc(rec.durationMs)}`,
    ];
    for (const [k, v] of Object.entries(rec.parameters)) {
      rows.push(`parameter,${esc(k)},${esc(v)}`);
    }
    for (const [k, v] of Object.entries(rec.observableOutputs)) {
      rows.push(`output,${esc(k)},${esc(v)}`);
    }
    return {
      contentType: "text/csv; charset=utf-8",
      filename: `${rec.experimentId}.csv`,
      content: rows.join("\n") + "\n",
    };
  }

  public clearAll(): void {
    this.records = [];
    this.saveToDisk();
  }
}

let sharedExperiments: M82ExperimentManager | null = null;
export function getSharedM82ExperimentManager(): M82ExperimentManager {
  if (!sharedExperiments) sharedExperiments = new M82ExperimentManager();
  return sharedExperiments;
}
