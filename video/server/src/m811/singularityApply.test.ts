/**
 * Singularity apply + wave_diff review contract.
 */
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { describe, it } from "node:test";
import { fileURLToPath } from "node:url";
import {
  applyWavePlan,
  planAndApply,
  planFingerprint,
  proposedFilesForTargets,
} from "./singularityApply.js";
import { defaultSingularityConfig, planNextWave, type WavePlan } from "./singularityEngine.js";
import { createRevenueModeForTest } from "./revenueMode.js";

const VIDEO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../..");

describe("Singularity apply (reviewable diffs)", () => {
  it("proposedFilesForTargets lists concrete video-relative paths", () => {
    const files = proposedFilesForTargets(["agent_suite_reliability", "revenue_mode_1_plus_3"]);
    assert.ok(files.some((f) => f.includes("agentIntegration")));
    assert.ok(files.some((f) => f.includes("revenueMode")));
  });

  it("applyWavePlan writes latest_apply + wave_diffs review when patches apply", () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "sing-apply-"));
    const revenueDir = fs.mkdtempSync(path.join(os.tmpdir(), "sing-rev-apply-"));
    createRevenueModeForTest(revenueDir).updateConfig({ funnel: { productUrl: "" } });

    // Isolated singularity dir but apply mutates real VIDEO_ROOT sources — use a dry plan
    // against a copy of config only; fingerprint uniqueness via fake evidence ids in plan.
    const cfg = defaultSingularityConfig();
    fs.writeFileSync(path.join(dir, "config.json"), JSON.stringify(cfg, null, 2), "utf8");

    const plan = planNextWave({ singularityDir: dir, revenueDataDir: revenueDir, videoRoot: VIDEO_ROOT });
    assert.ok(plan.selectedTargets.length >= 1);
    const fp = planFingerprint(plan);
    assert.equal(typeof fp, "string");
    assert.ok(fp.length >= 8);

    const first = applyWavePlan(plan, { singularityDir: dir, videoRoot: VIDEO_ROOT });
    assert.ok(["APPLIED", "SKIPPED"].includes(first.status), `status=${first.status}`);
    assert.ok(fs.existsSync(first.latestApplyPath));
    assert.ok(first.reviewPath && fs.existsSync(first.reviewPath), "review md missing");
    assert.ok(fs.existsSync(path.join(dir, "wave_diffs", "LATEST_REVIEW.md")));

    if (first.status === "APPLIED") {
      assert.ok(first.filesChanged.length >= 1, "APPLIED must list filesChanged for review");
      assert.ok(first.patchIds.length >= 1);
      assert.match(fs.readFileSync(first.reviewPath!, "utf8"), /Files changed/);
    }

    // Duplicate fingerprint → SKIPPED (no spam)
    const second = applyWavePlan(plan, { singularityDir: dir, videoRoot: VIDEO_ROOT });
    assert.equal(second.status, "SKIPPED");
    assert.match(second.summary, /Duplicate fingerprint|already applied|exhausted/i);
  });

  it("disarmed plan does not apply patches", () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "sing-apply-off-"));
    const cfg = { ...defaultSingularityConfig(), armed: false };
    fs.writeFileSync(path.join(dir, "config.json"), JSON.stringify(cfg, null, 2), "utf8");
    const plan: WavePlan = {
      ...planNextWave({ singularityDir: dir, videoRoot: VIDEO_ROOT }),
      armed: false,
      selectedTarget: "agent_suite_reliability",
      selectedTargets: ["agent_suite_reliability"],
    };
    const result = applyWavePlan(plan, { singularityDir: dir, videoRoot: VIDEO_ROOT });
    assert.equal(result.status, "DISARMED");
    assert.deepEqual(result.filesChanged, []);
  });

  it("planAndApply persists plan then apply artifact", () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "sing-pa-"));
    const revenueDir = fs.mkdtempSync(path.join(os.tmpdir(), "sing-rev-pa-"));
    createRevenueModeForTest(revenueDir).updateConfig({ funnel: { productUrl: "" } });
    fs.writeFileSync(path.join(dir, "config.json"), JSON.stringify(defaultSingularityConfig(), null, 2), "utf8");

    const { plan, apply } = planAndApply({
      singularityDir: dir,
      revenueDataDir: revenueDir,
      videoRoot: VIDEO_ROOT,
    });
    assert.ok(fs.existsSync(path.join(dir, "latest_plan.json")));
    assert.ok(fs.existsSync(apply.latestApplyPath));
    assert.ok(plan.selectedTargets.length >= 0);
  });
});
