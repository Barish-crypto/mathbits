/**
 * M8.5 — 8 Required Real Science Demonstrations Runner (+ Earth/Space Bonus)
 * Executes real computational physics, chemistry, biology, and astronomy models,
 * writes verifiable JSON manifest & real SVG visual inspection snapshots.
 */
import fs from "node:fs";
import path from "node:path";
import { compareM85Experiments, runM85ScienceExperiment } from "../src/m85/index.js";

const outDir = path.resolve(process.cwd(), "data", "m85_demos");
fs.mkdirSync(outDir, { recursive: true });

const demos = [
  { id: "1_projectile_motion", run: runM85ScienceExperiment("phys_projectile_motion", { v0: 25, angleDeg: 45, g: 9.81, dragCoeff: 0 }) },
  { id: "2_newtons_second_law", run: runM85ScienceExperiment("phys_newton_second_law", { mass: 5, forceApplied: 30, frictionMu: 0.2, g: 9.81, duration: 5 }) },
  { id: "3_pendulum_motion", run: runM85ScienceExperiment("phys_pendulum", { length: 2, angleDeg: 35, g: 9.81, damping: 0 }) },
  { id: "4_ideal_gas_law", run: runM85ScienceExperiment("phys_ideal_gas", { moles: 1, temperatureK: 300, volumeL: 22.4 }) },
  { id: "5_electrical_circuit", run: runM85ScienceExperiment("phys_electric_circuit", { voltage: 12, r1: 100, r2: 200, topology: "series" }) },
  { id: "6_chemical_equation", run: runM85ScienceExperiment("chem_equation_balancer", { equation: "Fe + O2 -> Fe2O3" }) },
  { id: "7_dna_replication", run: runM85ScienceExperiment("bio_dna_replication", { dnaSequence: "ATGGCTAGCTAA" }) },
  { id: "8_photosynthesis", run: runM85ScienceExperiment("bio_photosynthesis", { lightIntensity: 600, co2Ppm: 420, temperatureC: 25 }) },
  { id: "9_planetary_orbit", run: runM85ScienceExperiment("space_planetary_orbit", { semiMajorAU: 1.0, eccentricity: 0.2, starMassSolar: 1.0 }) },
  { id: "10_climate_balance", run: runM85ScienceExperiment("space_climate_balance", { solarConstant: 1361, albedo: 0.3, greenhouseTau: 0.83 }) },
];

// Generate real SVG visual plot for Projectile Motion to inspect rendered coordinates
const projPts = demos[0]!.run.visualization.points ?? [];
const maxX = Math.max(1, ...projPts.map((p) => p.x));
const maxY = Math.max(1, ...projPts.map((p) => p.y));
const poly = projPts
  .map((p) => `${(40 + (p.x / maxX) * 520).toFixed(1)},${(260 - (p.y / maxY) * 210).toFixed(1)}`)
  .join(" ");
const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 600 300" style="background:#0f172a;font-family:sans-serif">
  <text x="300" y="24" text-anchor="middle" fill="#f8fafc" font-size="14" font-weight="bold">M8.5 Projectile Motion RK4 Trajectory (v0=25 m/s, 45°, g=9.81 m/s²)</text>
  <line x1="40" y1="260" x2="560" y2="260" stroke="#475569" stroke-width="1.5"/>
  <polyline fill="none" stroke="#10b981" stroke-width="3" points="${poly}"/>
  <text x="300" y="286" text-anchor="middle" fill="#94a3b8" font-size="11">Range = ${demos[0]!.run.measurements.values.range} m · Max Height = ${demos[0]!.run.measurements.values.maxHeight} m · Drift = ${demos[0]!.run.measurements.values.energyDriftJ} J</text>
</svg>`;
fs.writeFileSync(path.join(outDir, "projectile_trajectory.svg"), svg, "utf8");

const angleCompare = compareM85Experiments({
  modelId: "phys_projectile_motion",
  leftParameters: { v0: 25, angleDeg: 30, dragCoeff: 0 },
  rightParameters: { v0: 25, angleDeg: 45, dragCoeff: 0 },
});

const manifest = {
  generatedAt: new Date().toISOString(),
  demoCount: demos.length,
  allVerified: demos.every((d) => d.run.validation.passed),
  demos: demos.map((d) => ({
    id: d.id,
    modelId: d.run.modelId,
    domain: d.run.domain,
    verified: d.run.validation.passed,
    durationMs: d.run.durationMs,
    values: d.run.measurements.values,
  })),
  comparisonDeltaRangeM: angleCompare.comparison.measurementDeltas.range?.numericDiff,
  svgArtifact: "data/m85_demos/projectile_trajectory.svg",
};

fs.writeFileSync(path.join(outDir, "m85_demos_manifest.json"), JSON.stringify(manifest, null, 2), "utf8");
console.log(JSON.stringify(manifest, null, 2));
