import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { describe, it } from "node:test";
import {
  collectEvidenceSignals,
  defaultSingularityConfig,
  persistWavePlan,
  planNextWave,
} from "./singularityEngine.js";
import { createRevenueModeForTest } from "./revenueMode.js";

describe("Singularity Real (braked closed-loop) engine", () => {
  it("default config is singularity_real with closedLoop and honest non-unbounded label", () => {
    const cfg = defaultSingularityConfig();
    assert.equal(cfg.profile, "singularity_real");
    assert.equal(cfg.mode, "singularity-real");
    assert.equal(cfg.closedLoop?.enabled, true);
    assert.match(cfg.honestLabel, /NOT unbounded/i);
    assert.ok(cfg.forbidden.includes("unbounded privilege expansion"));
    assert.equal(cfg.revenuePolicy.stripeLiveCharges, false);
    assert.equal(cfg.costPolicy.paidGrokXaiDefault, "off");
  });

  it("ranks missing funnel URL as a high revenue evidence signal", () => {
    const revenueDir = fs.mkdtempSync(path.join(os.tmpdir(), "sing-rev-"));
    const rm = createRevenueModeForTest(revenueDir);
    rm.updateConfig({ funnel: { productUrl: "", enabled: true } });

    const signals = collectEvidenceSignals({ revenueDataDir: revenueDir });
    const funnel = signals.find((s) => s.id === "funnel_url_missing");
    assert.ok(funnel, `Expected funnel_url_missing in ${signals.map((s) => s.id).join(",")}`);
    assert.equal(funnel!.target, "revenue_mode_1_plus_3");
    assert.ok(funnel!.score >= 90);
    assert.equal(funnel!.measured, true);
  });

  it("plans next wave from evidence and persists plan without claiming unbounded singularity", () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "sing-plan-"));
    const revenueDir = fs.mkdtempSync(path.join(os.tmpdir(), "sing-rev2-"));
    createRevenueModeForTest(revenueDir).updateConfig({ funnel: { productUrl: "" } });

    const cfg = defaultSingularityConfig();
    fs.writeFileSync(path.join(dir, "config.json"), JSON.stringify(cfg, null, 2), "utf8");

    const plan = planNextWave({ singularityDir: dir, revenueDataDir: revenueDir });
    assert.equal(plan.armed, true);
    assert.equal(plan.selectedTarget, "revenue_mode_1_plus_3");
    assert.ok(plan.score >= 40);
    assert.equal(plan.brakes.paidGrokOff, true);
    assert.equal(plan.brakes.stripeLiveCharges, false);
    assert.equal(plan.brakes.tradeForbidden, true);
    assert.match(plan.honestLabel, /NOT unbounded/i);
    assert.doesNotMatch(plan.honestLabel, /^technological singularity$/i);

    const latest = persistWavePlan(plan, dir);
    assert.ok(fs.existsSync(latest));
    assert.ok(fs.existsSync(path.join(dir, "plans.jsonl")));
    assert.ok(fs.existsSync(path.join(dir, "waves.jsonl")));
  });

  it("returns idle plan when disarmed", () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "sing-off-"));
    const cfg = { ...defaultSingularityConfig(), armed: false };
    fs.writeFileSync(path.join(dir, "config.json"), JSON.stringify(cfg, null, 2), "utf8");
    const plan = planNextWave({ singularityDir: dir });
    assert.equal(plan.armed, false);
    assert.equal(plan.selectedTarget, null);
    assert.match(plan.rationale, /disarmed/i);
  });
});
