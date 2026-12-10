/**
 * M8.5 — Unified Interactive Science Lab Engine, Comparison Engine & Experiment Store
 */
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { buildCanonicalSemanticContext } from "../m81/semanticAdapter.js";
import { M85_BIO_SPACE_MODELS, runBiologyOrSpaceExperiment } from "./biologyAndSpaceLab.js";
import { M85_CHEMISTRY_MODELS, runChemistryExperiment } from "./chemistryLab.js";
import { M85_PHYSICS_MODELS, runPhysicsExperiment } from "./physicsLab.js";
import {
  M85_SCHEMA_VERSION,
  type M85DomainCatalogEntry,
  type M85ExperimentComparison,
  type M85ExperimentResult,
  type M85SavedScienceExperiment,
  type M85ScientificModelDefinition,
} from "./types.js";
import { detectScienceExperimentForTopic, validateAndCoerceParams } from "./unitsAndValidation.js";

export const M85_DOMAIN_REGISTRY: M85DomainCatalogEntry[] = [
  {
    domain: "physics",
    label: "Physics",
    subdomains: [
      "Classical Mechanics", "Motion and Kinematics", "Newton's Laws", "Gravity", "Energy and Momentum",
      "Thermodynamics", "Fluid Mechanics", "Waves and Sound", "Optics", "Electricity",
      "Magnetism", "Electromagnetism", "Atomic Physics", "Relativity", "Quantum Mechanics",
    ],
    implementedModelIds: Object.keys(M85_PHYSICS_MODELS),
    visualizationStrategy: "2D trajectories, time-series kinematics/energy plots, PV isotherms & circuit diagrams",
  },
  {
    domain: "chemistry",
    label: "Chemistry",
    subdomains: [
      "Atomic Structure", "Periodic Table", "Chemical Bonding", "Chemical Reactions", "Reaction Kinetics",
      "Chemical Equilibrium", "Acids and Bases", "Oxidation and Reduction", "Thermochemistry",
      "Molecular Structure", "Gas Laws", "Solutions",
    ],
    implementedModelIds: Object.keys(M85_CHEMISTRY_MODELS),
    visualizationStrategy: "Bohr electron shell rings, stoichiometric atom-balance charts, Arrhenius decay curves & pH scales",
  },
  {
    domain: "biology",
    label: "Biology",
    subdomains: [
      "Cell Biology", "Molecular Biology", "Genetics", "DNA and RNA", "Protein Synthesis",
      "Evolution", "Ecology", "Photosynthesis", "Cellular Respiration", "Human Anatomy",
      "Human Physiology", "Microbiology",
    ],
    implementedModelIds: ["bio_cell_structure", "bio_dna_replication", "bio_photosynthesis", "bio_population_genetics"],
    visualizationStrategy: "3D DNA/cell structural inspection, saturating photosynthesis curves & allele-frequency time series",
  },
  {
    domain: "earth_space",
    label: "Earth and Space Science",
    subdomains: [
      "Planetary Motion", "Solar System", "Geology", "Weather Systems", "Climate Systems",
      "Oceanography", "Astronomy", "Stellar Evolution",
    ],
    implementedModelIds: ["space_planetary_orbit", "space_climate_balance", "space_seasons_lunar"],
    visualizationStrategy: "Symplectic orbital trajectories, radiative climate sensitivity curves & non-scale 3D celestial geometry",
  },
];

export const M85_MODEL_REGISTRY: Record<string, M85ScientificModelDefinition> = {
  ...M85_PHYSICS_MODELS,
  ...M85_CHEMISTRY_MODELS,
  ...M85_BIO_SPACE_MODELS,
};

export function listM85Models(): M85ScientificModelDefinition[] {
  return Object.values(M85_MODEL_REGISTRY);
}

export function runM85ScienceExperiment(
  modelId: string,
  rawParams: Record<string, unknown> = {}
): M85ExperimentResult {
  const def = M85_MODEL_REGISTRY[modelId];
  if (!def) throw new Error(`Unknown M8.5 scientific modelId "${modelId}".`);

  const t0 = performance.now();
  const validated = validateAndCoerceParams(def.parameters, rawParams);
  if (!validated.ok) {
    throw new Error(`Parameter validation failed: ${validated.errors.join(" ")}`);
  }

  const semanticContext = buildCanonicalSemanticContext(`${def.domain} ${def.name}`);

  const computed =
    def.domain === "physics"
      ? runPhysicsExperiment(modelId, validated.values)
      : def.domain === "chemistry"
        ? runChemistryExperiment(modelId, validated.values)
        : runBiologyOrSpaceExperiment(modelId, validated.values);

  const issues: string[] = [];
  for (const dc of computed.dimensionalChecks) {
    if (!dc.consistent) issues.push(`Dimensional mismatch in ${dc.equation}: ${dc.note}`);
  }
  for (const [k, v] of Object.entries(computed.measurements.values)) {
    if (typeof v === "number" && !Number.isFinite(v)) {
      issues.push(`Non-finite numerical measurement output for "${k}".`);
    }
  }

  return {
    schemaVersion: M85_SCHEMA_VERSION,
    runId: `m85-run-${crypto.randomBytes(5).toString("hex")}`,
    modelId: def.modelId,
    name: def.name,
    domain: def.domain,
    subdomain: def.subdomain,
    equations: def.equations,
    parametersUsed: validated.values,
    timeSeries: computed.timeSeries,
    measurements: computed.measurements,
    uncertainty: computed.uncertainty,
    validation: {
      passed: issues.length === 0,
      domainVerified: true,
      dimensionalChecks: computed.dimensionalChecks,
      issues,
      checksPassed: computed.checksPassed,
    },
    visualization: computed.visualization,
    explanation: computed.explanation,
    assumptions: def.assumptions,
    limitations: def.limitations,
    semanticContext,
    durationMs: Number((performance.now() - t0).toFixed(3)),
    reusedModules: [
      "m8.1_semantic_adapter",
      "m8.2_simulation_architecture",
      "m8.3_2d_3d_mode_strategy",
      "m8.4_safe_math_primitives",
      "m7.9_scientific_gating",
    ],
  };
}

export function createM85ScienceExperienceFromTopic(
  topic: string,
  overrideParams: Record<string, unknown> = {}
): {
  routing: { domain: string; modelId: string; rationale: string };
  experiment: M85ExperimentResult;
} {
  const routing = detectScienceExperimentForTopic(topic);
  const experiment = runM85ScienceExperiment(routing.modelId, overrideParams);
  return { routing, experiment };
}

export function compareM85Experiments(params: {
  modelId: string;
  leftParameters: Record<string, unknown>;
  rightParameters: Record<string, unknown>;
}): { left: M85ExperimentResult; right: M85ExperimentResult; comparison: M85ExperimentComparison } {
  const left = runM85ScienceExperiment(params.modelId, params.leftParameters);
  const right = runM85ScienceExperiment(params.modelId, params.rightParameters);

  const parameterDeltas: M85ExperimentComparison["parameterDeltas"] = {};
  for (const key of Object.keys(left.parametersUsed)) {
    if (left.parametersUsed[key] !== right.parametersUsed[key]) {
      parameterDeltas[key] = { left: left.parametersUsed[key]!, right: right.parametersUsed[key]! };
    }
  }

  const measurementDeltas: M85ExperimentComparison["measurementDeltas"] = {};
  for (const key of Object.keys(left.measurements.values)) {
    const lv = left.measurements.values[key]!;
    const rv = right.measurements.values[key]!;
    if (lv !== rv) {
      measurementDeltas[key] = {
        left: lv,
        right: rv,
        numericDiff: typeof lv === "number" && typeof rv === "number" ? Number((rv - lv).toFixed(5)) : undefined,
      };
    }
  }

  return {
    left,
    right,
    comparison: {
      schemaVersion: M85_SCHEMA_VERSION,
      comparisonId: `m85-cmp-${crypto.randomBytes(5).toString("hex")}`,
      modelId: params.modelId,
      leftRunId: left.runId,
      rightRunId: right.runId,
      parameterDeltas,
      measurementDeltas,
      scientificInterpretation: `Changed ${Object.keys(parameterDeltas).join(", ") || "no parameters"} in ${left.name}, producing ${Object.keys(measurementDeltas).length} measured scientific delta(s).`,
    },
  };
}

// ── PERSISTENT SCIENCE EXPERIMENT STORE (JSON & CSV EXPORT) ──────────────────────────────────

export class M85ScienceExperimentStore {
  private readonly filePath: string;
  private items: M85SavedScienceExperiment[] = [];

  constructor(persistPath?: string) {
    this.filePath = persistPath ?? path.resolve(process.cwd(), "data", "m85_experiments.json");
    try {
      if (fs.existsSync(this.filePath)) {
        const parsed = JSON.parse(fs.readFileSync(this.filePath, "utf8"));
        if (Array.isArray(parsed)) this.items = parsed;
      }
    } catch {
      this.items = [];
    }
  }

  private save() {
    try {
      fs.mkdirSync(path.dirname(this.filePath), { recursive: true });
      fs.writeFileSync(this.filePath, JSON.stringify(this.items.slice(0, 100), null, 2), "utf8");
    } catch {
      // Non-fatal persistence safeguard
    }
  }

  public createFromRun(name: string, run: M85ExperimentResult): M85SavedScienceExperiment {
    const rec: M85SavedScienceExperiment = {
      experimentId: `m85-exp-${crypto.randomBytes(5).toString("hex")}`,
      name: name.trim() || run.name,
      modelId: run.modelId,
      domain: run.domain,
      parameters: run.parametersUsed,
      summaryValues: run.measurements.values,
      validationPassed: run.validation.passed,
      createdAt: new Date().toISOString(),
    };
    this.items.unshift(rec);
    this.save();
    return rec;
  }

  public list(): M85SavedScienceExperiment[] {
    return [...this.items];
  }

  public export(experimentId: string, format: "json" | "csv"): { contentType: string; filename: string; body: string } {
    const exp = this.items.find((x) => x.experimentId === experimentId);
    if (!exp) throw new Error(`Science experiment "${experimentId}" not found.`);
    if (format === "csv") {
      const rows = [
        ["field", "value"],
        ["experimentId", exp.experimentId],
        ["name", exp.name],
        ["modelId", exp.modelId],
        ["domain", exp.domain],
        ["validationPassed", String(exp.validationPassed)],
        ...Object.entries(exp.summaryValues).map(([k, v]) => [k, String(v)]),
      ];
      const csv = rows.map((r) => r.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(",")).join("\n");
      return { contentType: "text/csv; charset=utf-8", filename: `${exp.experimentId}.csv`, body: csv };
    }
    return {
      contentType: "application/json; charset=utf-8",
      filename: `${exp.experimentId}.json`,
      body: JSON.stringify(exp, null, 2),
    };
  }
}

export const defaultM85ScienceStore = new M85ScienceExperimentStore();
