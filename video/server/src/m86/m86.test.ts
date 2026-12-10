import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import { describe, it } from "node:test";

import {
  M86ExperimentController,
  M86PresetStore,
  compareM86Configurations,
  getM86ModelParameters,
  getM86ModelSummary,
  listM86ControllableModels,
  validateM86ParameterPatch,
} from "./index.js";
import { handleM69V1Request, type M69ApiResponse } from "../m69/router.js";

async function invokeM69(
  db: DatabaseSync,
  method: string,
  reqPath: string,
  body?: Record<string, unknown>
): Promise<{ status: number; json: Record<string, unknown> }> {
  let status = 200;
  let payload: Record<string, unknown> = {};
  const res: M69ApiResponse = {
    status(s: number) {
      status = s;
      return this;
    },
    json(j: unknown) {
      payload = (j ?? {}) as Record<string, unknown>;
    },
  };
  const handled = await handleM69V1Request(
    db,
    { method, path: reqPath, user: { id: "m86-tester", email: "m86@local", role: "admin" as const }, body },
    res
  );
  assert.ok(handled, `Expected M6.9 router to handle ${method} ${reqPath}`);
  return { status, json: payload };
}

describe("M8.6 — Real-Time Parameter & Experiment Controller", () => {
  describe("Parameter Registry & Model-Boundary Validation", () => {
    it("discovers real schemas dynamically from M8.2, M8.4, and M8.5 without duplicate engines", () => {
      const models = listM86ControllableModels();
      assert.ok(models.length >= 30, `Expected >= 30 controllable models, got ${models.length}`);
      const ids = new Set(models.map((m) => m.modelId));
      for (const expected of [
        "sim_bitcoin_pow",
        "sim_neural_network_ff",
        "sim_genetic_algorithm",
        "sim_astar_pathfinding",
        "phys_projectile_motion",
        "phys_ideal_gas",
        "bio_photosynthesis",
        "alg_gradient_descent",
      ]) {
        assert.ok(ids.has(expected), `Missing model ${expected}`);
      }
      const btcParams = getM86ModelParameters("sim_bitcoin_pow");
      assert.ok(btcParams.every((p) => p.id && p.displayName && p.dataType && Array.isArray(p.validationRules)));
    });

    it("rejects unsupported parameters, out-of-range values, and invalid cross-parameter dependencies", () => {
      const model = getM86ModelSummary("sim_astar_pathfinding")!;
      const defaults: Record<string, unknown> = {};
      for (const p of model.parameters) defaults[p.id] = p.defaultValue;

      const badParam = validateM86ParameterPatch(model, defaults, { imaginaryParam: 123 });
      assert.equal(badParam.ok, false);
      assert.match(badParam.errors[0]!, /Unsupported parameter/);

      const badRange = validateM86ParameterPatch(model, defaults, { startX: 999 });
      assert.equal(badRange.ok, false);
      assert.match(badRange.errors[0]!, /exceeds maximum/);

      const badDep = validateM86ParameterPatch(model, defaults, { startX: 3, startY: 3, goalX: 3, goalY: 3 });
      assert.equal(badDep.ok, false);
      assert.match(badDep.errors[0]!, /Dependency error/);
    });
  });

  describe("1. Bitcoin Proof of Work — Real SHA-256 Parameter Propagation", () => {
    it("changes actual SHA-256 hash and PoW mining behavior when nonce, attempt limit & difficulty change", () => {
      const ctl = new M86ExperimentController();
      const s0 = ctl.createSession({ modelId: "sim_bitcoin_pow", initialParameters: { nonce: 0, difficultyZeros: 1, miningAttemptLimit: 100 } });
      const hash0 = String(s0.outputs.doubleSha256 ?? "");
      assert.equal(hash0.length, 64, "Expected real 64-hex SHA-256 hash");

      // Change nonce -> SHA-256 digest MUST change (avalanche effect)
      const s1 = ctl.updateParameters(s0.sessionId, { nonce: 1 });
      const hash1 = String(s1.outputs.doubleSha256 ?? "");
      assert.equal(hash1.length, 64);
      assert.notEqual(hash0, hash1, "Changing nonce must alter real SHA-256 output");

      // Change difficultyZeros & miningAttemptLimit -> affects real mining execution
      const sSmall = ctl.updateParameters(s0.sessionId, { difficultyZeros: 3, miningAttemptLimit: 25, nonce: 0 });
      const runSmall = ctl.control(sSmall.sessionId, { action: "start", steps: 1 });

      const sBig = ctl.updateParameters(s0.sessionId, { difficultyZeros: 2, miningAttemptLimit: 1000, nonce: 0 });
      const runBig = ctl.control(sBig.sessionId, { action: "step_forward" });
      assert.notEqual(JSON.stringify(runSmall.outputs), JSON.stringify(runBig.outputs));
      assert.ok(runBig.visualization !== null, "Visualization must stay synchronized");
    });
  });

  describe("2. Neural Network — Real Forward-Pass Weight & Bias Propagation", () => {
    it("updates real forward-pass outputs when weights (w11, w22) and bias (b1) change", () => {
      const ctl = new M86ExperimentController();
      const s0 = ctl.createSession({ modelId: "sim_neural_network_ff", initialParameters: { x0: 1, x1: 0.5, w11: 0.5, w22: -0.4, b1: 0.1 } });
      const out0 = Number(s0.outputs.yHat);
      assert.ok(Number.isFinite(out0));

      const s1 = ctl.updateParameters(s0.sessionId, { w11: 1.8 });
      const out1 = Number(s1.outputs.yHat);
      assert.notEqual(out0, out1, "Weight w11 change must update real forward-pass yHat");

      const s2 = ctl.updateParameters(s0.sessionId, { b1: -1.5 });
      const out2 = Number(s2.outputs.yHat);
      assert.notEqual(out1, out2, "Bias b1 change must update real forward-pass yHat");
    });
  });

  describe("3. Genetic Algorithm — Mutation Rate & Population Size Propagation", () => {
    it("affects actual evolutionary execution when populationSize and mutationRate change", () => {
      const ctl = new M86ExperimentController();
      const s0 = ctl.createSession({ modelId: "sim_genetic_algorithm", initialParameters: { populationSize: 6, mutationRate: 0.05, seed: 77 } });
      const r0 = ctl.control(s0.sessionId, { action: "start", steps: 6 });

      const s1 = ctl.updateParameters(s0.sessionId, { populationSize: 16, mutationRate: 0.45, seed: 77 });
      const r1 = ctl.control(s1.sessionId, { action: "step_forward" });
      assert.equal(s1.currentValues.populationSize, 16);
      assert.equal(s1.currentValues.mutationRate, 0.45);
      assert.notEqual(JSON.stringify(r0.outputs), JSON.stringify(r1.outputs));
    });
  });

  describe("4. A* Pathfinding — Obstacle Layout & Path Propagation", () => {
    it("recomputes actual path when obstacle layout changes", () => {
      const ctl = new M86ExperimentController();
      const sClear = ctl.createSession({
        modelId: "sim_astar_pathfinding",
        initialParameters: { startX: 0, startY: 0, goalX: 6, goalY: 5, obstacles: "", heuristic: "manhattan" },
      });
      const rClear = ctl.control(sClear.sessionId, { action: "start", steps: 30 });

      const sBlocked = ctl.updateParameters(sClear.sessionId, {
        obstacles: "1:0,1:1,1:2,1:3,1:4,3:1,3:2,3:3,3:4,3:5",
      });
      const rBlocked = ctl.control(sBlocked.sessionId, { action: "step_forward" });
      assert.notEqual(
        JSON.stringify(rClear.outputs),
        JSON.stringify(rBlocked.outputs),
        "Changing obstacle layout must alter real A* exploration/path metrics"
      );
    });
  });

  describe("5. Physics — Gravity, Mass & Initial Velocity Propagation", () => {
    it("updates real RK4 projectile trajectory, range, and kinetic energy", () => {
      const ctl = new M86ExperimentController();
      const earth = ctl.createSession({
        modelId: "phys_projectile_motion",
        initialParameters: { v0: 25, angleDeg: 45, g: 9.81, mass: 2, dragCoeff: 0 },
      });
      const rangeEarth = Number(earth.outputs.range);
      const energy1 = Number(earth.outputs.initialEnergyJ);
      assert.ok(Number.isFinite(rangeEarth) && rangeEarth > 50);

      // Change gravity to Moon (1.62 m/s²) -> range increases ~6x!
      const moon = ctl.updateParameters(earth.sessionId, { g: 1.62 });
      const rangeMoon = Number(moon.outputs.range);
      assert.ok(rangeMoon > rangeEarth * 5, `Expected Moon range (${rangeMoon}) >> Earth range (${rangeEarth})`);

      // Change mass -> initial mechanical energy scales linearly
      const heavy = ctl.updateParameters(earth.sessionId, { mass: 10 });
      const energy2 = Number(heavy.outputs.initialEnergyJ);
      assert.ok(Math.abs(energy2 - energy1 * 5) < 1e-2, `Expected 5x mass to give 5x initial energy (${energy2} vs ${energy1 * 5})`);

      // Change initial velocity v0 under Earth gravity -> range scales quadratically (v0^2: 2x v0 -> 4x range)
      const fast = ctl.updateParameters(earth.sessionId, { g: 9.81, v0: 50 });
      assert.ok(Math.abs(Number(fast.outputs.range) - rangeEarth * 4) < 0.5);
    });
  });

  describe("6. Ideal Gas Law — PV = nRT Equation Consistency", () => {
    it("maintains exact PV = nRT consistency across temperature, volume & mole changes", () => {
      const ctl = new M86ExperimentController();
      const s0 = ctl.createSession({ modelId: "phys_ideal_gas", initialParameters: { moles: 1, temperatureK: 300, volumeL: 20 } });
      const p0 = Number(s0.outputs.pressurePa);
      assert.ok(Math.abs(Number(s0.outputs.pvProductJ) - Number(s0.outputs.nrtProductJ)) < 1e-2);

      // Double temperature -> double pressure at constant V, n
      const sHot = ctl.updateParameters(s0.sessionId, { temperatureK: 600 });
      const pHot = Number(sHot.outputs.pressurePa);
      assert.ok(Math.abs(pHot - p0 * 2) < 1, `Expected 2x T -> 2x P (${pHot} vs ${p0 * 2})`);

      // Halve volume -> double pressure again
      const sCompressed = ctl.updateParameters(s0.sessionId, { volumeL: 10 });
      const pComp = Number(sCompressed.outputs.pressurePa);
      assert.ok(Math.abs(pComp - pHot * 2) < 1, `Expected 0.5x V -> 2x P (${pComp} vs ${pHot * 2})`);
      assert.ok(Math.abs(Number(sCompressed.outputs.pvProductJ) - Number(sCompressed.outputs.nrtProductJ)) < 1e-2);
    });
  });

  describe("7. Photosynthesis — Light Intensity & CO2 Concentration Propagation", () => {
    it("updates real limiting-factor photosynthetic rate when PAR light and CO2 ppm change", () => {
      const ctl = new M86ExperimentController();
      const dark = ctl.createSession({ modelId: "bio_photosynthesis", initialParameters: { lightIntensity: 50, co2Ppm: 200, temperatureC: 25 } });
      const bright = ctl.updateParameters(dark.sessionId, { lightIntensity: 1400 });
      assert.ok(Number(bright.outputs.glucoseMolarRate) > Number(dark.outputs.glucoseMolarRate));

      const highCo2 = ctl.updateParameters(dark.sessionId, { co2Ppm: 900 });
      assert.ok(Number(highCo2.outputs.glucoseMolarRate) > Number(bright.outputs.glucoseMolarRate));
    });
  });

  describe("8. State Management, Stale Rejection, Undo/Redo, Presets & Provenance Comparison", () => {
    it("rejects stale computation results via revision IDs and enforces valid state transitions", () => {
      const ctl = new M86ExperimentController();
      const s0 = ctl.createSession({ modelId: "sim_bitcoin_pow" });
      ctl.updateParameters(s0.sessionId, { nonce: 5 });
      const s2 = ctl.updateParameters(s0.sessionId, { nonce: 10 });
      assert.equal(s2.activeRevision, 3);

      // Outdated result from rev 1 must be rejected!
      const stale = ctl.commitRevisionResult(s0.sessionId, 1, { doubleSha256: "0000stale" });
      assert.equal(stale.accepted, false);
      assert.equal(stale.session.staleResultsRejected, 1);
      assert.notEqual(stale.session.outputs.doubleSha256, "0000stale");

      // Invalid state transition: IDLE -> PAUSED must throw!
      assert.throws(() => ctl.control(s0.sessionId, { action: "pause" }), /Invalid state transition/);

      // Valid lifecycle: IDLE -> PREPARING -> RUNNING -> PAUSED -> RUNNING -> CANCELLED -> IDLE (reset)
      const running = ctl.control(s0.sessionId, { action: "start", steps: 4 });
      assert.equal(running.executionState, "RUNNING");
      const paused = ctl.control(s0.sessionId, { action: "pause" });
      assert.equal(paused.executionState, "PAUSED");
      const resumed = ctl.control(s0.sessionId, { action: "resume" });
      assert.equal(resumed.executionState, "RUNNING");
      const cancelled = ctl.control(s0.sessionId, { action: "cancel" });
      assert.equal(cancelled.executionState, "CANCELLED");
      const reset = ctl.control(s0.sessionId, { action: "reset" });
      assert.equal(reset.executionState, "IDLE");
    });

    it("supports live vs apply_to_run mode, undo/redo, snapshots & restore", () => {
      const ctl = new M86ExperimentController();
      const s0 = ctl.createSession({ modelId: "phys_projectile_motion", updateMode: "apply_to_run" });
      const origV0 = s0.currentValues.v0;

      // In apply_to_run mode, parameter change stages in pendingValues without mutating currentValues yet
      const staged = ctl.updateParameters(s0.sessionId, { v0: 42 });
      assert.equal(staged.currentValues.v0, origV0);
      assert.equal(staged.pendingValues?.v0, 42);

      // Starting execution commits staged values
      const started = ctl.control(s0.sessionId, { action: "start" });
      assert.equal(started.currentValues.v0, 42);
      assert.equal(started.pendingValues, null);

      // Undo restores origV0; Redo restores 42
      const undone = ctl.control(s0.sessionId, { action: "undo" });
      assert.equal(undone.currentValues.v0, origV0);
      const redone = ctl.control(s0.sessionId, { action: "redo" });
      assert.equal(redone.currentValues.v0, 42);

      // Snapshot capture & restore
      const withSnap = ctl.control(s0.sessionId, { action: "capture_snapshot", label: "HighSpeed42" });
      const snapId = withSnap.snapshots[0]!.snapshotId;
      ctl.control(s0.sessionId, { action: "set_update_mode", updateMode: "live" });
      ctl.updateParameters(s0.sessionId, { v0: 15 });
      const restored = ctl.control(s0.sessionId, { action: "restore_snapshot", snapshotId: snapId });
      assert.equal(restored.currentValues.v0, 42);
    });

    it("saves, guards overwrite, duplicates, exports, imports presets & compares multi-run provenance", () => {
      const tmpPath = path.join(os.tmpdir(), `m86_presets_${Date.now()}.json`);
      const store = new M86PresetStore(tmpPath);
      try {
        const saved = store.savePreset({
          name: "Lunar Launch",
          description: "Moon gravity benchmark",
          modelId: "phys_projectile_motion",
          parameters: { v0: 30, angleDeg: 45, g: 1.62 },
        });
        // Overwrite without confirm must throw
        assert.throws(
          () => store.savePreset({ name: "Lunar Launch", modelId: "phys_projectile_motion", parameters: { v0: 35, g: 1.62 } }),
          /confirmOverwrite=true/
        );
        // Duplicate + export + import
        const dup = store.duplicatePreset(saved.presetId, "Lunar Launch Copy");
        assert.equal(dup.parameters.g, 1.62);
        const exported = store.exportPreset(saved.presetId);
        const reimported = store.importPreset(exported, true);
        assert.equal(reimported.presetId, saved.presetId);

        // Multi-run provenance comparison
        const cmp = compareM86Configurations({
          modelId: "phys_projectile_motion",
          configurations: [
            { label: "Earth", parameters: { v0: 25, angleDeg: 45, g: 9.81 } },
            { label: "Moon", parameters: { v0: 25, angleDeg: 45, g: 1.62 } },
          ],
        });
        assert.equal(cmp.provenanceVerified, true);
        assert.equal(cmp.runs.length, 2);
        assert.equal(cmp.overlaySeries.length, 2);
        assert.ok(cmp.parameterDiffTable.find((r) => r.parameterId === "g")?.differs);
        assert.ok(cmp.outputDiffTable.find((r) => r.metricKey === "range")?.differs);

        // Incompatible model version rejected
        assert.throws(
          () => compareM86Configurations({ modelId: "phys_projectile_motion", modelVersion: "9.9.9", configurations: [{ label: "A", parameters: {} }, { label: "B", parameters: {} }] }),
          /Incompatible modelVersion/
        );
      } finally {
        if (fs.existsSync(tmpPath)) fs.unlinkSync(tmpPath);
      }
    });
  });

  describe("9. Performance Stress Test & Live M6.9 API v1 Endpoints", () => {
    it("handles 150 rapid slider updates with bounded timeline/history and low latency", () => {
      const ctl = new M86ExperimentController();
      const s0 = ctl.createSession({ modelId: "phys_ideal_gas" });
      const t0 = performance.now();
      let last = s0;
      for (let i = 1; i <= 150; i++) {
        last = ctl.updateParameters(s0.sessionId, { temperatureK: 200 + i * 5 });
      }
      const totalMs = performance.now() - t0;
      assert.equal(last.activeRevision, 151);
      assert.ok(last.timeline.length <= 200, `Expected bounded timeline <= 200, got ${last.timeline.length}`);
      assert.ok(totalMs < 2000, `Expected 150 rapid updates < 2000ms, took ${totalMs.toFixed(1)}ms`);
      assert.equal(ctl.disposeSession(s0.sessionId), true);
      assert.equal(ctl.getSession(s0.sessionId), undefined);
    });

    it("serves real /api/v1/controller/* endpoints through M6.9 router", async () => {
      const db = new DatabaseSync(":memory:");
      const modelsRes = await invokeM69(db, "GET", "/api/v1/controller/models");
      assert.equal(modelsRes.status, 200);
      assert.equal(modelsRes.json.success, true);

      const createRes = await invokeM69(db, "POST", "/api/v1/controller/sessions", { modelId: "sim_bitcoin_pow", updateMode: "live" });
      assert.equal(createRes.status, 201);
      const sess = createRes.json.data as { sessionId: string; outputs: { doubleSha256: string } };
      assert.ok(sess.sessionId);

      const patchRes = await invokeM69(db, "POST", `/api/v1/controller/sessions/${sess.sessionId}/parameters`, { parameters: { nonce: 77 } });
      assert.equal(patchRes.status, 200);
      const updated = patchRes.json.data as { outputs: { doubleSha256: string } };
      assert.notEqual(sess.outputs.doubleSha256, updated.outputs.doubleSha256);

      const cmpRes = await invokeM69(db, "POST", "/api/v1/controller/compare", {
        modelId: "phys_ideal_gas",
        configurations: [
          { label: "300K", parameters: { moles: 1, temperatureK: 300, volumeL: 22.4 } },
          { label: "600K", parameters: { moles: 1, temperatureK: 600, volumeL: 22.4 } },
        ],
      });
      assert.equal(cmpRes.status, 200);

      const delRes = await invokeM69(db, "DELETE", `/api/v1/controller/sessions/${sess.sessionId}`);
      assert.equal(delRes.status, 200);
      db.close();
    });
  });
});
