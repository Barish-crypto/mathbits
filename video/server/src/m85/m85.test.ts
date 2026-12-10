import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import { describe, it } from "node:test";
import {
  balanceChemicalEquation,
  compareM85Experiments,
  convertUnit,
  createM85ScienceExperienceFromTopic,
  detectScienceExperimentForTopic,
  GAS_CONSTANT_R,
  listM85Models,
  M85_DOMAIN_REGISTRY,
  M85ScienceExperimentStore,
  runM85ScienceExperiment,
} from "./index.js";
import { handleM69V1Request, type M69ApiResponse } from "../m69/router.js";

describe("M8.5 — Interactive Science Lab (Physics, Chemistry, Biology, Earth & Space)", () => {
  it("registers all 4 scientific domains (47 subdomains) and all 17 computational models", () => {
    assert.equal(M85_DOMAIN_REGISTRY.length, 4);
    const totalSubdomains = M85_DOMAIN_REGISTRY.reduce((s, d) => s + d.subdomains.length, 0);
    assert.equal(totalSubdomains, 47);

    const models = listM85Models();
    assert.equal(models.length, 17);
    for (const m of models) {
      assert.ok(m.equations.length > 0);
      assert.ok(m.assumptions.length > 0);
      assert.ok(m.limitations.length > 0);
      assert.ok(m.validationReferences.length > 0);
    }
  });

  it("verifies Physics Lab analytical & RK4 numerical accuracy (Projectile, Newton F=ma, Pendulum, Collision, Ideal Gas, Circuits)", () => {
    // 1. Projectile Motion: RK4 matches vacuum analytical R = v0^2 sin(2*theta)/g
    const proj = runM85ScienceExperiment("phys_projectile_motion", {
      v0: 20,
      angleDeg: 45,
      g: 9.81,
      y0: 0,
      mass: 2,
      dragCoeff: 0,
    });
    assert.equal(proj.validation.passed, true);
    const expectedRange = (20 * 20 * Math.sin(Math.PI / 2)) / 9.81;
    assert.ok(Math.abs(Number(proj.measurements.values.range) - expectedRange) < 0.05);
    assert.ok(Number(proj.measurements.values.energyDriftJ) < 0.05);

    // Drag must strictly reduce range below vacuum
    const projDrag = runM85ScienceExperiment("phys_projectile_motion", { v0: 20, angleDeg: 45, g: 9.81, dragCoeff: 0.4 });
    assert.ok(Number(projDrag.measurements.values.range) < Number(proj.measurements.values.range));

    // 2. Newton's Second Law: F = ma & Work-Energy theorem
    const newton = runM85ScienceExperiment("phys_newton_second_law", {
      mass: 5,
      forceApplied: 30,
      frictionMu: 0,
      g: 9.81,
      duration: 4,
    });
    assert.equal(newton.measurements.values.acceleration, 6); // 30 / 5 = 6 m/s^2
    assert.equal(newton.measurements.values.finalVelocity, 24); // 6 * 4 = 24 m/s
    assert.equal(newton.measurements.values.distance, 48); // 0.5 * 6 * 16 = 48 m
    assert.equal(newton.measurements.values.workNet, newton.measurements.values.finalKE);

    // 3. Pendulum: small-angle RK4 matches 2*pi*sqrt(L/g), large angle shows anharmonic period lengthening
    const pendSmall = runM85ScienceExperiment("phys_pendulum", { length: 2, angleDeg: 5, g: 9.81, damping: 0 });
    const expectedT = 2 * Math.PI * Math.sqrt(2 / 9.81);
    assert.ok(Math.abs(Number(pendSmall.measurements.values.measuredPeriod) - expectedT) < 0.03);
    const pendLarge = runM85ScienceExperiment("phys_pendulum", { length: 2, angleDeg: 90, g: 9.81, damping: 0 });
    assert.ok(Number(pendLarge.measurements.values.measuredPeriod) > expectedT * 1.12);

    // 4. Collisions: Momentum conserved for both elastic and inelastic; KE conserved only when e=1
    const colElastic = runM85ScienceExperiment("phys_collision", { m1: 2, v1: 6, m2: 4, v2: -2, restitution: 1 });
    assert.equal(colElastic.measurements.values.pInitial, colElastic.measurements.values.pFinal);
    assert.equal(colElastic.measurements.values.keLost, 0);
    const colInelastic = runM85ScienceExperiment("phys_collision", { m1: 2, v1: 6, m2: 4, v2: -2, restitution: 0 });
    assert.equal(colInelastic.measurements.values.pInitial, colInelastic.measurements.values.pFinal);
    assert.ok(Number(colInelastic.measurements.values.keLost) > 0);

    // 5. Ideal Gas Law: PV = nRT with consistent SI units
    const gas = runM85ScienceExperiment("phys_ideal_gas", { moles: 2, temperatureK: 300, volumeL: 20 });
    const expectedNrt = 2 * GAS_CONSTANT_R * 300;
    assert.ok(Math.abs(Number(gas.measurements.values.pvProductJ) - expectedNrt) < 1e-3);

    // 6. Electrical Circuits: Series & Parallel Ohm's Law + Kirchhoff verification
    const series = runM85ScienceExperiment("phys_electric_circuit", { voltage: 12, r1: 100, r2: 200, topology: "series" });
    assert.equal(series.measurements.values.equivalentResistance, 300);
    assert.equal(series.measurements.values.totalCurrent, 0.04);
    assert.equal(series.measurements.values.kirchhoffVerified, true);

    const parallel = runM85ScienceExperiment("phys_electric_circuit", { voltage: 12, r1: 100, r2: 100, topology: "parallel" });
    assert.equal(parallel.measurements.values.equivalentResistance, 50);
    assert.equal(parallel.measurements.values.totalCurrent, 0.24);
    assert.equal(parallel.measurements.values.kirchhoffVerified, true);
  });

  it("verifies Chemistry Lab: Real Chemical Equation Balancing, Atomic Structure, Arrhenius Kinetics & Acids/Bases", () => {
    const eq1 = balanceChemicalEquation("H2 + O2 -> H2O");
    assert.equal(eq1.balancedString, "2H2 + O2 -> 2H2O");
    assert.equal(eq1.allElementsConserved, true);

    const eq2 = balanceChemicalEquation("Fe + O2 -> Fe2O3");
    assert.equal(eq2.balancedString, "4Fe + 3O2 -> 2Fe2O3");
    assert.equal(eq2.allElementsConserved, true);

    const eq3 = balanceChemicalEquation("CH4 + O2 -> CO2 + H2O");
    assert.equal(eq3.balancedString, "CH4 + 2O2 -> CO2 + 2H2O");
    assert.equal(eq3.allElementsConserved, true);

    const atom = runM85ScienceExperiment("chem_atomic_structure", { atomicNumber: 6, charge: 0 });
    assert.equal(atom.measurements.values.symbol, "C");
    assert.equal(atom.measurements.values.shells, "2-4");

    const kin = runM85ScienceExperiment("chem_reaction_kinetics", { temperatureK: 300, activationEnergyKJ: 50, catalystReductionKJ: 10 });
    assert.ok(Number(kin.measurements.values.speedupFactor) > 50);

    // Equal moles of strong acid + strong base -> pH = 7.0
    const neutral = runM85ScienceExperiment("chem_acids_bases", { acidMolarity: 0.1, acidVolumeML: 50, baseMolarity: 0.1, baseVolumeML: 50 });
    assert.equal(neutral.measurements.values.pH, 7);
    assert.equal(neutral.measurements.values.pOH, 7);
  });

  it("verifies Biology & Earth/Space Lab: DNA Replication, Photosynthesis, Stochastic Genetics, Kepler Orbits & Climate Balance", () => {
    const dna = runM85ScienceExperiment("bio_dna_replication", { dnaSequence: "ATGGCTAGCTAA" });
    assert.equal(dna.measurements.values.complementaryStrand3to5, "TACCGATCGATT");
    assert.equal(dna.measurements.values.mRna5to3, "AUGGCUAGCUAA");
    assert.equal(dna.measurements.values.aminoAcids, "Met(Start)-Ala-Ser-STOP");
    assert.equal(dna.measurements.values.complementarityVerified, true);

    // Invalid DNA base must be rejected
    assert.throws(() => runM85ScienceExperiment("bio_dna_replication", { dnaSequence: "ATGXYZ" }));

    const photo = runM85ScienceExperiment("bio_photosynthesis", { lightIntensity: 600, co2Ppm: 420, temperatureC: 25 });
    assert.equal(photo.measurements.values.balancedEquation, "6CO2 + 6H2O -> C6H12O6 + 6O2");
    assert.equal(photo.measurements.values.atomConservationVerified, true);

    // Reproducible stochastic Wright-Fisher genetics under same seed
    const genA = runM85ScienceExperiment("bio_population_genetics", { initialP: 0.5, popSize: 100, generations: 25, seed: 777 });
    const genB = runM85ScienceExperiment("bio_population_genetics", { initialP: 0.5, popSize: 100, generations: 25, seed: 777 });
    assert.equal(genA.measurements.values.finalP, genB.measurements.values.finalP);

    // Kepler's 3rd Law: Earth (a=1 AU, M=1 Msun) -> T = 1.0 yr, Mars (a=1.524) -> T ≈ 1.881 yr
    const earth = runM85ScienceExperiment("space_planetary_orbit", { semiMajorAU: 1.0, eccentricity: 0.017, starMassSolar: 1.0 });
    assert.equal(earth.measurements.values.periodYears, 1);
    assert.ok(Number(earth.measurements.values.angularMomentumDriftPct) < 0.05);

    // 0D Climate Energy Balance: Earth bare-rock ~254.8K, greenhouse ~288K
    const climate = runM85ScienceExperiment("space_climate_balance", { solarConstant: 1361, albedo: 0.3, greenhouseTau: 0.83 });
    const bareK = Number(climate.measurements.values.bareTempK);
    const surfK = Number(climate.measurements.values.surfaceTempK);
    assert.ok(bareK > 253 && bareK < 256, `Expected ~255K bare rock, got ${bareK}`);
    assert.ok(surfK > 286 && surfK < 290, `Expected ~288K surface, got ${surfK}`);
  });

  it("verifies Unit Conversions, Parameter Validation, Semantic Routing, Comparison & JSON/CSV Export", () => {
    assert.equal(convertUnit(0, "C", "K"), 273.15);
    assert.equal(convertUnit(36, "km/h", "m/s"), 10);
    assert.equal(convertUnit(1, "atm", "Pa"), 101325);
    assert.throws(() => convertUnit(10, "kg", "m")); // incompatible units rejected

    // Parameter out-of-range rejected cleanly
    assert.throws(() => runM85ScienceExperiment("phys_ideal_gas", { temperatureK: -50 }));

    // Semantic topic routing (VN & EN)
    assert.equal(detectScienceExperimentForTopic("Quá trình quang hợp").modelId, "bio_photosynthesis");
    assert.equal(detectScienceExperimentForTopic("Định luật Newton").modelId, "phys_newton_second_law");
    assert.equal(detectScienceExperimentForTopic("Phản ứng hóa học").modelId, "chem_equation_balancer");

    const routed = createM85ScienceExperienceFromTopic("Quá trình quang hợp");
    assert.equal(routed.experiment.domain, "biology");
    assert.equal(routed.experiment.validation.passed, true);

    // Side-by-side experiment comparison
    const cmp = compareM85Experiments({
      modelId: "phys_projectile_motion",
      leftParameters: { v0: 20, angleDeg: 30 },
      rightParameters: { v0: 20, angleDeg: 45 },
    });
    assert.ok((cmp.comparison.measurementDeltas.range?.numericDiff ?? 0) > 0);

    // Persistence + JSON/CSV Export
    const tmp = path.join(os.tmpdir(), `m85-exp-${Date.now()}.json`);
    const store = new M85ScienceExperimentStore(tmp);
    const saved = store.createFromRun("Photosynthesis Check", routed.experiment);
    assert.ok(store.export(saved.experimentId, "json").body.includes(saved.experimentId));
    assert.ok(store.export(saved.experimentId, "csv").body.includes("balancedEquation"));
    if (fs.existsSync(tmp)) fs.unlinkSync(tmp);
  });

  it("serves all live M6.9 API v1 /api/v1/science/* endpoints cleanly", async () => {
    const db = new DatabaseSync(":memory:");
    const user = { id: "m85-tester", email: "m85@local", role: "admin" as const };
    const call = async (method: string, reqPath: string, body?: Record<string, unknown>) => {
      let status = 200;
      let payload: any = null;
      const res: M69ApiResponse = {
        status(s: number) { status = s; return this; },
        json(j: unknown) { payload = j; },
      };
      await handleM69V1Request(db, { method, path: reqPath, user, body }, res);
      return { status, payload };
    };

    const doms = await call("GET", "/api/v1/science/domains");
    assert.equal(doms.status, 200);
    assert.equal(doms.payload.data.total, 4);

    const mods = await call("GET", "/api/v1/science/models");
    assert.equal(mods.status, 200);
    assert.equal(mods.payload.data.total, 17);

    const topicRun = await call("POST", "/api/v1/science/experiments/from-topic", { topic: "Quá trình quang hợp" });
    assert.equal(topicRun.status, 200);
    assert.equal(topicRun.payload.data.routing.modelId, "bio_photosynthesis");

    const invalidParam = await call("POST", "/api/v1/science/experiments/run", {
      modelId: "phys_ideal_gas",
      parameters: { temperatureK: -10 },
    });
    assert.equal(invalidParam.status, 400);
    assert.equal(invalidParam.payload.success, false);
    db.close();
  });
});
