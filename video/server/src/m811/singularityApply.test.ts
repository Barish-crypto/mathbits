/**
 * Singularity apply + recursive baseline + wave_diff review contract.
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
  proposedFilesForTargets,
} from "./singularityApply.js";
import { defaultSingularityConfig, planNextWave, type WavePlan } from "./singularityEngine.js";
import { createRevenueModeForTest } from "./revenueMode.js";

const VIDEO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../..");

describe("Singularity apply (Hermes/Ollama recursive + reviewable diffs)", () => {
  it("proposedFilesForTargets includes full Singularity code surface", () => {
    const files = proposedFilesForTargets(["agent_suite_reliability"]);
    assert.ok(files.some((f) => f.includes("selfImproveRails")));
    assert.ok(files.some((f) => f.includes("agentIntegration")));
    for (const must of [
      "viralVisualAtoms.py",
      "viralMotionRenderer.py",
      "viralMotionBridge.ts",
      "manager.ts",
      "trendHunter.ts",
      "research.ts",
      "scriptwriter.ts",
      "storyboard.ts",
      "visualGenerator.ts",
      "qaInspector.ts",
      "videoGenerator.ts",
      "growthOptimizer.ts",
      "tiktokAutoPublisher.ts",
      "tiktokOauthCli.ts",
      "revenueMode.ts",
    ]) {
      assert.ok(files.some((f) => f.includes(must)), `missing ${must}`);
    }
  });

  it("code defaults + live config pin Ollama 7b fast loop (7b fallback)", () => {
      const cfg = defaultSingularityConfig();
      assert.equal(cfg.ollamaModel, "qwen2.5-coder:7b");
      assert.equal(cfg.hermes?.model, "qwen2.5-coder:7b");
      assert.equal(cfg.hermes?.fallbackModel, "qwen2.5-coder:7b");
      assert.ok((cfg.intervalSeconds || 0) >= 60 && (cfg.intervalSeconds || 0) <= 180);
      assert.match(cfg.hermes?.qualityLlamacppModel || "", /27B/);
      const livePath = path.join(VIDEO_ROOT, ".evolution", "singularity", "config.json");
      if (fs.existsSync(livePath)) {
        const live = JSON.parse(fs.readFileSync(livePath, "utf8")) as {
          ollamaModel?: string;
          intervalSeconds?: number;
          hermes?: { model?: string; fallbackModel?: string; qualityLlamacppModel?: string };
        };
        assert.equal(live.ollamaModel, "qwen2.5-coder:7b");
        assert.equal(live.hermes?.model, "qwen2.5-coder:7b");
        assert.equal(live.hermes?.fallbackModel, "qwen2.5-coder:7b");
        assert.equal(live.intervalSeconds, 90, "live fast loop should be 90s");
        assert.match(live.hermes?.qualityLlamacppModel || "", /27B/);
      }
    });

  it("applyWavePlan runs recursive improve and writes wave_diffs + modelAssist", async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "sing-apply-"));
    const revenueDir = fs.mkdtempSync(path.join(os.tmpdir(), "sing-rev-apply-"));
    createRevenueModeForTest(revenueDir).updateConfig({ funnel: { productUrl: "" } });
    const cfg = defaultSingularityConfig();
    fs.writeFileSync(path.join(dir, "config.json"), JSON.stringify(cfg, null, 2), "utf8");

    const plan = planNextWave({ singularityDir: dir, revenueDataDir: revenueDir, videoRoot: VIDEO_ROOT });
    assert.ok(plan.selectedTargets.includes("agent_suite_reliability"));

    const first = await applyWavePlan(plan, { singularityDir: dir, videoRoot: VIDEO_ROOT });
    // Model may be unavailable on CI/host — still APPLIED if rails fallback wrote files
    assert.ok(first.status === "APPLIED" || first.status === "SKIPPED", first.summary);
    assert.ok(first.modelAssist, "modelAssist must be present for recursive waves");
    assert.ok(first.reviewPath && fs.existsSync(first.reviewPath));
    assert.match(fs.readFileSync(first.reviewPath!, "utf8"), /modelAssist\.status/);
    assert.ok(fs.existsSync(path.join(dir, "wave_diffs", "LATEST_REVIEW.md")));
    assert.ok(fs.existsSync(path.join(dir, "agent_recursion.json")));

    if (first.filesChanged.length > 0) {
      assert.ok(first.filesChanged.some((f) => f.includes("selfImproveRails")), first.summary);
    }

    const plan2 = planNextWave({ singularityDir: dir, revenueDataDir: revenueDir, videoRoot: VIDEO_ROOT });
    const second = await applyWavePlan(plan2, { singularityDir: dir, videoRoot: VIDEO_ROOT });
    assert.ok(second.status === "APPLIED" || second.status === "SKIPPED");
    assert.notEqual(second.fingerprint, first.fingerprint);
  });

  it("disarmed plan does not apply patches", async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "sing-apply-off-"));
    const cfg = { ...defaultSingularityConfig(), armed: false };
    fs.writeFileSync(path.join(dir, "config.json"), JSON.stringify(cfg, null, 2), "utf8");
    const plan: WavePlan = {
      ...planNextWave({ singularityDir: dir, videoRoot: VIDEO_ROOT }),
      armed: false,
      selectedTarget: "agent_suite_reliability",
      selectedTargets: ["agent_suite_reliability"],
    };
    const result = await applyWavePlan(plan, { singularityDir: dir, videoRoot: VIDEO_ROOT });
    assert.equal(result.status, "DISARMED");
    assert.deepEqual(result.filesChanged, []);
  });

  it("planAndApply persists plan then apply artifact", async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "sing-pa-"));
    const revenueDir = fs.mkdtempSync(path.join(os.tmpdir(), "sing-rev-pa-"));
    createRevenueModeForTest(revenueDir).updateConfig({ funnel: { productUrl: "" } });
    fs.writeFileSync(path.join(dir, "config.json"), JSON.stringify(defaultSingularityConfig(), null, 2), "utf8");

    const { plan, apply } = await planAndApply({
      singularityDir: dir,
      revenueDataDir: revenueDir,
      videoRoot: VIDEO_ROOT,
    });
    assert.ok(fs.existsSync(path.join(dir, "latest_plan.json")));
    assert.ok(fs.existsSync(apply.latestApplyPath));
    assert.ok(plan.selectedTargets.includes("agent_suite_reliability"));
  });
});
