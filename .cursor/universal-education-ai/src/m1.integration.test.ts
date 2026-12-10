import assert from "node:assert/strict";
import { describe, it, before } from "node:test";
import {
  assertCallableSkill,
  auditSkillsFilesystem,
  findRegistryDuplicates,
  loadRegistry,
} from "./registry.js";
import { buildWaves, routeRequest, scoreSkills } from "./router.js";
import { buildExecutionSteps, formatExecutionPlan, resolveExecutionMode } from "./execution.js";
import {
  assertContractShape,
  completeContractStep,
  createContractFromRoute,
  resetTaskIdSeq,
} from "./contract.js";
import type { SkillsRegistryFile } from "./types.js";

let reg: SkillsRegistryFile;

before(() => {
  reg = loadRegistry();
  resetTaskIdSeq();
});

describe("M1 registry", () => {
  it("loads exactly 15 canonical skills with unique ids", () => {
    assert.equal(reg.skills.length, 17);
    assert.deepEqual(findRegistryDuplicates(reg), []);
    const ids = reg.skills.map((s) => s.skill_id).sort();
    assert.deepEqual(
      ids,
      ["01", "02", "03", "04", "05", "06", "07", "08", "09", "10", "11", "12", "13", "14", "15", "16", "17"]
    );
  });

  it("filesystem audit: all 15 SKILL.md present", () => {
    const audit = auditSkillsFilesystem(reg);
    assert.equal(audit.missingFolders.length, 0, String(audit.missingFolders));
    assert.equal(audit.missingSkillMd.length, 0, String(audit.missingSkillMd));
    assert.equal(audit.ok, true);
  });

  it("detects unknown skill as not callable", () => {
    const r = assertCallableSkill(reg, "99");
    assert.equal(r.callable, false);
    assert.match(String(r.reason), /unknown/);
  });
});

describe("M1 routing scenarios (10+)", () => {
  it("01 sorting algorithm animation → animator (+ science/video as needed)", () => {
    const p = routeRequest("Create a Bubble Sort algorithm animation for [5,2,8,1]", reg);
    assert.ok(p.selected_skills.includes("03"), String(p.selected_skills));
    assert.ok(p.execution_order.indexOf("03") >= 0);
  });

  it("02 Gradient Descent math + 3D video → canonical multi-skill set", () => {
    const p = routeRequest(
      "Explain Gradient Descent with 3D animation and create an educational video with narration",
      reg
    );
    for (const id of ["02", "12", "04", "08", "09", "07", "11", "10", "15"]) {
      assert.ok(p.selected_skills.includes(id), `missing ${id} in ${p.selected_skills}`);
    }
    // 02 before 12 when both present
    assert.ok(p.execution_order.indexOf("02") < p.execution_order.indexOf("12"));
  });

  it("03 gravity / physics → physics-simulator", () => {
    const p = routeRequest("Simulate Newtonian gravity between two masses", reg);
    assert.ok(p.selected_skills.includes("05"));
  });

  it("04 neural network visualization → ai-visualization-engineer", () => {
    const p = routeRequest("Visualize a four-layer neural network with forward propagation", reg);
    assert.ok(p.selected_skills.includes("06"));
  });

  it("05 black hole lesson → physics + research + fact-check", () => {
    const p = routeRequest(
      "Tạo bài học Black Hole: video 60 giây, animation 3D và mô phỏng tương tác",
      reg
    );
    assert.ok(p.selected_skills.includes("05"));
    assert.ok(p.selected_skills.includes("02"));
    assert.ok(p.selected_skills.includes("12"));
    assert.ok(p.selected_skills.includes("07"));
    assert.ok(p.selected_skills.includes("13"));
    assert.ok(p.selected_skills.includes("15"));
  });

  it("06 math equation visualizer → mathematics-visualizer", () => {
    const p = routeRequest("Animate the derivative of y=x^2 with a moving tangent", reg);
    assert.ok(p.selected_skills.includes("04"));
  });

  it("07 interactive learning lab → interactive designer", () => {
    const p = routeRequest(
      "Design an interactive gravity lab with quizzes and parameter controls",
      reg
    );
    assert.ok(p.selected_skills.includes("13"));
    assert.ok(p.selected_skills.includes("05"));
  });

  it("08 scientific fact-check only → fact-checker (+ research pipeline)", () => {
    const p = routeRequest("Fact-check and verify scientific accuracy of a Gradient Descent script", reg);
    assert.ok(p.selected_skills.includes("12"));
    assert.ok(p.selected_skills.includes("02"));
  });

  it("09 3D motion design → 3d-motion-designer", () => {
    const p = routeRequest("Design a cinematic true_3d flythrough with lighting for a neural net", reg);
    assert.ok(p.selected_skills.includes("07"));
  });

  it("10 multi-domain integrated lesson → orchestrator coordinates subset only", () => {
    const p = routeRequest(
      "Coordinate a full end-to-end educational lesson integrating algorithms, physics gravity, and interactive assessment",
      reg
    );
    assert.ok(p.selected_skills.includes("15"));
    assert.ok(p.selected_skills.includes("03") || p.selected_skills.includes("05"));
    assert.ok(p.selected_skills.includes("13"));
    // Must NOT force every skill 01-14
    assert.ok(p.selected_skills.length < 15, `selected too many: ${p.selected_skills}`);
  });

  it("does not select all 15 for a narrow math request", () => {
    const p = routeRequest("Plot a simple sine wave equation animation", reg, { minScore: 4 });
    assert.ok(!p.selected_skills.includes("14"), "platform architect should not run");
    assert.ok(p.selected_skills.includes("04"));
  });
});

describe("M1 execution strategy", () => {
  it("defaults to sequential and does not fake parallel without host flag", () => {
    const p = routeRequest("Gradient Descent 3D educational video with narration", reg);
    const mode = resolveExecutionMode(p, { preferParallel: true, hostSupportsParallelSubagents: false });
    assert.equal(mode, "sequential");
    const steps = buildExecutionSteps(p, mode);
    assert.ok(steps.every((s) => s.skill_ids.length === 1));
    assert.match(formatExecutionPlan(p, mode), /sequential/);
  });

  it("allows parallel_subagents only when host opts in and wave width > 1", () => {
    const p = routeRequest("Gradient Descent 3D educational video with narration", reg);
    const mode = resolveExecutionMode(p, { preferParallel: true, hostSupportsParallelSubagents: true });
    // May be parallel if waves exist with width>1
    const steps = buildExecutionSteps(p, mode);
    assert.ok(steps.length >= 1);
    if (mode === "parallel_subagents") {
      assert.ok(p.waves.some((w) => w.length > 1));
    }
  });

  it("buildWaves respects dependencies (02 before dependents in later waves)", () => {
    const order = ["02", "12", "08"];
    const waves = buildWaves(order, reg);
    const waveOf = (id: string) => waves.findIndex((w) => w.includes(id));
    assert.ok(waveOf("02") <= waveOf("12"));
    assert.ok(waveOf("02") <= waveOf("08"));
  });
});

describe("M1 output contract", () => {
  it("creates contract with required fields", () => {
    const p = routeRequest("Research binary search and fact-check claims", reg);
    const c = createContractFromRoute(p, { topic: "binary search" });
    assert.equal(assertContractShape(c).length, 0);
    assert.ok(c.task_id);
    assert.ok(c.selected_skills.length >= 1);
    assert.equal(c.validation_status, "UNVERIFIED");
    assert.equal(c.output, null);
  });

  it("completeContractStep updates validation without inventing media success", () => {
    const p = routeRequest("Fact-check gravity narration", reg);
    let c = createContractFromRoute(p, {});
    c = completeContractStep(c, {
      validation_status: "PASSED",
      evidence: ["reports/factcheck.md"],
      output: { approvalStatus: "APPROVED_WITH_LABELS" },
      status: "COMPLETED",
      next_action: "PROCEED_TO_SCRIPT",
    });
    assert.equal(c.validation_status, "PASSED");
    assert.ok(c.evidence.includes("reports/factcheck.md"));
    // Still no false MP4 claim
    assert.equal((c.output as { mp4Path?: string })?.mp4Path, undefined);
  });
});

describe("M1 missing skill / consistency", () => {
  it("scoreSkills returns finite scores for all registry skills", () => {
    const scores = scoreSkills("random unrelated gardening tips", reg);
    assert.equal(scores.size, 17);
    for (const v of scores.values()) assert.ok(Number.isFinite(v));
  });

  it("error recovery: unknown task yields clarification + orchestrator fallback", () => {
    const p = routeRequest("xyzzy unrelated 12345", reg, { minScore: 100, sciencePipeline: false });
    assert.equal(p.needs_clarification, true);
    assert.ok(p.selected_skills.includes("15"));
    const c = createContractFromRoute(p);
    assert.equal(c.status, "NEEDS_REVIEW");
    assert.equal(c.next_action, "ASK_CLARIFICATION");
  });
});
