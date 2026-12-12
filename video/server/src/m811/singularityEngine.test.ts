import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { describe, it } from "node:test";
import { fileURLToPath } from "node:url";
import {
  collectEvidenceSignals,
  defaultSingularityConfig,
  persistWavePlan,
  planNextWave,
} from "./singularityEngine.js";
import { createRevenueModeForTest } from "./revenueMode.js";

const VIDEO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../..");

describe("Singularity Real (aggressive closed-loop) engine", () => {
  it("default config is singularity_real with no soft brakes and dense waves", () => {
    const cfg = defaultSingularityConfig();
    assert.equal(cfg.profile, "singularity_real");
    assert.equal(cfg.mode, "singularity-real");
    assert.equal(cfg.softBrakes, false);
    assert.equal(cfg.closedLoop?.enabled, true);
    assert.ok((cfg.closedLoop?.scoreThreshold ?? 99) <= 20);
    assert.equal(cfg.intervalSeconds, 180);
    assert.ok(cfg.improvementsPerWave >= 3);
    assert.match(cfg.honestLabel, /no soft brakes|aggressive/i);
    assert.match(cfg.honestLabel, /NOT Skynet|NOT unbounded/i);
    assert.ok(cfg.forbidden.includes("unbounded privilege expansion"));
    assert.equal(cfg.revenuePolicy.stripeLiveCharges, false);
    assert.equal(cfg.costPolicy.paidGrokXaiDefault, "off");
    assert.ok(cfg.priorityTargets.includes("agent_suite_reliability"));
  });

  it("ranks missing funnel URL as a high revenue evidence signal", () => {
    const revenueDir = fs.mkdtempSync(path.join(os.tmpdir(), "sing-rev-"));
    const rm = createRevenueModeForTest(revenueDir);
    rm.updateConfig({ funnel: { productUrl: "", enabled: true } });

    const signals = collectEvidenceSignals({ revenueDataDir: revenueDir, videoRoot: VIDEO_ROOT });
    const funnel = signals.find((s) => s.id === "funnel_url_missing");
    assert.ok(funnel, `Expected funnel_url_missing in ${signals.map((s) => s.id).join(",")}`);
    assert.equal(funnel!.target, "revenue_mode_1_plus_3");
    assert.ok(funnel!.score >= 90);
    assert.equal(funnel!.measured, true);
  });

  it("emits agent_suite_reliability evidence for recursive agent waves", () => {
    const signals = collectEvidenceSignals({ videoRoot: VIDEO_ROOT });
    const agentSignals = signals.filter((s) => s.target === "agent_suite_reliability");
    assert.ok(agentSignals.length >= 1, `Expected agent suite signals, got ${signals.map((s) => s.id).join(",")}`);
    const harden = agentSignals.find((s) => s.id === "agent_suite_recursive_harden" || s.id.startsWith("agent_"));
    assert.ok(harden);
    assert.ok(harden!.score >= 15);
  });

  it("plans multi-target aggressive wave and persists without claiming Skynet", () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "sing-plan-"));
    const revenueDir = fs.mkdtempSync(path.join(os.tmpdir(), "sing-rev2-"));
    createRevenueModeForTest(revenueDir).updateConfig({ funnel: { productUrl: "" } });

    const cfg = defaultSingularityConfig();
    fs.writeFileSync(path.join(dir, "config.json"), JSON.stringify(cfg, null, 2), "utf8");

    const plan = planNextWave({ singularityDir: dir, revenueDataDir: revenueDir, videoRoot: VIDEO_ROOT });
    assert.equal(plan.armed, true);
    assert.equal(plan.softBrakes, false);
    assert.ok(plan.selectedTargets.length >= 1);
    assert.ok(plan.selectedTargets.length <= cfg.improvementsPerWave);
    assert.equal(plan.selectedTarget, plan.selectedTargets[0]);
    assert.ok(plan.score >= 15);
    assert.equal(plan.brakes.paidGrokOff, true);
    assert.equal(plan.brakes.stripeLiveCharges, false);
    assert.equal(plan.brakes.tradeForbidden, true);
    assert.equal(plan.brakes.softBrakes, false);
    assert.equal(plan.brakes.killSwitchArmed, true);
    assert.match(plan.honestLabel, /no soft brakes|aggressive/i);
    assert.match(plan.honestLabel, /NOT Skynet|NOT unbounded/i);

    const latest = persistWavePlan(plan, dir);
    assert.ok(fs.existsSync(latest));
    assert.ok(fs.existsSync(path.join(dir, "plans.jsonl")));
    assert.ok(fs.existsSync(path.join(dir, "waves.jsonl")));
  });

  it("returns idle plan when disarmed (kill switch)", () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "sing-off-"));
    const cfg = { ...defaultSingularityConfig(), armed: false };
    fs.writeFileSync(path.join(dir, "config.json"), JSON.stringify(cfg, null, 2), "utf8");
    const plan = planNextWave({ singularityDir: dir, videoRoot: VIDEO_ROOT });
    assert.equal(plan.armed, false);
    assert.equal(plan.selectedTarget, null);
    assert.deepEqual(plan.selectedTargets, []);
    assert.match(plan.rationale, /disarmed/i);
  });
});
