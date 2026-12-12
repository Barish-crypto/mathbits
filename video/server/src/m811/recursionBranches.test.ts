import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { describe, it } from "node:test";
import {
  BRANCH_NOOP_ADVANCE_THRESHOLD,
  RECURSION_BRANCH_IDS,
  RECURSION_BRANCHES,
  currentBranch,
  listBranchTree,
  loadBranchState,
  recordBranchWaveOutcome,
  rotatePriorityTargets,
  saveBranchState,
} from "./recursionBranches.js";
import {
  M811_COMPLEXITY_UPLIFT_MARKER,
  M811_STAGE_CONTRACTS,
  evaluateContentVisualQualityGates,
  measureM811ComplexitySurface,
  validateStageAgentCoverage,
} from "./m811Complexity.js";
import { pickAgentsForWave } from "./recursiveAgentImprove.js";

describe("Multi-branch Singularity recursion", () => {
  it("lists a fan-out tree including content, visual, and complexity uplift", () => {
    const tree = listBranchTree();
    assert.ok(tree.length >= 10);
    assert.ok(RECURSION_BRANCH_IDS.includes("m811_complexity_uplift"));
    assert.ok(RECURSION_BRANCH_IDS.includes("content_hook_vi"));
    assert.ok(RECURSION_BRANCH_IDS.includes("visual_atoms_motion"));
    const complexity = RECURSION_BRANCHES.find((b) => b.id === "m811_complexity_uplift");
    assert.ok(complexity);
    assert.equal(complexity!.target, "agent_suite_reliability");
    assert.ok((complexity!.secondaryTargets || []).includes("viral_visual_atoms_engage"));
  });

  it("rotates priorityTargets so active branch target leads", () => {
    const branch = RECURSION_BRANCHES.find((b) => b.id === "visual_atoms_motion")!;
    const rotated = rotatePriorityTargets(
      [
        "revenue_mode_1_plus_3",
        "viral_visual_atoms_engage",
        "agent_suite_reliability",
        "tiktok_publish_reliability",
      ],
      branch
    );
    assert.equal(rotated[0], "viral_visual_atoms_engage");
    assert.equal(rotated[1], "agent_suite_reliability");
  });

  it("advances branch cursor after success and after enough NOOPs", () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "sing-br-"));
    saveBranchState(
      {
        branchCursor: 0,
        consecutiveNoops: 0,
        wavesOnBranch: 0,
        recentBranches: [],
        advances: 0,
        updatedAt: new Date().toISOString(),
        honestLabel: "test",
      },
      dir
    );
    const first = currentBranch(loadBranchState(dir));
    const improved = recordBranchWaveOutcome({ improved: true, noop: false }, dir);
    assert.equal(improved.advanced, true);
    assert.equal(improved.previous.id, first.id);
    assert.notEqual(improved.next.id, first.id);
    assert.equal(improved.state.advances, 1);

    // Force NOOP advance from next branch
    const stay1 = recordBranchWaveOutcome({ improved: false, noop: true }, dir);
    assert.equal(stay1.advanced, false);
    assert.equal(stay1.state.consecutiveNoops, 1);
    const stay2 = recordBranchWaveOutcome({ improved: false, noop: true }, dir);
    assert.equal(stay2.advanced, BRANCH_NOOP_ADVANCE_THRESHOLD <= 2);
    assert.ok(stay2.state.advances >= 2);
  });

  it("pickAgentsForWave prefers branch agents when present", () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "sing-ag-"));
    // Cursor on visual_atoms_motion (index 1)
    saveBranchState(
      {
        branchCursor: 1,
        consecutiveNoops: 0,
        wavesOnBranch: 0,
        recentBranches: [],
        advances: 0,
        updatedAt: new Date().toISOString(),
        honestLabel: "test",
      },
      dir
    );
    const agents = pickAgentsForWave({ singularityDir: dir, agentCursor: 0, count: 3 });
    assert.equal(agents.length, 3);
    assert.ok(agents.includes("VisualGeneratorAgent"));
  });
});

describe("M8.11 complexity uplift", () => {
  it("exposes typed stage contracts and marker", () => {
    assert.ok(M811_STAGE_CONTRACTS.length >= 7);
    assert.match(M811_COMPLEXITY_UPLIFT_MARKER, /M811_COMPLEXITY_UPLIFT_V1/);
    const surface = measureM811ComplexitySurface();
    assert.equal(surface.markerPresent, true);
    assert.equal(surface.branchModulePresent, true);
    assert.equal(surface.contentVisualForcePresent, true);
    assert.ok(surface.complexityScore >= 120, surface.detail);
  });

  it("content+visual gates pass punchy viral hooks and fail weak openers", () => {
    const pass = evaluateContentVisualQualityGates({
      contentFormat: "myth_vs_fact",
      hookText: "Không trọng lực trên ISS? SAI!",
      bodyText:
        "Ở 400 km, g(h) ≈ 8.69 m/s² khoảng 89% mặt đất; ISS bay 7.66 km/s nên rơi tự do liên tục.",
      ctaText: "Vi trọng lực ≠ hết trọng lực — nhớ công thức g(h).",
      sceneCount: 3,
      durationTargetSec: 18,
      visualAtomsEnabled: true,
      diagramType: "concept_map",
      conceptCardCount: 3,
      motionStyle: "viral_motion_badges",
    });
    assert.ok(pass.every((g) => g.passed), JSON.stringify(pass));

    const fail = evaluateContentVisualQualityGates({
      contentFormat: "quiz_reveal",
      hookText: "Hôm nay chúng ta tìm hiểu về thuật toán",
      bodyText: "todo visual",
      ctaText: "",
      sceneCount: 5,
      durationTargetSec: 45,
      visualAtomsEnabled: false,
      diagramType: "concept_map",
      conceptCardCount: 1,
    });
    assert.ok(fail.some((g) => !g.passed));
    assert.ok(fail.some((g) => g.checkId === "create_baseline_full_content" && !g.passed));
    assert.ok(fail.some((g) => g.checkId === "create_baseline_anti_bot" && !g.passed));
  });

  it("validateStageAgentCoverage reports missing agents", () => {
    const ok = validateStageAgentCoverage([
      "ManagerAgent",
      "TrendHunterAgent",
      "ResearchAgent",
      "ScriptwriterAgent",
      "StoryboardAgent",
      "VisualGeneratorAgent",
      "VideoGeneratorAgent",
      "QAInspectorAgent",
      "GrowthOptimizerAgent",
    ]);
    assert.equal(ok.ok, true);
    const thin = validateStageAgentCoverage(["ManagerAgent"]);
    assert.equal(thin.ok, false);
    assert.ok(thin.missing.includes("ResearchAgent"));
  });
});
